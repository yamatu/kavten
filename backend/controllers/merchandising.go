package controllers

import (
	"context"
	"encoding/json"
	"errors"
	"math"
	"net/http"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"kavten-backend/config"
	"kavten-backend/models"
	"kavten-backend/services"
	"kavten-backend/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// MerchandisingController manages promotions, the announcement bar / popup and
// the homepage product picks, plus the admin category board.
type MerchandisingController struct{}

// ---------------------------------------------------------------------------
// Settings document
// ---------------------------------------------------------------------------

type MerchAnnouncement struct {
	Enabled     bool       `json:"enabled"`
	Text        string     `json:"text"`
	LinkURL     string     `json:"link_url"`
	LinkText    string     `json:"link_text"`
	CouponCode  string     `json:"coupon_code"`
	Background  string     `json:"background"`
	TextColor   string     `json:"text_color"`
	Dismissible bool       `json:"dismissible"`
	CountdownTo *time.Time `json:"countdown_to"`
	StartsAt    *time.Time `json:"starts_at"`
	EndsAt      *time.Time `json:"ends_at"`
}

type MerchPopup struct {
	Enabled       bool       `json:"enabled"`
	Title         string     `json:"title"`
	Body          string     `json:"body"`
	ImageURL      string     `json:"image_url"`
	CouponCode    string     `json:"coupon_code"`
	ButtonText    string     `json:"button_text"`
	ButtonURL     string     `json:"button_url"`
	DelaySeconds  int        `json:"delay_seconds"`
	FrequencyDays int        `json:"frequency_days"`
	Pages         string     `json:"pages"` // all | home
	StartsAt      *time.Time `json:"starts_at"`
	EndsAt        *time.Time `json:"ends_at"`
	Version       int        `json:"version"`
}

type MerchProductBlock struct {
	Enabled    bool   `json:"enabled"`
	Title      string `json:"title"`
	Subtitle   string `json:"subtitle"`
	Mode       string `json:"mode"` // sale: auto | manual
	ProductIDs []uint `json:"product_ids"`
	Limit      int    `json:"limit"`
}

type MerchHome struct {
	HeroProductIDs []uint            `json:"hero_product_ids"`
	FanFavourites  MerchProductBlock `json:"fan_favourites"`
	Sale           MerchProductBlock `json:"sale"`
	ShelfPins      map[string][]uint `json:"shelf_pins"`
}

type MerchSettings struct {
	Announcement MerchAnnouncement `json:"announcement"`
	Popup        MerchPopup        `json:"popup"`
	Home         MerchHome         `json:"home"`
}

func defaultMerchSettings() MerchSettings {
	return MerchSettings{
		Announcement: MerchAnnouncement{Background: "#1f1b18", TextColor: "#ffffff", Dismissible: true},
		Popup:        MerchPopup{DelaySeconds: 8, FrequencyDays: 7, Pages: "all", ButtonText: "Shop the sale", ButtonURL: "/products"},
		Home: MerchHome{
			FanFavourites: MerchProductBlock{Enabled: true, Title: "Fan favourites", Subtitle: "The engines and kits our customers come back for.", Limit: 8},
			Sale:          MerchProductBlock{Enabled: true, Title: "On sale now", Subtitle: "Limited-time prices on selected engines and kits.", Mode: "auto", Limit: 8},
			ShelfPins:     map[string][]uint{},
		},
	}
}

const merchSettingsRowID = 1

func loadMerchSettings(db *gorm.DB) (MerchSettings, *models.SiteMerchandising) {
	s := defaultMerchSettings()
	var row models.SiteMerchandising
	if err := db.First(&row, merchSettingsRowID).Error; err != nil {
		return s, nil
	}
	if strings.TrimSpace(row.Data) != "" {
		_ = json.Unmarshal([]byte(row.Data), &s)
	}
	if s.Home.ShelfPins == nil {
		s.Home.ShelfPins = map[string][]uint{}
	}
	return s, &row
}

var (
	hexColorRe   = regexp.MustCompile(`^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$`)
	couponCodeRe = regexp.MustCompile(`^[A-Za-z0-9_-]{1,50}$`)
)

func clampStr(s string, n int) string {
	s = strings.TrimSpace(s)
	r := []rune(s)
	if len(r) > n {
		return string(r[:n])
	}
	return s
}

// cleanLink accepts site-relative paths and http(s) URLs only.
func cleanLink(s string) (string, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return "", nil
	}
	if strings.HasPrefix(s, "/") && !strings.HasPrefix(s, "//") {
		return clampStr(s, 500), nil
	}
	if strings.HasPrefix(s, "https://") || strings.HasPrefix(s, "http://") {
		return clampStr(s, 500), nil
	}
	return "", errors.New("links must start with / or https://")
}

func uniqIDs(ids []uint, max int) []uint {
	seen := map[uint]bool{}
	out := make([]uint, 0, len(ids))
	for _, id := range ids {
		if id == 0 || seen[id] {
			continue
		}
		seen[id] = true
		out = append(out, id)
		if max > 0 && len(out) >= max {
			break
		}
	}
	return out
}

func clampInt(v, lo, hi, def int) int {
	if v == 0 {
		return def
	}
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}

