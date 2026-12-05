package controllers

import (
	"encoding/json"
	"errors"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"kavten-backend/config"
	"kavten-backend/models"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// ForumController serves the public community forum and member actions.
type ForumController struct{}

const (
	forumMaxTitle       = 200
	forumMinTitle       = 6
	forumMaxPostBody    = 20000
	forumMinPostBody    = 10
	forumMaxReplyBody   = 5000
	forumMaxImages      = 8
	forumPostsPerHour   = 6
	forumRepliesPerHour = 40
	forumStaffName      = "Kavten Team"
	forumStaffAvatar    = "/images/avatars/kavten-team.svg"
)

// ForumAuthor is the only author information ever exposed publicly.
type ForumAuthor struct {
	ID          uint   `json:"id"`
	Type        string `json:"type"` // member | staff
	DisplayName string `json:"display_name"`
	AvatarURL   string `json:"avatar_url"`
}

// ForumProductRef is the lightweight product summary attached to linked topics.
type ForumProductRef struct {
	ID       uint    `json:"id"`
	SKU      string  `json:"sku"`
	Slug     string  `json:"slug"`
	Name     string  `json:"name"`
	Price    float64 `json:"price"`
	ImageURL string  `json:"image_url,omitempty"`
}

type forumPostView struct {
	models.ForumPost
	Author     ForumAuthor         `json:"author"`
	Excerpt    string              `json:"excerpt,omitempty"`
	ImageList  []string            `json:"image_list"`
	VideoList  []models.ForumVideo `json:"video_list"`
	HasVideo   bool                `json:"has_video"`
	LikedByMe  bool                `json:"liked_by_me"`
	IsMine     bool                `json:"is_mine"`
	CoverImage string              `json:"cover_image,omitempty"`
	Product    *ForumProductRef    `json:"product,omitempty"`
}

type forumReplyView struct {
	models.ForumReply
	Author    ForumAuthor `json:"author"`
	ImageList []string    `json:"image_list"`
	LikedByMe bool        `json:"liked_by_me"`
	IsMine    bool        `json:"is_mine"`
}

// ---------- shared helpers ----------

var forumSlugRe = regexp.MustCompile(`[^a-z0-9]+`)

func forumSlugify(s string) string {
	s = forumSlugRe.ReplaceAllString(strings.ToLower(s), "-")
	s = strings.Trim(s, "-")
	if len(s) > 80 {
		s = strings.Trim(s[:80], "-")
	}
	if s == "" {
		s = "topic"
	}
	return s
}

// forumCleanText strips control characters (keeping newlines/tabs) and trims.
func forumCleanText(s string) string {
	s = strings.ReplaceAll(s, "\r\n", "\n")
	s = strings.Map(func(r rune) rune {
		if r == '\n' || r == '\t' {
			return r
		}
		if unicode.IsControl(r) || r == '\u200b' || r == '\ufeff' {
			return -1
		}
		return r
	}, s)
	// Collapse runs of more than two blank lines.
	for strings.Contains(s, "\n\n\n\n") {
		s = strings.ReplaceAll(s, "\n\n\n\n", "\n\n\n")
	}
	return strings.TrimSpace(s)
}

func forumExcerpt(s string, n int) string {
	s = strings.Join(strings.Fields(s), " ")
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	r := []rune(s)
	return strings.TrimSpace(string(r[:n])) + "…"
}

// forumValidImages keeps only images uploaded through the forum endpoint.
func forumValidImages(in []string) ([]string, string) {
	out := make([]string, 0, len(in))
	seen := map[string]bool{}
	for _, raw := range in {
		u := strings.TrimSpace(raw)
		if u == "" || seen[u] {
			continue
		}
		if !strings.HasPrefix(u, "/uploads/forum/") || strings.Contains(u, "..") {
			return nil, "Only images uploaded to the forum can be attached"
		}
		seen[u] = true
		out = append(out, u)
	}
	if len(out) > forumMaxImages {
		return nil, "You can attach at most 8 images"
	}
	return out, ""
}

func forumImagesJSON(list []string) string {
	if len(list) == 0 {
		return "[]"
	}
	b, _ := json.Marshal(list)
	return string(b)
}

func forumParseImages(raw string) []string {
	out := []string{}
	if strings.TrimSpace(raw) == "" {
		return out
	}
	_ = json.Unmarshal([]byte(raw), &out)
	return out
}

const defaultForumGuidelinesTitle = "Kavten Community Guidelines"
const defaultForumGuidelinesIntro = "Welcome to the Model Engine Forum — a workshop space for makers, collectors, and first-time builders to showcase engines, troubleshoot setups, and learn together."
const defaultForumGuidelinesRules = `Be respectful and constructive — every master builder started with their first kit.
Pick the right category and share photos, short video links, or fuel/carb settings so others can help faster.
Keep posts focused on model engines, RC, steam/Stirling, 3D metal kits, and workshop craftsmanship.
No spam, misleading affiliate drops, or off-topic advertising.
Safety first — always follow fuel, pressure, and heat precautions when sharing run tips.
New topics are reviewed by a Kavten moderator to keep the community clean and helpful.`

func normalizeForumSettingDefaults(s *models.ForumSetting) {
	if strings.TrimSpace(s.GuidelinesTitle) == "" {
		s.GuidelinesTitle = defaultForumGuidelinesTitle
	}
	if strings.TrimSpace(s.GuidelinesIntro) == "" {
		s.GuidelinesIntro = defaultForumGuidelinesIntro
	}
	if strings.TrimSpace(s.GuidelinesRules) == "" {
		s.GuidelinesRules = defaultForumGuidelinesRules
	}
	if s.GuidelinesVersion < 1 {
		s.GuidelinesVersion = 1
	}
}

func splitGuidelineRules(raw string) []string {
	lines := strings.Split(strings.ReplaceAll(raw, "\r\n", "\n"), "\n")
	out := make([]string, 0, len(lines))
	for _, line := range lines {
		clean := strings.TrimSpace(strings.TrimLeft(strings.TrimSpace(line), "•-* "))
		if clean != "" {
			out = append(out, clean)
		}
	}
	return out
}

func loadForumSetting(db *gorm.DB) models.ForumSetting {
	var s models.ForumSetting
	if err := db.Order("id ASC").First(&s).Error; err != nil {
		s = models.ForumSetting{
			Enabled:              true,
			PostsNeedApproval:    true,
			RepliesNeedApproval:  false,
			GuidelinesTitle:      defaultForumGuidelinesTitle,
			GuidelinesIntro:      defaultForumGuidelinesIntro,
			GuidelinesRules:      defaultForumGuidelinesRules,
			GuidelinesVersion:    1,
			RequireGuidelinesAck: true,
		}
		db.Create(&s)
	}
	normalizeForumSettingDefaults(&s)
	return s
}

// forumHitsBlockedWord returns true when text contains an admin-blocked term.
func forumHitsBlockedWord(setting models.ForumSetting, texts ...string) bool {
	if strings.TrimSpace(setting.BlockedWords) == "" {
		return false
	}
	joined := strings.ToLower(strings.Join(texts, "\n"))
	for _, w := range strings.FieldsFunc(setting.BlockedWords, func(r rune) bool { return r == ',' || r == '\n' || r == '，' }) {
		w = strings.ToLower(strings.TrimSpace(w))
		if w != "" && strings.Contains(joined, w) {
			return true
		}
	}
	return false
}

var forumLinkRe = regexp.MustCompile(`(?i)https?://`)

// forumLooksSpammy flags link-heavy content from members for manual review.
func forumLooksSpammy(texts ...string) bool {
	return len(forumLinkRe.FindAllString(strings.Join(texts, " "), -1)) > 3
}

func memberDisplayName(c models.Customer) string {
	if c.DisplayName != nil && strings.TrimSpace(*c.DisplayName) != "" {
		return *c.DisplayName
	}
	return "Member " + strconv.FormatUint(uint64(c.ID), 10)
}

func memberAvatar(c models.Customer) string {
	if strings.TrimSpace(c.AvatarURL) != "" {
		return c.AvatarURL
	}
	return defaultAvatarFor(c.ID)
}

func defaultAvatarFor(id uint) string {
	return "/images/avatars/default-" + strconv.Itoa(int(id%8)+1) + ".svg"
}

func staffAuthor() ForumAuthor {
	return ForumAuthor{Type: "staff", DisplayName: forumStaffName, AvatarURL: forumStaffAvatar}
}

// loadForumAuthors fetches only public identity columns for the given customers.
func loadForumAuthors(db *gorm.DB, ids []uint) map[uint]ForumAuthor {
	out := map[uint]ForumAuthor{}
	if len(ids) == 0 {
		return out
	}
	var customers []models.Customer
	db.Select("id", "display_name", "avatar_url").Where("id IN ?", ids).Find(&customers)
	for _, cu := range customers {
		out[cu.ID] = ForumAuthor{ID: cu.ID, Type: "member", DisplayName: memberDisplayName(cu), AvatarURL: memberAvatar(cu)}
	}
	return out
}

func authorFor(m map[uint]ForumAuthor, customerID *uint) ForumAuthor {
	if customerID == nil {
		return staffAuthor()
	}
	if a, ok := m[*customerID]; ok {
		return a
	}
	return ForumAuthor{ID: *customerID, Type: "member", DisplayName: "Former member", AvatarURL: defaultAvatarFor(*customerID)}
}

func optionalCustomerID(c *gin.Context) uint {
	if v, ok := c.Get("customer_id"); ok {
		if id, ok := v.(uint); ok {
			return id
		}
	}
	return 0
}

func likedSet(db *gorm.DB, customerID uint, targetType string, ids []uint) map[uint]bool {
	out := map[uint]bool{}
	if customerID == 0 || len(ids) == 0 {
		return out
	}
	var likes []models.ForumLike
	db.Select("target_id").Where("customer_id = ? AND target_type = ? AND target_id IN ?", customerID, targetType, ids).Find(&likes)
	for _, l := range likes {
		out[l.TargetID] = true
	}
	return out
}

func extractFirstProductImage(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return ""
	}
	var urls []string
	if err := json.Unmarshal([]byte(raw), &urls); err == nil {
		for _, u := range urls {
			if s := strings.TrimSpace(u); s != "" {
				return s
			}
		}
	}
	return ""
}

