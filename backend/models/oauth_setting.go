package models

import "time"

// OAuthSetting stores third-party OAuth login credentials (e.g. Google OAuth 2.0).
// Secrets are encrypted at rest using EncryptEmailSecret (AES-GCM).
type OAuthSetting struct {
	ID                 uint      `json:"id" gorm:"primaryKey"`
	GoogleEnabled      bool      `json:"google_enabled" gorm:"default:false"`
	GoogleClientID     string    `json:"google_client_id" gorm:"size:255;default:''"`
	GoogleClientSecret string    `json:"-" gorm:"type:text"`
	CreatedAt          time.Time `json:"created_at"`
	UpdatedAt          time.Time `json:"updated_at"`
}

// GoogleOAuthAdminView is safe to return to the admin UI (never exposes the raw client secret).
type GoogleOAuthAdminView struct {
	GoogleEnabled         bool   `json:"google_enabled"`
	GoogleClientID        string `json:"google_client_id"`
	HasGoogleClientSecret bool   `json:"has_google_client_secret"`
	AuthorizedOrigin      string `json:"authorized_origin"`
	RedirectURI           string `json:"redirect_uri"`
}
