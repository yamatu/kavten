package models

import (
	"encoding/json"
	"strings"
	"time"
)

// ProductManual stores downloadable technical documentation (operating manuals,
// wiring diagrams, base assembly leaflets, RC chassis guides) that can be
// searched on /manuals, attached to one or more products, and included in
// post-purchase emails when a customer orders a matched product.
type ProductManual struct {
	ID            uint      `json:"id" gorm:"primaryKey"`
	Slug          string    `json:"slug" gorm:"size:191;uniqueIndex;not null"`
	Title         string    `json:"title" gorm:"size:255;not null"`
	Brand         string    `json:"brand" gorm:"size:80;index;not null;default:'TOYAN'"`
	ModelCode     string    `json:"model_code" gorm:"size:120;index;not null"`
	ModelGroup    string    `json:"model_group" gorm:"size:80;index;not null"`
	Aliases       string    `json:"aliases" gorm:"type:text"`
	DocType       string    `json:"doc_type" gorm:"size:32;index;not null;default:'manual'"` // manual | wiring | base | vehicle
	FuelType      string    `json:"fuel_type" gorm:"size:32;index;not null;default:'nitro'"` // gasoline | nitro | rotary | accessory
	Language      string    `json:"language" gorm:"size:12;index;not null;default:'EN'"`     // EN | CN
	Pages         int       `json:"pages" gorm:"default:0"`
	FileSizeBytes int64     `json:"file_size_bytes" gorm:"default:0"`
	FileURL       string    `json:"file_url" gorm:"size:500;not null"`
	Summary       string    `json:"summary" gorm:"type:text"`
	KeySpecs      string    `json:"-" gorm:"type:json"`
	DownloadCount int64     `json:"download_count" gorm:"default:0"`
	SortOrder     int       `json:"sort_order" gorm:"index;default:100"`
	IsActive      bool      `json:"is_active" gorm:"index;default:true"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

func (ProductManual) TableName() string {
	return "product_manuals"
}

// ProductManualLink maps a manual to a product (many-to-many).
type ProductManualLink struct {
	ID        uint      `json:"id" gorm:"primaryKey"`
	ProductID uint      `json:"product_id" gorm:"not null;index;uniqueIndex:idx_product_manual_pair"`
	ManualID  uint      `json:"manual_id" gorm:"not null;index;uniqueIndex:idx_product_manual_pair"`
	IsPrimary bool      `json:"is_primary" gorm:"default:true"`
	SortOrder int       `json:"sort_order" gorm:"default:0"`
	CreatedAt time.Time `json:"created_at"`
}

func (ProductManualLink) TableName() string {
	return "product_manual_links"
}

// ManualProductRef is a compact linked-product summary returned alongside a manual.
type ManualProductRef struct {
	ID       uint    `json:"id"`
	SKU      string  `json:"sku"`
	Name     string  `json:"name"`
	Slug     string  `json:"slug"`
	Brand    string  `json:"brand"`
	Price    float64 `json:"price"`
	ImageURL string  `json:"image_url,omitempty"`
}

// ProductManualSummary is the public/API DTO for a manual (used on PDPs, /manuals, and emails).
type ProductManualSummary struct {
	ID            uint               `json:"id"`
	Slug          string             `json:"slug"`
	Title         string             `json:"title"`
	Brand         string             `json:"brand"`
	ModelCode     string             `json:"model_code"`
	ModelGroup    string             `json:"model_group"`
	Aliases       string             `json:"aliases,omitempty"`
	DocType       string             `json:"doc_type"`
	FuelType      string             `json:"fuel_type"`
	Language      string             `json:"language"`
	Pages         int                `json:"pages"`
	FileSizeBytes int64              `json:"file_size_bytes"`
	FileURL       string             `json:"file_url"`
	DownloadURL   string             `json:"download_url"`
	PreviewURL    string             `json:"preview_url"`
	Summary       string             `json:"summary"`
	KeySpecs      map[string]string  `json:"key_specs,omitempty"`
	DownloadCount int64              `json:"download_count"`
	SortOrder     int                `json:"sort_order"`
	Products      []ManualProductRef `json:"products,omitempty"`
}

// ToSummary converts a ProductManual row into a public DTO.
func (m ProductManual) ToSummary() ProductManualSummary {
	var specs map[string]string
	if raw := strings.TrimSpace(m.KeySpecs); raw != "" {
		_ = json.Unmarshal([]byte(raw), &specs)
	}
	return ProductManualSummary{
		ID:            m.ID,
		Slug:          m.Slug,
		Title:         m.Title,
		Brand:         m.Brand,
		ModelCode:     m.ModelCode,
		ModelGroup:    m.ModelGroup,
		Aliases:       m.Aliases,
		DocType:       m.DocType,
		FuelType:      m.FuelType,
		Language:      m.Language,
		Pages:         m.Pages,
		FileSizeBytes: m.FileSizeBytes,
		FileURL:       m.FileURL,
		DownloadURL:   "/api/v1/public/manuals/" + m.Slug + "/download",
		PreviewURL:    "/api/v1/public/manuals/" + m.Slug + "/download?inline=1",
		Summary:       m.Summary,
		KeySpecs:      specs,
		DownloadCount: m.DownloadCount,
		SortOrder:     m.SortOrder,
	}
}
