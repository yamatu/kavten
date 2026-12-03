package models

import "time"

// Promotion is an automatic, time-boxed discount. It never rewrites the stored
// product price: the effective price is computed on read (public catalogue)
// and again when an order is priced, so ending a promotion restores the list
// price without touching product rows.
type Promotion struct {
	ID            uint       `json:"id" gorm:"primaryKey"`
	Name          string     `json:"name" gorm:"size:150;not null"`
	Label         string     `json:"label" gorm:"size:60"`                                    // public badge text, e.g. "Spring Sale"
	DiscountType  string     `json:"discount_type" gorm:"size:20;not null;default:'percent'"` // percent | fixed
	DiscountValue float64    `json:"discount_value" gorm:"type:decimal(10,2);not null"`
	Scope         string     `json:"scope" gorm:"size:20;not null;default:'products'"` // all | categories | brands | products
	Targets       string     `json:"-" gorm:"type:json"`                               // PromotionTargets
	StartsAt      *time.Time `json:"starts_at"`
	EndsAt        *time.Time `json:"ends_at" gorm:"index"`
	IsActive      bool       `json:"is_active" gorm:"default:true;index"`
	Priority      int        `json:"priority" gorm:"default:0"`
	ShowCountdown bool       `json:"show_countdown" gorm:"default:false"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
}

// PromotionTargets is stored as JSON in Promotion.Targets.
type PromotionTargets struct {
	CategoryIDs       []uint   `json:"category_ids"`
	ProductIDs        []uint   `json:"product_ids"`
	Brands            []string `json:"brands"`
	ExcludeProductIDs []uint   `json:"exclude_product_ids"`
}

// SiteMerchandising is a single-row JSON document holding the storefront
// marketing configuration (announcement bar, popup, homepage product picks).
type SiteMerchandising struct {
	ID        uint      `json:"id" gorm:"primaryKey"`
	Data      string    `json:"-" gorm:"type:json"`
	UpdatedAt time.Time `json:"updated_at"`
}