func loadForumProductRefs(db *gorm.DB, productIDs []uint) map[uint]*ForumProductRef {
	out := map[uint]*ForumProductRef{}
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
	db.Select("id", "sku", "slug", "name", "price", "image_urls").Where("id IN ? AND is_active = ?", uniq, true).Find(&prods)
	missingImg := make([]uint, 0)
	for _, pr := range prods {
		img := extractFirstProductImage(pr.ImageURLs)
		ref := &ForumProductRef{
			ID:       pr.ID,
			SKU:      pr.SKU,
			Slug:     pr.Slug,
			Name:     pr.Name,
			Price:    pr.Price,
			ImageURL: img,
		}
		out[pr.ID] = ref
		if img == "" {
			missingImg = append(missingImg, pr.ID)
		}
	}
	if len(missingImg) > 0 && hasImagesTable() {
		var imgs []models.ProductImage
		db.Select("product_id", "url").Where("product_id IN ?", missingImg).Order("is_primary DESC, sort_order ASC, id ASC").Find(&imgs)
		for _, im := range imgs {
			if ref, ok := out[im.ProductID]; ok && ref.ImageURL == "" && strings.TrimSpace(im.URL) != "" {
				ref.ImageURL = strings.TrimSpace(im.URL)
			}
		}
	}
	return out
}

func buildPostViews(db *gorm.DB, posts []models.ForumPost, viewer uint, withExcerpt bool) []forumPostView {
	ids := make([]uint, 0, len(posts))
	cust := make([]uint, 0, len(posts))
	pids := make([]uint, 0, len(posts))
	for _, p := range posts {
		ids = append(ids, p.ID)
		if p.CustomerID != nil {
			cust = append(cust, *p.CustomerID)
		}
		if p.ProductID != nil && *p.ProductID > 0 {
			pids = append(pids, *p.ProductID)
		}
	}
	authors := loadForumAuthors(db, cust)
	liked := likedSet(db, viewer, "post", ids)
	prodRefs := loadForumProductRefs(db, pids)
	out := make([]forumPostView, 0, len(posts))
	for _, p := range posts {
		imgs := forumParseImages(p.Images)
		vids := forumParseVideos(p.Videos)
		v := forumPostView{
			ForumPost: p,
			Author:    authorFor(authors, p.CustomerID),
			ImageList: imgs,
			VideoList: vids,
			HasVideo:  len(vids) > 0,
			LikedByMe: liked[p.ID],
		}
		if p.ProductID != nil {
			v.Product = prodRefs[*p.ProductID]
		}
		if v.PostType == "" {
			v.PostType = models.ForumPostTypeDiscussion
		}
		v.IsMine = viewer != 0 && p.CustomerID != nil && *p.CustomerID == viewer
		if len(imgs) > 0 {
			v.CoverImage = imgs[0]
		} else if len(vids) > 0 && vids[0].ThumbnailURL != "" {
			v.CoverImage = vids[0].ThumbnailURL
		}
		if withExcerpt {
			v.Excerpt = forumExcerpt(forumStripRichMarkup(p.Content), 220)
			v.Content = ""
		}
		out = append(out, v)
	}
	return out
}