func (s *MerchSettings) normalize() error {
	a := &s.Announcement
	a.Text = clampStr(a.Text, 200)
	a.LinkText = clampStr(a.LinkText, 40)
	a.CouponCode = strings.ToUpper(clampStr(a.CouponCode, 50))
	var err error
	if a.LinkURL, err = cleanLink(a.LinkURL); err != nil {
		return errors.New("announcement: " + err.Error())
	}
	if a.CouponCode != "" && !couponCodeRe.MatchString(a.CouponCode) {
		return errors.New("announcement: coupon code may only contain letters, digits, - and _")
	}
	if !hexColorRe.MatchString(a.Background) {
		a.Background = "#1f1b18"
	}
	if !hexColorRe.MatchString(a.TextColor) {
		a.TextColor = "#ffffff"
	}
	if a.Enabled && a.Text == "" {
		return errors.New("announcement: text is required when the bar is enabled")
	}

	p := &s.Popup
	p.Title = clampStr(p.Title, 120)
	p.Body = clampStr(p.Body, 600)
	p.ButtonText = clampStr(p.ButtonText, 40)
	p.CouponCode = strings.ToUpper(clampStr(p.CouponCode, 50))
	if p.ButtonURL, err = cleanLink(p.ButtonURL); err != nil {
		return errors.New("popup: " + err.Error())
	}
	if p.ImageURL, err = cleanLink(p.ImageURL); err != nil {
		return errors.New("popup image: " + err.Error())
	}
	if p.CouponCode != "" && !couponCodeRe.MatchString(p.CouponCode) {
		return errors.New("popup: coupon code may only contain letters, digits, - and _")
	}
	if p.Pages != "home" {
		p.Pages = "all"
	}
	if p.DelaySeconds < 0 {
		p.DelaySeconds = 0
	}
	if p.DelaySeconds > 120 {
		p.DelaySeconds = 120
	}
	if p.FrequencyDays < 0 {
		p.FrequencyDays = 0
	}
	if p.FrequencyDays > 365 {
		p.FrequencyDays = 365
	}
	if p.Enabled && p.Title == "" {
		return errors.New("popup: title is required when the popup is enabled")
	}

	h := &s.Home
	h.HeroProductIDs = uniqIDs(h.HeroProductIDs, 3)
	h.FanFavourites.Title = clampStr(h.FanFavourites.Title, 80)
	h.FanFavourites.Subtitle = clampStr(h.FanFavourites.Subtitle, 200)
	h.FanFavourites.ProductIDs = uniqIDs(h.FanFavourites.ProductIDs, 48)
	h.FanFavourites.Limit = clampInt(h.FanFavourites.Limit, 4, 24, 8)
	h.Sale.Title = clampStr(h.Sale.Title, 80)
	h.Sale.Subtitle = clampStr(h.Sale.Subtitle, 200)
	h.Sale.ProductIDs = uniqIDs(h.Sale.ProductIDs, 48)
	h.Sale.Limit = clampInt(h.Sale.Limit, 4, 24, 8)
	if h.Sale.Mode != "manual" {
		h.Sale.Mode = "auto"
	}
	pins := map[string][]uint{}
	for k, ids := range h.ShelfPins {
		if _, err := strconv.ParseUint(k, 10, 32); err != nil {
			continue
		}
		if ids = uniqIDs(ids, 10); len(ids) > 0 {
			pins[k] = ids
		}
	}
	h.ShelfPins = pins
	return nil
}

func saveMerchSettings(db *gorm.DB, s MerchSettings) error {
	raw, err := json.Marshal(s)
	if err != nil {
		return err
	}
	row := models.SiteMerchandising{ID: merchSettingsRowID, Data: string(raw), UpdatedAt: time.Now()}
	return db.Save(&row).Error
}

func invalidateMerchCaches(reason string) {
	services.InvalidatePromotionCache()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	services.InvalidatePublicCaches(ctx, reason, []string{"/", "/products"})
	// Product pages are ISR-cached for an hour; refresh them so a new or ended
	// promotion shows on every product page right away, not an hour later.
	services.TriggerNextRevalidate(nil, []string{"/", "/products", "/deals"}, true)
}

func liveWindow(starts, ends *time.Time, now time.Time) bool {
	if starts != nil && now.Before(*starts) {
		return false
	}
	if ends != nil && !now.Before(*ends) {
		return false
	}
	return true
}

// ---------------------------------------------------------------------------
// Public pricing helpers
// ---------------------------------------------------------------------------

func isPublicRequest(c *gin.Context) bool {
	return strings.Contains(c.FullPath(), "/public/")
}

// applyPublicPricing hides internal cost data and applies the best live
// promotion to the product and its configurations.
func applyPublicPricing(db *gorm.DB, resp *ProductResponse) {
	resp.CostPrice = nil
	if resp.Price <= 0 {
		return
	}
	inheritVariantComparePrice(resp)
	promo, price := services.BestPromotion(db, resp.ID, resp.CategoryID, resp.Brand, resp.Price)
	if promo == nil {
		return
	}
	base := resp.Price
	if resp.ComparePrice == nil || *resp.ComparePrice < base {
		cp := base
		resp.ComparePrice = &cp
	}
	resp.Price = price
	resp.Promotion = promo.Badge(base, price)
	if len(resp.Variants) > 0 {
		vs := make([]models.ProductVariant, len(resp.Variants))
		copy(vs, resp.Variants)
		for i := range vs {
			v := &vs[i]
			if v.Price <= 0 {
				continue
			}
			np := promo.DiscountedPrice(v.Price)
			if np >= v.Price {
				continue
			}
			if v.ComparePrice == nil || *v.ComparePrice < v.Price {
				cp := v.Price
				v.ComparePrice = &cp
			}
			v.Price = np
		}
		resp.Variants = vs
	}
}

// inheritVariantComparePrice: a sale set on the product itself ("was $399.99,
// now $199.99") also covers its configurations that have no reference price of
// their own. Without this the product page selects a configuration and the
// discount the listing advertised disappears. Every configuration keeps the
// same saving amount, so the base model shows exactly the advertised discount
// and upgrades are never overstated. A compare price set on the configuration
// always wins.
func inheritVariantComparePrice(resp *ProductResponse) {
	if resp.ComparePrice == nil || *resp.ComparePrice <= resp.Price || len(resp.Variants) == 0 {
		return
	}
	saving := *resp.ComparePrice - resp.Price
	vs := make([]models.ProductVariant, len(resp.Variants))
	copy(vs, resp.Variants)
	for i := range vs {
		v := &vs[i]
		if v.Price <= 0 || (v.ComparePrice != nil && *v.ComparePrice > v.Price) {
			continue
		}
		cp := math.Round((v.Price+saving)*100) / 100
		v.ComparePrice = &cp
	}
	resp.Variants = vs
}

