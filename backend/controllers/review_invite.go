package controllers

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"net/http"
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

const reviewInviteTTL = 60 * 24 * time.Hour

func orderIsReviewEligible(order *models.Order) bool {
	if order == nil {
		return false
	}
	if order.Status == "cancelled" || order.PaymentStatus == "refunded" {
		return false
	}
	switch order.PaymentStatus {
	case "paid", "partially_refunded", "refund_pending":
		return true
	}
	switch order.Status {
	case "shipped", "delivered":
		return true
	}
	return false
}

func resolveSiteURL(c *gin.Context) string {
	siteURL := strings.TrimSpace(os.Getenv("SITE_URL"))
	if siteURL != "" {
		return strings.TrimRight(siteURL, "/")
	}
	if c != nil {
		proto := strings.TrimSpace(c.GetHeader("X-Forwarded-Proto"))
		if proto == "" {
			proto = "https"
		}
		host := strings.TrimSpace(c.GetHeader("X-Forwarded-Host"))
		if host == "" {
			host = strings.TrimSpace(c.Request.Host)
		}
		if host != "" {
			return strings.TrimRight(fmt.Sprintf("%s://%s", proto, host), "/")
		}
	}
	return "https://kavten.com"
}

func hashReviewInviteToken(raw string) string {
	sum := sha256.Sum256([]byte(strings.TrimSpace(raw)))
	return hex.EncodeToString(sum[:])
}

func generateReviewInviteToken() (string, error) {
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return hex.EncodeToString(buf), nil
}

func maskEmailAddress(email string) string {
	email = strings.TrimSpace(email)
	at := strings.Index(email, "@")
	if at <= 0 {
		return email
	}
	local := email[:at]
	domain := email[at:]
	if len(local) <= 2 {
		return local[:1] + "***" + domain
	}
	return local[:2] + "***" + domain
}

func resolveOrderCustomerID(db *gorm.DB, order *models.Order) (*uint, bool) {
	if order == nil {
		return nil, false
	}
	if order.CustomerID != nil && *order.CustomerID > 0 {
		id := *order.CustomerID
		return &id, true
	}
	email := strings.ToLower(strings.TrimSpace(order.CustomerEmail))
	if email == "" {
		return nil, false
	}
	var customer models.Customer
	if err := db.Select("id", "is_active").Where("LOWER(email) = ? AND is_active = ?", email, true).First(&customer).Error; err == nil && customer.ID > 0 {
		id := customer.ID
		return &id, true
	}
	return nil, false
}

func findEligibleGuestOrder(db *gorm.DB, orderNumber, email string, productID uint) (*models.Order, error) {
	orderNumber = strings.TrimSpace(orderNumber)
	email = strings.ToLower(strings.TrimSpace(email))
	if orderNumber == "" || email == "" || productID == 0 {
		return nil, gorm.ErrRecordNotFound
	}
	var order models.Order
	err := db.
		Where("UPPER(order_number) = UPPER(?) AND LOWER(customer_email) = ?", orderNumber, email).
		Where("status <> ?", "cancelled").
		Where("payment_status <> ?", "refunded").
		Where("(payment_status IN ? OR status IN ?)",
			[]string{"paid", "partially_refunded", "refund_pending"},
			[]string{"shipped", "delivered"}).
		Where("EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = orders.id AND oi.product_id = ?)", productID).
		First(&order).Error
	if err != nil {
		return nil, err
	}
	return &order, nil
}

func findExistingReviewForOrderProduct(db *gorm.DB, order *models.Order, customerID *uint, productID uint) (*models.ProductReview, error) {
	q := db.Where("product_id = ?", productID)
	email := strings.ToLower(strings.TrimSpace(order.CustomerEmail))
	switch {
	case customerID != nil && email != "":
		q = q.Where("(customer_id = ? OR order_id = ? OR LOWER(customer_email) = ?)", *customerID, order.ID, email)
	case customerID != nil:
		q = q.Where("(customer_id = ? OR order_id = ?)", *customerID, order.ID)
	case email != "":
		q = q.Where("(order_id = ? OR LOWER(customer_email) = ?)", order.ID, email)
	default:
		q = q.Where("order_id = ?", order.ID)
	}
	var existing models.ProductReview
	if err := q.Order("id DESC").First(&existing).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &existing, nil
}

