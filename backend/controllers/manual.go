package controllers

import (
	"encoding/json"
	"fmt"
	"io"
	"regexp"
	"time"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"

	"kavten-backend/config"
	"kavten-backend/models"
	"kavten-backend/services"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type ManualController struct{}

func hasProductManualsTable() bool {
	db := config.GetDB()
	if db == nil {
		return false
	}
	return db.Migrator().HasTable(&models.ProductManual{}) && db.Migrator().HasTable(&models.ProductManualLink{})
}

// AttachManualsToProduct populates product.Manuals with all active linked manuals,
// ordered with English primary manuals first, then wiring/base guides, then Chinese editions.
func AttachManualsToProduct(db *gorm.DB, product *models.Product) {
	if db == nil || product == nil || product.ID == 0 {
		return
	}
	if !db.Migrator().HasTable(&models.ProductManual{}) || !db.Migrator().HasTable(&models.ProductManualLink{}) {
		return
	}
	var rows []models.ProductManual
	err := db.Table("product_manuals pm").
		Select("pm.*").
		Joins("INNER JOIN product_manual_links pml ON pml.manual_id = pm.id").
		Where("pml.product_id = ? AND pm.is_active = ?", product.ID, true).
		Order("CASE WHEN pm.language = 'EN' THEN 0 ELSE 1 END ASC, CASE pm.doc_type WHEN 'manual' THEN 0 WHEN 'wiring' THEN 1 WHEN 'base' THEN 2 WHEN 'vehicle' THEN 3 ELSE 4 END ASC, pml.sort_order ASC, pm.sort_order ASC, pm.id ASC").
		Find(&rows).Error
	if err != nil || len(rows) == 0 {
		return
	}
	out := make([]models.ProductManualSummary, 0, len(rows))
	for _, r := range rows {
		out = append(out, r.ToSummary())
	}
	product.Manuals = out
}

// GetPublicManuals lists searchable, filterable manuals with linked product cards and facets.
// GET /api/v1/public/manuals
func (mc *ManualController) GetPublicManuals(c *gin.Context) {
	db := config.GetDB()
	if db == nil || !hasProductManualsTable() {
		c.JSON(http.StatusOK, models.APIResponse{
			Success: true,
			Data: gin.H{
				"manuals": []models.ProductManualSummary{},
				"total":   0,
				"facets":  gin.H{},
			},
		})
		return
	}

	q := strings.TrimSpace(c.Query("q"))
	docType := strings.TrimSpace(c.Query("doc_type"))
	fuelType := strings.TrimSpace(c.Query("fuel_type"))
	language := strings.ToUpper(strings.TrimSpace(c.Query("language")))
	brand := strings.TrimSpace(c.Query("brand"))

	var allActive []models.ProductManual
	if err := db.Where("is_active = ?", true).
		Order("sort_order ASC, CASE WHEN language = 'EN' THEN 0 ELSE 1 END ASC, id ASC").
		Find(&allActive).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Message: "Failed to load manuals",
		})
		return
	}

	// Build facet counts over all active manuals
	docTypeCounts := map[string]int{}
	fuelTypeCounts := map[string]int{}
	brandCounts := map[string]int{}
	langCounts := map[string]int{}
	modelGroups := map[string]bool{}
	for _, m := range allActive {
		docTypeCounts[m.DocType]++
		fuelTypeCounts[m.FuelType]++
		brandCounts[m.Brand]++
		langCounts[m.Language]++
		if m.ModelGroup != "" {
			modelGroups[m.ModelGroup] = true
		}
	}

	// Filter in memory for rich multi-token model matching (e.g. "v800 wiring", "l200 gas", "st-nf2")
	tokens := splitSearchTokens(q)
	filtered := make([]models.ProductManual, 0, len(allActive))
	for _, m := range allActive {
		if docType != "" && docType != "all" && !strings.EqualFold(m.DocType, docType) {
			continue
		}
		if fuelType != "" && fuelType != "all" && !strings.EqualFold(m.FuelType, fuelType) {
			continue
		}
		if language != "" && language != "ALL" && !strings.EqualFold(m.Language, language) {
			continue
		}
		if brand != "" && brand != "all" && !strings.EqualFold(m.Brand, brand) {
			continue
		}
		if len(tokens) > 0 {
			haystack := strings.ToLower(strings.Join([]string{
				m.ModelCode, m.ModelGroup, m.Title, m.Brand, m.Aliases, m.Summary, m.DocType, m.FuelType, m.Language,
			}, " "))
			haystackCompact := strings.NewReplacer("-", "", "_", "", " ", "").Replace(haystack)
			matchedAll := true
			for _, tok := range tokens {
				tokCompact := strings.NewReplacer("-", "", "_", "", " ", "").Replace(tok)
				if !strings.Contains(haystack, tok) && (tokCompact == "" || !strings.Contains(haystackCompact, tokCompact)) {
					matchedAll = false
					break
				}
			}
			if !matchedAll {
				continue
			}
		}
		filtered = append(filtered, m)
	}

	// Load linked products for matched manuals in one batch query
	manualIDs := make([]uint, 0, len(filtered))
	for _, m := range filtered {
		manualIDs = append(manualIDs, m.ID)
	}
	productsByManual := loadManualProductRefs(db, manualIDs)

	summaries := make([]models.ProductManualSummary, 0, len(filtered))
	for _, m := range filtered {
		s := m.ToSummary()
		if refs := productsByManual[m.ID]; len(refs) > 0 {
			s.Products = refs
		}
		summaries = append(summaries, s)
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data: gin.H{
			"manuals":     summaries,
			"total":       len(summaries),
			"total_all":   len(allActive),
			"model_count": len(modelGroups),
			"facets": gin.H{
				"doc_types":  docTypeCounts,
				"fuel_types": fuelTypeCounts,
				"brands":     brandCounts,
				"languages":  langCounts,
			},
		},
	})
}

