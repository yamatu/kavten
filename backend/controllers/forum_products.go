package controllers

import (
	"net/http"
	"strconv"
	"strings"
	"time"

	"kavten-backend/config"
	"kavten-backend/models"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// ForumProductLatestPost is the lightweight latest-activity preview shown on Product Discussion Hub cards.
type ForumProductLatestPost struct {
	ID        uint      `json:"id"`
	Slug      string    `json:"slug"`
	Title     string    `json:"title"`
	PostType  string    `json:"post_type"`
	CreatedAt time.Time `json:"created_at"`
}

// ForumProductHub represents a product's dedicated discussion board inside the Model Engine Forum.
// It is a strict superset of ForumProductRef so existing callers of /forum/products/:id keep working seamlessly.
type ForumProductHub struct {
	ID             uint                    `json:"id"`
	SKU            string                  `json:"sku"`
	Slug           string                  `json:"slug"`
	Name           string                  `json:"name"`
	Brand          string                  `json:"brand,omitempty"`
	CategoryName   string                  `json:"category_name,omitempty"`
	Price          float64                 `json:"price"`
	ImageURL       string                  `json:"image_url,omitempty"`
	TopicCount     int64                   `json:"topic_count"`
	ReplyCount     int64                   `json:"reply_count"`
	LastActivityAt *time.Time              `json:"last_activity_at,omitempty"`
	LatestPost     *ForumProductLatestPost `json:"latest_post,omitempty"`
	AverageRating  float64                 `json:"average_rating,omitempty"`
	ReviewCount    int64                   `json:"review_count,omitempty"`
}

func buildForumProductHubs(db *gorm.DB, productIDs []uint, includeReviewStats bool) map[uint]*ForumProductHub {
	out := map[uint]*ForumProductHub{}
	if len(productIDs) == 0 {
		return out
	}
	seen := map[uint]bool{}
	uniq := make([]uint, 0, len(productIDs))
	for _, id := range productIDs {
		if id > 0 && !seen[id] {
			seen[id] = true
			uniq = append(uniq, id)
		}
	}
	if len(uniq) == 0 {
		return out
	}

	var prods []models.Product
	db.Select("id", "sku", "slug", "name", "brand", "price", "image_urls", "category_id").
		Where("id IN ? AND is_active = ?", uniq, true).
		Find(&prods)
	if len(prods) == 0 {
		return out
	}

	catIDs := make([]uint, 0)
	catSeen := map[uint]bool{}
	missingImg := make([]uint, 0)
	activeIDs := make([]uint, 0, len(prods))

	for _, pr := range prods {
		activeIDs = append(activeIDs, pr.ID)
		img := extractFirstProductImage(pr.ImageURLs)
		out[pr.ID] = &ForumProductHub{
			ID:       pr.ID,
			SKU:      pr.SKU,
			Slug:     pr.Slug,
			Name:     pr.Name,
			Brand:    strings.TrimSpace(pr.Brand),
			Price:    pr.Price,
			ImageURL: img,
		}
		if img == "" {
			missingImg = append(missingImg, pr.ID)
		}
		if pr.CategoryID > 0 && !catSeen[pr.CategoryID] {
			catSeen[pr.CategoryID] = true
			catIDs = append(catIDs, pr.CategoryID)
		}
	}

	if len(catIDs) > 0 {
		var cats []models.Category
		db.Select("id", "name").Where("id IN ?", catIDs).Find(&cats)
		catNames := map[uint]string{}
		for _, ct := range cats {
			catNames[ct.ID] = ct.Name
		}
		for _, pr := range prods {
			if hub, ok := out[pr.ID]; ok && pr.CategoryID > 0 {
				hub.CategoryName = catNames[pr.CategoryID]
			}
		}
	}

	if len(missingImg) > 0 && hasImagesTable() {
		var imgs []models.ProductImage
		db.Select("product_id", "url").Where("product_id IN ?", missingImg).Order("is_primary DESC, sort_order ASC, id ASC").Find(&imgs)
		for _, im := range imgs {
			if hub, ok := out[im.ProductID]; ok && hub.ImageURL == "" && strings.TrimSpace(im.URL) != "" {
				hub.ImageURL = strings.TrimSpace(im.URL)
			}
		}
	}

	// Aggregate approved forum topic counts, reply counts, and latest activity per product.
	type aggRow struct {
		ProductID      uint
		TopicCount     int64
		ReplyCount     int64
		LastActivityAt *time.Time
	}
	var aggRows []aggRow
	db.Model(&models.ForumPost{}).
		Select("product_id, COUNT(*) AS topic_count, COALESCE(SUM(reply_count), 0) AS reply_count, MAX(COALESCE(last_reply_at, created_at)) AS last_activity_at").
		Where("status = ? AND product_id IN ?", models.ForumStatusApproved, activeIDs).
		Group("product_id").
		Scan(&aggRows)
	activeWithPosts := make([]uint, 0, len(aggRows))
	for _, r := range aggRows {
		if hub, ok := out[r.ProductID]; ok {
			hub.TopicCount = r.TopicCount
			hub.ReplyCount = r.ReplyCount
			hub.LastActivityAt = r.LastActivityAt
			if r.TopicCount > 0 {
				activeWithPosts = append(activeWithPosts, r.ProductID)
			}
		}
	}

	// Fetch the latest approved topic preview for products that have discussions.
	if len(activeWithPosts) > 0 {
		var latestRows []models.ForumPost
		db.Select("id", "product_id", "slug", "title", "post_type", "created_at", "last_reply_at").
			Where("status = ? AND product_id IN ?", models.ForumStatusApproved, activeWithPosts).
			Order("COALESCE(last_reply_at, created_at) DESC, id DESC").
			Limit(len(activeWithPosts) * 4).
			Find(&latestRows)
		for _, p := range latestRows {
			if p.ProductID == nil {
				continue
			}
			hub, ok := out[*p.ProductID]
			if !ok || hub.LatestPost != nil {
				continue
			}
			pt := p.PostType
			if pt == "" {
				pt = models.ForumPostTypeDiscussion
			}
			hub.LatestPost = &ForumProductLatestPost{
				ID:        p.ID,
				Slug:      p.Slug,
				Title:     p.Title,
				PostType:  pt,
				CreatedAt: p.CreatedAt,
			}
		}
	}

	if includeReviewStats {
		type revRow struct {
			ProductID uint
			AvgRating float64
			RevCount  int64
		}
		var revRows []revRow
		db.Table("product_reviews").
			Select("product_id, COALESCE(AVG(rating), 0) AS avg_rating, COUNT(*) AS rev_count").
			Where("is_approved = ? AND product_id IN ?", true, activeIDs).
			Group("product_id").
			Scan(&revRows)
		for _, rr := range revRows {
			if hub, ok := out[rr.ProductID]; ok {
				hub.AverageRating = rr.AvgRating
				hub.ReviewCount = rr.RevCount
			}
		}
	}

	return out
}

// GET /api/v1/forum/products — browsable & searchable directory of Product Discussion Hubs.
func (fc *ForumController) ListProductHubs(c *gin.Context) {
	db := config.GetDB()
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("page_size", "24"))
	if lim, err := strconv.Atoi(c.Query("limit")); err == nil && lim > 0 {
		size = lim
	}
	if page < 1 {
		page = 1
	}
	if size < 1 || size > 60 {
		size = 24
	}

	kw := strings.TrimSpace(c.Query("q"))
	onlyActiveParam := strings.ToLower(strings.TrimSpace(c.Query("only_active")))
	onlyActive := onlyActiveParam == "true" || onlyActiveParam == "1"
	if onlyActiveParam == "" {
		// Default to active hubs when browsing without a search keyword; include all catalog products when searching.
		onlyActive = kw == ""
	}
	sortParam := strings.ToLower(strings.TrimSpace(c.DefaultQuery("sort", "active")))

	// Global summary metrics for the directory & forum sidebar.
	var activeHubCount int64
	db.Table("products").
		Joins("INNER JOIN (SELECT DISTINCT product_id FROM forum_posts WHERE status = ? AND product_id IS NOT NULL) fp ON fp.product_id = products.id", models.ForumStatusApproved).
		Where("products.is_active = ?", true).
		Count(&activeHubCount)

	var totalProductTopics int64
	db.Model(&models.ForumPost{}).
		Where("status = ? AND product_id IS NOT NULL", models.ForumStatusApproved).
		Count(&totalProductTopics)

	statsSub := `(SELECT product_id, COUNT(*) AS topic_count, COALESCE(SUM(reply_count), 0) AS reply_count, MAX(COALESCE(last_reply_at, created_at)) AS last_activity_at FROM forum_posts WHERE status = 'approved' AND product_id IS NOT NULL GROUP BY product_id) fp`
	joinClause := "LEFT JOIN " + statsSub + " ON fp.product_id = products.id"
	if onlyActive {
		joinClause = "INNER JOIN " + statsSub + " ON fp.product_id = products.id"
	}

	baseQ := db.Table("products").Joins(joinClause).Where("products.is_active = ?", true)
	if kw != "" {
		like := "%" + strings.ReplaceAll(strings.ReplaceAll(kw, "%", ""), "_", "") + "%"
		baseQ = baseQ.Where("(products.name LIKE ? OR products.sku LIKE ? OR products.brand LIKE ? OR products.model LIKE ?)", like, like, like, like)
	}

	var total int64
	baseQ.Count(&total)

	orderClause := "CASE WHEN COALESCE(fp.topic_count, 0) > 0 THEN 0 ELSE 1 END ASC, fp.last_activity_at DESC, COALESCE(fp.topic_count, 0) DESC, products.is_featured DESC, products.id DESC"
	switch sortParam {
	case "topics":
		orderClause = "COALESCE(fp.topic_count, 0) DESC, COALESCE(fp.reply_count, 0) DESC, fp.last_activity_at DESC, products.is_featured DESC, products.id DESC"
	case "name":
		orderClause = "products.name ASC, products.id ASC"
	}

	type idRow struct {
		ID uint
	}
	var idRows []idRow
	baseQ.Select("products.id").Order(orderClause).Offset((page - 1) * size).Limit(size).Scan(&idRows)

	orderedIDs := make([]uint, 0, len(idRows))
	for _, r := range idRows {
		orderedIDs = append(orderedIDs, r.ID)
	}

	hubMap := buildForumProductHubs(db, orderedIDs, false)
	items := make([]*ForumProductHub, 0, len(orderedIDs))
	for _, id := range orderedIDs {
		if hub, ok := hubMap[id]; ok {
			items = append(items, hub)
		}
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data: gin.H{
			"products":             items,
			"total":                total,
			"page":                 page,
			"page_size":            size,
			"active_hub_count":     activeHubCount,
			"total_product_topics": totalProductTopics,
		},
	})
}

// GET /api/v1/forum/products/:id — fetch a single product discussion hub by numeric ID, slug, or SKU.
func (fc *ForumController) GetProductRef(c *gin.Context) {
	db := config.GetDB()
	key := strings.TrimSpace(c.Param("id"))
	if key == "" {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid product identifier"})
		return
	}

	var prodID uint
	if parsed, err := strconv.ParseUint(key, 10, 32); err == nil && parsed > 0 {
		prodID = uint(parsed)
	} else {
		var pr models.Product
		if err := db.Select("id").Where("is_active = ? AND (slug = ? OR sku = ?)", true, key, key).First(&pr).Error; err == nil {
			prodID = pr.ID
		} else if err := db.Select("id").Where("is_active = ? AND LOWER(sku) = LOWER(?)", true, key).First(&pr).Error; err == nil {
			prodID = pr.ID
		}
	}

	if prodID == 0 {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Product not found"})
		return
	}

	hubs := buildForumProductHubs(db, []uint{prodID}, true)
	hub, ok := hubs[prodID]
	if !ok {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Product not found"})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: hub})
}
