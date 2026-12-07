package controllers

import (
	"crypto/rand"
	"encoding/base32"
	"errors"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"kavten-backend/config"
	"kavten-backend/models"
	"kavten-backend/services"
	"kavten-backend/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type OrderController struct{}

// OrderCreateRequest matches frontend request format
type OrderCreateRequest struct {
	CustomerEmail   string `json:"customer_email" binding:"required,email"`
	CustomerName    string `json:"customer_name" binding:"required"`
	CustomerPhone   string `json:"customer_phone"`
	ShippingAddress string `json:"shipping_address" binding:"required"`
	ShippingCountry string `json:"shipping_country" binding:"required"`
	ShippingMethod  string `json:"shipping_method"` // standard_free | dhl_express_quote
	BillingAddress  string `json:"billing_address" binding:"required"`
	Notes           string `json:"notes"`
	CouponCode      string `json:"coupon_code"` // Optional coupon code
	Items           []struct {
		ProductID uint    `json:"product_id" binding:"required"`
		VariantID *uint   `json:"variant_id"`
		Quantity  int     `json:"quantity" binding:"required,min=1"`
		UnitPrice float64 `json:"unit_price" binding:"required,min=0"`
	} `json:"items" binding:"required,min=1"`
}

// PaymentRequest matches frontend payment request format
type PaymentRequest struct {
	PaymentMethod string      `json:"payment_method" binding:"required"`
	PaymentData   interface{} `json:"payment_data"`
}

const (
	maxOrderLineItems    = 50
	maxOrderItemQuantity = 999
)

// CreateOrder creates a new order
func (oc *OrderController) CreateOrder(c *gin.Context) {
	var req OrderCreateRequest

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "Invalid request data",
			"error":   err.Error(),
		})
		return
	}

	if len(req.Items) > maxOrderLineItems {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": fmt.Sprintf("An order can contain at most %d line items", maxOrderLineItems),
		})
		return
	}
	for _, item := range req.Items {
		if item.Quantity > maxOrderItemQuantity {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"message": fmt.Sprintf("Quantity per item cannot exceed %d", maxOrderItemQuantity),
			})
			return
		}
	}

	cc := services.NormalizeCountryCode(req.ShippingCountry)
	if cc == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "Invalid shipping country",
		})
		return
	}
	var whitelistCount int64
	config.DB.Model(&models.ShippingAllowedCountry{}).Count(&whitelistCount)
	if whitelistCount > 0 {
		var allowedCount int64
		config.DB.Model(&models.ShippingAllowedCountry{}).Where("country_code = ?", cc).Count(&allowedCount)
		if allowedCount == 0 {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"message": "Shipping is not available to the selected country",
			})
			return
		}
	}

	// Generate an unguessable order number. A predictable timestamp-based
	// number made the public tracking endpoint enumerable.
	orderNumber, err := generateOrderNumber()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "Failed to create order",
		})
		return
	}

	// Calculate total amount and validate products
	var subtotalAmount float64
	var orderItems []models.OrderItem
	var totalWeightKg float64
	requestedByProduct := make(map[uint]int, len(req.Items))
	requestedByVariant := make(map[uint]int, len(req.Items))

	for _, item := range req.Items {
		var product models.Product
		if err := config.DB.Where("is_active = ?", true).First(&product, item.ProductID).Error; err != nil {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"message": fmt.Sprintf("Product with ID %d is unavailable", item.ProductID),
			})
			return
		}

		// Aggregate quantity across duplicate line items before checking stock.
		requestedByProduct[product.ID] += item.Quantity
		if product.StockQuantity < requestedByProduct[product.ID] {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"message": fmt.Sprintf("Insufficient stock for product %s", product.Name),
			})
			return
		}

		if product.Price <= 0 {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"message": fmt.Sprintf("Product %s requires a quotation before ordering", product.SKU),
			})
			return
		}

		// Prices are authoritative server-side; never trust a browser-submitted unit price.
		unitPrice := product.Price
		var variantID *uint
		variantName := ""
		variant, vErr := resolveOrderVariant(config.DB, product.ID, item.VariantID)
		if vErr != nil {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"message": fmt.Sprintf("Selected configuration is no longer available for %s", product.SKU),
			})
			return
		}
		if variant != nil {
			requestedByVariant[variant.ID] += item.Quantity
			if variant.StockQuantity != nil && *variant.StockQuantity < requestedByVariant[variant.ID] {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"message": fmt.Sprintf("Insufficient stock for %s (%s)", product.Name, variant.Name),
				})
				return
			}
			unitPrice = variant.Price
			vid := variant.ID
			variantID = &vid
			variantName = variant.Name
		}

		// Automatic promotions are priced here exactly as the storefront shows
		// them (same rule, same base price), never from the browser.
		promotionName := ""
		if promo, _ := services.BestPromotion(config.DB, product.ID, product.CategoryID, product.Brand, product.Price); promo != nil {
			if discounted := promo.DiscountedPrice(unitPrice); discounted > 0 && discounted < unitPrice {
				unitPrice = discounted
				promotionName = promo.Name
			}
		}

		itemTotal := unitPrice * float64(item.Quantity)
		subtotalAmount += itemTotal
		if product.Weight != nil {
			totalWeightKg += float64(item.Quantity) * float64(*product.Weight)
		}

		var unitCostCNY float64
		if product.CostPrice != nil && *product.CostPrice > 0 {
			unitCostCNY = *product.CostPrice
		}
		orderItems = append(orderItems, models.OrderItem{
			ProductID:     item.ProductID,
			VariantID:     variantID,
			VariantName:   variantName,
			PromotionName: promotionName,
			Quantity:      item.Quantity,
			UnitPrice:     unitPrice,
			TotalPrice:    itemTotal,
			UnitCostCNY:   unitCostCNY,
		})
	}

	// Initialize amounts
	discountAmount := 0.0
	shippingFee := 0.0

	// Check free shipping first
	if services.IsFreeShippingCountry(config.DB, cc) {
		shippingFee = 0
	} else if totalWeightKg <= 0 {
		// No weight to quote against: charge the commerce-policy flat rate.
		if fq, ok := services.PolicyFlatShippingQuote(config.DB, cc, 0); ok {
			shippingFee = fq.ShippingFee
		}
	} else {
		// Use same fallback chain as PublicQuote: default template -> carrier template
		quote, shipErr := services.CalculateShippingQuote(config.DB, cc, totalWeightKg)
		if errors.Is(shipErr, gorm.ErrRecordNotFound) {
			// Default template missing; try any carrier template (prioritize FEDEX)
			type pair struct {
				Carrier     string
				ServiceCode string
			}
			var pairs []pair
			qe := config.DB.Model(&models.ShippingCarrierTemplate{}).
				Select("carrier, service_code").
				Where("country_code = ? AND is_active = ?", cc, true).
				Group("carrier, service_code").
				Order("CASE WHEN carrier = 'FEDEX' THEN 0 WHEN carrier = 'DHL' THEN 1 ELSE 9 END, carrier ASC, service_code ASC").
				Scan(&pairs).Error
			if qe == nil && len(pairs) > 0 {
				quote, shipErr = services.CalculateCarrierShippingQuote(config.DB, pairs[0].Carrier, pairs[0].ServiceCode, cc, totalWeightKg)
			}
		}
		if errors.Is(shipErr, gorm.ErrRecordNotFound) {
			// No template for this country: fall back to the commerce-policy flat rate.
			if fq, ok := services.PolicyFlatShippingQuote(config.DB, cc, totalWeightKg); ok {
				quote, shipErr = fq, nil
			}
		}
		if shipErr != nil {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"message": "Shipping template not configured for country/weight",
				"error":   shipErr.Error(),
			})
			return
		}
		shippingFee = quote.ShippingFee
	}
	totalAmount := subtotalAmount + shippingFee
	var couponID *uint

	// Validate coupon if provided (read-only: no usage recorded yet)
	if req.CouponCode != "" {
		couponController := &CouponController{}
		couponResponse, err := couponController.ValidateCouponCode(config.DB, req.CouponCode, subtotalAmount, req.CustomerEmail)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{
				"success": false,
				"message": "Failed to validate coupon",
			})
			return
		}

		if couponResponse != nil {
			if !couponResponse.Valid {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"message": couponResponse.Message,
				})
				return
			}

			discountAmount = couponResponse.DiscountAmount
			totalAmount = couponResponse.FinalAmount + shippingFee
			couponID = &couponResponse.CouponID
		}
	}

	// Create order
	order := models.Order{
		OrderNumber:     orderNumber,
		CustomerEmail:   req.CustomerEmail,
		CustomerName:    req.CustomerName,
		CustomerPhone:   req.CustomerPhone,
		ShippingAddress: req.ShippingAddress,
		ShippingCountry: services.NormalizeCountryCode(req.ShippingCountry),
		ShippingFee:     shippingFee,
		BillingAddress:  req.BillingAddress,
		Status:          "pending",
		PaymentStatus:   "pending",
		PaymentMethod:   "", // Will be set during payment
		SubtotalAmount:  subtotalAmount,
		DiscountAmount:  discountAmount,
		TotalAmount:     totalAmount,
		CouponCode:      req.CouponCode,
		CouponID:        couponID,
		Currency:        "USD",
		Notes:           func() string {
			if strings.EqualFold(strings.TrimSpace(req.ShippingMethod), "dhl_express_quote") {
				prefix := "[DHL Express Quote Requested] Customer requested a separate DHL Express shipping fee quote before payment."
				if strings.TrimSpace(req.Notes) != "" {
					return prefix + "\n" + strings.TrimSpace(req.Notes)
				}
				return prefix
			}
			return req.Notes
		}(),
		ShippingCarrier: func() string {
			if strings.EqualFold(strings.TrimSpace(req.ShippingMethod), "dhl_express_quote") {
				return "DHL Express (Quote Requested)"
			}
			if shippingFee == 0 {
				return "Free Standard Tracked"
			}
			return ""
		}(),
		Items:           orderItems,
	}

	// Get customer ID if authenticated as customer
	if customerID, exists := c.Get("customer_id"); exists {
		if cid, ok := customerID.(uint); ok {
			order.CustomerID = &cid
		}
	}

	// Get user ID if authenticated as admin
	if userID, exists := c.Get("user_id"); exists {
		if uid, ok := userID.(uint); ok {
			order.UserID = &uid
		}
	}

	// Create the order and claim the coupon use in one transaction so a
	// concurrent order cannot slip past the coupon's usage limit.
	tx := config.DB.Begin()
	if tx.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "Failed to create order",
		})
		return
	}

	if err := tx.Create(&order).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "Failed to create order",
		})
		return
	}

	// Record coupon usage exactly once, with the real order id.
	if req.CouponCode != "" && couponID != nil {
		couponController := &CouponController{}
		consumeResp, err := couponController.ConsumeCoupon(tx, req.CouponCode, order.ID, subtotalAmount, req.CustomerEmail)
		if err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{
				"success": false,
				"message": "Failed to apply coupon",
			})
			return
		}
		if consumeResp != nil && !consumeResp.Valid {
			tx.Rollback()
			c.JSON(http.StatusConflict, gin.H{
				"success": false,
				"message": consumeResp.Message,
			})
			return
		}
	}

	if err := tx.Commit().Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "Failed to create order",
		})
		return
	}

	// Load order with items, products, and coupon
	config.DB.Preload("Items.Product.Images").Preload("User").Preload("Coupon").First(&order, order.ID)

	// Admin notification: order created (best-effort, async)
	siteURL := os.Getenv("SITE_URL")
	if siteURL == "" {
		proto := c.GetHeader("X-Forwarded-Proto")
		if proto == "" {
			proto = "https"
		}
		host := c.GetHeader("X-Forwarded-Host")
		if host == "" {
			host = c.Request.Host
		}
		if host != "" {
			siteURL = fmt.Sprintf("%s://%s", proto, host)
		}
	}
	go func(orderID uint, baseURL string) {
		if err := services.NotifyAdminOrderCreated(config.DB, baseURL, orderID); err != nil {
			log.Printf("order notification: %v", err)
		}
	}(order.ID, siteURL)

	c.JSON(http.StatusCreated, gin.H{
		"success": true,
		"message": "Order created successfully",
		"data":    order,
	})
}