// GetPublicManualBySlug returns a single manual plus sibling docs in the same model_group.
// GET /api/v1/public/manuals/:slug
func (mc *ManualController) GetPublicManualBySlug(c *gin.Context) {
	db := config.GetDB()
	if db == nil || !hasProductManualsTable() {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Manual not found"})
		return
	}
	slugOrID := strings.TrimSpace(c.Param("slug"))
	var manual models.ProductManual
	q := db.Where("is_active = ?", true)
	if id, err := strconv.ParseUint(slugOrID, 10, 64); err == nil && id > 0 {
		q = q.Where("id = ?", uint(id))
	} else {
		q = q.Where("slug = ?", slugOrID)
	}
	if err := q.First(&manual).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Manual not found"})
		return
	}

	summary := manual.ToSummary()
	refs := loadManualProductRefs(db, []uint{manual.ID})
	summary.Products = refs[manual.ID]

	var siblings []models.ProductManual
	_ = db.Where("is_active = ? AND model_group = ? AND id <> ?", true, manual.ModelGroup, manual.ID).
		Order("sort_order ASC, id ASC").
		Find(&siblings).Error
	related := make([]models.ProductManualSummary, 0, len(siblings))
	for _, s := range siblings {
		related = append(related, s.ToSummary())
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data: gin.H{
			"manual":  summary,
			"related": related,
		},
	})
}

