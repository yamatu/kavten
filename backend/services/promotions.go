package services

import (
	"encoding/json"
	"math"
	"strings"
	"sync"
	"time"

	"kavten-backend/models"

	"gorm.io/gorm"
)

const promotionCacheTTL = 30 * time.Second

// ActivePromotion is a promotion with its targets expanded into lookup sets.
type ActivePromotion struct {
	ID            uint
	Name          string
	Label         string
	DiscountType  string
	DiscountValue float64
	Scope         string
	StartsAt      *time.Time
	EndsAt        *time.Time
	Priority      int
	ShowCountdown bool

	categorySet map[uint]bool
	productSet  map[uint]bool
	brandSet    map[string]bool
	excludeSet  map[uint]bool
}

// PromotionBadge is the public description of the promotion applied to a product.
type PromotionBadge struct {
	ID            uint       `json:"id"`
	Label         string     `json:"label"`
	DiscountType  string     `json:"discount_type"`
	DiscountValue float64    `json:"discount_value"`
	PercentOff    int        `json:"percent_off"`
	EndsAt        *time.Time `json:"ends_at,omitempty"`
	ShowCountdown bool       `json:"show_countdown"`
}

var promoCache struct {
	sync.Mutex
	loadedAt time.Time
	items    []*ActivePromotion
}

// InvalidatePromotionCache forces the next lookup to reload promotions.
func InvalidatePromotionCache() {
	promoCache.Lock()
	promoCache.loadedAt = time.Time{}
	promoCache.items = nil
	promoCache.Unlock()
}

// ParsePromotionTargets decodes the JSON targets column.
func ParsePromotionTargets(raw string) models.PromotionTargets {
	var t models.PromotionTargets
	if strings.TrimSpace(raw) != "" {
		_ = json.Unmarshal([]byte(raw), &t)
	}
	return t
}

// ExpandPromotion turns a stored promotion into an evaluable one. categoryChildren
// maps parent id -> child ids so a category target includes its subcategories.
func ExpandPromotion(p models.Promotion, categoryChildren map[uint][]uint) *ActivePromotion {
	t := ParsePromotionTargets(p.Targets)
	ap := &ActivePromotion{
		ID: p.ID, Name: p.Name, Label: p.Label, DiscountType: p.DiscountType, DiscountValue: p.DiscountValue,
		Scope: p.Scope, StartsAt: p.StartsAt, EndsAt: p.EndsAt, Priority: p.Priority, ShowCountdown: p.ShowCountdown,
		categorySet: map[uint]bool{}, productSet: map[uint]bool{}, brandSet: map[string]bool{}, excludeSet: map[uint]bool{},
	}
	var walk func(id uint)
	walk = func(id uint) {
		if ap.categorySet[id] {
			return
		}
		ap.categorySet[id] = true
		for _, kid := range categoryChildren[id] {
			walk(kid)
		}
	}
	for _, id := range t.CategoryIDs {
		walk(id)
	}
	for _, id := range t.ProductIDs {
		ap.productSet[id] = true
	}
	for _, b := range t.Brands {
		if b = strings.ToLower(strings.TrimSpace(b)); b != "" {
			ap.brandSet[b] = true
		}
	}
	for _, id := range t.ExcludeProductIDs {
		ap.excludeSet[id] = true
	}
	return ap
}

// CategoryChildrenMap loads the category tree as parent -> children.
func CategoryChildrenMap(db *gorm.DB) map[uint][]uint {
	type row struct {
		ID       uint
		ParentID *uint
	}
	var rows []row
	db.Model(&models.Category{}).Select("id, parent_id").Find(&rows)
	out := map[uint][]uint{}
	for _, r := range rows {
		if r.ParentID != nil {
			out[*r.ParentID] = append(out[*r.ParentID], r.ID)
		}
	}
	return out
}