func forumRecountReplies(db *gorm.DB, postID uint) {
	var n int64
	db.Model(&models.ForumReply{}).Where("post_id = ? AND status = ?", postID, models.ForumStatusApproved).Count(&n)
	var last models.ForumReply
	upd := map[string]interface{}{"reply_count": n}
	if err := db.Where("post_id = ? AND status = ?", postID, models.ForumStatusApproved).Order("created_at DESC").First(&last).Error; err == nil {
		upd["last_reply_at"] = last.CreatedAt
	}
	db.Model(&models.ForumPost{}).Where("id = ?", postID).UpdateColumns(upd)
}

func forumBadRequest(c *gin.Context, msg string) {
	c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: msg})
}

// loadForumMember loads the logged-in customer and enforces forum access rules.
func loadForumMember(c *gin.Context) (models.Customer, bool) {
	cu, ok := loadCurrentCustomer(c)
	if !ok {
		return cu, false
	}
	if cu.ForumBanned {
		c.JSON(http.StatusForbidden, models.APIResponse{Success: false, Message: "Your account can no longer post in the community. Contact support if you think this is a mistake."})
		return cu, false
	}
	if cu.DisplayName == nil || strings.TrimSpace(*cu.DisplayName) == "" {
		c.JSON(http.StatusForbidden, models.APIResponse{Success: false, Message: "Please choose a display name in your community profile before posting.", Error: "display_name_required"})
		return cu, false
	}
	if !loadForumSetting(config.GetDB()).Enabled {
		c.JSON(http.StatusForbidden, models.APIResponse{Success: false, Message: "The community is temporarily read-only."})
		return cu, false
	}
	return cu, true
}

// ---------- public endpoints ----------

// GET /api/v1/forum/config — public moderation mode and first-visit community guidelines.
func (fc *ForumController) PublicConfig(c *gin.Context) {
	s := loadForumSetting(config.GetDB())
	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data: gin.H{
			"enabled":                s.Enabled,
			"posts_need_approval":    s.PostsNeedApproval,
			"replies_need_approval":  s.RepliesNeedApproval,
			"guidelines_title":       s.GuidelinesTitle,
			"guidelines_intro":       s.GuidelinesIntro,
			"guidelines_rules":       splitGuidelineRules(s.GuidelinesRules),
			"guidelines_version":     s.GuidelinesVersion,
			"require_guidelines_ack": s.RequireGuidelinesAck,
		},
	})
}

// GET /api/v1/forum/suggest?q=...&category=... — fast live autocomplete for forum search.
func (fc *ForumController) Suggest(c *gin.Context) {
	db := config.GetDB()
	kw := strings.TrimSpace(c.Query("q"))
	catSlug := strings.TrimSpace(c.Query("category"))

	type topicSuggestion struct {
		ID           uint   `json:"id"`
		Slug         string `json:"slug"`
		Title        string `json:"title"`
		PostType     string `json:"post_type"`
		EngineSpec   string `json:"engine_spec,omitempty"`
		CategoryName string `json:"category_name,omitempty"`
		CategorySlug string `json:"category_slug,omitempty"`
		ReplyCount   int    `json:"reply_count"`
		LikeCount    int    `json:"like_count"`
		CoverImage   string `json:"cover_image,omitempty"`
		HasVideo     bool   `json:"has_video"`
	}
	type categorySuggestion struct {
		ID        uint   `json:"id"`
		Name      string `json:"name"`
		Slug      string `json:"slug"`
		PostCount int64  `json:"post_count"`
	}

	like := ""
	if kw != "" {
		like = "%" + strings.ReplaceAll(strings.ReplaceAll(kw, "%", ""), "_", "") + "%"
	}

	// Matching categories
	var cats []models.ForumCategory
	cq := db.Where("is_active = ?", true).Order("sort_order ASC, id ASC")
	if like != "" {
		cq = cq.Where("(name LIKE ? OR description LIKE ? OR slug LIKE ?)", like, like, like)
	}
	cq.Limit(4).Find(&cats)
	catOut := make([]categorySuggestion, 0, len(cats))
	for _, ct := range cats {
		var cnt int64
		db.Model(&models.ForumPost{}).Where("status = ? AND category_id = ?", models.ForumStatusApproved, ct.ID).Count(&cnt)
		catOut = append(catOut, categorySuggestion{ID: ct.ID, Name: ct.Name, Slug: ct.Slug, PostCount: cnt})
	}

	// Matching approved topics
	pq := db.Model(&models.ForumPost{}).Where("status = ?", models.ForumStatusApproved)
	if catSlug != "" {
		var cat models.ForumCategory
		if db.Where("slug = ? AND is_active = ?", catSlug, true).First(&cat).Error == nil {
			pq = pq.Where("category_id = ?", cat.ID)
		}
	}
	if like != "" {
		pq = pq.Where("(title LIKE ? OR engine_spec LIKE ? OR content LIKE ?)", like, like, like)
	}
	var posts []models.ForumPost
	pq.Preload("Category").Order("is_pinned DESC, like_count DESC, COALESCE(last_reply_at, created_at) DESC").Limit(6).Find(&posts)
	topicOut := make([]topicSuggestion, 0, len(posts))
	for _, p := range posts {
		imgs := forumParseImages(p.Images)
		vids := forumParseVideos(p.Videos)
		cover := ""
		if len(imgs) > 0 {
			cover = imgs[0]
		} else if len(vids) > 0 {
			cover = vids[0].ThumbnailURL
		}
		pt := p.PostType
		if pt == "" {
			pt = models.ForumPostTypeDiscussion
		}
		item := topicSuggestion{
			ID:         p.ID,
			Slug:       p.Slug,
			Title:      p.Title,
			PostType:   pt,
			EngineSpec: p.EngineSpec,
			ReplyCount: p.ReplyCount,
			LikeCount:  p.LikeCount,
			CoverImage: cover,
			HasVideo:   len(vids) > 0,
		}
		if p.Category != nil {
			item.CategoryName = p.Category.Name
			item.CategorySlug = p.Category.Slug
		}
		topicOut = append(topicOut, item)
	}

	// Matching product discussion boards (search active catalog, prioritize models with discussions).
	var prodOut []*ForumProductHub
	if like != "" {
		type pidRow struct {
			ID uint
		}
		var pidRows []pidRow
		statsSub := `(SELECT product_id, COUNT(*) AS topic_count, MAX(COALESCE(last_reply_at, created_at)) AS last_activity_at FROM forum_posts WHERE status = 'approved' AND product_id IS NOT NULL GROUP BY product_id) fp`
		db.Table("products").
			Select("products.id").
			Joins("LEFT JOIN "+statsSub+" ON fp.product_id = products.id").
			Where("products.is_active = ? AND (products.name LIKE ? OR products.sku LIKE ? OR products.brand LIKE ? OR products.model LIKE ?)", true, like, like, like, like).
			Order("COALESCE(fp.topic_count, 0) DESC, fp.last_activity_at DESC, products.is_featured DESC, products.id DESC").
			Limit(4).
			Scan(&pidRows)
		pids := make([]uint, 0, len(pidRows))
		for _, r := range pidRows {
			pids = append(pids, r.ID)
		}
		hubMap := buildForumProductHubs(db, pids, false)
		prodOut = make([]*ForumProductHub, 0, len(pids))
		for _, id := range pids {
			if hub, ok := hubMap[id]; ok {
				prodOut = append(prodOut, hub)
			}
		}
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data: gin.H{
			"query":      kw,
			"topics":     topicOut,
			"categories": catOut,
			"products":   prodOut,
		},
	})
}

