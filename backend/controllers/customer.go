package controllers

import (
	"errors"
	"kavten-backend/config"
	"kavten-backend/models"
	"kavten-backend/services"
	"kavten-backend/utils"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

type CustomerController struct{}

type passwordResetRequest struct {
	Email string `json:"email" binding:"required,email"`
}

// RequestPasswordReset sends a reset code to the email (public)
func (cc *CustomerController) RequestPasswordReset(c *gin.Context) {
	var req passwordResetRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid request", Error: err.Error()})
		return
	}

	email := strings.ToLower(strings.TrimSpace(req.Email))
	if email == "" {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Email is required", Error: "email_required"})
		return
	}

	db := config.GetDB()
	setting, err := services.GetOrCreateEmailSetting(db)
	if err != nil || !setting.Enabled || !setting.VerificationEnabled {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Password reset via email is currently disabled", Error: "email_verification_disabled"})
		return
	}

	// Do not leak existence; only send if the user exists.
	var customer models.Customer
	if err := db.Where("email = ? AND is_active = ?", email, true).First(&customer).Error; err == nil {
		_ = services.CreateAndSendVerificationCode(db, email, services.PurposeReset)
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to process reset request", Error: utils.PublicError(err, "internal_error")})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "If the email exists, a reset code has been sent"})
}

type passwordResetConfirmRequest struct {
	Email           string `json:"email" binding:"required,email"`
	Code            string `json:"code" binding:"required"`
	NewPassword     string `json:"new_password" binding:"required,min=6"`
	ConfirmPassword string `json:"confirm_password" binding:"required,min=6"`
}

// ConfirmPasswordReset verifies code and updates password (public)
func (cc *CustomerController) ConfirmPasswordReset(c *gin.Context) {
	var req passwordResetConfirmRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid request", Error: err.Error()})
		return
	}

	if req.NewPassword != req.ConfirmPassword {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Passwords do not match", Error: "password_mismatch"})
		return
	}

	email := strings.ToLower(strings.TrimSpace(req.Email))
	if email == "" {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Email is required", Error: "email_required"})
		return
	}

	db := config.GetDB()
	if err := services.VerifyEmailCode(db, email, services.PurposeReset, strings.TrimSpace(req.Code)); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid or expired verification code", Error: "invalid_code"})
		return
	}

	var customer models.Customer
	if err := db.Where("email = ? AND is_active = ?", email, true).First(&customer).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Account not found"})
		return
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(req.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to process password", Error: utils.PublicError(err, "internal_error")})
		return
	}

	customer.Password = string(hashedPassword)
	if customer.IsVerified == false {
		customer.IsVerified = true
	}
	if err := db.Save(&customer).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to update password", Error: utils.PublicError(err, "internal_error")})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Password updated"})
}

// Register creates a new customer account
func (cc *CustomerController) Register(c *gin.Context) {
	var req models.CustomerRegisterRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid request data",
			Error:   err.Error(),
		})
		return
	}

	db := config.GetDB()
	email := strings.ToLower(strings.TrimSpace(req.Email))
	if email == "" {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Email is required",
			Error:   "email_required",
		})
		return
	}

	// Check if email already exists BEFORE consuming any email verification code.
	var existingCustomer models.Customer
	if err := db.Where("LOWER(email) = ?", email).First(&existingCustomer).Error; err == nil {
		c.JSON(http.StatusConflict, models.APIResponse{
			Success: false,
			Message: "Email already registered",
			Error:   "email_exists",
		})
		return
	}

	fullName := strings.TrimSpace(req.FullName)
	displayNameReq := strings.TrimSpace(req.DisplayName)
	if fullName == "" {
		if displayNameReq != "" {
			fullName = displayNameReq
		} else if at := strings.IndexByte(email, '@'); at > 0 {
			fullName = email[:at]
		} else {
			fullName = "Member"
		}
	}

	// Validate display name & build candidate identity before consuming verification code.
	now := time.Now()
	var marketingOptInAt *time.Time
	if req.MarketingOptIn {
		marketingOptInAt = &now
	}

	customer := models.Customer{
		Email:            email,
		FullName:         fullName,
		Phone:            strings.TrimSpace(req.Phone),
		Company:          strings.TrimSpace(req.Company),
		IsActive:         true,
		IsVerified:       true,
		MarketingOptIn:   req.MarketingOptIn,
		MarketingOptInAt: marketingOptInAt,
	}
	if msg := assignRegistrationIdentity(db, &customer, displayNameReq); msg != "" {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: msg, Error: "invalid_display_name"})
		return
	}

	// Email verification (controlled by admin email settings).
	// Verified after basic checks so a duplicate email or taken handle never burns the user's code.
	emailSetting, settingErr := services.GetOrCreateEmailSetting(db)
	if settingErr == nil && emailSetting.Enabled && emailSetting.VerificationEnabled {
		if strings.TrimSpace(req.EmailCode) == "" {
			c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Email verification code is required", Error: "email_code_required"})
			return
		}
		if err := services.VerifyEmailCode(db, email, services.PurposeRegister, strings.TrimSpace(req.EmailCode)); err != nil {
			c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid or expired verification code", Error: "invalid_email_code"})
			return
		}
		customer.IsVerified = true
	}

	// Hash password
	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to process password",
			Error:   utils.PublicError(err, "internal_error"),
		})
		return
	}
	customer.Password = string(hashedPassword)

	if err := db.Create(&customer).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to create account",
			Error:   utils.PublicError(err, "internal_error"),
		})
		return
	}

	// Non-blocking welcome email if email delivery is enabled in admin settings.
	if settingErr == nil && emailSetting.Enabled {
		welcomeName := customer.FullName
		if customer.DisplayName != nil && strings.TrimSpace(*customer.DisplayName) != "" {
			welcomeName = strings.TrimSpace(*customer.DisplayName)
		}
		go func(to, name string) {
			_ = services.SendWelcomeEmail(db, to, name)
		}(customer.Email, welcomeName)
	}

	// Generate JWT token
	token, err := utils.GenerateCustomerJWT(customer.ID, customer.Email)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Account created but failed to generate token",
			Error:   utils.PublicError(err, "internal_error"),
		})
		return
	}

	utils.SetAuthCookie(c, utils.CustomerAuthCookieName, token, utils.CustomerJWTTTL())

	c.JSON(http.StatusCreated, models.APIResponse{
		Success: true,
		Message: "Account created successfully",
		Data: models.CustomerLoginResponse{
			Token:    token,
			Customer: customer,
		},
	})
}