func cardPreloads(db *gorm.DB) *gorm.DB {
	q := db.Preload("Translations")
	if hasImagesTable() {
		q = q.Preload("Images", func(db *gorm.DB) *gorm.DB { return db.Order("sort_order ASC, id ASC") })
	}
	return q
}

// publicProductsByIDs returns active products in the given order with public pricing.
func publicProductsByIDs(db *gorm.DB, ids []uint) []ProductResponse {
	if len(ids) == 0 {
		return []ProductResponse{}
	}
	var rows []models.Product
	cardPreloads(db).Where("id IN ? AND is_active = ?", ids, true).Find(&rows)
	byID := map[uint]models.Product{}
	for _, r := range rows {
		byID[r.ID] = r
	}
	out := make([]ProductResponse, 0, len(ids))
	for _, id := range ids {
		if p, ok := byID[id]; ok {
			resp := convertToProductResponse(p)
			applyPublicPricing(db, &resp)
			out = append(out, resp)
		}
	}
	return out
}

// fanFavouriteIDs keeps the curated order, then appends any other featured
// product (is_featured stays the membership flag shown as "Pick" on cards).
func fanFavouriteIDs(db *gorm.DB, s MerchSettings, includeInactive bool) []uint {
	var featured []uint
	q := db.Model(&models.Product{}).Where("is_featured = ?", true)
	if !includeInactive {
		q = q.Where("is_active = ?", true)
	}
	q.Order("id DESC").Pluck("id", &featured)
	set := map[uint]bool{}
	for _, id := range featured {
		set[id] = true
	}
	out := []uint{}
	for _, id := range s.Home.FanFavourites.ProductIDs {
		if set[id] {
			out = append(out, id)
			delete(set, id)
		}
	}
	for _, id := range featured {
		if set[id] {
			out = append(out, id)
		}
	}
	return out
}

func isOnSale(p ProductResponse) bool {
	return p.Price > 0 && p.ComparePrice != nil && *p.ComparePrice > p.Price
}

// saleCandidates returns every currently discounted product (live promotions
// plus manual compare prices), biggest discount first. Capped at 300 rows.
func saleCandidates(db *gorm.DB) []ProductResponse {
	q := db.Model(&models.Product{}).Where("is_active = ? AND price > 0", true)
	conds := []string{"compare_price > price"}
	args := []interface{}{}
	scopeAll := false
	for _, p := range services.LivePromotions(db) {
		cats, prods, brands := p.TargetSets()
		switch p.Scope {
		case "all":
			scopeAll = true
		case "categories":
			if len(cats) > 0 {
				conds = append(conds, "category_id IN ?")
				args = append(args, cats)
			}
		case "products":
			if len(prods) > 0 {
				conds = append(conds, "id IN ?")
				args = append(args, prods)
			}
		case "brands":
			if len(brands) > 0 {
				conds = append(conds, "LOWER(brand) IN ?")
				args = append(args, brands)
			}
		}
	}
	if !scopeAll {
		q = q.Where("("+strings.Join(conds, " OR ")+")", args...)
	}
	var ids []uint
	q.Order("is_featured DESC, view_count DESC, id DESC").Limit(300).Pluck("id", &ids)
	candidates := publicProductsByIDs(db, ids)
	out := make([]ProductResponse, 0, len(candidates))
	for _, p := range candidates {
		if isOnSale(p) {
			out = append(out, p)
		}
	}
	sort.SliceStable(out, func(i, j int) bool {
		pi := (*out[i].ComparePrice - out[i].Price) / *out[i].ComparePrice
		pj := (*out[j].ComparePrice - out[j].Price) / *out[j].ComparePrice
		return pi > pj
	})
	return out
}

// saleProducts picks the homepage sale shelf: the manual list, or the
// biggest live discounts.
func saleProducts(db *gorm.DB, s MerchSettings) []ProductResponse {
	limit := s.Home.Sale.Limit
	if limit <= 0 {
		limit = 8
	}
	out := []ProductResponse{}
	if s.Home.Sale.Mode == "manual" {
		for _, p := range publicProductsByIDs(db, s.Home.Sale.ProductIDs) {
			if isOnSale(p) {
				out = append(out, p)
			}
			if len(out) >= limit {
				break
			}
		}
		return out
	}
	out = saleCandidates(db)
	if len(out) > limit {
		out = out[:limit]
	}
	return out
}

// ---------------------------------------------------------------------------
// Public endpoints
// ---------------------------------------------------------------------------

// GetPublicMerchandising returns the live announcement bar and popup.
// GET /api/v1/public/merchandising
func (mc *MerchandisingController) GetPublicMerchandising(c *gin.Context) {
	s, _ := loadMerchSettings(config.GetDB())
	now := time.Now()
	out := gin.H{
		"announcement": nil,
		"popup":        nil,
		"home": gin.H{
			"fan_favourites": gin.H{"enabled": s.Home.FanFavourites.Enabled, "title": s.Home.FanFavourites.Title, "subtitle": s.Home.FanFavourites.Subtitle},
			"sale":           gin.H{"enabled": s.Home.Sale.Enabled, "title": s.Home.Sale.Title, "subtitle": s.Home.Sale.Subtitle},
		},
	}
	if a := s.Announcement; a.Enabled && a.Text != "" && liveWindow(a.StartsAt, a.EndsAt, now) {
		if a.CountdownTo != nil && !a.CountdownTo.After(now) {
			a.CountdownTo = nil
		}
		out["announcement"] = a
	}
	if p := s.Popup; p.Enabled && p.Title != "" && liveWindow(p.StartsAt, p.EndsAt, now) {
		out["popup"] = p
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "ok", Data: out})
}

