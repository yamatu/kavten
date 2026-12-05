package models

import "time"

// Stock notification statuses.
const (
	StockNotifyPending = "pending" // waiting for the product to come back in stock
	StockNotifySent    = "sent"    // back-in-stock email delivered
	StockNotifyFailed  = "failed"  // gave up after repeated send errors
)

// StockNotification is a shopper's "notify me when back in stock" request for
// a sold-out product (optionally a specific configuration). Each request is
// emailed once, after the product is purchasable again.
type StockNotification struct {
	ID         uint       `json:"id" gorm:"primaryKey"`
	ProductID  uint       `json:"product_id" gorm:"not null;index:idx_stock_notify_product_status,priority:1"`
	VariantID  *uint      `json:"variant_id" gorm:"index"`
	Email      string     `json:"email" gorm:"size:255;not null;index"`
	Locale     string     `json:"locale" gorm:"size:10"`
	Status     string     `json:"status" gorm:"size:20;not null;default:'pending';index:idx_stock_notify_product_status,priority:2"`
	Attempts   int        `json:"attempts" gorm:"default:0"`
	LastError  string     `json:"last_error" gorm:"size:500"`
	NotifiedAt *time.Time `json:"notified_at"`
	IPAddress  string     `json:"-" gorm:"size:64"`
	CreatedAt  time.Time  `json:"created_at"`
	UpdatedAt  time.Time  `json:"updated_at"`
}