// GET /api/v1/forum/categories
func (fc *ForumController) Categories(c *gin.Context) {
	db := config.GetDB()
	cats := []models.ForumCategory{}
	db.Where("is_active = ?", true).Order("sort_order ASC, id ASC").Find(&cats)
	type row struct {
		CategoryID uint
		N          int64
	}
	var rows []row
	db.Model(&models.ForumPost{}).Select("category_id, COUNT(*) AS n").Where("status = ?", models.ForumStatusApproved).Group("category_id").Scan(&rows)
	counts := map[uint]int64{}
	for _, r := range rows {
		counts[r.CategoryID] = r.N
	}
	for i := range cats {
		cats[i].PostCount = counts[cats[i].ID]
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: cats})
}

// GET /api/v1/forum/posts
func (fc *ForumController) ListPosts(c *gin.Context) {
	db := config.GetDB()
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	if page < 1 {
		page = 1
	}
	if size < 1 || size > 50 {
		size = 20
	}
	q := db.Model(&models.ForumPost{}).Where("forum_posts.status = ?", models.ForumStatusApproved)
	if slug := strings.TrimSpace(c.Query("category")); slug != "" {
		var cat models.ForumCategory
		if err := db.Where("slug = ? AND is_active = ?", slug, true).First(&cat).Error; err != nil {
			c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: gin.H{"posts": []forumPostView{}, "total": 0, "page": page, "page_size": size}})
			return
		}
		q = q.Where("category_id = ?", cat.ID)
	}
	if kw := strings.TrimSpace(c.Query("q")); kw != "" {
		like := "%" + strings.ReplaceAll(strings.ReplaceAll(kw, "%", ""), "_", "") + "%"
		q = q.Where("(title LIKE ? OR content LIKE ? OR engine_spec LIKE ?)", like, like, like)
	}
	if pt := strings.TrimSpace(c.Query("post_type")); pt != "" && models.ValidForumPostType(pt) {
		q = q.Where("post_type = ?", pt)
	}
	pid, _ := strconv.Atoi(c.Query("product_id"))
	if pid > 0 {
		q = q.Where("product_id = ?", pid)
	}
	var total int64
	q.Count(&total)
	order := "is_pinned DESC, COALESCE(last_reply_at, created_at) DESC"
	switch c.Query("sort") {
	case "new":
		order = "is_pinned DESC, created_at DESC"
	case "top":
		order = "like_count DESC, reply_count DESC, created_at DESC"
	}
	var posts []models.ForumPost
	q.Preload("Category").Order(order).Offset((page - 1) * size).Limit(size).Find(&posts)
	viewer := optionalCustomerID(c)
	resp := gin.H{
		"posts":     buildPostViews(db, posts, viewer, true),
		"total":     total,
		"page":      page,
		"page_size": size,
	}

	if pid > 0 {
		type typeRow struct {
			PostType string
			N        int64
		}
		var rows []typeRow
		db.Model(&models.ForumPost{}).
			Select("COALESCE(NULLIF(post_type,''), 'discussion') AS post_type, COUNT(*) AS n").
			Where("status = ? AND product_id = ?", models.ForumStatusApproved, pid).
			Group("post_type").
			Scan(&rows)
		stats := map[string]int64{"total": 0, "question": 0, "showcase": 0, "guide": 0, "discussion": 0}
		for _, r := range rows {
			stats[r.PostType] += r.N
			stats["total"] += r.N
		}
		resp["product_stats"] = stats

		if total == 0 && c.Query("include_related") == "true" {
			var relPosts []models.ForumPost
			var prod models.Product
			if db.Select("id", "category_id").First(&prod, pid).Error == nil && prod.CategoryID > 0 {
				db.Model(&models.ForumPost{}).
					Preload("Category").
					Joins("JOIN products pr ON pr.id = forum_posts.product_id").
					Where("forum_posts.status = ? AND forum_posts.product_id <> ? AND pr.category_id = ?", models.ForumStatusApproved, pid, prod.CategoryID).
					Order("forum_posts.like_count DESC, forum_posts.reply_count DESC, forum_posts.created_at DESC").
					Limit(3).
					Find(&relPosts)
			}
			if len(relPosts) == 0 {
				db.Model(&models.ForumPost{}).
					Preload("Category").
					Where("status = ?", models.ForumStatusApproved).
					Order("is_pinned DESC, like_count DESC, reply_count DESC, created_at DESC").
					Limit(3).
					Find(&relPosts)
			}
			if len(relPosts) > 0 {
				resp["related_posts"] = buildPostViews(db, relPosts, viewer, true)
			}
		}
	}

	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: resp})
}