// GetHomeProducts returns the curated homepage product blocks.
// GET /api/v1/public/merchandising/home-products
func (mc *MerchandisingController) GetHomeProducts(c *gin.Context) {
	db := config.GetDB()
	s, _ := loadMerchSettings(db)

	fanIDs := fanFavouriteIDs(db, s, false)
	heroIDs := s.Home.HeroProductIDs
	heroConfigured := len(heroIDs) > 0
	if !heroConfigured {
		if len(fanIDs) >= 6 {
			heroIDs = fanIDs[1:4]
		} else if len(fanIDs) > 0 {
			heroIDs = fanIDs[:min(3, len(fanIDs))]
		}
	}
	hero := publicProductsByIDs(db, heroIDs)
	inHero := map[uint]bool{}
	for _, p := range hero {
		inHero[p.ID] = true
	}
	gridIDs := []uint{}
	for _, id := range fanIDs {
		if !inHero[id] {
			gridIDs = append(gridIDs, id)
		}
	}
	limit := s.Home.FanFavourites.Limit
	if limit <= 0 {
		limit = 8
	}
	if len(gridIDs) > limit {
		gridIDs = gridIDs[:limit]
	}
	fan := []ProductResponse{}
	if s.Home.FanFavourites.Enabled {
		fan = publicProductsByIDs(db, gridIDs)
	}
	sale := []ProductResponse{}
	if s.Home.Sale.Enabled {
		sale = saleProducts(db, s)
	}
	pins := map[string][]ProductResponse{}
	for k, ids := range s.Home.ShelfPins {
		if items := publicProductsByIDs(db, ids); len(items) > 0 {
			pins[k] = items
		}
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "ok", Data: gin.H{
		"hero": hero, "fan_favourites": fan, "sale": sale, "shelf_pins": pins,
	}})
}

// GetDeals lists every discounted product, biggest discount first.
// GET /api/v1/public/merchandising/deals?page=&page_size=
func (mc *MerchandisingController) GetDeals(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "24"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 60 {
		pageSize = 24
	}
	all := saleCandidates(config.GetDB())
	total := len(all)
	start := (page - 1) * pageSize
	items := []ProductResponse{}
	if start < total {
		end := start + pageSize
		if end > total {
			end = total
		}
		items = all[start:end]
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "ok", Data: models.PaginationResponse{
		Data: items, Page: page, PageSize: pageSize, Total: int64(total), TotalPages: (total + pageSize - 1) / pageSize,
	}})
}

// ---------------------------------------------------------------------------
// Admin: settings
// ---------------------------------------------------------------------------

func couponWarnings(db *gorm.DB, s MerchSettings) []string {
	warn := []string{}
	check := func(where, code string) {
		if code == "" {
			return
		}
		var cp models.Coupon
		if err := db.Where("code = ?", code).First(&cp).Error; err != nil {
			warn = append(warn, where+": coupon "+code+" does not exist yet - create it in Coupon Management")
			return
		}
		if !cp.IsActive {
			warn = append(warn, where+": coupon "+code+" is disabled")
		} else if cp.ExpiresAt != nil && cp.ExpiresAt.Before(time.Now()) {
			warn = append(warn, where+": coupon "+code+" has expired")
		}
	}
	if s.Announcement.Enabled {
		check("announcement", s.Announcement.CouponCode)
	}
	if s.Popup.Enabled {
		check("popup", s.Popup.CouponCode)
	}
	return warn
}

// GetSettings GET /api/v1/admin/merchandising
func (mc *MerchandisingController) GetSettings(c *gin.Context) {
	db := config.GetDB()
	s, row := loadMerchSettings(db)
	// Show the effective list: the curated order plus anything featured from
	// the product form since, so saving this page never silently drops them.
	s.Home.FanFavourites.ProductIDs = uniqIDs(fanFavouriteIDs(db, s, true), 48)
	var updatedAt *time.Time
	if row != nil {
		updatedAt = &row.UpdatedAt
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "ok", Data: gin.H{
		"settings": s, "updated_at": updatedAt, "warnings": couponWarnings(db, s),
	}})
}

// SaveSettings PUT /api/v1/admin/merchandising
func (mc *MerchandisingController) SaveSettings(c *gin.Context) {
	db := config.GetDB()
	var req MerchSettings
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid settings", Error: err.Error()})
		return
	}
	if err := req.normalize(); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: err.Error(), Error: "invalid_request"})
		return
	}
	prev, _ := loadMerchSettings(db)
	// A changed popup is shown again to visitors who dismissed the old one.
	req.Popup.Version = prev.Popup.Version
	if req.Popup.Title != prev.Popup.Title || req.Popup.Body != prev.Popup.Body || req.Popup.CouponCode != prev.Popup.CouponCode ||
		req.Popup.ImageURL != prev.Popup.ImageURL || (req.Popup.Enabled && !prev.Popup.Enabled) {
		req.Popup.Version = prev.Popup.Version + 1
	}

	err := db.Transaction(func(tx *gorm.DB) error {
		if err := saveMerchSettings(tx, req); err != nil {
			return err
		}
		// Keep is_featured (the "Pick" badge and catalogue filter) in step with
		// the curated fan favourites list.
		fan := req.Home.FanFavourites.ProductIDs
		clear := tx.Model(&models.Product{}).Where("is_featured = ?", true)
		if len(fan) > 0 {
			clear = clear.Where("id NOT IN ?", fan)
		}
		if err := clear.UpdateColumn("is_featured", false).Error; err != nil {
			return err
		}
		if len(fan) > 0 {
			if err := tx.Model(&models.Product{}).Where("id IN ?", fan).UpdateColumn("is_featured", true).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to save settings", Error: err.Error()})
		return
	}
	invalidateMerchCaches("merchandising settings")
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Saved", Data: gin.H{
		"settings": req, "warnings": couponWarnings(db, req),
	}})
}

