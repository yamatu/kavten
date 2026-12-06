package controllers

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"kavten-backend/config"
	"kavten-backend/models"
	"kavten-backend/services"
	"kavten-backend/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type CategoryController struct{}

type categoryReference struct {
	ID           uint   `json:"id"`
	Name         string `json:"name"`
	Slug         string `json:"slug"`
	ParentID     *uint  `json:"parent_id,omitempty"`
	ProductCount int64  `json:"product_count,omitempty"`
}

type categoryProductReference struct {
	ID       uint   `json:"id"`
	SKU      string `json:"sku"`
	Name     string `json:"name"`
	Slug     string `json:"slug"`
	Brand    string `json:"brand"`
	Model    string `json:"model"`
	IsActive bool   `json:"is_active"`
}

type categoryDeletionImpactResponse struct {
	Category              categoryReference          `json:"category"`
	Parent                *categoryReference         `json:"parent,omitempty"`
	DirectChildren        []categoryReference        `json:"direct_children"`
	DescendantCount       int                        `json:"descendant_count"`
	DirectProducts        []categoryProductReference `json:"direct_products"`
	ProductCount          int64                      `json:"product_count"`
	ReplacementCategories []categoryReference        `json:"replacement_categories"`
	CanDelete             bool                       `json:"can_delete"`
}

func categoryDescendantIDs(db *gorm.DB, rootID uint) ([]uint, error) {
	var rows []struct {
		ID       uint  `gorm:"column:id"`
		ParentID *uint `gorm:"column:parent_id"`
	}
	if err := db.Model(&models.Category{}).Select("id, parent_id").Find(&rows).Error; err != nil {
		return nil, err
	}
	childrenByParent := make(map[uint][]uint, len(rows))
	for _, row := range rows {
		if row.ParentID != nil {
			childrenByParent[*row.ParentID] = append(childrenByParent[*row.ParentID], row.ID)
		}
	}

	seen := map[uint]bool{rootID: true}
	queue := []uint{rootID}
	for len(queue) > 0 {
		current := queue[0]
		queue = queue[1:]
		for _, childID := range childrenByParent[current] {
			if seen[childID] {
				continue
			}
			seen[childID] = true
			queue = append(queue, childID)
		}
	}

	ids := make([]uint, 0, len(seen)-1)
	for id := range seen {
		if id != rootID {
			ids = append(ids, id)
		}
	}
	return ids, nil
}

func categoryReferenceFor(category models.Category, productCounts map[uint]int64) categoryReference {
	return categoryReference{ID: category.ID, Name: category.Name, Slug: category.Slug, ParentID: category.ParentID, ProductCount: productCounts[category.ID]}
}

