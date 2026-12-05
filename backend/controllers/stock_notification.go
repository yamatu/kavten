package controllers

import (
	"errors"
	"net/http"
	"net/mail"
	"strconv"
	"strings"
	"time"

	"kavten-backend/config"
	"kavten-backend/models"
	"kavten-backend/services"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// StockNotificationController handles "notify me when back in stock".
type StockNotificationController struct{}

type stockNotifyRequest struct {
	Email     string `json:"email"`
	VariantID *uint  `json:"variant_id"`
	Locale    string `json:"locale"`
}

// Subscribe records a back-in-stock request for a sold-out product (public).
func (sc *StockNotificationController) Subscribe(c *gin.Context) {
	productID, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || productID == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid product"})
		return
	}
	var req stockNotifyRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid request"})
		return
	}
	email := strings.ToLower(strings.TrimSpace(req.Email))
	addr, perr := mail.ParseAddress(email)
	if perr != nil || addr.Address != email || len(email) > 254 || !strings.Contains(email[strings.LastIndex(email, "@")+1:], ".") {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Please enter a valid email address"})
		return
	}

	db := config.DB
	var product models.Product
	if err := db.Select("id, sku, name, price, stock_quantity, is_active").Where("is_active = ?", true).First(&product, productID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"success": false, "message": "Product not found"})
		return
	}
	var variant *models.ProductVariant
	if req.VariantID != nil && *req.VariantID > 0 {
		var v models.ProductVariant
		if err := db.Where("id = ? AND product_id = ?", *req.VariantID, product.ID).First(&v).Error; err == nil {
			variant = &v
		} else {
			req.VariantID = nil
		}
	} else {
		req.VariantID = nil
	}
	if !services.ProductIsSoldOut(product, variant) {
		c.JSON(http.StatusOK, gin.H{"success": true, "data": gin.H{"status": "in_stock"}, "message": "This product is in stock and can be ordered now"})
		return
	}

	existing := db.Model(&models.StockNotification{}).
		Where("product_id = ? AND email = ? AND status = ?", product.ID, email, models.StockNotifyPending)
	if req.VariantID != nil {
		existing = existing.Where("variant_id = ?", *req.VariantID)
	} else {
		existing = existing.Where("variant_id IS NULL")
	}
	var count int64
	if err := existing.Count(&count).Error; err == nil && count > 0 {
		c.JSON(http.StatusOK, gin.H{"success": true, "data": gin.H{"status": "already_subscribed"}, "message": "You are already on the list for this product"})
		return
	}

	locale := strings.TrimSpace(req.Locale)
	if len(locale) > 10 {
		locale = locale[:10]
	}
	row := models.StockNotification{
		ProductID: product.ID,
		VariantID: req.VariantID,
		Email:     email,
		Locale:    locale,
		Status:    models.StockNotifyPending,
		IPAddress: c.ClientIP(),
	}
	if err := db.Create(&row).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": "Could not save your request, please try again"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": gin.H{"status": "subscribed"}, "message": "We will email you when it is back in stock"})
}

type stockNotifyAdminRow struct {
	ID           uint       `json:"id"`
	ProductID    uint       `json:"product_id"`
	VariantID    *uint      `json:"variant_id"`
	Email        string     `json:"email"`
	Locale       string     `json:"locale"`
	Status       string     `json:"status"`
	Attempts     int        `json:"attempts"`
	LastError    string     `json:"last_error"`
	NotifiedAt   *time.Time `json:"notified_at"`
	CreatedAt    time.Time  `json:"created_at"`
	ProductName  string     `json:"product_name"`
	ProductSKU   string     `json:"product_sku"`
	ProductSlug  string     `json:"product_slug"`
	ProductStock int        `json:"product_stock"`
	VariantName  string     `json:"variant_name"`
}

type stockNotifyProductRow struct {
	ProductID    uint   `json:"product_id"`
	ProductName  string `json:"product_name"`
	ProductSKU   string `json:"product_sku"`
	ProductSlug  string `json:"product_slug"`
	ProductStock int    `json:"product_stock"`
	Pending      int    `json:"pending"`
}