// ---------------------------------------------------------------------------
// Admin: promotions
// ---------------------------------------------------------------------------

type promotionDTO struct {
	ID            uint                    `json:"id"`
	Name          string                  `json:"name"`
	Label         string                  `json:"label"`
	DiscountType  string                  `json:"discount_type"`
	DiscountValue float64                 `json:"discount_value"`
	Scope         string                  `json:"scope"`
	Targets       models.PromotionTargets `json:"targets"`
	StartsAt      *time.Time              `json:"starts_at"`
	EndsAt        *time.Time              `json:"ends_at"`
	IsActive      bool                    `json:"is_active"`
	Priority      int                     `json:"priority"`
	ShowCountdown bool                    `json:"show_countdown"`
	Status        string                  `json:"status,omitempty"`
	ProductCount  int64                   `json:"product_count"`
	CreatedAt     time.Time               `json:"created_at"`
	UpdatedAt     time.Time               `json:"updated_at"`
}

func promotionStatus(p models.Promotion, now time.Time) string {
	switch {
	case !p.IsActive:
		return "disabled"
	case p.EndsAt != nil && !now.Before(*p.EndsAt):
		return "ended"
	case p.StartsAt != nil && now.Before(*p.StartsAt):
		return "scheduled"
	}
	return "live"
}

func toPromotionDTO(p models.Promotion) promotionDTO {
	return promotionDTO{
		ID: p.ID, Name: p.Name, Label: p.Label, DiscountType: p.DiscountType, DiscountValue: p.DiscountValue,
		Scope: p.Scope, Targets: services.ParsePromotionTargets(p.Targets), StartsAt: p.StartsAt, EndsAt: p.EndsAt,
		IsActive: p.IsActive, Priority: p.Priority, ShowCountdown: p.ShowCountdown, Status: promotionStatus(p, time.Now()),
		CreatedAt: p.CreatedAt, UpdatedAt: p.UpdatedAt,
	}
}

func (d *promotionDTO) toModel() (models.Promotion, error) {
	d.Name = clampStr(d.Name, 150)
	d.Label = clampStr(d.Label, 60)
	if d.Name == "" {
		return models.Promotion{}, errors.New("name is required")
	}
	if d.DiscountType != "fixed" {
		d.DiscountType = "percent"
	}
	if d.DiscountValue <= 0 {
		return models.Promotion{}, errors.New("discount must be greater than 0")
	}
	if d.DiscountType == "percent" && d.DiscountValue > 90 {
		return models.Promotion{}, errors.New("percentage discount cannot exceed 90%")
	}
	switch d.Scope {
	case "all", "categories", "brands", "products":
	default:
		return models.Promotion{}, errors.New("invalid scope")
	}
	t := d.Targets
	t.CategoryIDs = uniqIDs(t.CategoryIDs, 200)
	t.ProductIDs = uniqIDs(t.ProductIDs, 2000)
	t.ExcludeProductIDs = uniqIDs(t.ExcludeProductIDs, 2000)
	brands := []string{}
	seen := map[string]bool{}
	for _, b := range t.Brands {
		b = clampStr(b, 100)
		if b != "" && !seen[strings.ToLower(b)] {
			seen[strings.ToLower(b)] = true
			brands = append(brands, b)
		}
	}
	t.Brands = brands
	switch {
	case d.Scope == "categories" && len(t.CategoryIDs) == 0:
		return models.Promotion{}, errors.New("choose at least one category")
	case d.Scope == "brands" && len(t.Brands) == 0:
		return models.Promotion{}, errors.New("choose at least one brand")
	case d.Scope == "products" && len(t.ProductIDs) == 0:
		return models.Promotion{}, errors.New("choose at least one product")
	}
	if d.StartsAt != nil && d.EndsAt != nil && !d.EndsAt.After(*d.StartsAt) {
		return models.Promotion{}, errors.New("end time must be after start time")
	}
	raw, _ := json.Marshal(t)
	return models.Promotion{
		ID: d.ID, Name: d.Name, Label: d.Label, DiscountType: d.DiscountType, DiscountValue: d.DiscountValue,
		Scope: d.Scope, Targets: string(raw), StartsAt: d.StartsAt, EndsAt: d.EndsAt, IsActive: d.IsActive,
		Priority: d.Priority, ShowCountdown: d.ShowCountdown,
	}, nil
}

// promotionProductQuery selects the active, priced products a promotion targets.
func promotionProductQuery(db *gorm.DB, ap *services.ActivePromotion, excluded []uint) *gorm.DB {
	q := db.Model(&models.Product{}).Where("is_active = ? AND price > 0", true)
	cats, prods, brands := ap.TargetSets()
	switch ap.Scope {
	case "categories":
		q = q.Where("category_id IN ?", append(cats, 0))
	case "products":
		q = q.Where("id IN ?", append(prods, 0))
	case "brands":
		q = q.Where("LOWER(brand) IN ?", append(brands, "\x00"))
	}
	if len(excluded) > 0 {
		q = q.Where("id NOT IN ?", excluded)
	}
	return q
}

// ListPromotions GET /api/v1/admin/promotions
func (mc *MerchandisingController) ListPromotions(c *gin.Context) {
	db := config.GetDB()
	var rows []models.Promotion
	if err := db.Order("id DESC").Find(&rows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to load promotions", Error: err.Error()})
		return
	}
	children := services.CategoryChildrenMap(db)
	out := make([]promotionDTO, 0, len(rows))
	for _, r := range rows {
		d := toPromotionDTO(r)
		promotionProductQuery(db, services.ExpandPromotion(r, children), d.Targets.ExcludeProductIDs).Count(&d.ProductCount)
		out = append(out, d)
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "ok", Data: out})
}