func (cc *CategoryController) buildDeletionImpact(db *gorm.DB, categoryID uint) (*categoryDeletionImpactResponse, error) {
	var category models.Category
	if err := db.First(&category, categoryID).Error; err != nil {
		return nil, err
	}

	var children []models.Category
	if err := db.Where("parent_id = ?", categoryID).Order("sort_order ASC, name ASC").Find(&children).Error; err != nil {
		return nil, err
	}
	var countRows []struct {
		CategoryID uint  `gorm:"column:category_id"`
		Count      int64 `gorm:"column:count"`
	}
	if err := db.Model(&models.Product{}).Select("category_id, COUNT(*) AS count").Group("category_id").Scan(&countRows).Error; err != nil {
		return nil, err
	}
	productCounts := make(map[uint]int64, len(countRows))
	for _, row := range countRows {
		productCounts[row.CategoryID] = row.Count
	}
	productCount := productCounts[categoryID]
	var products []models.Product
	if err := db.Select("id, sku, name, slug, brand, model, is_active").Where("category_id = ?", categoryID).Order("id DESC").Limit(100).Find(&products).Error; err != nil {
		return nil, err
	}

	descendants, err := categoryDescendantIDs(db, categoryID)
	if err != nil {
		return nil, err
	}
	excluded := append([]uint{categoryID}, descendants...)
	var replacements []models.Category
	query := db.Where("id NOT IN ?", excluded).Order("sort_order ASC, name ASC")
	if err := query.Find(&replacements).Error; err != nil {
		return nil, err
	}

	impact := &categoryDeletionImpactResponse{
		Category:              categoryReferenceFor(category, productCounts),
		DescendantCount:       len(descendants),
		ProductCount:          productCount,
		CanDelete:             len(children) == 0 && productCount == 0,
		DirectChildren:        make([]categoryReference, 0, len(children)),
		DirectProducts:        make([]categoryProductReference, 0, len(products)),
		ReplacementCategories: make([]categoryReference, 0, len(replacements)),
	}
	if category.ParentID != nil {
		var parent models.Category
		if err := db.First(&parent, *category.ParentID).Error; err == nil {
			ref := categoryReferenceFor(parent, productCounts)
			impact.Parent = &ref
		}
	}
	for _, child := range children {
		impact.DirectChildren = append(impact.DirectChildren, categoryReferenceFor(child, productCounts))
	}
	for _, product := range products {
		impact.DirectProducts = append(impact.DirectProducts, categoryProductReference{ID: product.ID, SKU: product.SKU, Name: product.Name, Slug: product.Slug, Brand: product.Brand, Model: product.Model, IsActive: product.IsActive})
	}
	for _, replacement := range replacements {
		impact.ReplacementCategories = append(impact.ReplacementCategories, categoryReferenceFor(replacement, productCounts))
	}
	return impact, nil
}

// GetCategoryDeletionImpact previews the products and child categories that
// must be handled before a category can be removed.
func (cc *CategoryController) GetCategoryDeletionImpact(c *gin.Context) {
	categoryID, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid category ID", Error: "invalid_id"})
		return
	}
	impact, err := cc.buildDeletionImpact(config.GetDB(), uint(categoryID))
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Category not found", Error: "category_not_found"})
			return
		}
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Database error", Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Category deletion impact retrieved successfully", Data: impact})
}

// GetCategories returns paginated list of categories
func (cc *CategoryController) GetCategories(c *gin.Context) {
	db := config.GetDB()

	flat := c.Query("flat") == "true"
	includeInactive := c.Query("include_inactive") == "true"

	query := db.Model(&models.Category{}).Preload("Translations").Order("sort_order ASC, name ASC")
	if !includeInactive {
		query = query.Where("is_active = ?", true)
	}

	var cats []models.Category
	if err := query.Find(&cats).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Database error", Error: err.Error()})
		return
	}

	tree := services.BuildCategoryTree(cats)
	// One grouped query supplies active-product counts for the whole tree, so
	// storefront pages can sort brands by size without per-category requests.
	type categoryCountRow struct {
		CategoryID uint
		Count      int64
	}
	var countRows []categoryCountRow
	if err := db.Model(&models.Product{}).
		Select("category_id AS category_id, COUNT(*) AS count").
		Where("is_active = ?", true).
		Group("category_id").
		Scan(&countRows).Error; err == nil {
		directCounts := make(map[uint]int64, len(countRows))
		for _, row := range countRows {
			directCounts[row.CategoryID] = row.Count
		}
		services.AttachCategoryProductCounts(tree, directCounts)
	}

	// Fill missing category/subcategory thumbnails from top active product images.
	attachFallbackCategoryImages(db, tree)

	withPreviews := c.Query("with_previews") == "true" || c.Query("with_previews") == "1"
	if withPreviews && !flat {
		attachMegaMenuPreviewProducts(db, tree)
	}

	if flat {
		c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Categories retrieved successfully", Data: services.FlattenCategoryTree(tree)})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Categories retrieved successfully", Data: tree})
}

func firstImageFromJSON(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" || raw == "null" {
		return ""
	}
	var urls []string
	if err := json.Unmarshal([]byte(raw), &urls); err == nil {
		for _, u := range urls {
			if trimmed := strings.TrimSpace(u); trimmed != "" {
				return trimmed
			}
		}
	}
	return ""
}