// GET /api/v1/forum/products/search?q=... — fast lightweight product picker for forum topics.
func (fc *ForumController) SearchProducts(c *gin.Context) {
	db := config.GetDB()
	kw := strings.TrimSpace(c.Query("q"))
	q := db.Model(&models.Product{}).Select("id", "sku", "slug", "name", "price", "image_urls").Where("is_active = ?", true)
	if kw != "" {
		like := "%" + strings.ReplaceAll(strings.ReplaceAll(kw, "%", ""), "_", "") + "%"
		q = q.Where("(name LIKE ? OR sku LIKE ? OR brand LIKE ?)", like, like, like)
	}
	var prods []models.Product
	q.Order("is_featured DESC, id DESC").Limit(8).Find(&prods)
	ids := make([]uint, 0, len(prods))
	for _, p := range prods {
		ids = append(ids, p.ID)
	}
	refs := loadForumProductRefs(db, ids)
	out := make([]*ForumProductRef, 0, len(prods))
	for _, p := range prods {
		if ref, ok := refs[p.ID]; ok {
			out = append(out, ref)
		}
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: out})
}

// GET /api/v1/forum/posts/:id
func (fc *ForumController) GetPost(c *gin.Context) {
	db := config.GetDB()
	id, _ := strconv.Atoi(c.Param("id"))
	viewer := optionalCustomerID(c)
	var post models.ForumPost
	if err := db.Preload("Category").First(&post, id).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Topic not found"})
		return
	}
	isOwner := viewer != 0 && post.CustomerID != nil && *post.CustomerID == viewer
	if post.Status != models.ForumStatusApproved && !isOwner {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Topic not found"})
		return
	}
	if post.Status == models.ForumStatusApproved && c.Query("count_view") == "1" {
		db.Model(&models.ForumPost{}).Where("id = ?", post.ID).UpdateColumn("view_count", gorm.Expr("view_count + 1"))
	}

	var replies []models.ForumReply
	rq := db.Where("post_id = ?", post.ID)
	if viewer != 0 {
		rq = rq.Where("(status = ? OR (customer_id = ? AND status = ?))", models.ForumStatusApproved, viewer, models.ForumStatusPending)
	} else {
		rq = rq.Where("status = ?", models.ForumStatusApproved)
	}
	rq.Order("created_at ASC").Limit(500).Find(&replies)

	cust := []uint{}
	rids := []uint{}
	for _, r := range replies {
		rids = append(rids, r.ID)
		if r.CustomerID != nil {
			cust = append(cust, *r.CustomerID)
		}
	}
	authors := loadForumAuthors(db, cust)
	liked := likedSet(db, viewer, "reply", rids)
	replyViews := make([]forumReplyView, 0, len(replies))
	for _, r := range replies {
		rv := forumReplyView{ForumReply: r, Author: authorFor(authors, r.CustomerID), ImageList: forumParseImages(r.Images), LikedByMe: liked[r.ID]}
		rv.IsMine = viewer != 0 && r.CustomerID != nil && *r.CustomerID == viewer
		replyViews = append(replyViews, rv)
	}

	views := buildPostViews(db, []models.ForumPost{post}, viewer, false)
	var related []models.Product
	if post.ProductID != nil {
		db.Select("id", "sku", "slug", "name", "price", "image_urls").Where("id = ? AND is_active = ?", *post.ProductID, true).Find(&related)
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: gin.H{
		"post":    views[0],
		"replies": replyViews,
		"product": related,
	}})
}

// GET /api/v1/forum/sitemap — approved topics for the XML sitemap.
func (fc *ForumController) Sitemap(c *gin.Context) {
	type entry struct {
		ID        uint      `json:"id"`
		Slug      string    `json:"slug"`
		UpdatedAt time.Time `json:"updated_at"`
	}
	rows := []entry{}
	config.GetDB().Model(&models.ForumPost{}).Select("id, slug, GREATEST(updated_at, COALESCE(last_reply_at, updated_at)) AS updated_at").
		Where("status = ?", models.ForumStatusApproved).Order("id DESC").Limit(5000).Scan(&rows)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: rows})
}

// ---------- member endpoints ----------

type forumPostInput struct {
	CategoryID uint                `json:"category_id"`
	PostType   string              `json:"post_type"`
	EngineSpec string              `json:"engine_spec"`
	Title      string              `json:"title"`
	Content    string              `json:"content"`
	Images     []string            `json:"images"`
	Videos     []models.ForumVideo `json:"videos"`
	ProductID  *uint               `json:"product_id"`
}

func validateForumPostInput(db *gorm.DB, in *forumPostInput) string {
	in.Title = forumCleanText(strings.ReplaceAll(in.Title, "\n", " "))
	in.Content = forumCleanText(in.Content)
	in.EngineSpec = forumExcerpt(forumCleanText(strings.ReplaceAll(in.EngineSpec, "\n", " ")), 150)
	pt := strings.ToLower(strings.TrimSpace(in.PostType))
	if !models.ValidForumPostType(pt) {
		pt = models.ForumPostTypeDiscussion
	}
	in.PostType = pt
	if n := utf8.RuneCountInString(in.Title); n < forumMinTitle || n > forumMaxTitle {
		return "Title must be between 6 and 200 characters"
	}
	if n := utf8.RuneCountInString(in.Content); n < forumMinPostBody || n > forumMaxPostBody {
		return "Post content must be between 10 and 20000 characters"
	}
	var cat models.ForumCategory
	if err := db.Where("id = ? AND is_active = ?", in.CategoryID, true).First(&cat).Error; err != nil {
		return "Please choose a valid category"
	}
	if in.ProductID != nil {
		if *in.ProductID == 0 {
			in.ProductID = nil
		} else {
			var n int64
			db.Model(&models.Product{}).Where("id = ? AND is_active = ?", *in.ProductID, true).Count(&n)
			if n == 0 {
				in.ProductID = nil
			}
		}
	}
	return ""
}