// ReviewInviteDispatchResult describes the outcome of generating and optionally emailing a review invite link.
type ReviewInviteDispatchResult struct {
	OrderID       uint      `json:"order_id"`
	OrderNumber   string    `json:"order_number"`
	CustomerName  string    `json:"customer_name"`
	CustomerEmail string    `json:"customer_email"`
	InviteURL     string    `json:"invite_url"`
	ExpiresAt     time.Time `json:"expires_at"`
	EmailSent     bool      `json:"email_sent"`
	EmailError    string    `json:"email_error,omitempty"`
}

// CreateAndSendOrderReviewInvite creates a signed 60-day review invite token for an eligible order,
// persists its SHA-256 hash, emails the buyer if email delivery is enabled, and always returns the invite URL.
func CreateAndSendOrderReviewInvite(db *gorm.DB, siteURL string, orderID uint) (*ReviewInviteDispatchResult, error) {
	var order models.Order
	if err := db.Preload("Items.Product").First(&order, orderID).Error; err != nil {
		return nil, err
	}
	if !orderIsReviewEligible(&order) {
		return nil, errors.New("order must be paid or shipped (and not cancelled/refunded) before sending a review invite")
	}
	if len(order.Items) == 0 {
		return nil, errors.New("order has no items to review")
	}

	rawToken, err := generateReviewInviteToken()
	if err != nil {
		return nil, err
	}
	now := time.Now()
	expiresAt := now.Add(reviewInviteTTL)
	invite := models.ReviewInvite{
		TokenHash:     hashReviewInviteToken(rawToken),
		OrderID:       order.ID,
		CustomerEmail: strings.TrimSpace(order.CustomerEmail),
		CustomerName:  strings.TrimSpace(order.CustomerName),
		ExpiresAt:     expiresAt,
		SentAt:        now,
	}
	if err := db.Create(&invite).Error; err != nil {
		return nil, err
	}

	baseURL := strings.TrimRight(strings.TrimSpace(siteURL), "/")
	if baseURL == "" {
		baseURL = "https://kavten.com"
	}
	inviteURL := fmt.Sprintf("%s/review-invite?token=%s", baseURL, rawToken)

	res := &ReviewInviteDispatchResult{
		OrderID:       order.ID,
		OrderNumber:   order.OrderNumber,
		CustomerName:  order.CustomerName,
		CustomerEmail: order.CustomerEmail,
		InviteURL:     inviteURL,
		ExpiresAt:     expiresAt,
	}

	if strings.TrimSpace(order.CustomerEmail) != "" {
		setting, sErr := services.GetOrCreateEmailSetting(db)
		if sErr == nil && setting.Enabled {
			subj, txt, html := services.BuildReviewInviteEmail(baseURL, order, inviteURL)
			sendErr := services.SendEmail(db, services.EmailSendOptions{
				To:      strings.TrimSpace(order.CustomerEmail),
				Subject: subj,
				Text:    txt,
				HTML:    html,
				Headers: map[string]string{"X-Entity-Ref-ID": fmt.Sprintf("review-invite:%s:%d", order.OrderNumber, invite.ID)},
			})
			if sendErr == nil {
				res.EmailSent = true
				sentNow := time.Now()
				_ = db.Model(&models.Order{}).Where("id = ?", order.ID).Update("review_invite_sent_at", &sentNow).Error
			} else {
				res.EmailError = sendErr.Error()
			}
		} else if sErr != nil {
			res.EmailError = sErr.Error()
		} else {
			res.EmailError = "email delivery is currently disabled; share the verified link directly"
		}
	} else {
		res.EmailError = "order has no customer email; share the verified link directly"
	}

	return res, nil
}