// PreviewPromotion POST /api/v1/admin/promotions/preview
func (mc *MerchandisingController) PreviewPromotion(c *gin.Context) {
	db := config.GetDB()
	var d promotionDTO
	if err := c.ShouldBindJSON(&d); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid request", Error: err.Error()})
		return
	}
	if d.Name == "" {
		d.Name = "preview"
	}
	m, err := d.toModel()
	if err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: err.Error(), Error: "invalid_request"})
		return
	}
	ap := services.ExpandPromotion(m, services.CategoryChildrenMap(db))
	q := promotionProductQuery(db, ap, d.Targets.ExcludeProductIDs)
	var total int64
	q.Count(&total)
	var rows []models.Product
	cardPreloads(db).Where("id IN (?)", promotionProductQuery(db, ap, d.Targets.ExcludeProductIDs).Select("id")).
		Order("is_featured DESC, id DESC").Limit(12).Find(&rows)
	samples := make([]gin.H, 0, len(rows))
	for _, r := range rows {
		resp := convertToProductResponse(r)
		img := ""
		if len(resp.ImageURLs) > 0 {
			img = resp.ImageURLs[0]
		}
		samples = append(samples, gin.H{"id": r.ID, "name": r.Name, "sku": r.SKU, "image": img, "price": r.Price, "discounted_price": ap.DiscountedPrice(r.Price)})
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "ok", Data: gin.H{"product_count": total, "samples": samples}})
}

// CreatePromotion POST /api/v1/admin/promotions
func (mc *MerchandisingController) CreatePromotion(c *gin.Context) {
	var d promotionDTO
	if err := c.ShouldBindJSON(&d); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid request", Error: err.Error()})
		return
	}
	d.ID = 0
	m, err := d.toModel()
	if err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: err.Error(), Error: "invalid_request"})
		return
	}
	if err := config.GetDB().Create(&m).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to create promotion", Error: err.Error()})
		return
	}
	invalidateMerchCaches("promotion created")
	c.JSON(http.StatusCreated, models.APIResponse{Success: true, Message: "Promotion created", Data: toPromotionDTO(m)})
}

// UpdatePromotion PUT /api/v1/admin/promotions/:id
func (mc *MerchandisingController) UpdatePromotion(c *gin.Context) {
	promoID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid promotion ID", Error: "invalid_id"})
		return
	}
	db := config.GetDB()
	var existing models.Promotion
	if err := db.First(&existing, promoID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Promotion not found", Error: "not_found"})
		return
	}
	var d promotionDTO
	if err := c.ShouldBindJSON(&d); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid request", Error: err.Error()})
		return
	}
	d.ID = existing.ID
	m, err := d.toModel()
	if err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: err.Error(), Error: "invalid_request"})
		return
	}
	m.CreatedAt = existing.CreatedAt
	if err := db.Select("*").Omit("created_at").Save(&m).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to update promotion", Error: err.Error()})
		return
	}
	invalidateMerchCaches("promotion updated")
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Promotion updated", Data: toPromotionDTO(m)})
}

// DeletePromotion DELETE /api/v1/admin/promotions/:id
func (mc *MerchandisingController) DeletePromotion(c *gin.Context) {
	promoID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid promotion ID", Error: "invalid_id"})
		return
	}
	res := config.GetDB().Delete(&models.Promotion{}, promoID)
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to delete promotion", Error: res.Error.Error()})
		return
	}
	if res.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Promotion not found", Error: "not_found"})
		return
	}
	invalidateMerchCaches("promotion deleted")
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Promotion deleted"})
}

// ---------------------------------------------------------------------------
// Admin: product cards (pickers + category board)
// ---------------------------------------------------------------------------

type merchCard struct {
	ID             uint                     `json:"id"`
	SKU            string                   `json:"sku"`
	Name           string                   `json:"name"`
	Slug           string                   `json:"slug"`
	Brand          string                   `json:"brand"`
	CategoryID     uint                     `json:"category_id"`
	CategoryName   string                   `json:"category_name"`
	Image          string                   `json:"image"`
	Price          float64                  `json:"price"`
	ComparePrice   *float64                 `json:"compare_price"`
	EffectivePrice float64                  `json:"effective_price"`
	Promotion      *services.PromotionBadge `json:"promotion,omitempty"`
	PromotionName  string                   `json:"promotion_name,omitempty"`
	StockQuantity  int                      `json:"stock_quantity"`
	IsActive       bool                     `json:"is_active"`
	IsFeatured     bool                     `json:"is_featured"`
	SEONoIndex     bool                     `json:"seo_noindex"`
	VariantCount   int64                    `json:"variant_count"`
	InHero         bool                     `json:"in_hero"`
	InSale         bool                     `json:"in_sale"`
	PinnedShelves  []string                 `json:"pinned_shelves"`
	UpdatedAt      time.Time                `json:"updated_at"`
}