// POST /api/v1/customer/forum/posts
func (fc *ForumController) CreatePost(c *gin.Context) {
	cu, ok := loadForumMember(c)
	if !ok {
		return
	}
	db := config.GetDB()
	var in forumPostInput
	if err := c.ShouldBindJSON(&in); err != nil {
		forumBadRequest(c, "Invalid request")
		return
	}
	if msg := validateForumPostInput(db, &in); msg != "" {
		forumBadRequest(c, msg)
		return
	}
	imgs, msg := forumValidImages(in.Images)
	if msg != "" {
		forumBadRequest(c, msg)
		return
	}
	vids, vmsg := forumValidVideos(in.Videos)
	if vmsg != "" {
		forumBadRequest(c, vmsg)
		return
	}
	var recent int64
	db.Model(&models.ForumPost{}).Where("customer_id = ? AND created_at > ?", cu.ID, time.Now().Add(-time.Hour)).Count(&recent)
	if recent >= forumPostsPerHour {
		c.JSON(http.StatusTooManyRequests, models.APIResponse{Success: false, Message: "You are posting too quickly. Please try again later."})
		return
	}
	setting := loadForumSetting(db)
	status := models.ForumStatusApproved
	if setting.PostsNeedApproval || forumHitsBlockedWord(setting, in.Title, in.Content, in.EngineSpec) || forumLooksSpammy(in.Content) {
		status = models.ForumStatusPending
	}
	cid := cu.ID
	post := models.ForumPost{
		CategoryID: in.CategoryID,
		CustomerID: &cid,
		PostType:   in.PostType,
		EngineSpec: in.EngineSpec,
		Title:      in.Title,
		Slug:       forumSlugify(in.Title),
		Content:    in.Content,
		Images:     forumImagesJSON(imgs),
		Videos:     forumVideosJSON(vids),
		ProductID:  in.ProductID,
		Status:     status,
	}
	if err := db.Create(&post).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to create topic"})
		return
	}
	msgOut := "Topic published"
	if status == models.ForumStatusPending {
		msgOut = "Thanks! Your topic was submitted and will appear after a moderator reviews it."
	}
	c.JSON(http.StatusCreated, models.APIResponse{Success: true, Message: msgOut, Data: post})
}

// PUT /api/v1/customer/forum/posts/:id
func (fc *ForumController) UpdatePost(c *gin.Context) {
	cu, ok := loadForumMember(c)
	if !ok {
		return
	}
	db := config.GetDB()
	var post models.ForumPost
	if err := db.Where("id = ? AND customer_id = ?", c.Param("id"), cu.ID).First(&post).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Topic not found"})
		return
	}
	if post.IsLocked || post.Status == models.ForumStatusHidden {
		c.JSON(http.StatusForbidden, models.APIResponse{Success: false, Message: "This topic can no longer be edited"})
		return
	}
	var in forumPostInput
	if err := c.ShouldBindJSON(&in); err != nil {
		forumBadRequest(c, "Invalid request")
		return
	}
	if msg := validateForumPostInput(db, &in); msg != "" {
		forumBadRequest(c, msg)
		return
	}
	imgs, msg := forumValidImages(in.Images)
	if msg != "" {
		forumBadRequest(c, msg)
		return
	}
	vids, vmsg := forumValidVideos(in.Videos)
	if vmsg != "" {
		forumBadRequest(c, vmsg)
		return
	}
	setting := loadForumSetting(db)
	status := post.Status
	if status == models.ForumStatusRejected || setting.PostsNeedApproval || forumHitsBlockedWord(setting, in.Title, in.Content, in.EngineSpec) || forumLooksSpammy(in.Content) {
		status = models.ForumStatusPending
	}
	now := time.Now()
	db.Model(&post).Updates(map[string]interface{}{
		"category_id": in.CategoryID,
		"post_type":   in.PostType,
		"engine_spec": in.EngineSpec,
		"title":       in.Title,
		"slug":        forumSlugify(in.Title),
		"content":     in.Content,
		"images":      forumImagesJSON(imgs),
		"videos":      forumVideosJSON(vids),
		"product_id":  in.ProductID,
		"status":      status,
		"edited_at":   &now,
		"reject_reason": "",
	})
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Topic updated", Data: gin.H{"id": post.ID, "status": status}})
}

// DELETE /api/v1/customer/forum/posts/:id
func (fc *ForumController) DeletePost(c *gin.Context) {
	cu, ok := loadCurrentCustomer(c)
	if !ok {
		return
	}
	db := config.GetDB()
	var post models.ForumPost
	if err := db.Where("id = ? AND customer_id = ?", c.Param("id"), cu.ID).First(&post).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Topic not found"})
		return
	}
	deleteForumPost(db, post.ID)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Topic deleted"})
}

func deleteForumPost(db *gorm.DB, postID uint) {
	_ = db.Transaction(func(tx *gorm.DB) error {
		var replyIDs []uint
		tx.Model(&models.ForumReply{}).Where("post_id = ?", postID).Pluck("id", &replyIDs)
		if len(replyIDs) > 0 {
			tx.Where("target_type = ? AND target_id IN ?", "reply", replyIDs).Delete(&models.ForumLike{})
			tx.Where("target_type = ? AND target_id IN ?", "reply", replyIDs).Delete(&models.ForumReport{})
		}
		tx.Where("post_id = ?", postID).Delete(&models.ForumReply{})
		tx.Where("target_type = ? AND target_id = ?", "post", postID).Delete(&models.ForumLike{})
		tx.Where("target_type = ? AND target_id = ?", "post", postID).Delete(&models.ForumReport{})
		return tx.Delete(&models.ForumPost{}, postID).Error
	})
}

type forumReplyInput struct {
	Content string   `json:"content"`
	Images  []string `json:"images"`
}