// DownloadPublicManual streams a PDF directly (bypassing hotlink checks so email links
// always open reliably), increments download_count, and sets clean Content-Disposition headers.
// GET /api/v1/public/manuals/:slug/download
func (mc *ManualController) DownloadPublicManual(c *gin.Context) {
	db := config.GetDB()
	if db == nil || !hasProductManualsTable() {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Manual not found"})
		return
	}
	slugOrID := strings.TrimSpace(c.Param("slug"))
	var manual models.ProductManual
	q := db.Where("is_active = ?", true)
	if id, err := strconv.ParseUint(slugOrID, 10, 64); err == nil && id > 0 {
		q = q.Where("id = ?", uint(id))
	} else {
		q = q.Where("slug = ?", slugOrID)
	}
	if err := q.First(&manual).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Manual not found"})
		return
	}

	rel := strings.TrimPrefix(strings.TrimSpace(manual.FileURL), "/uploads/")
	if rel == "" || strings.Contains(rel, "..") {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Manual file unavailable"})
		return
	}
	baseDir := filepath.Clean(config.UploadPath())
	fullPath := filepath.Clean(filepath.Join(baseDir, filepath.FromSlash(rel)))
	if !strings.HasPrefix(fullPath, baseDir+string(os.PathSeparator)) {
		c.JSON(http.StatusForbidden, models.APIResponse{Success: false, Message: "Invalid file path"})
		return
	}
	if st, err := os.Stat(fullPath); err != nil || st.IsDir() {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Manual PDF file not found on server"})
		return
	}

	// Best-effort download counter increment (skip HEAD probes)
	if c.Request.Method == http.MethodGet {
		go func(mid uint) {
			_ = config.GetDB().Model(&models.ProductManual{}).
				Where("id = ?", mid).
				UpdateColumn("download_count", gorm.Expr("download_count + 1")).Error
		}(manual.ID)
	}

	filename := filepath.Base(fullPath)
	c.Header("Content-Type", "application/pdf")
	c.Header("Cache-Control", "public, max-age=604800")
	inline := strings.EqualFold(strings.TrimSpace(c.Query("inline")), "1") || strings.EqualFold(strings.TrimSpace(c.Query("inline")), "true")
	if inline {
		c.Header("Content-Disposition", fmt.Sprintf("inline; filename=%q", filename))
	} else {
		c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=%q", filename))
	}
	c.File(fullPath)
}

// AdminListManuals lists all manuals (including inactive) for admin management.
func (mc *ManualController) AdminListManuals(c *gin.Context) {
	db := config.GetDB()
	if db == nil || !hasProductManualsTable() {
		c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: []models.ProductManualSummary{}})
		return
	}
	var rows []models.ProductManual
	if err := db.Order("sort_order ASC, id ASC").Find(&rows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to load manuals"})
		return
	}
	ids := make([]uint, 0, len(rows))
	for _, r := range rows {
		ids = append(ids, r.ID)
	}
	refs := loadManualProductRefs(db, ids)
	out := make([]models.ProductManualSummary, 0, len(rows))
	for _, r := range rows {
		s := r.ToSummary()
		s.Products = refs[r.ID]
		out = append(out, s)
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: out})
}

type adminManualUpsertReq struct {
	Slug          string            `json:"slug"`
	Title         string            `json:"title" binding:"required"`
	Brand         string            `json:"brand"`
	ModelCode     string            `json:"model_code" binding:"required"`
	ModelGroup    string            `json:"model_group"`
	Aliases       string            `json:"aliases"`
	DocType       string            `json:"doc_type"`
	FuelType      string            `json:"fuel_type"`
	Language      string            `json:"language"`
	Pages         int               `json:"pages"`
	FileSizeBytes int64             `json:"file_size_bytes"`
	FileURL       string            `json:"file_url" binding:"required"`
	Summary       string            `json:"summary"`
	KeySpecs      map[string]string `json:"key_specs"`
	SortOrder     int               `json:"sort_order"`
	IsActive      *bool             `json:"is_active"`
	ProductIDs    []uint            `json:"product_ids"`
}

func (mc *ManualController) AdminCreateManual(c *gin.Context) {
	var req adminManualUpsertReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid payload", Error: err.Error()})
		return
	}
	db := config.GetDB()
	slug := strings.TrimSpace(req.Slug)
	if slug == "" {
		slug = strings.ToLower(strings.NewReplacer(" ", "-", "/", "-", "_", "-").Replace(strings.TrimSpace(req.ModelCode) + "-" + strings.TrimSpace(req.Language)))
	}
	specsBytes, _ := json.Marshal(req.KeySpecs)
	active := true
	if req.IsActive != nil {
		active = *req.IsActive
	}
	m := models.ProductManual{
		Slug:          slug,
		Title:         strings.TrimSpace(req.Title),
		Brand:         defaultStr(req.Brand, "TOYAN"),
		ModelCode:     strings.TrimSpace(req.ModelCode),
		ModelGroup:    defaultStr(req.ModelGroup, strings.TrimSpace(req.ModelCode)),
		Aliases:       strings.TrimSpace(req.Aliases),
		DocType:       defaultStr(req.DocType, "manual"),
		FuelType:      defaultStr(req.FuelType, "nitro"),
		Language:      strings.ToUpper(defaultStr(req.Language, "EN")),
		Pages:         req.Pages,
		FileSizeBytes: req.FileSizeBytes,
		FileURL:       strings.TrimSpace(req.FileURL),
		Summary:       strings.TrimSpace(req.Summary),
		KeySpecs:      string(specsBytes),
		SortOrder:     req.SortOrder,
		IsActive:      active,
	}
	if err := db.Create(&m).Error; err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Failed to create manual", Error: err.Error()})
		return
	}
	if len(req.ProductIDs) > 0 {
		replaceManualProductLinks(db, m.ID, req.ProductIDs)
	}
	services.InvalidatePublicCaches(c.Request.Context(), "manuals", nil)
	c.JSON(http.StatusCreated, models.APIResponse{Success: true, Data: m.ToSummary()})
}

