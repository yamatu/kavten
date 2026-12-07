package models

import (
	"time"
)

// Customer represents a registered customer/user
type Customer struct {
	ID       uint   `json:"id" gorm:"primaryKey"`
	Email    string `json:"email" gorm:"size:255;uniqueIndex;not null"`
	Password string `json:"-" gorm:"size:255;not null"` // Never expose password in JSON
	FullName string `json:"full_name" gorm:"size:255;not null"`
	Phone    string `json:"phone" gorm:"size:50"`
	Company  string `json:"company" gorm:"size:255"`

	// Address information
	Address    string `json:"address" gorm:"type:text"`
	City       string `json:"city" gorm:"size:100"`
	State      string `json:"state" gorm:"size:100"`
	Country    string `json:"country" gorm:"size:100"`
	PostalCode string `json:"postal_code" gorm:"size:20"`

	// Public community identity. DisplayName is unique (NULL allowed for legacy rows).
	DisplayName *string `json:"display_name" gorm:"size:40;uniqueIndex"`
	AvatarURL   string  `json:"avatar_url" gorm:"size:500"`
	Bio         string  `json:"bio" gorm:"size:300"`
	ForumBanned bool    `json:"forum_banned" gorm:"default:false"`
	GoogleID    *string `json:"google_id,omitempty" gorm:"size:128;uniqueIndex"`

	// Account status
	IsActive         bool       `json:"is_active" gorm:"default:true;index"`
	IsVerified       bool       `json:"is_verified" gorm:"default:false"`
	MarketingOptIn   bool       `json:"marketing_opt_in" gorm:"default:false;index"`
	MarketingOptInAt *time.Time `json:"marketing_opt_in_at"`

	// Metadata
	LastLoginAt *time.Time `json:"last_login_at"`
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`

	// Relations
	Orders  []Order  `json:"orders,omitempty" gorm:"foreignKey:CustomerID"`
	Tickets []Ticket `json:"tickets,omitempty" gorm:"foreignKey:CustomerID"`
}

// CustomerRegisterRequest represents the registration payload
type CustomerRegisterRequest struct {
	Email          string `json:"email" binding:"required,email"`
	EmailCode      string `json:"email_code"`
	Password       string `json:"password" binding:"required,min=6"`
	FullName       string `json:"full_name"`
	DisplayName    string `json:"display_name"`
	Phone          string `json:"phone"`
	Company        string `json:"company"`
	MarketingOptIn bool   `json:"marketing_opt_in"`
}

// CustomerLoginRequest represents the login payload
type CustomerLoginRequest struct {
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required"`
}

// CustomerLoginResponse represents the login response
type CustomerLoginResponse struct {
	Token    string   `json:"token"`
	Customer Customer `json:"customer"`
}

// CustomerProfileUpdateRequest represents profile update payload
type CustomerProfileUpdateRequest struct {
	FullName       string `json:"full_name"`
	Phone          string `json:"phone"`
	Company        string `json:"company"`
	Address        string `json:"address"`
	City           string `json:"city"`
	State          string `json:"state"`
	Country        string `json:"country"`
	PostalCode     string `json:"postal_code"`
	MarketingOptIn *bool  `json:"marketing_opt_in"`
}

// CustomerCommunityProfileRequest updates the public forum identity.
type CustomerCommunityProfileRequest struct {
	DisplayName string `json:"display_name"`
	AvatarURL   string `json:"avatar_url"`
	Bio         string `json:"bio"`
}

// CustomerPasswordChangeRequest represents password change payload
type CustomerPasswordChangeRequest struct {
	OldPassword string `json:"old_password" binding:"required"`
	NewPassword string `json:"new_password" binding:"required,min=6"`
}
