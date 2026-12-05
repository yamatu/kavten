package controllers

import (
	"net/http"
	"strings"

	"kavten-backend/config"
	"kavten-backend/models"
	"kavten-backend/services"
	"kavten-backend/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type PaymentMethodController struct{}

var defaultPaymentMethodSeeds = []models.PaymentMethodConfig{
	{
		Code:           "paypal",
		Name:           "PayPal",
		DisplayLabel:   "Pay with PayPal",
		Subtitle:       "Fast & protected PayPal checkout",
		Category:       "express",
		IconKey:        "paypal",
		StyleVariant:   "paypal",
		Enabled:        true,
		ShowOnPDP:      true,
		ShowOnCheckout: true,
		SortOrder:      10,
		IsImplemented:  true,
	},
	{
		Code:           "lianlian_card",
		Name:           "LianLian Pay (Credit / Debit Card)",
		DisplayLabel:   "Pay by Credit Card",
		Subtitle:       "Visa, Mastercard & major cards (reserved for LianLian Pay)",
		Category:       "card",
		IconKey:        "credit_card",
		StyleVariant:   "card",
		Enabled:        false,
		ShowOnPDP:      false,
		ShowOnCheckout: false,
		SortOrder:      20,
		IsImplemented:  false,
	},
}

func ensureDefaultPaymentMethods(db *gorm.DB) error {
	for _, seed := range defaultPaymentMethodSeeds {
		var existing models.PaymentMethodConfig
		err := db.Where("code = ?", seed.Code).First(&existing).Error
		if err == nil {
			// Keep backend-owned implementation flag accurate if a gateway is wired up later.
			if existing.IsImplemented != seed.IsImplemented {
				updates := map[string]interface{}{"is_implemented": seed.IsImplemented}
				if !seed.IsImplemented && existing.Enabled {
					updates["enabled"] = false
				}
				_ = db.Model(&existing).Updates(updates).Error
			}
			continue
		}
		if err != gorm.ErrRecordNotFound {
			return err
		}
		row := seed
		if err := db.Create(&row).Error; err != nil {
			return err
		}
	}
	return nil
}

// Public: GET /api/v1/public/payment-methods
func (pmc *PaymentMethodController) GetPublic(c *gin.Context) {
	db := config.GetDB()
	if db == nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Database not initialized"})
		return
	}

	if err := ensureDefaultPaymentMethods(db); err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to initialize payment methods", Error: utils.PublicError(err, "internal_error")})
		return
	}

	var rows []models.PaymentMethodConfig
	if err := db.Where("enabled = ? AND is_implemented = ?", true, true).
		Order("sort_order ASC, id ASC").
		Find(&rows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to load payment methods", Error: utils.PublicError(err, "internal_error")})
		return
	}

	out := make([]models.PaymentMethodPublic, 0, len(rows))
	for i := range rows {
		out = append(out, rows[i].ToPublic())
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "OK",
		Data:    out,
	})
}

// Admin: GET /api/v1/admin/payment-methods
func (pmc *PaymentMethodController) GetAdmin(c *gin.Context) {
	db := config.GetDB()
	if db == nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Database not initialized"})
		return
	}

	if err := ensureDefaultPaymentMethods(db); err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to initialize payment methods", Error: utils.PublicError(err, "internal_error")})
		return
	}

	var rows []models.PaymentMethodConfig
	if err := db.Order("sort_order ASC, id ASC").Find(&rows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to load payment methods", Error: utils.PublicError(err, "internal_error")})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "OK",
		Data:    rows,
	})
}

type updatePaymentMethodItem struct {
	Code           string  `json:"code" binding:"required"`
	DisplayLabel   *string `json:"display_label"`
	Subtitle       *string `json:"subtitle"`
	StyleVariant   *string `json:"style_variant"`
	Enabled        *bool   `json:"enabled"`
	ShowOnPDP      *bool   `json:"show_on_pdp"`
	ShowOnCheckout *bool   `json:"show_on_checkout"`
	SortOrder      *int    `json:"sort_order"`
}

type updatePaymentMethodsRequest struct {
	Items []updatePaymentMethodItem `json:"items" binding:"required"`
}

var allowedPaymentStyleVariants = map[string]bool{
	"paypal":  true,
	"card":    true,
	"neutral": true,
}

// Admin: PUT /api/v1/admin/payment-methods
func (pmc *PaymentMethodController) UpdateAdmin(c *gin.Context) {
	var req updatePaymentMethodsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid request", Error: err.Error()})
		return
	}

	db := config.GetDB()
	if db == nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Database not initialized"})
		return
	}

	if err := ensureDefaultPaymentMethods(db); err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to initialize payment methods", Error: utils.PublicError(err, "internal_error")})
		return
	}

	err := db.Transaction(func(tx *gorm.DB) error {
		for _, item := range req.Items {
			code := strings.ToLower(strings.TrimSpace(item.Code))
			if code == "" {
				continue
			}
			var existing models.PaymentMethodConfig
			if err := tx.Where("code = ?", code).First(&existing).Error; err != nil {
				if err == gorm.ErrRecordNotFound {
					continue
				}
				return err
			}

			if item.DisplayLabel != nil {
				label := strings.TrimSpace(*item.DisplayLabel)
				if label != "" {
					if len(label) > 100 {
						label = label[:100]
					}
					existing.DisplayLabel = label
				}
			}
			if item.Subtitle != nil {
				sub := strings.TrimSpace(*item.Subtitle)
				if len(sub) > 160 {
					sub = sub[:160]
				}
				existing.Subtitle = sub
			}
			if item.StyleVariant != nil {
				sv := strings.ToLower(strings.TrimSpace(*item.StyleVariant))
				if allowedPaymentStyleVariants[sv] {
					existing.StyleVariant = sv
				}
			}
			if item.SortOrder != nil {
				existing.SortOrder = *item.SortOrder
			}
			if item.ShowOnPDP != nil {
				existing.ShowOnPDP = *item.ShowOnPDP
			}
			if item.ShowOnCheckout != nil {
				existing.ShowOnCheckout = *item.ShowOnCheckout
			}
			if item.Enabled != nil {
				if existing.IsImplemented {
					existing.Enabled = *item.Enabled
				} else {
					existing.Enabled = false
				}
			}

			if err := tx.Save(&existing).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to save payment methods", Error: utils.PublicError(err, "internal_error")})
		return
	}

	services.InvalidatePublicCaches(c.Request.Context(), "payment-methods:update", []string{"/", "/products"})

	var rows []models.PaymentMethodConfig
	if err := db.Order("sort_order ASC, id ASC").Find(&rows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Saved but failed to reload payment methods", Error: utils.PublicError(err, "internal_error")})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "Saved",
		Data:    rows,
	})
}