// AdminList returns subscriptions plus a per-product summary (admin).
func (sc *StockNotificationController) AdminList(c *gin.Context) {
	db := config.DB
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	if page < 1 {
		page = 1
	}
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "50"))
	if pageSize < 1 || pageSize > 200 {
		pageSize = 50
	}
	status := strings.TrimSpace(c.Query("status"))
	search := strings.TrimSpace(c.Query("q"))
	productID, _ := strconv.ParseUint(c.Query("product_id"), 10, 64)

	base := db.Table("stock_notifications AS sn").
		Joins("LEFT JOIN products p ON p.id = sn.product_id").
		Joins("LEFT JOIN product_variants v ON v.id = sn.variant_id")
	if status != "" {
		base = base.Where("sn.status = ?", status)
	}
	if productID > 0 {
		base = base.Where("sn.product_id = ?", productID)
	}
	if search != "" {
		like := "%" + search + "%"
		base = base.Where("sn.email LIKE ? OR p.name LIKE ? OR p.sku LIKE ?", like, like, like)
	}
	base = base.Session(&gorm.Session{})
	var total int64
	if err := base.Count(&total).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": "Failed to load notifications"})
		return
	}
	rows := []stockNotifyAdminRow{}
	if err := base.Select(`sn.id, sn.product_id, sn.variant_id, sn.email, sn.locale, sn.status, sn.attempts, sn.last_error,
		sn.notified_at, sn.created_at, p.name AS product_name, p.sku AS product_sku, p.slug AS product_slug,
		p.stock_quantity AS product_stock, v.name AS variant_name`).
		Order("sn.id DESC").Offset((page - 1) * pageSize).Limit(pageSize).Scan(&rows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": "Failed to load notifications"})
		return
	}

	type statusCount struct {
		Status string
		Count  int
	}
	var counts []statusCount
	db.Model(&models.StockNotification{}).Select("status, COUNT(*) AS count").Group("status").Scan(&counts)
	summary := gin.H{"pending": 0, "sent": 0, "failed": 0}
	for _, sc := range counts {
		summary[sc.Status] = sc.Count
	}

	products := []stockNotifyProductRow{}
	db.Table("stock_notifications AS sn").
		Joins("JOIN products p ON p.id = sn.product_id").
		Where("sn.status = ?", models.StockNotifyPending).
		Select("p.id AS product_id, p.name AS product_name, p.sku AS product_sku, p.slug AS product_slug, p.stock_quantity AS product_stock, COUNT(*) AS pending").
		Group("p.id, p.name, p.sku, p.slug, p.stock_quantity").
		Order("pending DESC, p.id ASC").Limit(100).Scan(&products)

	emailEnabled := false
	if s, err := services.GetOrCreateEmailSetting(db); err == nil && s != nil {
		emailEnabled = s.Enabled
	}

	c.JSON(http.StatusOK, gin.H{"success": true, "data": gin.H{
		"items":         rows,
		"total":         total,
		"page":          page,
		"page_size":     pageSize,
		"summary":       summary,
		"products":      products,
		"email_enabled": emailEnabled,
	}})
}

// AdminSend emails pending subscribers whose product is back in stock (admin).
func (sc *StockNotificationController) AdminSend(c *gin.Context) {
	var req struct {
		ProductID uint `json:"product_id"`
	}
	_ = c.ShouldBindJSON(&req)
	res, err := services.ProcessStockNotifications(config.DB, req.ProductID)
	if err != nil {
		code := http.StatusInternalServerError
		if errors.Is(err, services.ErrStockNotifyEmailDisabled) {
			code = http.StatusBadRequest
		}
		c.JSON(code, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": res})
}

// AdminRetry puts failed notifications back in the queue (admin).
func (sc *StockNotificationController) AdminRetry(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	if id == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid id"})
		return
	}
	if err := config.DB.Model(&models.StockNotification{}).Where("id = ?", id).
		Updates(map[string]interface{}{"status": models.StockNotifyPending, "attempts": 0, "last_error": ""}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": "Failed to update"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true})
}

// AdminDelete removes a subscription (admin).
func (sc *StockNotificationController) AdminDelete(c *gin.Context) {
	id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
	if id == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "Invalid id"})
		return
	}
	if err := config.DB.Delete(&models.StockNotification{}, id).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": "Failed to delete"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true})
}