func attachFallbackCategoryImages(db *gorm.DB, tree []services.CategoryNode) {
	missingIDs := make([]uint, 0)
	var collectMissing func(nodes []services.CategoryNode)
	collectMissing = func(nodes []services.CategoryNode) {
		for _, n := range nodes {
			if strings.TrimSpace(n.ImageURL) == "" {
				missingIDs = append(missingIDs, n.ID)
			}
			if len(n.Children) > 0 {
				collectMissing(n.Children)
			}
		}
	}
	collectMissing(tree)
	if len(missingIDs) == 0 {
		return
	}

	type fallbackRow struct {
		CategoryID uint
		ImageURL   string
		ImageJSON  string
	}
	var rows []fallbackRow
	if err := db.Raw(`
		SELECT p.category_id AS category_id,
		       COALESCE((SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1), '') AS image_url,
		       COALESCE(CAST(p.image_urls AS CHAR), '') AS image_json
		FROM products p
		WHERE p.is_active = 1 AND p.category_id IN ?
		ORDER BY p.is_featured DESC, p.popularity_score DESC, p.view_count DESC, p.id ASC
	`, missingIDs).Scan(&rows).Error; err != nil {
		return
	}

	fallbackMap := make(map[uint]string, len(missingIDs))
	for _, r := range rows {
		if _, exists := fallbackMap[r.CategoryID]; exists {
			continue
		}
		img := strings.TrimSpace(r.ImageURL)
		if img == "" {
			img = firstImageFromJSON(r.ImageJSON)
		}
		if img != "" {
			fallbackMap[r.CategoryID] = img
		}
	}
	services.AttachCategoryFallbackImages(tree, fallbackMap)
}

func attachMegaMenuPreviewProducts(db *gorm.DB, tree []services.CategoryNode) {
	if len(tree) == 0 {
		return
	}

	catToRoot := make(map[uint]uint)
	var mapSubtree func(node services.CategoryNode, rootID uint)
	mapSubtree = func(node services.CategoryNode, rootID uint) {
		catToRoot[node.ID] = rootID
		for _, child := range node.Children {
			mapSubtree(child, rootID)
		}
	}
	for _, root := range tree {
		mapSubtree(root, root.ID)
	}

	type candidateRow struct {
		ID           uint
		CategoryID   uint
		SKU          string
		Name         string
		Slug         string
		Brand        string
		Price        float64
		ComparePrice *float64
		ImageURL     string
		ImageJSON    string
	}

	var rows []candidateRow
	// Fetch top-ranked active products with prices; pick up to 2 per root category
	// preferring distinct subcategories so showcase cards highlight category breadth.
	if err := db.Raw(`
		SELECT p.id, p.category_id, p.sku, p.name, p.slug, COALESCE(p.brand, '') AS brand,
		       p.price, p.compare_price,
		       COALESCE((SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1), '') AS image_url,
		       COALESCE(CAST(p.image_urls AS CHAR), '') AS image_json
		FROM products p
		WHERE p.is_active = 1 AND p.price > 0
		ORDER BY p.is_featured DESC, p.popularity_score DESC, p.view_count DESC, p.id ASC
		LIMIT 600
	`).Scan(&rows).Error; err != nil {
		return
	}

	previewsByRoot := make(map[uint][]services.CategoryPreviewProduct, len(tree))
	usedSubcatByRoot := make(map[uint]map[uint]bool, len(tree))
	secondPass := make(map[uint][]candidateRow)

	for _, r := range rows {
		rootID, ok := catToRoot[r.CategoryID]
		if !ok || len(previewsByRoot[rootID]) >= 2 {
			continue
		}
		img := strings.TrimSpace(r.ImageURL)
		if img == "" {
			img = firstImageFromJSON(r.ImageJSON)
		}
		if img == "" {
			continue
		}
		if usedSubcatByRoot[rootID] == nil {
			usedSubcatByRoot[rootID] = make(map[uint]bool)
		}
		if usedSubcatByRoot[rootID][r.CategoryID] {
			if len(secondPass[rootID]) < 2 {
				r.ImageURL = img
				secondPass[rootID] = append(secondPass[rootID], r)
			}
			continue
		}
		usedSubcatByRoot[rootID][r.CategoryID] = true
		previewsByRoot[rootID] = append(previewsByRoot[rootID], services.CategoryPreviewProduct{
			ID:           r.ID,
			SKU:          r.SKU,
			Name:         r.Name,
			Slug:         r.Slug,
			Brand:        r.Brand,
			Price:        r.Price,
			ComparePrice: r.ComparePrice,
			ImageURL:     img,
		})
	}

	// Fill any root that had <2 distinct subcategories from secondPass
	for _, root := range tree {
		if len(previewsByRoot[root.ID]) >= 2 {
			continue
		}
		for _, r := range secondPass[root.ID] {
			if len(previewsByRoot[root.ID]) >= 2 {
				break
			}
			previewsByRoot[root.ID] = append(previewsByRoot[root.ID], services.CategoryPreviewProduct{
				ID:           r.ID,
				SKU:          r.SKU,
				Name:         r.Name,
				Slug:         r.Slug,
				Brand:        r.Brand,
				Price:        r.Price,
				ComparePrice: r.ComparePrice,
				ImageURL:     r.ImageURL,
			})
		}
	}

	services.AttachCategoryPreviewProducts(tree, previewsByRoot)
}

