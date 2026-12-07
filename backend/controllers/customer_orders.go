package controllers

import (
	"kavten-backend/config"
	"kavten-backend/models"
	"kavten-backend/utils"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type customerAccountStats struct {
	TotalOrders           int     `json:"total_orders"`
	ActiveOrders          int     `json:"active_orders"`
	DeliveredOrders       int     `json:"delivered_orders"`
	TotalSpent            float64 `json:"total_spent"`
	PurchasedManualsCount int     `json:"purchased_manuals_count"`
	TotalTickets          int64   `json:"total_tickets"`
	OpenTickets           int64   `json:"open_tickets"`
	ForumPostsCount       int64   `json:"forum_posts_count"`
	ReviewsCount          int64   `json:"reviews_count"`
}

type customerAccountOverviewResponse struct {
	Stats            customerAccountStats          `json:"stats"`
	RecentOrders     []models.Order                `json:"recent_orders"`
	PurchasedManuals []models.ProductManualSummary `json:"purchased_manuals"`
}


// customerOrderWhere restricts order queries to customer_id only for unverified accounts,
// and also matches prior guest orders by exact email ONLY when customer.IsVerified is true.
func customerOrderWhere(db *gorm.DB, customer models.Customer) *gorm.DB {
	if customer.IsVerified && strings.TrimSpace(customer.Email) != "" {
		return db.Where("customer_id = ? OR LOWER(customer_email) = LOWER(?)", customer.ID, customer.Email)
	}
	return db.Where("customer_id = ?", customer.ID)
}

func loadManualsForProductIDs(db *gorm.DB, productIDs []uint) []models.ProductManualSummary {
	if db == nil || len(productIDs) == 0 {
		return nil
	}
	if !db.Migrator().HasTable(&models.ProductManual{}) || !db.Migrator().HasTable(&models.ProductManualLink{}) {
		return nil
	}

	uniqueIDs := make([]uint, 0, len(productIDs))
	seen := make(map[uint]bool, len(productIDs))
	for _, id := range productIDs {
		if id > 0 && !seen[id] {
			seen[id] = true
			uniqueIDs = append(uniqueIDs, id)
		}
	}
	if len(uniqueIDs) == 0 {
		return nil
	}

	var rows []models.ProductManual
	if err := db.Table("product_manuals pm").
		Select("DISTINCT pm.*").
		Joins("INNER JOIN product_manual_links pml ON pml.manual_id = pm.id").
		Where("pml.product_id IN ? AND pm.is_active = ?", uniqueIDs, true).
		Order("pm.sort_order ASC, CASE WHEN pm.language = 'EN' THEN 0 ELSE 1 END ASC, pm.id ASC").
		Find(&rows).Error; err != nil || len(rows) == 0 {
		return nil
	}

	out := make([]models.ProductManualSummary, 0, len(rows))
	for _, m := range rows {
		out = append(out, m.ToSummary())
	}
	return out
}

// GetAccountOverview returns aggregated stats, recent orders, and purchased PDF manuals
// for the authenticated customer's My Account dashboard.
// GET /api/v1/customer/overview
func (oc *OrderController) GetAccountOverview(c *gin.Context) {
	customerID, exists := c.Get("customer_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, models.APIResponse{
			Success: false,
			Message: "Unauthorized",
		})
		return
	}

	db := config.GetDB()
	var customer models.Customer
	if err := db.First(&customer, customerID).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to retrieve customer data",
		})
		return
	}

	var orders []models.Order
	if err := customerOrderWhere(db, customer).
		Preload("Items").
		Preload("Items.Product").
		Preload("Items.Product.Images").
		Preload("Coupon").
		Order("created_at DESC").
		Find(&orders).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to retrieve orders",
			Error:   utils.PublicError(err, "internal_error"),
		})
		return
	}

	stats := customerAccountStats{
		TotalOrders: len(orders),
	}
	manualProductIDs := make([]uint, 0)
	for _, ord := range orders {
		st := strings.ToLower(strings.TrimSpace(ord.Status))
		ps := strings.ToLower(strings.TrimSpace(ord.PaymentStatus))
		switch st {
		case "pending", "confirmed", "processing", "shipped":
			stats.ActiveOrders++
		case "delivered":
			stats.DeliveredOrders++
		}
		if ps == "paid" || ps == "partially_refunded" {
			spent := ord.TotalAmount - ord.RefundedAmount
			if spent > 0 {
				stats.TotalSpent += spent
			}
		}
		if st != "cancelled" {
			for _, item := range ord.Items {
				if item.ProductID > 0 {
					manualProductIDs = append(manualProductIDs, item.ProductID)
				}
			}
		}
	}

	purchasedManuals := loadManualsForProductIDs(db, manualProductIDs)
	if purchasedManuals == nil {
		purchasedManuals = []models.ProductManualSummary{}
	}
	stats.PurchasedManualsCount = len(purchasedManuals)

	db.Model(&models.Ticket{}).Where("customer_id = ?", customerID).Count(&stats.TotalTickets)
	db.Model(&models.Ticket{}).
		Where("customer_id = ? AND status IN ?", customerID, []string{"open", "in_progress", "waiting_customer"}).
		Count(&stats.OpenTickets)

	if db.Migrator().HasTable(&models.ForumPost{}) {
		db.Model(&models.ForumPost{}).Where("customer_id = ?", customerID).Count(&stats.ForumPostsCount)
	}
	if db.Migrator().HasTable(&models.ProductReview{}) {
		db.Model(&models.ProductReview{}).Where("customer_id = ?", customerID).Count(&stats.ReviewsCount)
	}

	recent := orders
	if len(recent) > 5 {
		recent = recent[:5]
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data: customerAccountOverviewResponse{
			Stats:            stats,
			RecentOrders:     recent,
			PurchasedManuals: purchasedManuals,
		},
	})
}