func (mc *ManualController) AdminUpdateManual(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid manual ID"})
		return
	}
	var req adminManualUpsertReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid payload", Error: err.Error()})
		return
	}
	db := config.GetDB()
	var m models.ProductManual
	if err := db.First(&m, uint(id)).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Manual not found"})
		return
	}
	if strings.TrimSpace(req.Slug) != "" {
		m.Slug = strings.TrimSpace(req.Slug)
	}
	m.Title = strings.TrimSpace(req.Title)
	m.Brand = defaultStr(req.Brand, m.Brand)
	m.ModelCode = strings.TrimSpace(req.ModelCode)
	m.ModelGroup = defaultStr(req.ModelGroup, m.ModelGroup)
	m.Aliases = strings.TrimSpace(req.Aliases)
	m.DocType = defaultStr(req.DocType, m.DocType)
	m.FuelType = defaultStr(req.FuelType, m.FuelType)
	m.Language = strings.ToUpper(defaultStr(req.Language, m.Language))
	m.Pages = req.Pages
	if req.FileSizeBytes > 0 {
		m.FileSizeBytes = req.FileSizeBytes
	}
	m.FileURL = strings.TrimSpace(req.FileURL)
	m.Summary = strings.TrimSpace(req.Summary)
	if req.KeySpecs != nil {
		specsBytes, _ := json.Marshal(req.KeySpecs)
		m.KeySpecs = string(specsBytes)
	}
	m.SortOrder = req.SortOrder
	if req.IsActive != nil {
		m.IsActive = *req.IsActive
	}
	if err := db.Save(&m).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to update manual", Error: err.Error()})
		return
	}
	if req.ProductIDs != nil {
		replaceManualProductLinks(db, m.ID, req.ProductIDs)
	}
	services.InvalidatePublicCaches(c.Request.Context(), "manuals", nil)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: m.ToSummary()})
}

func (mc *ManualController) AdminDeleteManual(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid manual ID"})
		return
	}
	db := config.GetDB()
	_ = db.Where("manual_id = ?", uint(id)).Delete(&models.ProductManualLink{}).Error
	if err := db.Delete(&models.ProductManual{}, uint(id)).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to delete manual"})
		return
	}
	services.InvalidatePublicCaches(c.Request.Context(), "manuals", nil)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Manual deleted"})
}

func replaceManualProductLinks(db *gorm.DB, manualID uint, productIDs []uint) {
	_ = db.Where("manual_id = ?", manualID).Delete(&models.ProductManualLink{}).Error
	seen := map[uint]bool{}
	for idx, pid := range productIDs {
		if pid == 0 || seen[pid] {
			continue
		}
		seen[pid] = true
		_ = db.Create(&models.ProductManualLink{
			ProductID: pid,
			ManualID:  manualID,
			IsPrimary: true,
			SortOrder: idx,
		}).Error
	}
}