func buildMerchCards(db *gorm.DB, rows []models.Product, s MerchSettings) []merchCard {
	ids := make([]uint, 0, len(rows))
	for _, r := range rows {
		ids = append(ids, r.ID)
	}
	variantCounts := map[uint]int64{}
	if len(ids) > 0 {
		type vc struct {
			ProductID uint
			N         int64
		}
		var vcs []vc
		db.Model(&models.ProductVariant{}).Select("product_id, COUNT(*) AS n").Where("product_id IN ? AND is_active = ?", ids, true).Group("product_id").Scan(&vcs)
		for _, v := range vcs {
			variantCounts[v.ProductID] = v.N
		}
	}
	hero := map[uint]bool{}
	for _, id := range s.Home.HeroProductIDs {
		hero[id] = true
	}
	sale := map[uint]bool{}
	for _, id := range s.Home.Sale.ProductIDs {
		sale[id] = true
	}
	pinned := map[uint][]string{}
	for k, list := range s.Home.ShelfPins {
		for _, id := range list {
			pinned[id] = append(pinned[id], k)
		}
	}
	out := make([]merchCard, 0, len(rows))
	for _, r := range rows {
		resp := convertToProductResponse(r)
		img := ""
		if len(resp.ImageURLs) > 0 {
			img = resp.ImageURLs[0]
		}
		card := merchCard{
			ID: r.ID, SKU: r.SKU, Name: r.Name, Slug: r.Slug, Brand: r.Brand, CategoryID: r.CategoryID,
			CategoryName: r.Category.Name, Image: img, Price: r.Price, ComparePrice: r.ComparePrice,
			EffectivePrice: r.Price, StockQuantity: r.StockQuantity, IsActive: r.IsActive, IsFeatured: r.IsFeatured,
			SEONoIndex: r.SEONoIndex, VariantCount: variantCounts[r.ID], InHero: hero[r.ID], InSale: sale[r.ID],
			PinnedShelves: pinned[r.ID], UpdatedAt: r.UpdatedAt,
		}
		if card.PinnedShelves == nil {
			card.PinnedShelves = []string{}
		}
		if promo, price := services.BestPromotion(db, r.ID, r.CategoryID, r.Brand, r.Price); promo != nil {
			card.EffectivePrice = price
			card.Promotion = promo.Badge(r.Price, price)
			card.PromotionName = promo.Name
		}
		out = append(out, card)
	}
	return out
}

// LookupProducts POST /api/v1/admin/merchandising/lookup  {ids:[...]}
// Returns cards in the requested order (inactive products included, flagged).
func (mc *MerchandisingController) LookupProducts(c *gin.Context) {
	var req struct {
		IDs []uint `json:"ids"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid request", Error: err.Error()})
		return
	}
	ids := uniqIDs(req.IDs, 500)
	db := config.GetDB()
	s, _ := loadMerchSettings(db)
	var rows []models.Product
	if len(ids) > 0 {
		cardPreloads(db).Preload("Category").Where("id IN ?", ids).Find(&rows)
	}
	byID := map[uint]models.Product{}
	for _, r := range rows {
		byID[r.ID] = r
	}
	ordered := make([]models.Product, 0, len(ids))
	for _, id := range ids {
		if r, ok := byID[id]; ok {
			ordered = append(ordered, r)
		}
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "ok", Data: buildMerchCards(db, ordered, s)})
}

// Board GET /api/v1/admin/merchandising/board
// Query: category_id, include_descendants, search, status, sort, page, page_size
func (mc *MerchandisingController) Board(c *gin.Context) {
	db := config.GetDB()
	s, _ := loadMerchSettings(db)
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "48"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 200 {
		pageSize = 48
	}
	build := func() *gorm.DB {
		q := db.Model(&models.Product{})
		if cid, err := strconv.ParseUint(c.Query("category_id"), 10, 32); err == nil && cid > 0 {
			if c.DefaultQuery("include_descendants", "true") == "true" {
				ids, derr := getDescendantCategoryIDs(db, uint(cid))
				if derr == nil && len(ids) > 0 {
					q = q.Where("category_id IN ?", ids)
				} else {
					q = q.Where("category_id = ?", cid)
				}
			} else {
				q = q.Where("category_id = ?", cid)
			}
		} else if c.Query("category_id") == "uncategorized" {
			q = q.Where("category_id NOT IN (?)", db.Model(&models.Category{}).Select("id"))
		}
		if search := strings.TrimSpace(c.Query("search")); search != "" {
			q = applyProductSearchFilter(q, search)
		}
		switch c.Query("status") {
		case "active":
			q = q.Where("is_active = ?", true)
		case "inactive":
			q = q.Where("is_active = ?", false)
		case "featured":
			q = q.Where("is_featured = ?", true)
		case "on_sale":
			q = q.Where("compare_price > price")
		case "no_price":
			q = q.Where("price <= 0")
		case "no_image":
			q = q.Where("(image_urls IS NULL OR JSON_TYPE(image_urls) <> 'ARRAY' OR JSON_LENGTH(image_urls) = 0)")
			if hasImagesTable() {
				q = q.Where("id NOT IN (?)", db.Model(&models.ProductImage{}).Select("product_id"))
			}
		}
		return q
	}
	order := "id DESC"
	switch c.Query("sort") {
	case "oldest":
		order = "id ASC"
	case "price_asc":
		order = "price ASC, id DESC"
	case "price_desc":
		order = "price DESC, id DESC"
	case "name":
		order = "name ASC, id ASC"
	case "updated":
		order = "updated_at DESC, id DESC"
	case "popular":
		order = "view_count DESC, id DESC"
	}
	var total int64
	build().Count(&total)
	var rows []models.Product
	if err := cardPreloads(build()).Preload("Category").Order(order).
		Offset((page - 1) * pageSize).Limit(pageSize).Find(&rows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to load products", Error: err.Error()})
		return
	}
	totalPages := int((total + int64(pageSize) - 1) / int64(pageSize))
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "ok", Data: gin.H{
		"data": buildMerchCards(db, rows, s), "total": total, "page": page, "page_size": pageSize, "total_pages": totalPages,
	}})
}

// BoardAction POST /api/v1/admin/merchandising/board/action
// Applies a homepage / promotion action to a selection of products.
func (mc *MerchandisingController) BoardAction(c *gin.Context) {
	var req struct {
		Action      string `json:"action"`
		IDs         []uint `json:"ids"`
		ShelfID     string `json:"shelf_id"`
		PromotionID uint   `json:"promotion_id"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid request", Error: err.Error()})
		return
	}
	ids := uniqIDs(req.IDs, 500)
	if len(ids) == 0 {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "No products selected", Error: "invalid_request"})
		return
	}
	db := config.GetDB()
	s, _ := loadMerchSettings(db)
	removeIDs := func(list []uint, drop []uint) []uint {
		d := map[uint]bool{}
		for _, id := range drop {
			d[id] = true
		}
		out := []uint{}
		for _, id := range list {
			if !d[id] {
				out = append(out, id)
			}
		}
		return out
	}
	settingsChanged := true
	switch req.Action {
	case "fan_add":
		s.Home.FanFavourites.ProductIDs = uniqIDs(append(s.Home.FanFavourites.ProductIDs, ids...), 48)
	case "fan_remove":
		s.Home.FanFavourites.ProductIDs = removeIDs(s.Home.FanFavourites.ProductIDs, ids)
		db.Model(&models.Product{}).Where("id IN ?", ids).UpdateColumn("is_featured", false)
	case "hero_set":
		s.Home.HeroProductIDs = uniqIDs(ids, 3)
	case "sale_add":
		s.Home.Sale.ProductIDs = uniqIDs(append(s.Home.Sale.ProductIDs, ids...), 48)
	case "sale_remove":
		s.Home.Sale.ProductIDs = removeIDs(s.Home.Sale.ProductIDs, ids)
	case "pin_add", "pin_remove":
		if _, err := strconv.ParseUint(req.ShelfID, 10, 32); err != nil {
			c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid shelf", Error: "invalid_request"})
			return
		}
		if req.Action == "pin_add" {
			s.Home.ShelfPins[req.ShelfID] = uniqIDs(append(s.Home.ShelfPins[req.ShelfID], ids...), 10)
		} else {
			s.Home.ShelfPins[req.ShelfID] = removeIDs(s.Home.ShelfPins[req.ShelfID], ids)
		}
	case "promotion_add", "promotion_remove":
		settingsChanged = false
		var p models.Promotion
		if err := db.First(&p, req.PromotionID).Error; err != nil {
			c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Promotion not found", Error: "not_found"})
			return
		}
		t := services.ParsePromotionTargets(p.Targets)
		if p.Scope == "products" {
			if req.Action == "promotion_add" {
				t.ProductIDs = uniqIDs(append(t.ProductIDs, ids...), 2000)
			} else {
				t.ProductIDs = removeIDs(t.ProductIDs, ids)
			}
		} else {
			// Category / brand / site-wide promotions: removing excludes the
			// products, adding lifts an earlier exclusion.
			if req.Action == "promotion_remove" {
				t.ExcludeProductIDs = uniqIDs(append(t.ExcludeProductIDs, ids...), 2000)
			} else {
				t.ExcludeProductIDs = removeIDs(t.ExcludeProductIDs, ids)
			}
		}
		raw, _ := json.Marshal(t)
		if err := db.Model(&p).UpdateColumn("targets", string(raw)).Error; err != nil {
			c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to update promotion", Error: err.Error()})
			return
		}
	default:
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Unknown action", Error: "invalid_request"})
		return
	}
	if settingsChanged {
		if err := s.normalize(); err != nil {
			c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: err.Error(), Error: "invalid_request"})
			return
		}
		if err := saveMerchSettings(db, s); err != nil {
			c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to save", Error: err.Error()})
			return
		}
		if req.Action == "fan_add" {
			db.Model(&models.Product{}).Where("id IN ?", ids).UpdateColumn("is_featured", true)
		}
	}
	invalidateMerchCaches("board " + req.Action)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Updated", Data: gin.H{"settings": s}})
}