// GetCategoryByPath resolves a category by nested slug path, e.g. "fanuc-controls/fanuc-power-mate".
// GET /api/v1/public/categories/path/*path
func (cc *CategoryController) GetCategoryByPath(c *gin.Context) {
	path := strings.Trim(c.Param("path"), "/")
	if path == "" {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid path", Error: "empty_path"})
		return
	}

	flat, byID, err := loadActiveCategoryIndex()
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Database error", Error: err.Error()})
		return
	}

	var node *services.CategoryNode
	for i := range flat {
		if flat[i].Path == path {
			node = &flat[i]
			break
		}
	}
	if node == nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Category not found", Error: "category_not_found"})
		return
	}

	breadcrumbNodes := categoryBreadcrumb(*node, byID)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Category retrieved successfully", Data: gin.H{"category": node, "breadcrumb": breadcrumbNodes}})
}

// GetCategoryTrail returns one active category and its breadcrumb (with
// computed nested paths) without children or products, so product pages can
// link to their category without downloading the whole tree or catalogue.
// GET /api/v1/public/categories/:id/trail
func (cc *CategoryController) GetCategoryTrail(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid category id", Error: "invalid_id"})
		return
	}

	_, byID, err := loadActiveCategoryIndex()
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Database error", Error: err.Error()})
		return
	}
	node, ok := byID[uint(id)]
	if !ok {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Category not found", Error: "category_not_found"})
		return
	}

	breadcrumbNodes := categoryBreadcrumb(node, byID)
	for i := range breadcrumbNodes {
		breadcrumbNodes[i].Children = nil
	}
	node.Children = nil
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Category retrieved successfully", Data: gin.H{"category": node, "breadcrumb": breadcrumbNodes}})
}

// loadActiveCategoryIndex computes nested paths with one scan of active categories.
func loadActiveCategoryIndex() ([]services.CategoryNode, map[uint]services.CategoryNode, error) {
	var all []models.Category
	if err := config.GetDB().Model(&models.Category{}).Preload("Translations").Where("is_active = ?", true).Order("sort_order ASC, name ASC").Find(&all).Error; err != nil {
		return nil, nil, err
	}
	flat := services.FlattenCategoryTree(services.BuildCategoryTree(all))
	byID := make(map[uint]services.CategoryNode, len(flat))
	for _, n := range flat {
		byID[n.ID] = n
	}
	return flat, byID, nil
}