// POST /api/v1/customer/forum/posts/:id/replies
func (fc *ForumController) CreateReply(c *gin.Context) {
	cu, ok := loadForumMember(c)
	if !ok {
		return
	}
	db := config.GetDB()
	var post models.ForumPost
	if err := db.Where("id = ? AND status = ?", c.Param("id"), models.ForumStatusApproved).First(&post).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Topic not found"})
		return
	}
	if post.IsLocked {
		c.JSON(http.StatusForbidden, models.APIResponse{Success: false, Message: "This topic is locked"})
		return
	}
	var in forumReplyInput
	if err := c.ShouldBindJSON(&in); err != nil {
		forumBadRequest(c, "Invalid request")
		return
	}
	in.Content = forumCleanText(in.Content)
	if n := utf8.RuneCountInString(in.Content); n < 2 || n > forumMaxReplyBody {
		forumBadRequest(c, "Reply must be between 2 and 5000 characters")
		return
	}
	imgs, msg := forumValidImages(in.Images)
	if msg != "" {
		forumBadRequest(c, msg)
		return
	}
	var recent int64
	db.Model(&models.ForumReply{}).Where("customer_id = ? AND created_at > ?", cu.ID, time.Now().Add(-time.Hour)).Count(&recent)
	if recent >= forumRepliesPerHour {
		c.JSON(http.StatusTooManyRequests, models.APIResponse{Success: false, Message: "You are replying too quickly. Please try again later."})
		return
	}
	setting := loadForumSetting(db)
	status := models.ForumStatusApproved
	if setting.RepliesNeedApproval || forumHitsBlockedWord(setting, in.Content) || forumLooksSpammy(in.Content) {
		status = models.ForumStatusPending
	}
	cid := cu.ID
	reply := models.ForumReply{PostID: post.ID, CustomerID: &cid, Content: in.Content, Images: forumImagesJSON(imgs), Status: status}
	if err := db.Create(&reply).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to post reply"})
		return
	}
	forumRecountReplies(db, post.ID)
	msgOut := "Reply posted"
	if status == models.ForumStatusPending {
		msgOut = "Your reply was submitted and will appear after review."
	}
	authors := loadForumAuthors(db, []uint{cu.ID})
	c.JSON(http.StatusCreated, models.APIResponse{Success: true, Message: msgOut, Data: forumReplyView{
		ForumReply: reply, Author: authorFor(authors, &cid), ImageList: imgs, IsMine: true,
	}})
}

// PUT /api/v1/customer/forum/replies/:id
func (fc *ForumController) UpdateReply(c *gin.Context) {
	cu, ok := loadForumMember(c)
	if !ok {
		return
	}
	db := config.GetDB()
	var reply models.ForumReply
	if err := db.Where("id = ? AND customer_id = ?", c.Param("id"), cu.ID).First(&reply).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Reply not found"})
		return
	}
	if reply.Status == models.ForumStatusHidden {
		c.JSON(http.StatusForbidden, models.APIResponse{Success: false, Message: "This reply can no longer be edited"})
		return
	}
	var in forumReplyInput
	if err := c.ShouldBindJSON(&in); err != nil {
		forumBadRequest(c, "Invalid request")
		return
	}
	in.Content = forumCleanText(in.Content)
	if n := utf8.RuneCountInString(in.Content); n < 2 || n > forumMaxReplyBody {
		forumBadRequest(c, "Reply must be between 2 and 5000 characters")
		return
	}
	imgs, msg := forumValidImages(in.Images)
	if msg != "" {
		forumBadRequest(c, msg)
		return
	}
	setting := loadForumSetting(db)
	status := reply.Status
	if status == models.ForumStatusRejected || setting.RepliesNeedApproval || forumHitsBlockedWord(setting, in.Content) || forumLooksSpammy(in.Content) {
		status = models.ForumStatusPending
	}
	now := time.Now()
	db.Model(&reply).Updates(map[string]interface{}{"content": in.Content, "images": forumImagesJSON(imgs), "status": status, "edited_at": &now, "reject_reason": ""})
	forumRecountReplies(db, reply.PostID)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Reply updated", Data: gin.H{"id": reply.ID, "status": status}})
}

// DELETE /api/v1/customer/forum/replies/:id
func (fc *ForumController) DeleteReply(c *gin.Context) {
	cu, ok := loadCurrentCustomer(c)
	if !ok {
		return
	}
	db := config.GetDB()
	var reply models.ForumReply
	if err := db.Where("id = ? AND customer_id = ?", c.Param("id"), cu.ID).First(&reply).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Reply not found"})
		return
	}
	db.Where("target_type = ? AND target_id = ?", "reply", reply.ID).Delete(&models.ForumLike{})
	db.Delete(&reply)
	forumRecountReplies(db, reply.PostID)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Reply deleted"})
}

// POST /api/v1/customer/forum/like  {target_type, target_id}
func (fc *ForumController) ToggleLike(c *gin.Context) {
	cu, ok := loadCurrentCustomer(c)
	if !ok {
		return
	}
	var in struct {
		TargetType string `json:"target_type"`
		TargetID   uint   `json:"target_id"`
	}
	if err := c.ShouldBindJSON(&in); err != nil || (in.TargetType != "post" && in.TargetType != "reply") || in.TargetID == 0 {
		forumBadRequest(c, "Invalid like target")
		return
	}
	db := config.GetDB()
	var table interface{} = &models.ForumPost{}
	if in.TargetType == "reply" {
		table = &models.ForumReply{}
	}
	var exists int64
	db.Model(table).Where("id = ? AND status = ?", in.TargetID, models.ForumStatusApproved).Count(&exists)
	if exists == 0 {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Content not found"})
		return
	}
	liked := false
	err := db.Transaction(func(tx *gorm.DB) error {
		var like models.ForumLike
		res := tx.Where("customer_id = ? AND target_type = ? AND target_id = ?", cu.ID, in.TargetType, in.TargetID).Limit(1).Find(&like)
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected > 0 {
			if err := tx.Delete(&like).Error; err != nil {
				return err
			}
		} else {
			if err := tx.Create(&models.ForumLike{CustomerID: cu.ID, TargetType: in.TargetType, TargetID: in.TargetID}).Error; err != nil {
				return err
			}
			liked = true
		}
		var n int64
		tx.Model(&models.ForumLike{}).Where("target_type = ? AND target_id = ?", in.TargetType, in.TargetID).Count(&n)
		return tx.Model(table).Where("id = ?", in.TargetID).UpdateColumn("like_count", n).Error
	})
	if err != nil {
		c.JSON(http.StatusConflict, models.APIResponse{Success: false, Message: "Please try again"})
		return
	}
	var count int64
	db.Model(&models.ForumLike{}).Where("target_type = ? AND target_id = ?", in.TargetType, in.TargetID).Count(&count)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: gin.H{"liked": liked, "like_count": count}})
}