// GetOrders gets all orders (admin only) with improved filtering
func (oc *OrderController) GetOrders(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	status := c.Query("status")
	paymentStatus := c.Query("payment_status")
	customerEmail := c.Query("customer_email")
	orderNumber := c.Query("order_number")
	dateFrom := c.Query("date_from")
	dateTo := c.Query("date_to")

	offset := (page - 1) * pageSize

	query := config.DB.Model(&models.Order{})

	// Apply filters
	if status != "" {
		query = query.Where("status = ?", status)
	}
	if paymentStatus != "" {
		query = query.Where("payment_status = ?", paymentStatus)
	}
	if customerEmail != "" {
		query = query.Where("customer_email LIKE ?", "%"+customerEmail+"%")
	}
	if orderNumber != "" {
		query = query.Where("order_number LIKE ?", "%"+orderNumber+"%")
	}
	if dateFrom != "" {
		query = query.Where("created_at >= ?", dateFrom)
	}
	if dateTo != "" {
		query = query.Where("created_at <= ?", dateTo)
	}

	var total int64
	query.Count(&total)

	var orders []models.Order
	if err := query.Preload("Items.Product.Images").Preload("User").
		Offset(offset).Limit(pageSize).
		Order("created_at DESC").Find(&orders).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "Failed to fetch orders",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Orders retrieved successfully",
		"data": gin.H{
			"data":        orders,
			"page":        page,
			"page_size":   pageSize,
			"total":       total,
			"total_pages": (total + int64(pageSize) - 1) / int64(pageSize),
		},
	})
}