// categoryBreadcrumb follows the parent_id chain from node up to its root.
func categoryBreadcrumb(node services.CategoryNode, byID map[uint]services.CategoryNode) []services.CategoryNode {
	breadcrumbNodes := make([]services.CategoryNode, 0, 8)
	cur := node
	for {
		breadcrumbNodes = append(breadcrumbNodes, cur)
		if cur.ParentID == nil {
			break
		}
		p, ok := byID[*cur.ParentID]
		if !ok {
			break
		}
		cur = p
	}
	for i, j := 0, len(breadcrumbNodes)-1; i < j; i, j = i+1, j-1 {
		breadcrumbNodes[i], breadcrumbNodes[j] = breadcrumbNodes[j], breadcrumbNodes[i]
	}
	return breadcrumbNodes
}

type reorderCategoryItem struct {
	ID        uint  `json:"id"`
	ParentID  *uint `json:"parent_id"`
	SortOrder int   `json:"sort_order"`
}

// ReorderCategories updates parent_id + sort_order for categories in bulk.
// PUT /api/v1/admin/categories/reorder
func (cc *CategoryController) ReorderCategories(c *gin.Context) {
	var items []reorderCategoryItem
	if err := c.ShouldBindJSON(&items); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid request data", Error: err.Error()})
		return
	}
	if len(items) == 0 {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid request data", Error: "empty_items"})
		return
	}

	db := config.GetDB()
	err := db.Transaction(func(tx *gorm.DB) error {
		for _, it := range items {
			if it.ID == 0 {
				continue
			}
			updates := map[string]any{"sort_order": it.SortOrder, "parent_id": it.ParentID}
			if e := tx.Model(&models.Category{}).Where("id = ?", it.ID).Updates(updates).Error; e != nil {
				return e
			}
		}
		return nil
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to reorder categories", Error: err.Error()})
		return
	}

	services.InvalidatePublicCaches(c.Request.Context(), "category:reorder", []string{"/categories", "/products", "/"})
	invalidateAISEOCategoryReferences()
	services.TriggerNextRevalidate(nil, []string{"/categories", "/products", "/"}, true)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Categories reordered successfully"})
}

// GetCategory returns a single category by ID
func (cc *CategoryController) GetCategory(c *gin.Context) {
	categoryID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid category ID",
			Error:   "invalid_category_id",
		})
		return
	}

	var category models.Category
	db := config.GetDB()

	if err := db.Preload("Translations").
		Preload("Children", "is_active = ?", true).
		Preload("Children.Translations").
		First(&category, categoryID).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, models.APIResponse{
				Success: false,
				Message: "Category not found",
				Error:   "category_not_found",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Database error",
			Error:   utils.PublicError(err, "database_error"),
		})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "Category retrieved successfully",
		Data:    category,
	})
}

// GetCategoryBySlug returns a single category by slug
func (cc *CategoryController) GetCategoryBySlug(c *gin.Context) {
	slug := c.Param("slug")

	var category models.Category
	db := config.GetDB()

	if err := db.Where("slug = ? AND is_active = ?", slug, true).
		Preload("Translations").
		Preload("Children", "is_active = ?", true).
		Preload("Children.Translations").
		First(&category).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, models.APIResponse{
				Success: false,
				Message: "Category not found",
				Error:   "category_not_found",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Database error",
			Error:   err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "Category retrieved successfully",
		Data:    category,
	})
}