func loadPromotions(db *gorm.DB) []*ActivePromotion {
	promoCache.Lock()
	defer promoCache.Unlock()
	if !promoCache.loadedAt.IsZero() && time.Since(promoCache.loadedAt) < promotionCacheTTL {
		return promoCache.items
	}
	var rows []models.Promotion
	// Load every enabled promotion that has not ended; start/end windows are
	// re-checked per call so a cached list never applies an expired discount.
	if err := db.Where("is_active = ? AND (ends_at IS NULL OR ends_at > ?)", true, time.Now()).
		Order("priority DESC, id ASC").Find(&rows).Error; err != nil {
		return promoCache.items
	}
	children := map[uint][]uint{}
	if len(rows) > 0 {
		children = CategoryChildrenMap(db)
	}
	items := make([]*ActivePromotion, 0, len(rows))
	for _, r := range rows {
		items = append(items, ExpandPromotion(r, children))
	}
	promoCache.items = items
	promoCache.loadedAt = time.Now()
	return items
}

// LiveAt reports whether the promotion's schedule covers t.
func (p *ActivePromotion) LiveAt(t time.Time) bool {
	if p.StartsAt != nil && t.Before(*p.StartsAt) {
		return false
	}
	if p.EndsAt != nil && !t.Before(*p.EndsAt) {
		return false
	}
	return true
}

// Matches reports whether the promotion targets the given product.
func (p *ActivePromotion) Matches(productID, categoryID uint, brand string) bool {
	if p.excludeSet[productID] {
		return false
	}
	switch p.Scope {
	case "all":
		return true
	case "categories":
		return p.categorySet[categoryID]
	case "brands":
		return p.brandSet[strings.ToLower(strings.TrimSpace(brand))]
	case "products":
		return p.productSet[productID]
	}
	return false
}

// DiscountedPrice applies the promotion to a base price. It returns the base
// price unchanged when the discount is invalid or would make the item free.
func (p *ActivePromotion) DiscountedPrice(base float64) float64 {
	if p == nil || base <= 0 || p.DiscountValue <= 0 {
		return base
	}
	var out float64
	switch p.DiscountType {
	case "fixed":
		out = base - p.DiscountValue
	default:
		pct := math.Min(p.DiscountValue, 95)
		out = base * (1 - pct/100)
	}
	out = math.Round(out*100) / 100
	if out <= 0 || out >= base {
		return base
	}
	return out
}

// Badge describes the promotion for the storefront.
func (p *ActivePromotion) Badge(base, discounted float64) *PromotionBadge {
	pct := 0
	if base > 0 {
		pct = int(math.Round((base - discounted) / base * 100))
	}
	return &PromotionBadge{
		ID: p.ID, Label: p.Label, DiscountType: p.DiscountType, DiscountValue: p.DiscountValue,
		PercentOff: pct, EndsAt: p.EndsAt, ShowCountdown: p.ShowCountdown,
	}
}

// BestPromotion returns the live promotion that gives the lowest price for the
// product (ties go to the higher priority) and that discounted price.
func BestPromotion(db *gorm.DB, productID, categoryID uint, brand string, basePrice float64) (*ActivePromotion, float64) {
	if basePrice <= 0 {
		return nil, basePrice
	}
	now := time.Now()
	var best *ActivePromotion
	bestPrice := basePrice
	for _, p := range loadPromotions(db) {
		if !p.LiveAt(now) || !p.Matches(productID, categoryID, brand) {
			continue
		}
		price := p.DiscountedPrice(basePrice)
		if price < bestPrice || (best != nil && price == bestPrice && p.Priority > best.Priority) {
			best, bestPrice = p, price
		}
	}
	if best == nil {
		return nil, basePrice
	}
	return best, bestPrice
}

// LivePromotions returns the promotions currently running (for the sale section).
func LivePromotions(db *gorm.DB) []*ActivePromotion {
	now := time.Now()
	out := []*ActivePromotion{}
	for _, p := range loadPromotions(db) {
		if p.LiveAt(now) {
			out = append(out, p)
		}
	}
	return out
}

// TargetSets exposes the expanded targets for candidate queries.
func (p *ActivePromotion) TargetSets() (categories []uint, products []uint, brands []string) {
	for id := range p.categorySet {
		categories = append(categories, id)
	}
	for id := range p.productSet {
		products = append(products, id)
	}
	for b := range p.brandSet {
		brands = append(brands, b)
	}
	return
}