// GetMyOrders returns all orders for the current customer
func (oc *OrderController) GetMyOrders(c *gin.Context) {
	customerID, exists := c.Get("customer_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, models.APIResponse{
			Success: false,
			Message: "Unauthorized",
		})
		return
	}

	db := config.GetDB()

	// Get customer email for matching orders placed before registration
	var customer models.Customer
	if err := db.First(&customer, customerID).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to retrieve customer data",
		})
		return
	}

	var orders []models.Order

	// Match orders by customer_id OR customer_email (for orders placed before registration)
	query := customerOrderWhere(db, customer).
		Preload("Items").
		Preload("Items.Product").
		Preload("Items.Product.Images").
		Preload("Coupon").
		Order("created_at DESC")

	// Optional status filter
	if status := strings.TrimSpace(c.Query("status")); status != "" && status != "all" {
		query = query.Where("status = ?", status)
	}

	if err := query.Find(&orders).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to retrieve orders",
			Error:   utils.PublicError(err, "internal_error"),
		})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data:    orders,
	})
}

// GetMyOrderDetails returns detailed information for a specific customer order
func (oc *OrderController) GetMyOrderDetails(c *gin.Context) {
	customerID, exists := c.Get("customer_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, models.APIResponse{
			Success: false,
			Message: "Unauthorized",
		})
		return
	}

	orderID, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid order ID",
		})
		return
	}

	db := config.GetDB()

	// Get customer email for matching orders placed before registration
	var customer models.Customer
	if err := db.First(&customer, customerID).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to retrieve customer data",
		})
		return
	}

	var order models.Order

	// Find order and verify ownership (by customer_id OR customer_email)
	if err := customerOrderWhere(db.Where("id = ?", orderID), customer).
		Preload("Items").
		Preload("Items.Product").
		Preload("Items.Product.Images").
		Preload("Coupon").
		Preload("Customer").
		First(&order).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{
			Success: false,
			Message: "Order not found",
		})
		return
	}

	// Attach any official PDF manuals matched to products in this order.
	productIDs := make([]uint, 0, len(order.Items))
	for _, item := range order.Items {
		if item.ProductID > 0 {
			productIDs = append(productIDs, item.ProductID)
		}
	}
	order.Manuals = loadManualsForProductIDs(db, productIDs)

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data:    order,
	})
}

// CancelMyOrder lets a customer safely cancel their own unpaid pending order.
// Paid, confirmed, processing, shipped, or delivered orders cannot be cancelled here.
// POST /api/v1/customer/orders/:id/cancel
func (oc *OrderController) CancelMyOrder(c *gin.Context) {
	customerID, exists := c.Get("customer_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, models.APIResponse{
			Success: false,
			Message: "Unauthorized",
		})
		return
	}

	orderID, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid order ID",
		})
		return
	}

	db := config.GetDB()
	var customer models.Customer
	if err := db.First(&customer, customerID).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to retrieve customer data",
		})
		return
	}

	var updated models.Order
	err = db.Transaction(func(tx *gorm.DB) error {
		var order models.Order
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("id = ?", orderID).Scopes(func(q *gorm.DB) *gorm.DB { return customerOrderWhere(q, customer) }).
			First(&order).Error; err != nil {
			return err
		}
		if !strings.EqualFold(order.Status, "pending") || !strings.EqualFold(order.PaymentStatus, "pending") {
			return gorm.ErrInvalidTransaction
		}
		if err := tx.Model(&models.Order{}).Where("id = ?", order.ID).Updates(map[string]interface{}{
			"status":     "cancelled",
			"payment_id": "",
		}).Error; err != nil {
			return err
		}
		if err := releaseOrderCouponTx(tx, order.ID); err != nil {
			return err
		}
		order.Status = "cancelled"
		updated = order
		return nil
	})
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, models.APIResponse{
				Success: false,
				Message: "Order not found",
			})
			return
		}
		if err == gorm.ErrInvalidTransaction {
			c.JSON(http.StatusBadRequest, models.APIResponse{
				Success: false,
				Message: "Only unpaid pending orders can be cancelled here. Please contact support for paid orders.",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to cancel order",
			Error:   utils.PublicError(err, "internal_error"),
		})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "Order cancelled",
		Data:    updated,
	})
}