// POST /api/v1/customer/forum/report {target_type, target_id, reason}
func (fc *ForumController) Report(c *gin.Context) {
	cu, ok := loadCurrentCustomer(c)
	if !ok {
		return
	}
	var in struct {
		TargetType string `json:"target_type"`
		TargetID   uint   `json:"target_id"`
		Reason     string `json:"reason"`
	}
	if err := c.ShouldBindJSON(&in); err != nil || (in.TargetType != "post" && in.TargetType != "reply") || in.TargetID == 0 {
		forumBadRequest(c, "Invalid report")
		return
	}
	in.Reason = forumExcerpt(forumCleanText(in.Reason), 480)
	db := config.GetDB()
	var dup int64
	db.Model(&models.ForumReport{}).Where("customer_id = ? AND target_type = ? AND target_id = ? AND status = ?", cu.ID, in.TargetType, in.TargetID, "open").Count(&dup)
	if dup == 0 {
		db.Create(&models.ForumReport{CustomerID: cu.ID, TargetType: in.TargetType, TargetID: in.TargetID, Reason: in.Reason, Status: "open"})
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Thanks, a moderator will take a look."})
}

// GET /api/v1/customer/forum/my-posts — includes pending/rejected so members can track review.
func (fc *ForumController) MyPosts(c *gin.Context) {
	cu, ok := loadCurrentCustomer(c)
	if !ok {
		return
	}
	db := config.GetDB()
	posts := []models.ForumPost{}
	db.Preload("Category").Where("customer_id = ?", cu.ID).Order("created_at DESC").Limit(100).Find(&posts)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: buildPostViews(db, posts, cu.ID, true)})
}

// ---------- community profile ----------

var displayNameRe = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9 _.\-]{1,28}[A-Za-z0-9_]$`)

var reservedDisplayNames = []string{"admin", "administrator", "moderator", "kavten", "support", "staff", "official", "system", "root"}

func validateDisplayName(name string) string {
	name = strings.TrimSpace(name)
	if !displayNameRe.MatchString(name) || strings.Contains(name, "  ") {
		return "Display name must be 3-30 characters: letters, numbers, spaces, dot, dash or underscore"
	}
	lower := strings.ToLower(name)
	for _, r := range reservedDisplayNames {
		if strings.Contains(lower, r) {
			return "That display name is reserved. Please choose another one."
		}
	}
	return ""
}

func displayNameTaken(db *gorm.DB, name string, exceptID uint) bool {
	var n int64
	db.Model(&models.Customer{}).Where("LOWER(display_name) = LOWER(?) AND id <> ?", name, exceptID).Count(&n)
	return n > 0
}

// suggestDisplayName builds a unique, valid default handle for new accounts.
func suggestDisplayName(db *gorm.DB, fullName, email string) string {
	base := regexp.MustCompile(`[^A-Za-z0-9]+`).ReplaceAllString(fullName, "")
	if len(base) < 3 {
		base = regexp.MustCompile(`[^A-Za-z0-9]+`).ReplaceAllString(strings.Split(email, "@")[0], "")
	}
	if len(base) < 3 {
		base = "Maker"
	}
	if len(base) > 20 {
		base = base[:20]
	}
	if validateDisplayName(base) != "" {
		base = "Maker"
	}
	for i := 0; i < 20; i++ {
		cand := base + strconv.Itoa(1000+int(time.Now().UnixNano()%9000))
		if !displayNameTaken(db, cand, 0) {
			return cand
		}
	}
	return "Maker" + strconv.FormatInt(time.Now().UnixNano()%1_000_000_000, 10)
}

func isAllowedAvatar(customerID uint, url string) bool {
	if url == "" {
		return true
	}
	if regexp.MustCompile(`^/images/avatars/default-[1-8]\.svg$`).MatchString(url) {
		return true
	}
	prefix := "/uploads/avatars/c" + strconv.FormatUint(uint64(customerID), 10) + "-"
	return strings.HasPrefix(url, prefix) && !strings.Contains(url, "..") && strings.HasSuffix(url, ".jpg")
}

// PUT /api/v1/customer/community-profile
func (fc *ForumController) UpdateCommunityProfile(c *gin.Context) {
	cu, ok := loadCurrentCustomer(c)
	if !ok {
		return
	}
	var in models.CustomerCommunityProfileRequest
	if err := c.ShouldBindJSON(&in); err != nil {
		forumBadRequest(c, "Invalid request")
		return
	}
	db := config.GetDB()
	name := strings.TrimSpace(in.DisplayName)
	if msg := validateDisplayName(name); msg != "" {
		forumBadRequest(c, msg)
		return
	}
	if displayNameTaken(db, name, cu.ID) {
		c.JSON(http.StatusConflict, models.APIResponse{Success: false, Message: "That display name is already taken", Error: "display_name_taken"})
		return
	}
	avatar := strings.TrimSpace(in.AvatarURL)
	if !isAllowedAvatar(cu.ID, avatar) {
		forumBadRequest(c, "Invalid avatar")
		return
	}
	bio := forumExcerpt(forumCleanText(strings.ReplaceAll(in.Bio, "\n", " ")), 280)
	if err := db.Model(&cu).Updates(map[string]interface{}{"display_name": name, "avatar_url": avatar, "bio": bio}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to save profile"})
		return
	}
	db.First(&cu, cu.ID)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Profile saved", Data: cu})
}

// GET /api/v1/customer/display-name/check?name=
func (fc *ForumController) CheckDisplayName(c *gin.Context) {
	name := strings.TrimSpace(c.Query("name"))
	if msg := validateDisplayName(name); msg != "" {
		c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: gin.H{"available": false, "message": msg}})
		return
	}
	exceptID := optionalCustomerID(c)
	if displayNameTaken(config.GetDB(), name, exceptID) {
		c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: gin.H{"available": false, "message": "Already taken"}})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: gin.H{"available": true}})
}

// assignRegistrationIdentity picks the requested (or a generated) display name
// and a default avatar for a brand-new account. Returns a user-facing error
// message when the requested name is invalid or taken.
func assignRegistrationIdentity(db *gorm.DB, cu *models.Customer, requested string) string {
	requested = strings.TrimSpace(requested)
	name := ""
	if requested != "" {
		if msg := validateDisplayName(requested); msg != "" {
			return msg
		}
		if displayNameTaken(db, requested, 0) {
			return "That display name is already taken"
		}
		name = requested
	} else {
		name = suggestDisplayName(db, cu.FullName, cu.Email)
	}
	cu.DisplayName = &name
	cu.AvatarURL = "/images/avatars/default-" + strconv.Itoa(int(time.Now().UnixNano()%8)+1) + ".svg"
	return ""
}

var errForumNotFound = errors.New("not found")