// CreateCategory creates a new category
func (cc *CategoryController) CreateCategory(c *gin.Context) {
	var req models.CategoryCreateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid request data",
			Error:   err.Error(),
		})
		return
	}

	db := config.GetDB()

	// Generate slug
	baseSlug := utils.GenerateSlug(req.Name)
	slug := utils.GenerateUniqueSlug(baseSlug, func(s string) bool {
		var count int64
		db.Model(&models.Category{}).Where("slug = ?", s).Count(&count)
		return count > 0
	})

	// Create category
	category := models.Category{
		Name:        req.Name,
		Slug:        slug,
		Description: req.Description,
		ImageURL:    req.ImageURL,
		ParentID:    req.ParentID,
		SortOrder:   req.SortOrder,
		IsActive:    req.IsActive,
	}

	if err := db.Create(&category).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to create category",
			Error:   err.Error(),
		})
		return
	}

	services.InvalidatePublicCaches(c.Request.Context(), "category:create", []string{"/categories", "/products", "/"})
	// The AI SEO prompt embeds the active taxonomy, so a new category must be
	// visible to the next job immediately rather than after the cache TTL.
	invalidateAISEOCategoryReferences()
	services.TriggerNextRevalidate(nil, []string{"/categories", "/products", "/"}, true)

	c.JSON(http.StatusCreated, models.APIResponse{
		Success: true,
		Message: "Category created successfully",
		Data:    category,
	})
}

// UpdateCategory updates an existing category
func (cc *CategoryController) UpdateCategory(c *gin.Context) {
	id := c.Param("id")
	categoryID, err := strconv.ParseUint(id, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid category ID",
			Error:   "invalid_id",
		})
		return
	}

	var raw map[string]json.RawMessage
	if err := c.ShouldBindJSON(&raw); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid request data",
			Error:   err.Error(),
		})
		return
	}

	db := config.GetDB()

	// Find existing category
	var category models.Category
	if err := db.First(&category, uint(categoryID)).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, models.APIResponse{
				Success: false,
				Message: "Category not found",
				Error:   "category_not_found",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Database error",
			Error:   err.Error(),
		})
		return
	}

	// Only overwrite fields explicitly provided in the JSON payload so partial
	// updates (e.g. sort_order normalization or edits without image_url) never
	// accidentally wipe existing category data or thumbnails.
	if val, ok := raw["name"]; ok {
		var name string
		if err := json.Unmarshal(val, &name); err != nil || strings.TrimSpace(name) == "" {
			c.JSON(http.StatusBadRequest, models.APIResponse{
				Success: false,
				Message: "Invalid category name",
				Error:   "invalid_name",
			})
			return
		}
		name = strings.TrimSpace(name)
		if category.Name != name {
			baseSlug := utils.GenerateSlug(name)
			category.Slug = utils.GenerateUniqueSlug(baseSlug, func(s string) bool {
				var count int64
				db.Model(&models.Category{}).Where("slug = ? AND id != ?", s, category.ID).Count(&count)
				return count > 0
			})
		}
		category.Name = name
	}
	if val, ok := raw["description"]; ok {
		var desc string
		if err := json.Unmarshal(val, &desc); err == nil {
			category.Description = desc
		}
	}
	if val, ok := raw["image_url"]; ok {
		var img string
		if err := json.Unmarshal(val, &img); err == nil {
			category.ImageURL = strings.TrimSpace(img)
		}
	}
	if val, ok := raw["parent_id"]; ok {
		trimmed := strings.TrimSpace(string(val))
		if trimmed == "null" || trimmed == `""` {
			category.ParentID = nil
		} else {
			var pid uint
			if err := json.Unmarshal(val, &pid); err == nil {
				if pid == 0 {
					category.ParentID = nil
				} else if pid != category.ID {
					category.ParentID = &pid
				}
			}
		}
	}
	if val, ok := raw["sort_order"]; ok {
		var sortOrder int
		if err := json.Unmarshal(val, &sortOrder); err == nil {
			category.SortOrder = sortOrder
		}
	}
	if val, ok := raw["is_active"]; ok {
		var isActive bool
		if err := json.Unmarshal(val, &isActive); err == nil {
			category.IsActive = isActive
		}
	}

	if err := db.Save(&category).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to update category",
			Error:   err.Error(),
		})
		return
	}

	services.InvalidatePublicCaches(c.Request.Context(), "category:update", []string{"/categories", "/products", "/"})
	invalidateAISEOCategoryReferences()
	services.TriggerNextRevalidate(nil, []string{"/categories", "/products", "/"}, true)

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "Category updated successfully",
		Data:    category,
	})
}

