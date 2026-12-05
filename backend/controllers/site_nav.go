package controllers

import (
	"encoding/json"
	"net/http"
	"sort"
	"strings"

	"kavten-backend/config"
	"kavten-backend/models"
	"kavten-backend/services"
	"kavten-backend/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type SiteNavController struct{}

func defaultSiteNavConfig() models.SiteNavConfig {
	return models.SiteNavConfig{
		HubLabel:    "Community & Help",
		HubSubtitle: "Community forum, build guides, parcel tracking & direct support",
		Items: []models.SiteNavItem{
			{
				Key:         "community",
				Label:       "Community",
				Description: "Join engine builders, share runs & get advice",
				Href:        "/forum",
				Icon:        "community",
				Placement:   "category_hub",
				Badge:       "Forum",
				Enabled:     true,
				SortOrder:   10,
			},
			{
				Key:         "guides",
				Label:       "Guides",
				Description: "Assembly tutorials, tuning tips & fuel setup",
				Href:        "/blog",
				Icon:        "guides",
				Placement:   "category_hub",
				Badge:       "",
				Enabled:     true,
				SortOrder:   20,
			},
			{
				Key:         "manuals",
				Label:       "Manuals",
				Description: "Search & download official engine PDF manuals & wiring diagrams",
				Href:        "/manuals",
				Icon:        "manuals",
				Placement:   "category_hub",
				Badge:       "PDF",
				Enabled:     true,
				SortOrder:   25,
			},
			{
				Key:         "track_order",
				Label:       "Track Order",
				Description: "Check real-time worldwide shipping & parcel status",
				Href:        "/track-order",
				Icon:        "track",
				Placement:   "category_hub",
				Badge:       "Tracking",
				Enabled:     true,
				SortOrder:   30,
			},
			{
				Key:         "contact",
				Label:       "Contact Us",
				Description: "Direct support for orders, spare parts & quotes",
				Href:        "/contact",
				Icon:        "contact",
				Placement:   "category_hub",
				Badge:       "",
				Enabled:     true,
				SortOrder:   40,
			},
			{
				Key:         "about",
				Label:       "About Us",
				Description: "Our workshop, quality testing & brand story",
				Href:        "/about",
				Icon:        "about",
				Placement:   "category_hub",
				Badge:       "",
				Enabled:     true,
				SortOrder:   50,
			},
		},
	}
}

var allowedNavIcons = map[string]bool{
	"community": true,
	"guides":    true,
	"manuals":   true,
	"track":     true,
	"contact":   true,
	"about":     true,
	"link":      true,
}

var allowedNavPlacements = map[string]bool{
	"category_hub": true,
	"category_pin": true,
	"hidden":       true,
}

func normalizeSiteNavConfig(in models.SiteNavConfig) models.SiteNavConfig {
	def := defaultSiteNavConfig()
	out := models.SiteNavConfig{
		HubLabel:    strings.TrimSpace(in.HubLabel),
		HubSubtitle: strings.TrimSpace(in.HubSubtitle),
		Items:       make([]models.SiteNavItem, 0, len(in.Items)),
	}
	if out.HubLabel == "" {
		out.HubLabel = def.HubLabel
	}
	if len(out.HubLabel) > 40 {
		out.HubLabel = out.HubLabel[:40]
	}
	if out.HubSubtitle == "" {
		out.HubSubtitle = def.HubSubtitle
	}
	if len(out.HubSubtitle) > 140 {
		out.HubSubtitle = out.HubSubtitle[:140]
	}

	seen := map[string]bool{}
	for idx, item := range in.Items {
		label := strings.TrimSpace(item.Label)
		href := strings.TrimSpace(item.Href)
		if label == "" || href == "" {
			continue
		}
		if !strings.HasPrefix(href, "/") && !strings.HasPrefix(href, "https://") && !strings.HasPrefix(href, "http://") {
			href = "/" + strings.TrimLeft(href, "/")
		}
		key := strings.ToLower(strings.TrimSpace(item.Key))
		if key == "" {
			key = strings.ToLower(strings.ReplaceAll(label, " ", "_"))
		}
		if len(key) > 40 {
			key = key[:40]
		}
		if seen[key] {
			continue
		}
		seen[key] = true

		icon := strings.ToLower(strings.TrimSpace(item.Icon))
		if !allowedNavIcons[icon] {
			icon = "link"
		}
		placement := strings.ToLower(strings.TrimSpace(item.Placement))
		if !allowedNavPlacements[placement] {
			placement = "category_hub"
		}
		desc := strings.TrimSpace(item.Description)
		if len(desc) > 140 {
			desc = desc[:140]
		}
		badge := strings.TrimSpace(item.Badge)
		if len(badge) > 24 {
			badge = badge[:24]
		}
		if len(label) > 48 {
			label = label[:48]
		}
		order := item.SortOrder
		if order == 0 {
			order = (idx + 1) * 10
		}
		out.Items = append(out.Items, models.SiteNavItem{
			Key:         key,
			Label:       label,
			Description: desc,
			Href:        href,
			Icon:        icon,
			Placement:   placement,
			Badge:       badge,
			Enabled:     item.Enabled,
			SortOrder:   order,
		})
	}

	sort.SliceStable(out.Items, func(i, j int) bool {
		return out.Items[i].SortOrder < out.Items[j].SortOrder
	})
	return out
}

func loadSiteNavConfig(db *gorm.DB) (models.SiteNavConfig, error) {
	var row models.SiteNavSetting
	err := db.First(&row, 1).Error
	if err == gorm.ErrRecordNotFound {
		cfg := defaultSiteNavConfig()
		raw, _ := json.Marshal(cfg)
		row = models.SiteNavSetting{ID: 1, Data: string(raw)}
		if createErr := db.Create(&row).Error; createErr != nil {
			return cfg, nil
		}
		return cfg, nil
	}
	if err != nil {
		return defaultSiteNavConfig(), err
	}
	if strings.TrimSpace(row.Data) == "" {
		return defaultSiteNavConfig(), nil
	}
	var parsed models.SiteNavConfig
	if unmarshalErr := json.Unmarshal([]byte(row.Data), &parsed); unmarshalErr != nil {
		return defaultSiteNavConfig(), nil
	}
	return normalizeSiteNavConfig(parsed), nil
}

// Public: GET /api/v1/public/site-nav
func (snc *SiteNavController) GetPublic(c *gin.Context) {
	db := config.GetDB()
	if db == nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Database not initialized"})
		return
	}

	cfg, err := loadSiteNavConfig(db)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to load site navigation", Error: utils.PublicError(err, "internal_error")})
		return
	}

	active := make([]models.SiteNavItem, 0, len(cfg.Items))
	for _, item := range cfg.Items {
		if item.Enabled && item.Placement != "hidden" {
			active = append(active, item)
		}
	}
	cfg.Items = active

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "OK",
		Data:    cfg,
	})
}

// Admin: GET /api/v1/admin/site-nav
func (snc *SiteNavController) GetAdmin(c *gin.Context) {
	db := config.GetDB()
	if db == nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Database not initialized"})
		return
	}

	cfg, err := loadSiteNavConfig(db)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to load site navigation", Error: utils.PublicError(err, "internal_error")})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "OK",
		Data:    cfg,
	})
}

// Admin: PUT /api/v1/admin/site-nav
func (snc *SiteNavController) UpdateAdmin(c *gin.Context) {
	var req models.SiteNavConfig
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid request", Error: err.Error()})
		return
	}

	db := config.GetDB()
	if db == nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Database not initialized"})
		return
	}

	normalized := normalizeSiteNavConfig(req)
	raw, err := json.Marshal(normalized)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to encode navigation config", Error: utils.PublicError(err, "internal_error")})
		return
	}

	row := models.SiteNavSetting{ID: 1, Data: string(raw)}
	if err := db.Save(&row).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to save site navigation", Error: utils.PublicError(err, "internal_error")})
		return
	}

	services.InvalidatePublicCaches(c.Request.Context(), "site-nav:update", []string{"/", "/products"})

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "Saved",
		Data:    normalized,
	})
}