// Login authenticates a customer
func (cc *CustomerController) Login(c *gin.Context) {
	var req models.CustomerLoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid request data",
			Error:   err.Error(),
		})
		return
	}

	db := config.GetDB()
	email := strings.ToLower(strings.TrimSpace(req.Email))

	// Find customer by email (case-insensitive)
	var customer models.Customer
	if err := db.Where("LOWER(email) = ?", email).First(&customer).Error; err != nil {
		c.JSON(http.StatusUnauthorized, models.APIResponse{
			Success: false,
			Message: "Invalid email or password",
			Error:   "invalid_credentials",
		})
		return
	}

	// Check if account is active
	if !customer.IsActive {
		c.JSON(http.StatusForbidden, models.APIResponse{
			Success: false,
			Message: "Account is inactive",
			Error:   "account_inactive",
		})
		return
	}

	// Verify password
	if err := bcrypt.CompareHashAndPassword([]byte(customer.Password), []byte(req.Password)); err != nil {
		c.JSON(http.StatusUnauthorized, models.APIResponse{
			Success: false,
			Message: "Invalid email or password",
			Error:   "invalid_credentials",
		})
		return
	}

	// Update last login time
	now := time.Now()
	customer.LastLoginAt = &now
	db.Save(&customer)

	// Generate JWT token
	token, err := utils.GenerateCustomerJWT(customer.ID, customer.Email)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Login successful but failed to generate token",
			Error:   utils.PublicError(err, "internal_error"),
		})
		return
	}

	utils.SetAuthCookie(c, utils.CustomerAuthCookieName, token, utils.CustomerJWTTTL())

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "Login successful",
		Data: models.CustomerLoginResponse{
			Token:    token,
			Customer: customer,
		},
	})
}

// Logout clears the customer session cookie. Public: clearing an absent or
// already-expired cookie is a no-op.
func (cc *CustomerController) Logout(c *gin.Context) {
	utils.ClearAuthCookie(c, utils.CustomerAuthCookieName)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Logged out"})
}

// GetProfile returns the current customer's profile
func (cc *CustomerController) GetProfile(c *gin.Context) {
	// Get customer ID from context (set by auth middleware)
	customerID, exists := c.Get("customer_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, models.APIResponse{
			Success: false,
			Message: "Unauthorized",
			Error:   "no_customer_id",
		})
		return
	}

	db := config.GetDB()
	var customer models.Customer
	if err := db.First(&customer, customerID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{
			Success: false,
			Message: "Customer not found",
			Error:   utils.PublicError(err, "not_found"),
		})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data:    customer,
	})
}

// UpdateProfile updates the current customer's profile
func (cc *CustomerController) UpdateProfile(c *gin.Context) {
	customerID, exists := c.Get("customer_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, models.APIResponse{
			Success: false,
			Message: "Unauthorized",
		})
		return
	}

	var req models.CustomerProfileUpdateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid request data",
			Error:   err.Error(),
		})
		return
	}

	db := config.GetDB()
	var customer models.Customer
	if err := db.First(&customer, customerID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{
			Success: false,
			Message: "Customer not found",
		})
		return
	}

	// Update fields
	if strings.TrimSpace(req.FullName) != "" {
		customer.FullName = strings.TrimSpace(req.FullName)
	}
	customer.Phone = strings.TrimSpace(req.Phone)
	customer.Company = strings.TrimSpace(req.Company)
	customer.Address = strings.TrimSpace(req.Address)
	customer.City = strings.TrimSpace(req.City)
	customer.State = strings.TrimSpace(req.State)
	customer.Country = strings.TrimSpace(req.Country)
	customer.PostalCode = strings.TrimSpace(req.PostalCode)
	if req.MarketingOptIn != nil {
		customer.MarketingOptIn = *req.MarketingOptIn
		if *req.MarketingOptIn {
			now := time.Now()
			customer.MarketingOptInAt = &now
		} else {
			customer.MarketingOptInAt = nil
		}
	}

	if err := db.Save(&customer).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to update profile",
			Error:   utils.PublicError(err, "internal_error"),
		})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "Profile updated successfully",
		Data:    customer,
	})
}