// DeleteCategory deletes a category
func (cc *CategoryController) DeleteCategory(c *gin.Context) {
	id := c.Param("id")
	categoryID, err := strconv.ParseUint(id, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Message: "Invalid category ID",
			Error:   "invalid_id",
		})
		return
	}

	db := config.GetDB()

	var category models.Category
	if err := db.First(&category, uint(categoryID)).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Category not found", Error: "category_not_found"})
			return
		}
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Database error", Error: err.Error()})
		return
	}

	var productCount int64
	if err := db.Model(&models.Product{}).Where("category_id = ?", uint(categoryID)).Count(&productCount).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Database error",
			Error:   err.Error(),
		})
		return
	}

	var childCount int64
	if err := db.Model(&models.Category{}).Where("parent_id = ?", uint(categoryID)).Count(&childCount).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Database error", Error: err.Error()})
		return
	}

	reassignValue := strings.TrimSpace(c.Query("reassign_to"))
	var replacementID *uint
	if reassignValue != "" {
		value, parseErr := strconv.ParseUint(reassignValue, 10, 32)
		if parseErr != nil || value == 0 {
			c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid replacement category", Error: "invalid_replacement_category"})
			return
		}
		replacement := uint(value)
		if replacement == uint(categoryID) {
			c.JSON(http.StatusConflict, models.APIResponse{Success: false, Message: "A category cannot be reassigned to itself", Error: "invalid_replacement_category"})
			return
		}
		descendants, descErr := categoryDescendantIDs(db, uint(categoryID))
		if descErr != nil {
			c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Database error", Error: descErr.Error()})
			return
		}
		for _, descendantID := range descendants {
			if descendantID == replacement {
				c.JSON(http.StatusConflict, models.APIResponse{Success: false, Message: "A category cannot be moved into its own descendant", Error: "invalid_replacement_category"})
				return
			}
		}
		var replacementCategory models.Category
		if err := db.First(&replacementCategory, replacement).Error; err != nil {
			c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Replacement category not found", Error: "replacement_category_not_found"})
			return
		}
		replacementID = &replacement
	}

	if productCount > 0 && replacementID == nil {
		c.JSON(http.StatusConflict, models.APIResponse{
			Success: false, Message: "Products must be reassigned before deleting this category", Error: "replacement_category_required",
			Data: gin.H{"product_count": productCount, "child_count": childCount},
		})
		return
	}

	if childCount > 0 && replacementID == nil && productCount == 0 {
		// Empty parent categories can be removed safely by preserving their
		// children under the deleted category's former parent.
		replacementID = category.ParentID
	}

	if childCount > 0 && replacementID == nil {
		c.JSON(http.StatusConflict, models.APIResponse{
			Success: false, Message: "Child categories must be reassigned before deleting this category", Error: "replacement_category_required",
			Data: gin.H{"product_count": productCount, "child_count": childCount},
		})
		return
	}

	if err := db.Transaction(func(tx *gorm.DB) error {
		if replacementID != nil && productCount > 0 {
			if err := tx.Model(&models.Product{}).Where("category_id = ?", uint(categoryID)).Update("category_id", *replacementID).Error; err != nil {
				return err
			}
		}
		if childCount > 0 {
			if err := tx.Model(&models.Category{}).Where("parent_id = ?", uint(categoryID)).Update("parent_id", replacementID).Error; err != nil {
				return err
			}
		}
		return tx.Delete(&models.Category{}, uint(categoryID)).Error
	}); err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to delete category",
			Error:   err.Error(),
		})
		return
	}

	services.InvalidatePublicCaches(c.Request.Context(), "category:delete", []string{"/categories", "/products", "/"})
	invalidateAISEOCategoryReferences()
	services.TriggerNextRevalidate(nil, []string{"/categories", "/products", "/"}, true)

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "Category deleted successfully",
	})
}