// GetOrder gets a single order
func (oc *OrderController) GetOrder(c *gin.Context) {
	parsedOrderID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "Invalid order ID",
		})
		return
	}

	var order models.Order
	if err := config.DB.Preload("Items.Product.Images").Preload("Refunds").Preload("User").
		First(&order, parsedOrderID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"success": false,
			"message": "Order not found",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Order retrieved successfully",
		"data":    order,
	})
}

// UpdateOrderStatus updates order status (admin only)
func (oc *OrderController) UpdateOrderStatus(c *gin.Context) {
	parsedOrderID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "Invalid order ID",
		})
		return
	}

	var req struct {
		Status         string `json:"status" binding:"required"`
		Notes          string `json:"notes"`
		StatusNote            string   `json:"status_note"`
		NotifyCustomer        *bool    `json:"notify_customer"`
		ActualShippingCostCNY *float64 `json:"actual_shipping_cost_cny"`
		CostNotes             *string  `json:"cost_notes"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "Invalid request data",
			"error":   err.Error(),
		})
		return
	}

	// Validate status
	validStatuses := []string{"pending", "confirmed", "processing", "shipped", "delivered", "cancelled"}
	validStatus := false
	for _, status := range validStatuses {
		if req.Status == status {
			validStatus = true
			break
		}
	}

	if !validStatus {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "Invalid status. Valid statuses: pending, confirmed, processing, shipped, delivered, cancelled",
		})
		return
	}

	var order models.Order
	if err := config.DB.First(&order, parsedOrderID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"success": false,
			"message": "Order not found",
		})
		return
	}

	prevStatus := order.Status
	order.Status = req.Status
	if req.Status == "shipped" && order.ShippedAt == nil {
		now := time.Now()
		order.ShippedAt = &now
	}
	if req.Notes != "" {
		order.Notes = req.Notes
	}
	if req.ActualShippingCostCNY != nil && *req.ActualShippingCostCNY >= 0 {
		order.ActualShippingCostCNY = *req.ActualShippingCostCNY
	}
	if req.CostNotes != nil {
		order.CostNotes = strings.TrimSpace(*req.CostNotes)
	}
	if order.Status == "shipped" && order.ShippedAt == nil {
		now := time.Now()
		order.ShippedAt = &now
	}

	if err := config.DB.Save(&order).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "Failed to update order",
		})
		return
	}

	// Auto-send a verified buyer review invite once when an order transitions to delivered.
	if prevStatus != "delivered" && order.Status == "delivered" && order.ReviewInviteSentAt == nil && orderIsReviewEligible(&order) {
		baseURL := resolveSiteURL(c)
		go func(oid uint, url string) {
			if _, inviteErr := CreateAndSendOrderReviewInvite(config.DB, url, oid); inviteErr != nil {
				log.Printf("auto review invite for order %d: %v", oid, inviteErr)
			}
		}(order.ID, baseURL)
	}

	emailInfo := gin.H{"attempted": false, "sent": false, "stage": order.Status}
	shouldNotify := req.NotifyCustomer == nil || *req.NotifyCustomer
	if shouldNotify && prevStatus != order.Status && order.CustomerEmail != "" && (order.Status == "confirmed" || order.Status == "processing" || order.Status == "shipped" || order.Status == "delivered" || order.Status == "cancelled") {
		emailInfo["attempted"] = true
		if sendErr := services.SendOrderLifecycleEmail(config.DB, resolveSiteURL(c), order.ID, order.Status, req.StatusNote); sendErr != nil {
			emailInfo["error"] = sendErr.Error()
		} else {
			emailInfo["sent"] = true
		}
	}

	// Load updated order with relationships
	config.DB.Preload("Items.Product.Images").Preload("User").First(&order, order.ID)

	c.JSON(http.StatusOK, gin.H{
		"success":            true,
		"message":            "Order updated successfully",
		"data":               order,
		"email_notification": emailInfo,
	})
}

func maskPublicEmail(email string) string {
	email = strings.TrimSpace(email)
	at := strings.Index(email, "@")
	if at <= 0 {
		return ""
	}
	local := email[:at]
	domain := email[at:]
	if len(local) <= 2 {
		return local[:1] + "***" + domain
	}
	return local[:2] + "***" + domain
}

func maskPublicPhone(phone string) string {
	digits := strings.Map(func(r rune) rune {
		if r >= '0' && r <= '9' {
			return r
		}
		return -1
	}, strings.TrimSpace(phone))
	if len(digits) < 4 {
		return ""
	}
	return "•••• " + digits[len(digits)-4:]
}

func summarizePublicAddress(address, country string) string {
	parts := strings.Split(strings.ReplaceAll(strings.TrimSpace(address), "\n", ","), ",")
	cleaned := make([]string, 0, len(parts))
	for _, p := range parts {
		t := strings.TrimSpace(p)
		if t != "" {
			cleaned = append(cleaned, t)
		}
	}
	if len(cleaned) >= 2 {
		return strings.Join(cleaned[len(cleaned)-2:], ", ")
	}
	if c := strings.TrimSpace(country); c != "" {
		return c
	}
	if len(cleaned) == 1 {
		return cleaned[0]
	}
	return ""
}

// GetOrderByNumber gets order by order number or tracking number (public - for order tracking).
// Sensitive customer PII (email, phone, street address) is masked so public lookups cannot leak private data.
func (oc *OrderController) GetOrderByNumber(c *gin.Context) {
	lookup := strings.TrimSpace(c.Param("orderNumber"))

	if lookup == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "Order number or tracking number is required",
		})
		return
	}

	var order models.Order
	if err := config.DB.
		Where("UPPER(order_number) = UPPER(?) OR (tracking_number <> '' AND UPPER(tracking_number) = UPPER(?))", lookup, lookup).
		Preload("Items", func(db *gorm.DB) *gorm.DB {
			return db.Select("id, order_id, product_id, variant_name, quantity, unit_price, total_price")
		}).
		Preload("Items.Product", func(db *gorm.DB) *gorm.DB {
			return db.Select("id, name, slug, sku, image_urls")
		}).
		Preload("Items.Product.Images").
		First(&order).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"success": false,
			"message": "No order found matching that order number or tracking number",
		})
		return
	}

	trackingURL := ""
	if tn := strings.TrimSpace(order.TrackingNumber); tn != "" {
		trackingURL = "https://t.17track.net/en#nums=" + url.QueryEscape(tn)
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Order retrieved successfully",
		"data": gin.H{
			"id":                  order.ID,
			"order_number":        order.OrderNumber,
			"coupon_code":         order.CouponCode,
			"shipping_quote_note": order.ShippingQuoteNote,
			"customer_name":    order.CustomerName,
			"customer_email":   maskPublicEmail(order.CustomerEmail),
			"customer_phone":   maskPublicPhone(order.CustomerPhone),
			"status":           order.Status,
			"payment_status":   order.PaymentStatus,
			"payment_method":   order.PaymentMethod,
			"shipping_country": order.ShippingCountry,
			"shipping_address": summarizePublicAddress(order.ShippingAddress, order.ShippingCountry),
			"shipping_carrier": order.ShippingCarrier,
			"tracking_number":  order.TrackingNumber,
			"tracking_url":     trackingURL,
			"shipped_at":       order.ShippedAt,
			"subtotal_amount":  order.SubtotalAmount,
			"discount_amount":  order.DiscountAmount,
			"shipping_fee":     order.ShippingFee,
			"total_amount":     order.TotalAmount,
			"currency":         order.Currency,
			"items":            order.Items,
			"created_at":       order.CreatedAt,
			"updated_at":       order.UpdatedAt,
		},
	})
}

// generateOrderNumber returns a high-entropy, human-readable order number.
func generateOrderNumber() (string, error) {
	var b [8]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", err
	}
	enc := base32.StdEncoding.WithPadding(base32.NoPadding).EncodeToString(b[:])
	if len(enc) > 10 {
		enc = enc[:10]
	}
	return fmt.Sprintf("ORD-%s-%s", time.Now().UTC().Format("20060102"), enc), nil
}

// DeleteOrder deletes an order (admin only)
func (oc *OrderController) DeleteOrder(c *gin.Context) {
	parsedOrderID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "Invalid order ID",
		})
		return
	}

	var order models.Order
	if err := config.DB.Preload("Items").Preload("Refunds").First(&order, parsedOrderID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"success": false,
			"message": "Order not found",
		})
		return
	}
	if len(order.Refunds) > 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "Orders with refund history cannot be deleted",
		})
		return
	}

	// Check if order can be deleted (only pending or cancelled orders can be deleted)
	if order.Status != "pending" && order.Status != "cancelled" {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "Only pending or cancelled orders can be deleted",
		})
		return
	}

	// If order was paid, restore product stock before deletion
	if order.PaymentStatus == "paid" {
		for _, item := range order.Items {
			config.DB.Model(&models.Product{}).Where("id = ?", item.ProductID).
				UpdateColumn("stock_quantity", config.DB.Raw("stock_quantity + ?", item.Quantity))
		}
	}

	// Delete order items first
	if err := config.DB.Where("order_id = ?", order.ID).Delete(&models.OrderItem{}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "Failed to delete order items",
		})
		return
	}

	// Delete payment transactions
	config.DB.Where("order_id = ?", order.ID).Delete(&models.PaymentTransaction{})

	// Delete the order
	if err := config.DB.Delete(&order).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "Failed to delete order",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Order deleted successfully",
	})
}

// UpdateOrder updates an order (admin only)
func (oc *OrderController) UpdateOrder(c *gin.Context) {
	parsedOrderID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "Invalid order ID",
		})
		return
	}

	var req struct {
		CustomerEmail         string   `json:"customer_email"`
		CustomerName          string   `json:"customer_name"`
		CustomerPhone         string   `json:"customer_phone"`
		ShippingAddress       string   `json:"shipping_address"`
		BillingAddress        string   `json:"billing_address"`
		TrackingNumber        string   `json:"tracking_number"`
		ShippingCarrier       string   `json:"shipping_carrier"`
		NotifyShipped         bool     `json:"notify_shipped"`
		NotifyCustomer        *bool    `json:"notify_customer"`
		StatusNote            string   `json:"status_note"`
		ActualShippingCostCNY *float64 `json:"actual_shipping_cost_cny"`
		CostNotes             *string  `json:"cost_notes"`
		Status                string   `json:"status"`
		PaymentStatus         string   `json:"payment_status"`
		Notes                 string   `json:"notes"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "Invalid request data",
			"error":   err.Error(),
		})
		return
	}

	var order models.Order
	if err := config.DB.First(&order, parsedOrderID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"success": false,
			"message": "Order not found",
		})
		return
	}

	prevTracking := order.TrackingNumber
	prevCarrier := order.ShippingCarrier
	prevEmailSent := order.ShippedEmailSentAt
	prevStatus := order.Status
	prevPaymentStatus := order.PaymentStatus

	// Update order fields if provided
	if req.CustomerEmail != "" {
		order.CustomerEmail = req.CustomerEmail
	}
	if req.CustomerName != "" {
		order.CustomerName = req.CustomerName
	}
	if req.CustomerPhone != "" {
		order.CustomerPhone = req.CustomerPhone
	}
	if req.ShippingAddress != "" {
		order.ShippingAddress = req.ShippingAddress
	}
	if req.BillingAddress != "" {
		order.BillingAddress = req.BillingAddress
	}
	if req.TrackingNumber != "" || c.Query("allow_clear") == "1" {
		// allow_clear=1 supports clearing the field from admin UI
		order.TrackingNumber = req.TrackingNumber
		if req.TrackingNumber != "" {
			now := time.Now()
			order.ShippedAt = &now
		} else {
			order.ShippedAt = nil
		}
	}
	if req.ShippingCarrier != "" || c.Query("allow_clear") == "1" {
		order.ShippingCarrier = req.ShippingCarrier
	}
	if req.Status != "" {
		// Validate status
		validStatuses := []string{"pending", "confirmed", "processing", "shipped", "delivered", "cancelled"}
		validStatus := false
		for _, status := range validStatuses {
			if req.Status == status {
				validStatus = true
				break
			}
		}
		if !validStatus {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"message": "Invalid status. Valid statuses: pending, confirmed, processing, shipped, delivered, cancelled",
			})
			return
		}
		order.Status = req.Status
	}
	if req.PaymentStatus != "" {
		// Refund states are written only by the PayPal refund endpoint so an
		// admin edit cannot mark an order refunded without a provider result.
		if (req.PaymentStatus == "refunded" || req.PaymentStatus == "partially_refunded" || req.PaymentStatus == "refund_pending") && req.PaymentStatus != order.PaymentStatus {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"message": "Use the refund action to change payment to a refund status",
			})
			return
		}
		validPaymentStatuses := []string{"pending", "paid", "failed", "refund_pending", "partially_refunded", "refunded"}
		validPaymentStatus := false
		for _, status := range validPaymentStatuses {
			if req.PaymentStatus == status {
				validPaymentStatus = true
				break
			}
		}
		if !validPaymentStatus {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"message": "Invalid payment status. Valid statuses: pending, paid, failed, refunded",
			})
			return
		}
		order.PaymentStatus = req.PaymentStatus
	}
	if req.Notes != "" {
		order.Notes = req.Notes
	}
	if req.ActualShippingCostCNY != nil && *req.ActualShippingCostCNY >= 0 {
		order.ActualShippingCostCNY = *req.ActualShippingCostCNY
	}
	if req.CostNotes != nil {
		order.CostNotes = strings.TrimSpace(*req.CostNotes)
	}
	if order.Status == "shipped" && order.ShippedAt == nil {
		now := time.Now()
		order.ShippedAt = &now
	}

	if err := config.DB.Save(&order).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "Failed to update order",
		})
		return
	}

	emailInfo := gin.H{"attempted": false, "sent": false, "stage": order.Status}
	statusChanged := prevStatus != order.Status
	trackingChanged := order.TrackingNumber != "" && (prevTracking != order.TrackingNumber || prevCarrier != order.ShippingCarrier || prevEmailSent == nil)
	wantNotify := req.NotifyShipped || (req.NotifyCustomer != nil && *req.NotifyCustomer) || (req.NotifyCustomer == nil && (statusChanged || trackingChanged))
	if wantNotify && order.CustomerEmail != "" && (statusChanged || trackingChanged || req.NotifyShipped) {
		stageToSend := order.Status
		if (req.NotifyShipped || trackingChanged) && order.TrackingNumber != "" && stageToSend != "delivered" && stageToSend != "cancelled" {
			stageToSend = "shipped"
		}
		if stageToSend == "confirmed" || stageToSend == "processing" || stageToSend == "shipped" || stageToSend == "delivered" || stageToSend == "cancelled" {
			emailInfo["attempted"] = true
			emailInfo["stage"] = stageToSend
			if sendErr := services.SendOrderLifecycleEmail(config.DB, resolveSiteURL(c), order.ID, stageToSend, req.StatusNote); sendErr != nil {
				emailInfo["error"] = sendErr.Error()
				c.Header("X-Email-Warn", sendErr.Error())
			} else {
				emailInfo["sent"] = true
			}
		}
	}

	// Send customer order confirmation + PDF manual links once when payment transitions to paid.
	if prevPaymentStatus != "paid" && order.PaymentStatus == "paid" && order.CustomerPaidEmailSentAt == nil {
		baseURL := resolveSiteURL(c)
		go func(oid uint, url string) {
			if err := services.SendCustomerOrderPaidEmail(config.DB, url, oid); err != nil {
				log.Printf("customer paid email for order %d: %v", oid, err)
			}
		}(order.ID, baseURL)
	}

	// Auto-send a verified buyer review invite once when an order transitions to delivered.
	if prevStatus != "delivered" && order.Status == "delivered" && order.ReviewInviteSentAt == nil && orderIsReviewEligible(&order) {
		baseURL := resolveSiteURL(c)
		go func(oid uint, url string) {
			if _, inviteErr := CreateAndSendOrderReviewInvite(config.DB, url, oid); inviteErr != nil {
				log.Printf("auto review invite for order %d: %v", oid, inviteErr)
			}
		}(order.ID, baseURL)
	}

	// Load updated order with relationships
	config.DB.Preload("Items.Product.Images").Preload("User").First(&order, order.ID)

	c.JSON(http.StatusOK, gin.H{
		"success":            true,
		"message":            "Order updated successfully",
		"data":               order,
		"email_notification": emailInfo,
	})
}

