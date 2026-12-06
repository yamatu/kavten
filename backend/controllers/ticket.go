package controllers

import (
	"fmt"
	"kavten-backend/config"
	"kavten-backend/models"
	"kavten-backend/utils"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type TicketController struct{}

func normalizeTicketCategory(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "order", "product", "shipping", "warranty", "technical", "general":
		return strings.ToLower(strings.TrimSpace(raw))
	default:
		return "general"
	}
}

func normalizeTicketPriority(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "low", "normal", "high", "urgent":
		return strings.ToLower(strings.TrimSpace(raw))
	default:
		return "normal"
	}
}

// CreateTicket creates a new support ticket (customer only)
func (tc *TicketController) CreateTicket(c *gin.Context) {
	customerID, exists := c.Get("customer_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, models.APIResponse{
			Success: false,
			Message: "Unauthorized",
		})
		return
	}

	var req models.TicketCreateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid request data",
			Error:   "invalid_request",
		})
		return
	}

	subject := strings.TrimSpace(req.Subject)
	message := strings.TrimSpace(req.Message)
	if subject == "" || len([]rune(subject)) > 180 {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Subject must be between 1 and 180 characters",
		})
		return
	}
	if message == "" || len([]rune(message)) > 5000 {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Message must be between 1 and 5000 characters",
		})
		return
	}
	orderNumber := strings.TrimSpace(req.OrderNumber)
	if len(orderNumber) > 100 {
		orderNumber = orderNumber[:100]
	}

	db := config.GetDB()

	// Generate unique ticket number
	ticketNumber := fmt.Sprintf("TKT-%d-%d", time.Now().Unix(), customerID)

	ticket := models.Ticket{
		TicketNumber: ticketNumber,
		CustomerID:   customerID.(uint),
		Subject:      subject,
		Message:      message,
		Category:     normalizeTicketCategory(req.Category),
		Priority:     normalizeTicketPriority(req.Priority),
		Status:       "open",
		OrderNumber:  orderNumber,
	}

	if err := db.Create(&ticket).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to create ticket",
			Error:   utils.PublicError(err, "internal_error"),
		})
		return
	}

	// Load customer relation
	db.Preload("Customer").First(&ticket, ticket.ID)

	c.JSON(http.StatusCreated, models.APIResponse{
		Success: true,
		Message: "Ticket created successfully",
		Data:    ticket,
	})
}

// GetMyTickets returns all tickets for the current customer
func (tc *TicketController) GetMyTickets(c *gin.Context) {
	customerID, exists := c.Get("customer_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, models.APIResponse{
			Success: false,
			Message: "Unauthorized",
		})
		return
	}

	db := config.GetDB()
	var tickets []models.Ticket

	// Never expose internal staff notes (is_internal = true) in customer list responses.
	query := db.Where("customer_id = ?", customerID).
		Preload("Customer").
		Preload("Replies", func(db *gorm.DB) *gorm.DB {
			return db.Where("is_internal = ?", false).Order("created_at ASC")
		}).
		Order("created_at DESC")

	// Optional filters
	if status := c.Query("status"); status != "" {
		query = query.Where("status = ?", status)
	}

	if err := query.Find(&tickets).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to retrieve tickets",
			Error:   utils.PublicError(err, "internal_error"),
		})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data:    tickets,
	})
}

// GetTicketDetails returns a single ticket with all replies
func (tc *TicketController) GetTicketDetails(c *gin.Context) {
	customerID, exists := c.Get("customer_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, models.APIResponse{
			Success: false,
			Message: "Unauthorized",
		})
		return
	}

	ticketID, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid ticket ID",
		})
		return
	}

	db := config.GetDB()
	var ticket models.Ticket

	// Find ticket and verify ownership
	if err := db.Where("id = ? AND customer_id = ?", ticketID, customerID).
		Preload("Customer").
		Preload("Replies", func(db *gorm.DB) *gorm.DB {
			return db.Where("is_internal = ?", false).Order("created_at ASC")
		}).
		Preload("Replies.Customer").
		Preload("Replies.AdminUser").
		Preload("AssignedTo").
		First(&ticket).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{
			Success: false,
			Message: "Ticket not found",
		})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data:    ticket,
	})
}

