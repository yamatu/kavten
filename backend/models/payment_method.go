package models

import "time"

// PaymentMethodConfig stores storefront payment method display & ordering
// configuration so the product page and checkout can render active payment
// options dynamically and new gateways (e.g., LianLian Pay credit card) can be
// plugged in cleanly without hard-coding buttons in the storefront.
type PaymentMethodConfig struct {
	ID uint `json:"id" gorm:"primaryKey"`

	// Stable machine identifier (e.g., "paypal", "lianlian_card").
	Code string `json:"code" gorm:"uniqueIndex;size:40;not null"`

	// Internal / admin-facing name (e.g., "PayPal", "LianLian Pay (Credit / Debit Card)").
	Name string `json:"name" gorm:"size:80;not null"`

	// Button label displayed on the storefront (e.g., "Pay with PayPal").
	DisplayLabel string `json:"display_label" gorm:"size:100;not null"`

	// Optional short hint / card network caption (e.g., "Visa, Mastercard & major cards").
	Subtitle string `json:"subtitle" gorm:"size:160;default:''"`

	// Functional grouping: "express" | "card" | "wallet" | "bank".
	Category string `json:"category" gorm:"size:32;default:'express'"`

	// Visual icon identifier resolved by the storefront button primitive:
	// "paypal" | "credit_card" | "wallet" | "bank".
	IconKey string `json:"icon_key" gorm:"size:32;default:'card'"`

	// Visual button theme token resolved by the storefront button primitive:
	// "paypal" | "card" | "neutral".
	StyleVariant string `json:"style_variant" gorm:"size:32;default:'neutral'"`

	// Whether this method is active for customers. Only allowed when IsImplemented is true.
	Enabled bool `json:"enabled" gorm:"default:false"`

	// Whether this method displays as an express/direct payment button on product detail pages.
	ShowOnPDP bool `json:"show_on_pdp" gorm:"default:true"`

	// Whether this method displays during checkout.
	ShowOnCheckout bool `json:"show_on_checkout" gorm:"default:true"`

	// Ascending display order.
	SortOrder int `json:"sort_order" gorm:"default:10"`

	// Backend-owned flag indicating whether payment processing is implemented.
	// Unimplemented future gateways (such as LianLian Pay before credentials/API
	// integration) stay visible in admin as reserved slots but cannot be enabled
	// on the public storefront yet.
	IsImplemented bool `json:"is_implemented" gorm:"default:false"`

	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// PaymentMethodPublic is the sanitized storefront payload returned by
// GET /api/v1/public/payment-methods.
type PaymentMethodPublic struct {
	Code           string `json:"code"`
	Name           string `json:"name"`
	DisplayLabel   string `json:"display_label"`
	Subtitle       string `json:"subtitle"`
	Category       string `json:"category"`
	IconKey        string `json:"icon_key"`
	StyleVariant   string `json:"style_variant"`
	ShowOnPDP      bool   `json:"show_on_pdp"`
	ShowOnCheckout bool   `json:"show_on_checkout"`
	SortOrder      int    `json:"sort_order"`
}

func (m *PaymentMethodConfig) ToPublic() PaymentMethodPublic {
	return PaymentMethodPublic{
		Code:           m.Code,
		Name:           m.Name,
		DisplayLabel:   m.DisplayLabel,
		Subtitle:       m.Subtitle,
		Category:       m.Category,
		IconKey:        m.IconKey,
		StyleVariant:   m.StyleVariant,
		ShowOnPDP:      m.ShowOnPDP,
		ShowOnCheckout: m.ShowOnCheckout,
		SortOrder:      m.SortOrder,
	}
}