// Public: POST /api/v1/public/reviews/guest/request-code
// Verifies that an order number + email matches an eligible order containing the product,
// then emails a 6-digit verification code so a guest buyer can post a Verified Buyer review.
func (rc *ReviewController) GuestRequestCode(c *gin.Context) {
	var req struct {
		ProductID   uint   `json:"product_id" binding:"required"`
		OrderNumber string `json:"order_number" binding:"required"`
		Email       string `json:"email" binding:"required,email"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Please enter your order number and checkout email.", Error: "invalid_request"})
		return
	}

	db := config.GetDB()
	order, err := findEligibleGuestOrder(db, req.OrderNumber, req.Email, req.ProductID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, models.APIResponse{
				Success: false,
				Message: "We couldn't find a paid or shipped order matching that order number, email, and product.",
				Error:   "order_not_found",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to verify order", Error: utils.PublicError(err, "internal_error")})
		return
	}

	customerID, _ := resolveOrderCustomerID(db, order)
	existing, err := findExistingReviewForOrderProduct(db, order, customerID, req.ProductID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to check existing review", Error: utils.PublicError(err, "internal_error")})
		return
	}
	if existing != nil && existing.Status != models.ReviewStatusRejected {
		c.JSON(http.StatusConflict, models.APIResponse{
			Success: false,
			Message: "A review for this product has already been submitted for this order.",
			Error:   "already_reviewed",
		})
		return
	}

	if err := services.CreateAndSendVerificationCode(db, order.CustomerEmail, services.PurposeGuestReview); err != nil {
		status := http.StatusBadRequest
		if strings.Contains(err.Error(), "email is disabled") {
			status = http.StatusServiceUnavailable
		}
		c.JSON(status, models.APIResponse{
			Success: false,
			Message: err.Error(),
			Error:   "code_send_failed",
		})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "Verification code sent to your order email.",
		Data: gin.H{
			"order_number":  order.OrderNumber,
			"customer_name": order.CustomerName,
			"masked_email":  maskEmailAddress(order.CustomerEmail),
		},
	})
}

// Public: POST /api/v1/public/reviews/guest/submit
// Confirms the 6-digit email code and saves a Verified Buyer review without requiring a storefront account.
func (rc *ReviewController) GuestSubmitReview(c *gin.Context) {
	var req struct {
		ProductID      uint   `json:"product_id" binding:"required"`
		OrderNumber    string `json:"order_number" binding:"required"`
		Email          string `json:"email" binding:"required,email"`
		Code           string `json:"code" binding:"required"`
		Rating         int    `json:"rating" binding:"required"`
		CustomerName   string `json:"customer_name"`
		ReviewTitle    string   `json:"review_title"`
		ReviewContent  string   `json:"review_content"`
		Images         []string `json:"images"`
		TurnstileToken string   `json:"turnstile_token"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid review request", Error: "invalid_request"})
		return
	}

	db := config.GetDB()
	if err := services.VerifyTurnstileIfEnabled(c.Request.Context(), db, req.TurnstileToken, c.ClientIP()); err != nil {
		if errors.Is(err, services.ErrTurnstileMissingToken) || errors.Is(err, services.ErrTurnstileRejected) {
			c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Human verification failed, please try again", Error: "captcha_failed"})
			return
		}
		c.JSON(http.StatusServiceUnavailable, models.APIResponse{Success: false, Message: "Human verification is temporarily unavailable", Error: utils.PublicError(err, "captcha_unavailable")})
		return
	}

	order, err := findEligibleGuestOrder(db, req.OrderNumber, req.Email, req.ProductID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusForbidden, models.APIResponse{
				Success: false,
				Message: "Only verified buyers who purchased this product can write a review.",
				Error:   "purchase_required",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to verify purchase", Error: utils.PublicError(err, "internal_error")})
		return
	}

	name := strings.TrimSpace(req.CustomerName)
	if name == "" {
		name = strings.TrimSpace(order.CustomerName)
	}
	title := strings.TrimSpace(req.ReviewTitle)
	content := strings.TrimSpace(req.ReviewContent)
	if msg := validateReviewFields(name, title, content, req.Rating); msg != "" {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: msg, Error: "invalid_review"})
		return
	}
	validImgs, imgErr := reviewValidImages(req.Images)
	if imgErr != "" {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: imgErr, Error: "invalid_images"})
		return
	}

	customerID, hasAccount := resolveOrderCustomerID(db, order)
	existing, err := findExistingReviewForOrderProduct(db, order, customerID, req.ProductID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to check existing review", Error: utils.PublicError(err, "internal_error")})
		return
	}
	if existing != nil && existing.Status != models.ReviewStatusRejected {
		c.JSON(http.StatusConflict, models.APIResponse{
			Success: false,
			Message: "A review for this product has already been submitted for this order.",
			Error:   "already_reviewed",
		})
		return
	}

	if err := services.VerifyEmailCode(db, order.CustomerEmail, services.PurposeGuestReview, req.Code); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: err.Error(),
			Error:   "invalid_code",
		})
		return
	}

	var review models.ProductReview
	if existing != nil {
		review = *existing
	}
	oid := order.ID
	review.ProductID = req.ProductID
	review.CustomerID = customerID
	review.OrderID = &oid
	review.CustomerName = name
	review.CustomerEmail = strings.TrimSpace(order.CustomerEmail)
	review.Rating = req.Rating
	review.ReviewTitle = title
	review.ReviewContent = content
	review.Images = reviewImagesJSON(validImgs)
	review.IsVerified = true
	review.IPAddress = c.ClientIP()
	applyReviewStatus(&review, models.ReviewStatusPending)

	if err := db.Save(&review).Error; err != nil {
		if strings.Contains(err.Error(), "Duplicate entry") {
			c.JSON(http.StatusConflict, models.APIResponse{Success: false, Message: "You have already reviewed this product", Error: "already_reviewed"})
			return
		}
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to save review", Error: utils.PublicError(err, "internal_error")})
		return
	}

	c.JSON(http.StatusCreated, models.APIResponse{
		Success: true,
		Message: "Verified review submitted and awaiting moderation",
		Data: gin.H{
			"review":       review,
			"has_account":  hasAccount,
			"order_number": order.OrderNumber,
		},
	})
}