// ReplyToTicket adds a reply to a ticket
func (tc *TicketController) ReplyToTicket(c *gin.Context) {
	customerID, exists := c.Get("customer_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, models.APIResponse{
			Success: false,
			Message: "Unauthorized",
		})
		return
	}

	ticketID, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid ticket ID",
		})
		return
	}

	var req models.TicketReplyRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid request data",
			Error:   "invalid_request",
		})
		return
	}
	replyMessage := strings.TrimSpace(req.Message)
	if replyMessage == "" || len([]rune(replyMessage)) > 5000 {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Reply message must be between 1 and 5000 characters",
		})
		return
	}

	db := config.GetDB()

	// Verify ticket ownership
	var ticket models.Ticket
	if err := db.Where("id = ? AND customer_id = ?", ticketID, customerID).First(&ticket).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{
			Success: false,
			Message: "Ticket not found",
		})
		return
	}

	// Check if ticket is closed
	if ticket.Status == "closed" {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Cannot reply to a closed ticket",
		})
		return
	}

	// Create reply
	custID := customerID.(uint)
	reply := models.TicketReply{
		TicketID:   uint(ticketID),
		CustomerID: &custID,
		Message:    replyMessage,
		IsStaff:    false, // Customer reply
		IsInternal: false, // Customer replies are never internal
	}

	if err := db.Create(&reply).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to create reply",
			Error:   utils.PublicError(err, "internal_error"),
		})
		return
	}

	// Reopen waiting/resolved tickets so staff sees the customer's reply immediately.
	if ticket.Status == "resolved" || ticket.Status == "waiting_customer" {
		ticket.Status = "open"
		db.Save(&ticket)
	}

	// Load relations
	db.Preload("Customer").First(&reply, reply.ID)

	c.JSON(http.StatusCreated, models.APIResponse{
		Success: true,
		Message: "Reply added successfully",
		Data:    reply,
	})
}

// Admin functions (simplified - you can expand these)

// GetAllTickets returns all tickets (admin only)
func (tc *TicketController) GetAllTickets(c *gin.Context) {
	db := config.GetDB()
	var tickets []models.Ticket

	query := db.Preload("Customer").Preload("AssignedTo")

	// Filters
	if status := c.Query("status"); status != "" {
		query = query.Where("status = ?", status)
	}
	if priority := c.Query("priority"); priority != "" {
		query = query.Where("priority = ?", priority)
	}

	if err := query.Order("created_at DESC").Find(&tickets).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to retrieve tickets",
			Error:   utils.PublicError(err, "internal_error"),
		})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data:    tickets,
	})
}

// UpdateTicketStatus updates ticket status/priority (admin only)
func (tc *TicketController) UpdateTicketStatus(c *gin.Context) {
	parsedTicketID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid ticket ID",
		})
		return
	}

	var req models.TicketUpdateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid request data",
			Error:   err.Error(),
		})
		return
	}

	db := config.GetDB()
	var ticket models.Ticket

	if err := db.First(&ticket, parsedTicketID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{
			Success: false,
			Message: "Ticket not found",
		})
		return
	}

	// Update fields
	if req.Status != "" {
		ticket.Status = req.Status
		if req.Status == "resolved" {
			now := time.Now()
			ticket.ResolvedAt = &now
		}
		if req.Status == "closed" {
			now := time.Now()
			ticket.ClosedAt = &now
		}
	}
	if req.Priority != "" {
		ticket.Priority = req.Priority
	}
	if req.AssignedToID != nil {
		ticket.AssignedToID = req.AssignedToID
	}

	if err := db.Save(&ticket).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to update ticket",
			Error:   utils.PublicError(err, "internal_error"),
		})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "Ticket updated successfully",
		Data:    ticket,
	})
}

// AdminReplyToTicket adds an admin reply to a ticket
func (tc *TicketController) AdminReplyToTicket(c *gin.Context) {
	// Get admin user ID from context
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, models.APIResponse{
			Success: false,
			Message: "Unauthorized",
		})
		return
	}

	ticketID, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid ticket ID",
		})
		return
	}

	var req models.TicketReplyRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid request data",
			Error:   err.Error(),
		})
		return
	}

	db := config.GetDB()

	// Verify ticket exists
	var ticket models.Ticket
	if err := db.First(&ticket, ticketID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{
			Success: false,
			Message: "Ticket not found",
		})
		return
	}

	// Create admin reply
	adminID := userID.(uint)
	reply := models.TicketReply{
		TicketID:    uint(ticketID),
		AdminUserID: &adminID,
		Message:     req.Message,
		IsStaff:     true, // Admin reply
		IsInternal:  req.IsInternal,
	}

	if err := db.Create(&reply).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to create reply",
			Error:   utils.PublicError(err, "internal_error"),
		})
		return
	}

	// Update ticket status to in-progress if it was open
	if ticket.Status == "open" {
		ticket.Status = "in-progress"
		db.Save(&ticket)
	}

	c.JSON(http.StatusCreated, models.APIResponse{
		Success: true,
		Message: "Reply added successfully",
		Data:    reply,
	})
}

// GetAdminTicketDetails returns a specific ticket (admin only)
func (tc *TicketController) GetAdminTicketDetails(c *gin.Context) {
	parsedTicketID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid ticket ID",
		})
		return
	}

	db := config.GetDB()
	var ticket models.Ticket

	if err := db.Preload("Customer").
		Preload("Replies").
		Preload("Replies.Customer").
		Preload("Replies.AdminUser").
		Preload("AssignedTo").
		First(&ticket, parsedTicketID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{
			Success: false,
			Message: "Ticket not found",
		})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data:    ticket,
	})
}