// GetOrderPipelineCounts returns live order fulfillment queue counts for the admin workbench.
func (oc *OrderController) GetOrderPipelineCounts(c *gin.Context) {
	db := config.GetDB()
	type countsResp struct {
		All             int64 `json:"all"`
		Unpaid          int64 `json:"unpaid"`
		ToPack          int64 `json:"to_pack"`
		Processing      int64 `json:"processing"`
		Shipped         int64 `json:"shipped"`
		Delivered       int64 `json:"delivered"`
		Cancelled       int64 `json:"cancelled"`
		MissingShipCost int64 `json:"missing_shipping_cost"`
	}
	var out countsResp
	db.Model(&models.Order{}).Count(&out.All)
	db.Model(&models.Order{}).Where("payment_status = ? AND status <> ?", "pending", "cancelled").Count(&out.Unpaid)
	db.Model(&models.Order{}).Where("payment_status = ? AND status IN ?", "paid", []string{"pending", "confirmed"}).Count(&out.ToPack)
	db.Model(&models.Order{}).Where("status = ?", "processing").Count(&out.Processing)
	db.Model(&models.Order{}).Where("status = ?", "shipped").Count(&out.Shipped)
	db.Model(&models.Order{}).Where("status = ?", "delivered").Count(&out.Delivered)
	db.Model(&models.Order{}).Where("status = ?", "cancelled").Count(&out.Cancelled)
	db.Model(&models.Order{}).Where("payment_status = ? AND status <> ? AND actual_shipping_cost_cny <= 0", "paid", "cancelled").Count(&out.MissingShipCost)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: out})
}