type reviewInviteItemView struct {
	ProductID       uint   `json:"product_id"`
	Name            string `json:"name"`
	SKU             string `json:"sku"`
	Slug            string `json:"slug"`
	ImageURL        string `json:"image_url,omitempty"`
	VariantName     string `json:"variant_name,omitempty"`
	AlreadyReviewed bool   `json:"already_reviewed"`
	ReviewStatus    string `json:"review_status,omitempty"`
	ExistingRating  int    `json:"existing_rating,omitempty"`
}

// Public: GET /api/v1/public/reviews/invite/:token
// Loads the order items tied to a signed review invite link so a buyer can rate each item with zero login friction.
func (rc *ReviewController) GetReviewInvite(c *gin.Context) {
	rawToken := strings.TrimSpace(c.Param("token"))
	if len(rawToken) < 16 {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Review link is invalid.", Error: "invite_not_found"})
		return
	}

	db := config.GetDB()
	var invite models.ReviewInvite
	if err := db.Where("token_hash = ?", hashReviewInviteToken(rawToken)).First(&invite).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Review link is invalid or no longer available.", Error: "invite_not_found"})
			return
		}
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to load review link", Error: utils.PublicError(err, "internal_error")})
		return
	}
	if time.Now().After(invite.ExpiresAt) {
		c.JSON(http.StatusGone, models.APIResponse{
			Success: false,
			Message: "This review invite link has expired. You can still verify with your Order # directly on the product page.",
			Error:   "invite_expired",
		})
		return
	}

	var order models.Order
	if err := db.Preload("Items.Product").First(&order, invite.OrderID).Error; err != nil || !orderIsReviewEligible(&order) {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "This order is no longer eligible for review.", Error: "order_ineligible"})
		return
	}

	customerID, hasAccount := resolveOrderCustomerID(db, &order)
	seen := make(map[uint]struct{}, len(order.Items))
	items := make([]reviewInviteItemView, 0, len(order.Items))
	for _, item := range order.Items {
		if item.ProductID == 0 {
			continue
		}
		if _, dup := seen[item.ProductID]; dup {
			continue
		}
		seen[item.ProductID] = struct{}{}

		view := reviewInviteItemView{
			ProductID:   item.ProductID,
			Name:        fmt.Sprintf("Product #%d", item.ProductID),
			VariantName: item.VariantName,
		}
		if item.Product != nil {
			if strings.TrimSpace(item.Product.Name) != "" {
				view.Name = item.Product.Name
			}
			view.SKU = item.Product.SKU
			view.Slug = item.Product.Slug
			view.ImageURL = extractFirstProductImage(item.Product.ImageURLs)
		}

		if existing, err := findExistingReviewForOrderProduct(db, &order, customerID, item.ProductID); err == nil && existing != nil && existing.Status != models.ReviewStatusRejected {
			view.AlreadyReviewed = true
			view.ReviewStatus = existing.Status
			view.ExistingRating = existing.Rating
		}
		items = append(items, view)
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data: gin.H{
			"order_number":  order.OrderNumber,
			"order_date":    order.CreatedAt,
			"customer_name": order.CustomerName,
			"masked_email":  maskEmailAddress(order.CustomerEmail),
			"has_account":   hasAccount,
			"expires_at":    invite.ExpiresAt,
			"items":         items,
		},
	})
}