// ProductPricing GET /api/v1/admin/merchandising/products/:id/pricing
// Shows every promotion that targets the product and the resulting prices.
func (mc *MerchandisingController) ProductPricing(c *gin.Context) {
	productID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid product ID", Error: "invalid_id"})
		return
	}
	db := config.GetDB()
	var p models.Product
	if err := db.Preload("Variants", func(db *gorm.DB) *gorm.DB { return db.Order("sort_order ASC, id ASC") }).First(&p, productID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Product not found", Error: "not_found"})
		return
	}
	var rows []models.Promotion
	db.Order("priority DESC, id DESC").Find(&rows)
	children := services.CategoryChildrenMap(db)
	now := time.Now()
	matches := []gin.H{}
	for _, r := range rows {
		ap := services.ExpandPromotion(r, children)
		if !ap.Matches(p.ID, p.CategoryID, p.Brand) {
			continue
		}
		matches = append(matches, gin.H{
			"id": r.ID, "name": r.Name, "label": r.Label, "scope": r.Scope, "discount_type": r.DiscountType,
			"discount_value": r.DiscountValue, "status": promotionStatus(r, now), "starts_at": r.StartsAt, "ends_at": r.EndsAt,
			"price": ap.DiscountedPrice(p.Price),
		})
	}
	effective := p.Price
	var badge *services.PromotionBadge
	var promo *services.ActivePromotion
	if bp, price := services.BestPromotion(db, p.ID, p.CategoryID, p.Brand, p.Price); bp != nil {
		promo, effective, badge = bp, price, bp.Badge(p.Price, price)
	}
	variants := []gin.H{}
	for _, v := range p.Variants {
		ev := v.Price
		if promo != nil {
			ev = promo.DiscountedPrice(v.Price)
		}
		variants = append(variants, gin.H{"id": v.ID, "name": v.Name, "price": v.Price, "effective_price": ev, "is_active": v.IsActive})
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "ok", Data: gin.H{
		"product_id": p.ID, "price": p.Price, "compare_price": p.ComparePrice, "effective_price": effective,
		"promotion": badge, "matches": matches, "variants": variants,
	}})
}

// Brands GET /api/v1/admin/merchandising/brands - brand list for promotion targeting.
func (mc *MerchandisingController) Brands(c *gin.Context) {
	type row struct {
		Brand string `json:"brand"`
		N     int64  `json:"count"`
	}
	var rows []row
	config.GetDB().Model(&models.Product{}).Select("brand, COUNT(*) AS n").
		Where("brand <> '' AND is_active = ?", true).Group("brand").Order("n DESC").Scan(&rows)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "ok", Data: rows})
}