// resolveOrderVariant returns the configuration being bought. A product with
// active variants always resolves to one (the default when the client sent
// none, e.g. carts saved before configurations existed). Products without
// variants return nil and keep using product.Price.
func resolveOrderVariant(db *gorm.DB, productID uint, requested *uint) (*models.ProductVariant, error) {
	if requested != nil && *requested > 0 {
		var v models.ProductVariant
		if err := db.Where("id = ? AND product_id = ? AND is_active = ?", *requested, productID, true).First(&v).Error; err != nil {
			return nil, err
		}
		if v.Price <= 0 {
			return nil, errors.New("variant has no price")
		}
		return &v, nil
	}
	var v models.ProductVariant
	err := db.Where("product_id = ? AND is_active = ? AND price > 0", productID, true).
		Order("is_default DESC, sort_order ASC, id ASC").First(&v).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &v, nil
}


// POST /api/v1/admin/orders/:id/adjust-shipping
// Allows admin to set/update a custom shipping fee (e.g. DHL Express quote) on an unpaid order,
// recalculates total_amount, invalidates any stale PayPal order session, and pushes the updated
// total to the customer's web payment page (/orders/pay/:orderNumber) and email inbox.
func (oc *OrderController) AdjustOrderShipping(c *gin.Context) {
	orderID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid order ID"})
		return
	}
	var req struct {
		ShippingFee       float64 `json:"shipping_fee"`
		ShippingCarrier   string  `json:"shipping_carrier"`
		ShippingQuoteNote string  `json:"shipping_quote_note"`
		NotifyCustomer    *bool   `json:"notify_customer"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid payload", "error": err.Error()})
		return
	}
	if req.ShippingFee < 0 || req.ShippingFee > 50000 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Shipping fee must be between 0 and 50000 USD"})
		return
	}

	var order models.Order
	if err := config.DB.Preload("Items.Product.Images").First(&order, orderID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"success": false, "message": "Order not found"})
		return
	}
	if strings.EqualFold(order.PaymentStatus, "paid") {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "已支付订单不可修改应付运费，如需补收运费请另行发收款单或联系客户"})
		return
	}
	if strings.EqualFold(order.Status, "cancelled") {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "已取消订单不可修改运费"})
		return
	}

	prevFee := order.ShippingFee
	order.ShippingFee = req.ShippingFee
	if carrier := strings.TrimSpace(req.ShippingCarrier); carrier != "" {
		order.ShippingCarrier = carrier
	} else if req.ShippingFee == 0 {
		order.ShippingCarrier = "Free Standard Tracked"
	}
	order.ShippingQuoteNote = strings.TrimSpace(req.ShippingQuoteNote)

	netSubtotal := order.SubtotalAmount - order.DiscountAmount
	if netSubtotal < 0 {
		netSubtotal = 0
	}
	order.TotalAmount = netSubtotal + order.ShippingFee
	// Clear any previous PayPal order session so the customer's next PayPal click charges the exact new total
	order.PaymentID = ""

	if err := config.DB.Save(&order).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": "Failed to update order shipping fee"})
		return
	}

	notify := true
	if req.NotifyCustomer != nil {
		notify = *req.NotifyCustomer
	}
	baseURL := oauthSiteBaseURL()
	payURL := baseURL + "/orders/pay/" + order.OrderNumber
	emailMeta := gin.H{"attempted": false, "sent": false, "error": ""}
	if notify && strings.TrimSpace(order.CustomerEmail) != "" {
		emailMeta["attempted"] = true
		if err := services.SendOrderShippingAdjustedEmail(config.DB, baseURL, order.ID, prevFee, order.ShippingQuoteNote); err != nil {
			emailMeta["error"] = err.Error()
		} else {
			emailMeta["sent"] = true
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Shipping fee updated and pushed to web & email",
		"data": gin.H{
			"order":              order,
			"pay_url":            payURL,
			"email_notification": emailMeta,
		},
	})
}