// Public: POST /api/v1/public/reviews/invite/:token
// Submits a Verified Buyer review for a specific product in the invite's order.
func (rc *ReviewController) SubmitReviewInvite(c *gin.Context) {
	rawToken := strings.TrimSpace(c.Param("token"))
	if len(rawToken) < 16 {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Review link is invalid.", Error: "invite_not_found"})
		return
	}

	var req struct {
		ProductID      uint   `json:"product_id" binding:"required"`
		Rating         int    `json:"rating" binding:"required"`
		CustomerName   string `json:"customer_name"`
		ReviewTitle    string   `json:"review_title"`
		ReviewContent  string   `json:"review_content"`
		Images         []string `json:"images"`
		TurnstileToken string   `json:"turnstile_token"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid review request", Error: "invalid_request"})
		return
	}

	db := config.GetDB()
	if err := services.VerifyTurnstileIfEnabled(c.Request.Context(), db, req.TurnstileToken, c.ClientIP()); err != nil {
		if errors.Is(err, services.ErrTurnstileMissingToken) || errors.Is(err, services.ErrTurnstileRejected) {
			c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Human verification failed, please try again", Error: "captcha_failed"})
			return
		}
		c.JSON(http.StatusServiceUnavailable, models.APIResponse{Success: false, Message: "Human verification is temporarily unavailable", Error: utils.PublicError(err, "captcha_unavailable")})
		return
	}

	var invite models.ReviewInvite
	if err := db.Where("token_hash = ?", hashReviewInviteToken(rawToken)).First(&invite).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Review link is invalid or no longer available.", Error: "invite_not_found"})
		return
	}
	if time.Now().After(invite.ExpiresAt) {
		c.JSON(http.StatusGone, models.APIResponse{Success: false, Message: "This review invite link has expired.", Error: "invite_expired"})
		return
	}

	var order models.Order
	if err := db.Preload("Items").First(&order, invite.OrderID).Error; err != nil || !orderIsReviewEligible(&order) {
		c.JSON(http.StatusForbidden, models.APIResponse{Success: false, Message: "This order is no longer eligible for review.", Error: "order_ineligible"})
		return
	}

	containsProduct := false
	for _, it := range order.Items {
		if it.ProductID == req.ProductID {
			containsProduct = true
			break
		}
	}
	if !containsProduct {
		c.JSON(http.StatusForbidden, models.APIResponse{Success: false, Message: "That product is not part of this order.", Error: "product_not_in_order"})
		return
	}

	name := strings.TrimSpace(req.CustomerName)
	if name == "" {
		name = strings.TrimSpace(order.CustomerName)
	}
	title := strings.TrimSpace(req.ReviewTitle)
	content := strings.TrimSpace(req.ReviewContent)
	if msg := validateReviewFields(name, title, content, req.Rating); msg != "" {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: msg, Error: "invalid_review"})
		return
	}
	validImgs, imgErr := reviewValidImages(req.Images)
	if imgErr != "" {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: imgErr, Error: "invalid_images"})
		return
	}

	customerID, hasAccount := resolveOrderCustomerID(db, &order)
	existing, err := findExistingReviewForOrderProduct(db, &order, customerID, req.ProductID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to check existing review", Error: utils.PublicError(err, "internal_error")})
		return
	}
	if existing != nil && existing.Status != models.ReviewStatusRejected {
		c.JSON(http.StatusConflict, models.APIResponse{Success: false, Message: "You have already reviewed this product.", Error: "already_reviewed"})
		return
	}

	var review models.ProductReview
	if existing != nil {
		review = *existing
	}
	oid := order.ID
	review.ProductID = req.ProductID
	review.CustomerID = customerID
	review.OrderID = &oid
	review.CustomerName = name
	review.CustomerEmail = strings.TrimSpace(order.CustomerEmail)
	review.Rating = req.Rating
	review.ReviewTitle = title
	review.ReviewContent = content
	review.Images = reviewImagesJSON(validImgs)
	review.IsVerified = true
	review.IPAddress = c.ClientIP()
	applyReviewStatus(&review, models.ReviewStatusPending)

	if err := db.Save(&review).Error; err != nil {
		if strings.Contains(err.Error(), "Duplicate entry") {
			c.JSON(http.StatusConflict, models.APIResponse{Success: false, Message: "You have already reviewed this product.", Error: "already_reviewed"})
			return
		}
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to save review", Error: utils.PublicError(err, "internal_error")})
		return
	}

	usedAt := time.Now()
	_ = db.Model(&models.ReviewInvite{}).Where("id = ?", invite.ID).Update("last_used_at", &usedAt).Error

	c.JSON(http.StatusCreated, models.APIResponse{
		Success: true,
		Message: "Verified review submitted and awaiting moderation",
		Data: gin.H{
			"review":       review,
			"has_account":  hasAccount,
			"order_number": order.OrderNumber,
		},
	})
}

// Admin: POST /api/v1/admin/orders/:id/review-invite
// Generates a signed 60-day review invite link for the order, emails the buyer if mail is enabled,
// and returns the link so staff can also copy/share it via WhatsApp or support tickets.
func (rc *ReviewController) AdminSendReviewInvite(c *gin.Context) {
	orderID, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil || orderID == 0 {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid order ID"})
		return
	}
	res, err := CreateAndSendOrderReviewInvite(config.GetDB(), resolveSiteURL(c), uint(orderID))
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Order not found"})
			return
		}
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: err.Error(), Error: "invite_failed"})
		return
	}

	msg := "Review invite link generated."
	if res.EmailSent {
		msg = "Review invite email sent and link generated."
	}
	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: msg,
		Data:    res,
	})
}