// ChangePassword changes the customer's password
func (cc *CustomerController) ChangePassword(c *gin.Context) {
	customerID, exists := c.Get("customer_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, models.APIResponse{
			Success: false,
			Message: "Unauthorized",
		})
		return
	}

	var req models.CustomerPasswordChangeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid request data",
			Error:   err.Error(),
		})
		return
	}

	db := config.GetDB()
	var customer models.Customer
	if err := db.First(&customer, customerID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{
			Success: false,
			Message: "Customer not found",
		})
		return
	}

	// Verify old password
	if err := bcrypt.CompareHashAndPassword([]byte(customer.Password), []byte(req.OldPassword)); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Current password is incorrect",
			Error:   "invalid_old_password",
		})
		return
	}

	// Hash new password
	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(req.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to process new password",
			Error:   utils.PublicError(err, "internal_error"),
		})
		return
	}

	customer.Password = string(hashedPassword)
	if err := db.Save(&customer).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to update password",
			Error:   utils.PublicError(err, "internal_error"),
		})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "Password changed successfully",
	})
}

// GetAllCustomers returns all customers (admin only)
func (cc *CustomerController) GetAllCustomers(c *gin.Context) {
	db := config.GetDB()

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	search := c.Query("search")
	status := c.Query("status")
	marketing := c.Query("marketing")

	offset := (page - 1) * pageSize

	query := db.Model(&models.Customer{})

	// Search filter
	if search != "" {
		like := "%" + search + "%"
		query = query.Where("email LIKE ? OR full_name LIKE ? OR display_name LIKE ? OR phone LIKE ?",
			like, like, like, like)
	}

	// Status filter
	if status == "active" {
		query = query.Where("is_active = ?", true)
	} else if status == "inactive" {
		query = query.Where("is_active = ?", false)
	}

	// Marketing consent filter
	if marketing == "opted_in" {
		query = query.Where("marketing_opt_in = ?", true)
	} else if marketing == "not_opted_in" {
		query = query.Where("marketing_opt_in = ?", false)
	}

	var total int64
	query.Count(&total)

	var customers []models.Customer
	if err := query.Offset(offset).Limit(pageSize).
		Order("created_at DESC").Find(&customers).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to fetch customers",
			Error:   utils.PublicError(err, "internal_error"),
		})
		return
	}

	// Hide passwords
	for i := range customers {
		customers[i].Password = ""
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data: gin.H{
			"data":        customers,
			"page":        page,
			"page_size":   pageSize,
			"total":       total,
			"total_pages": (total + int64(pageSize) - 1) / int64(pageSize),
		},
	})
}

// GetCustomerByID returns a specific customer (admin only)
func (cc *CustomerController) GetCustomerByID(c *gin.Context) {
	parsedCustomerID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid customer ID",
		})
		return
	}

	db := config.GetDB()
	var customer models.Customer
	if err := db.First(&customer, parsedCustomerID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{
			Success: false,
			Message: "Customer not found",
		})
		return
	}

	// Hide password
	customer.Password = ""

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data:    customer,
	})
}

// UpdateCustomerStatus updates a customer's active status (admin only)
func (cc *CustomerController) UpdateCustomerStatus(c *gin.Context) {
	parsedCustomerID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid customer ID",
		})
		return
	}

	var req struct {
		IsActive bool `json:"is_active"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid request data",
			Error:   err.Error(),
		})
		return
	}

	db := config.GetDB()
	var customer models.Customer
	if err := db.First(&customer, parsedCustomerID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{
			Success: false,
			Message: "Customer not found",
		})
		return
	}

	customer.IsActive = req.IsActive
	if err := db.Save(&customer).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to update customer status",
		})
		return
	}

	customer.Password = ""

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "Customer status updated successfully",
		Data:    customer,
	})
}

// DeleteCustomer deletes a customer (admin only)
func (cc *CustomerController) DeleteCustomer(c *gin.Context) {
	parsedCustomerID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid customer ID",
		})
		return
	}

	db := config.GetDB()
	var customer models.Customer
	if err := db.First(&customer, parsedCustomerID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{
			Success: false,
			Message: "Customer not found",
		})
		return
	}

	if err := db.Delete(&customer).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to delete customer",
		})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "Customer deleted successfully",
	})
}
