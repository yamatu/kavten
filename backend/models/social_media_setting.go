package models

import "time"

// SocialMediaSetting stores the public social profile links displayed by the site.
// A blank URL disables that platform in the public footer and structured data.
type SocialMediaSetting struct {
	ID uint `json:"id" gorm:"primaryKey"`

	XURL         string `json:"x_url" gorm:"size:500;default:''"`
	FacebookURL  string `json:"facebook_url" gorm:"size:500;default:''"`
	InstagramURL string `json:"instagram_url" gorm:"size:500;default:''"`
	LinkedInURL  string `json:"linkedin_url" gorm:"size:500;default:''"`

	// Column names are pinned so GORM's initialism splitter cannot turn these
	// into you_tube_url / tik_tok_url and silently create duplicate columns.
	YouTubeURL  string `json:"youtube_url" gorm:"column:youtube_url;size:500;default:''"`
	TikTokURL   string `json:"tiktok_url" gorm:"column:tiktok_url;size:500;default:''"`
	WhatsAppURL string `json:"whatsapp_url" gorm:"column:whatsapp_url;size:500;default:''"`

	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

type SocialMediaSettingRequest struct {
	XURL         string `json:"x_url"`
	FacebookURL  string `json:"facebook_url"`
	InstagramURL string `json:"instagram_url"`
	LinkedInURL  string `json:"linkedin_url"`
	YouTubeURL   string `json:"youtube_url"`
	TikTokURL    string `json:"tiktok_url"`
	WhatsAppURL  string `json:"whatsapp_url"`
}
