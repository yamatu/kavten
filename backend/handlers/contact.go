package handlers

import (
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"kavten-backend/models"
	"kavten-backend/services"
	"kavten-backend/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// 使用 models.ContactMessage 替代本地定义

// ContactHandler 联系处理器
type ContactHandler struct {
	db *gorm.DB
}

// NewContactHandler 创建联系处理器
func NewContactHandler(db *gorm.DB) *ContactHandler {
	return &ContactHandler{db: db}
}

type contactSubmitInput struct {
	Name           string `json:"name" binding:"required"`
	Email          string `json:"email" binding:"required,email"`
	Phone          string `json:"phone"`
	Company        string `json:"company"`
	OrderNumber    string `json:"order_number"`
	Subject        string `json:"subject" binding:"required"`
	Message        string `json:"message" binding:"required"`
	InquiryType    string `json:"inquiry_type"`
	TurnstileToken string `json:"turnstile_token"`
}

func normalizeInquiryType(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "order", "warranty", "parts", "technical", "wholesale", "support", "repair", "quote", "general":
		return strings.ToLower(strings.TrimSpace(raw))
	default:
		return "general"
	}
}

// SubmitContact 提交联系表单
func (h *ContactHandler) SubmitContact(c *gin.Context) {
	var in contactSubmitInput
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Please fill in your name, a valid email address, subject, and message.",
			"details": err.Error(),
		})
		return
	}

	if err := services.VerifyTurnstileIfEnabled(c.Request.Context(), h.db, in.TurnstileToken, c.ClientIP()); err != nil {
		if errors.Is(err, services.ErrTurnstileMissingToken) || errors.Is(err, services.ErrTurnstileRejected) {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"error":   "Human verification failed, please try again.",
			})
			return
		}
		c.JSON(http.StatusServiceUnavailable, gin.H{
			"success": false,
			"error":   "Human verification is temporarily unavailable.",
		})
		return
	}

	name := strings.TrimSpace(in.Name)
	email := strings.TrimSpace(in.Email)
	phone := strings.TrimSpace(in.Phone)
	company := strings.TrimSpace(in.Company)
	orderNum := strings.TrimSpace(in.OrderNumber)
	subject := strings.TrimSpace(in.Subject)
	msgBody := strings.TrimSpace(in.Message)

	if utf8.RuneCountInString(name) < 1 || utf8.RuneCountInString(name) > 100 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "error": "Please enter a valid name (up to 100 characters)."})
		return
	}
	if utf8.RuneCountInString(subject) < 2 || utf8.RuneCountInString(subject) > 200 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "error": "Please enter a subject (2–200 characters)."})
		return
	}
	if utf8.RuneCountInString(msgBody) < 5 || utf8.RuneCountInString(msgBody) > 5000 {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "error": "Please enter a message (5–5000 characters)."})
		return
	}

	if orderNum != "" {
		if company == "" {
			company = "Order/SKU: " + orderNum
		}
		if !strings.Contains(msgBody, orderNum) {
			msgBody = fmt.Sprintf("[Order / SKU: %s]\n\n%s", orderNum, msgBody)
		}
	}

	req := models.ContactMessage{
		Name:               name,
		Email:              email,
		Phone:              phone,
		Company:            company,
		Subject:            subject,
		Message:            msgBody,
		InquiryType:        normalizeInquiryType(in.InquiryType),
		Status:             "new",
		Priority:           "medium",
		IPAddress:          c.ClientIP(),
		UserAgent:          c.GetHeader("User-Agent"),
		NotificationStatus: "queued",
	}
	if req.InquiryType == "warranty" || req.InquiryType == "order" {
		req.Priority = "high"
	}

	// 保存到数据库
	if err := h.db.Create(&req).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to save contact message",
		})
		return
	}

	siteURL := contactSiteURL(c)
	go func(messageID uint, baseURL string) {
		err := services.NotifyAdminContactMessage(h.db, baseURL, messageID)
		updates := map[string]any{"notification_status": "sent", "notification_error": ""}
		if err != nil {
			updates["notification_status"] = "failed"
			updates["notification_error"] = strings.TrimSpace(err.Error())
			log.Printf("contact notification: %v", err)
		} else {
			now := time.Now()
			updates["notification_sent_at"] = &now
		}
		_ = h.db.Model(&models.ContactMessage{}).Where("id = ?", messageID).Updates(updates).Error
	}(req.ID, siteURL)

	c.JSON(http.StatusCreated, gin.H{
		"success": true,
		"message": "Your message has been received. Our team will reply within 24 hours.",
		"id":      req.ID,
	})
}

// RetryContactNotification retries delivery without changing the customer message status.
func (h *ContactHandler) RetryContactNotification(c *gin.Context) {
	contactID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid contact message ID"})
		return
	}
	var message models.ContactMessage
	if err := h.db.First(&message, contactID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Contact message not found"})
		return
	}
	if err := h.db.Model(&message).Updates(map[string]any{"notification_status": "queued", "notification_error": ""}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to queue contact notification"})
		return
	}
	baseURL := os.Getenv("SITE_URL")
	go func(messageID uint, siteURL string) {
		err := services.NotifyAdminContactMessage(h.db, siteURL, messageID)
		updates := map[string]any{"notification_status": "sent", "notification_error": ""}
		if err != nil {
			updates["notification_status"] = "failed"
			updates["notification_error"] = strings.TrimSpace(err.Error())
			log.Printf("contact notification retry: %v", err)
		} else {
			now := time.Now()
			updates["notification_sent_at"] = &now
		}
		_ = h.db.Model(&models.ContactMessage{}).Where("id = ?", messageID).Updates(updates).Error
	}(message.ID, baseURL)
	c.JSON(http.StatusAccepted, gin.H{"message": "Contact notification queued", "notification_status": "queued"})
}