func loadManualProductRefs(db *gorm.DB, manualIDs []uint) map[uint][]models.ManualProductRef {
	out := map[uint][]models.ManualProductRef{}
	if db == nil || len(manualIDs) == 0 {
		return out
	}
	type row struct {
		ManualID  uint
		ProductID uint
		SKU       string
		Name      string
		Slug      string
		Brand     string
		Price     float64
		ImageURLs string
		SortOrder int
	}
	var rows []row
	err := db.Table("product_manual_links pml").
		Select("pml.manual_id, p.id AS product_id, p.sku, p.name, p.slug, p.brand, p.price, p.image_urls, pml.sort_order").
		Joins("INNER JOIN products p ON p.id = pml.product_id").
		Where("pml.manual_id IN ? AND p.is_active = ?", manualIDs, true).
		Order("pml.sort_order ASC, p.price DESC, p.id ASC").
		Scan(&rows).Error
	if err != nil {
		return out
	}
	for _, r := range rows {
		img := ""
		if strings.TrimSpace(r.ImageURLs) != "" {
			var imgs []string
			if json.Unmarshal([]byte(r.ImageURLs), &imgs) == nil && len(imgs) > 0 {
				img = imgs[0]
			}
		}
		ref := models.ManualProductRef{
			ID:       r.ProductID,
			SKU:      r.SKU,
			Name:     r.Name,
			Slug:     r.Slug,
			Brand:    r.Brand,
			Price:    r.Price,
			ImageURL: img,
		}
		out[r.ManualID] = append(out[r.ManualID], ref)
	}
	// Sort linked products so main engine kits appear before small accessories
	for mid, list := range out {
		sort.SliceStable(list, func(i, j int) bool {
			return list[i].Price > list[j].Price
		})
		if len(list) > 6 {
			list = list[:6]
		}
		out[mid] = list
	}
	return out
}

func splitSearchTokens(q string) []string {
	raw := strings.Fields(strings.ToLower(strings.TrimSpace(q)))
	out := make([]string, 0, len(raw))
	for _, t := range raw {
		if t != "" {
			out = append(out, t)
		}
	}
	return out
}

func defaultStr(v, fb string) string {
	s := strings.TrimSpace(v)
	if s == "" {
		return fb
	}
	return s
}

var safeManualFileRe = regexp.MustCompile(`[^a-z0-9-]+`)

// AdminUploadManualPDF accepts a multipart PDF upload ("file"), validates %PDF- magic bytes,
// saves it under /uploads/manuals/, and returns file_url + file_size_bytes.
func (mc *ManualController) AdminUploadManualPDF(c *gin.Context) {
	fh, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "PDF file is required", Error: err.Error()})
		return
	}
	if fh.Size <= 0 || fh.Size > 35*1024*1024 {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "PDF size must be between 1 byte and 35 MB"})
		return
	}
	ext := strings.ToLower(filepath.Ext(fh.Filename))
	if ext != ".pdf" {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Only .pdf files are supported"})
		return
	}
	src, err := fh.Open()
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to read uploaded file"})
		return
	}
	defer src.Close()

	head := make([]byte, 5)
	if _, err := io.ReadFull(src, head); err != nil || string(head) != "%PDF-" {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid PDF file header"})
		return
	}
	base := strings.TrimSuffix(filepath.Base(fh.Filename), filepath.Ext(fh.Filename))
	clean := safeManualFileRe.ReplaceAllString(strings.ToLower(base), "-")
	clean = strings.Trim(clean, "-")
	if clean == "" {
		clean = fmt.Sprintf("manual-%d", time.Now().Unix())
	}
	if len(clean) > 80 {
		clean = clean[:80]
	}
	fileName := fmt.Sprintf("%s-%d.pdf", clean, time.Now().Unix()%100000)

	uploadDir := filepath.Join(resolveManualsUploadDir())
	if err := os.MkdirAll(uploadDir, 0o755); err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to prepare manuals directory"})
		return
	}
	dstPath := filepath.Join(uploadDir, fileName)
	dst, err := os.OpenFile(dstPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to write PDF file"})
		return
	}
	defer dst.Close()
	if _, err := dst.Write(head); err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to save PDF header"})
		return
	}
	writtenRest, err := io.Copy(dst, src)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to save PDF body"})
		return
	}
	totalBytes := int64(len(head)) + writtenRest
	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data: gin.H{
			"file_url":        "/uploads/manuals/" + fileName,
			"file_name":       fileName,
			"file_size_bytes": totalBytes,
		},
	})
}

func resolveManualsUploadDir() string {
	for _, cand := range []string{"/app/uploads/manuals", "./uploads/manuals", "uploads/manuals"} {
		if st, err := os.Stat(cand); err == nil && st.IsDir() {
			return cand
		}
	}
	return "./uploads/manuals"
}
