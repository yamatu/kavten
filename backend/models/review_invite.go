package models

import "time"

// ReviewInvite represents a signed, expiring review link tied to a real paid/delivered order.
// Only the SHA-256 hex digest of the raw token is stored in the database.
type ReviewInvite struct {
	ID            uint       `json:"id" gorm:"primaryKey"`
	TokenHash     string     `json:"-" gorm:"size:64;uniqueIndex;not null"`
	OrderID       uint       `json:"order_id" gorm:"not null;index"`
	Order         *Order     `json:"order,omitempty" gorm:"foreignKey:OrderID"`
	CustomerEmail string     `json:"customer_email" gorm:"size:255;not null;index"`
	CustomerName  string     `json:"customer_name" gorm:"size:255"`
	ExpiresAt     time.Time  `json:"expires_at" gorm:"not null;index"`
	SentAt        time.Time  `json:"sent_at" gorm:"not null"`
	LastUsedAt    *time.Time `json:"last_used_at"`
	CreatedAt     time.Time  `json:"created_at"`
}