func contactSiteURL(c *gin.Context) string {
	siteURL := os.Getenv("SITE_URL")
	if siteURL != "" {
		return siteURL
	}

	proto := c.GetHeader("X-Forwarded-Proto")
	if proto == "" {
		proto = "https"
	}
	host := c.GetHeader("X-Forwarded-Host")
	if host == "" {
		host = c.Request.Host
	}
	if host == "" {
		return ""
	}
	return fmt.Sprintf("%s://%s", proto, host)
}

// GetContacts 获取联系消息列表（管理员）
func (h *ContactHandler) GetContacts(c *gin.Context) {
	var messages []models.ContactMessage
	var total int64

	// 分页参数
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	status := c.Query("status")
	priority := c.Query("priority")
	inquiryType := c.Query("inquiry_type")

	// 构建查询
	query := h.db.Model(&models.ContactMessage{})

	if status != "" {
		query = query.Where("status = ?", status)
	}
	if priority != "" {
		query = query.Where("priority = ?", priority)
	}
	if inquiryType != "" {
		query = query.Where("inquiry_type = ?", inquiryType)
	}

	// 获取总数
	query.Count(&total)

	// 分页查询
	offset := (page - 1) * pageSize
	if err := query.Order("created_at DESC").
		Offset(offset).
		Limit(pageSize).
		Find(&messages).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to fetch contact messages",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"data": messages,
		"pagination": gin.H{
			"page":        page,
			"page_size":   pageSize,
			"total":       total,
			"total_pages": (total + int64(pageSize) - 1) / int64(pageSize),
		},
	})
}

// GetContact 获取单个联系消息（管理员）
func (h *ContactHandler) GetContact(c *gin.Context) {
	contactID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid contact message ID"})
		return
	}
	var message models.ContactMessage

	if err := h.db.First(&message, contactID).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"error": "Contact message not found",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to fetch contact message",
		})
		return
	}

	// 标记为已读
	if message.Status == "new" {
		h.db.Model(&message).Update("status", "read")
		message.Status = "read"
	}

	c.JSON(http.StatusOK, gin.H{
		"data": message,
	})
}

// UpdateContactStatus 更新联系消息状态（管理员）
func (h *ContactHandler) UpdateContactStatus(c *gin.Context) {
	contactID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid contact message ID"})
		return
	}
	var req struct {
		Status     string `json:"status" binding:"required"`
		Priority   string `json:"priority"`
		AdminNotes string `json:"admin_notes"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Invalid request data",
		})
		return
	}

	var message models.ContactMessage
	if err := h.db.First(&message, contactID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Contact message not found",
		})
		return
	}

	// 更新字段
	updates := map[string]interface{}{
		"status": req.Status,
	}

	if req.Priority != "" {
		updates["priority"] = req.Priority
	}

	if req.AdminNotes != "" {
		updates["admin_notes"] = req.AdminNotes
	}

	if req.Status == "replied" {
		now := time.Now()
		updates["replied_at"] = &now
		// TODO: 从JWT获取管理员ID
		// updates["replied_by"] = adminID
	}

	if err := h.db.Model(&message).Updates(updates).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to update contact message",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Contact message updated successfully",
	})
}

// DeleteContact 删除联系消息（管理员）
func (h *ContactHandler) DeleteContact(c *gin.Context) {
	contactID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid contact message ID"})
		return
	}

	if err := h.db.Delete(&models.ContactMessage{}, contactID).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to delete contact message",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Contact message deleted successfully",
	})
}

// GetContactStats 获取联系消息统计（管理员）
func (h *ContactHandler) GetContactStats(c *gin.Context) {
	var stats struct {
		Total    int64 `json:"total"`
		New      int64 `json:"new"`
		Read     int64 `json:"read"`
		Replied  int64 `json:"replied"`
		Closed   int64 `json:"closed"`
		Today    int64 `json:"today"`
		ThisWeek int64 `json:"this_week"`
	}

	// 总数
	h.db.Model(&models.ContactMessage{}).Count(&stats.Total)

	// 按状态统计
	h.db.Model(&models.ContactMessage{}).Where("status = ?", "new").Count(&stats.New)
	h.db.Model(&models.ContactMessage{}).Where("status = ?", "read").Count(&stats.Read)
	h.db.Model(&models.ContactMessage{}).Where("status = ?", "replied").Count(&stats.Replied)
	h.db.Model(&models.ContactMessage{}).Where("status = ?", "closed").Count(&stats.Closed)

	// 今日
	today := time.Now().Format("2006-01-02")
	h.db.Model(&models.ContactMessage{}).Where("DATE(created_at) = ?", today).Count(&stats.Today)

	// 本周
	weekStart := time.Now().AddDate(0, 0, -int(time.Now().Weekday()))
	h.db.Model(&models.ContactMessage{}).Where("created_at >= ?", weekStart).Count(&stats.ThisWeek)

	c.JSON(http.StatusOK, gin.H{
		"data": stats,
	})
}
