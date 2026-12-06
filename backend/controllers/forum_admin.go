package controllers

import (
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"kavten-backend/config"
	"kavten-backend/models"
	"kavten-backend/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// ForumAdminController powers the moderation screens in /admin/forum.
type ForumAdminController struct{}

func adminUserID(c *gin.Context) *uint {
	if v, ok := c.Get("user_id"); ok {
		if id, ok := v.(uint); ok {
			return &id
		}
	}
	return nil
}

// adminAuthorMap also returns e-mail for moderators (never sent to public endpoints).
type adminAuthorInfo struct {
	ForumAuthor
	Email       string `json:"email,omitempty"`
	ForumBanned bool   `json:"forum_banned"`
}

func loadAdminAuthors(db *gorm.DB, ids []uint) map[uint]adminAuthorInfo {
	out := map[uint]adminAuthorInfo{}
	if len(ids) == 0 {
		return out
	}
	var customers []models.Customer
	db.Select("id", "email", "display_name", "avatar_url", "forum_banned").Where("id IN ?", ids).Find(&customers)
	for _, cu := range customers {
		out[cu.ID] = adminAuthorInfo{
			ForumAuthor: ForumAuthor{ID: cu.ID, Type: "member", DisplayName: memberDisplayName(cu), AvatarURL: memberAvatar(cu)},
			Email:       cu.Email, ForumBanned: cu.ForumBanned,
		}
	}
	return out
}

func adminAuthorFor(m map[uint]adminAuthorInfo, id *uint) adminAuthorInfo {
	if id == nil {
		return adminAuthorInfo{ForumAuthor: staffAuthor()}
	}
	if a, ok := m[*id]; ok {
		return a
	}
	return adminAuthorInfo{ForumAuthor: ForumAuthor{ID: *id, Type: "member", DisplayName: "Deleted member"}}
}

func pageParams(c *gin.Context) (int, int) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	if page < 1 {
		page = 1
	}
	if size < 1 || size > 100 {
		size = 20
	}
	return page, size
}

// GET /admin/forum/stats
func (ac *ForumAdminController) Stats(c *gin.Context) {
	db := config.GetDB()
	var pendingPosts, pendingReplies, openReports, totalPosts, totalReplies int64
	db.Model(&models.ForumPost{}).Where("status = ?", models.ForumStatusPending).Count(&pendingPosts)
	db.Model(&models.ForumReply{}).Where("status = ?", models.ForumStatusPending).Count(&pendingReplies)
	db.Model(&models.ForumReport{}).Where("status = ?", "open").Count(&openReports)
	db.Model(&models.ForumPost{}).Count(&totalPosts)
	db.Model(&models.ForumReply{}).Count(&totalReplies)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: gin.H{
		"pending_posts": pendingPosts, "pending_replies": pendingReplies, "open_reports": openReports,
		"total_posts": totalPosts, "total_replies": totalReplies,
	}})
}

// ----- categories -----

func (ac *ForumAdminController) ListCategories(c *gin.Context) {
	db := config.GetDB()
	cats := []models.ForumCategory{}
	db.Order("sort_order ASC, id ASC").Find(&cats)
	type row struct {
		CategoryID uint
		N          int64
	}
	var rows []row
	db.Model(&models.ForumPost{}).Select("category_id, COUNT(*) AS n").Group("category_id").Scan(&rows)
	counts := map[uint]int64{}
	for _, r := range rows {
		counts[r.CategoryID] = r.N
	}
	for i := range cats {
		cats[i].PostCount = counts[cats[i].ID]
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: cats})
}

type forumCategoryInput struct {
	Name        string `json:"name"`
	Slug        string `json:"slug"`
	Description string `json:"description"`
	SortOrder   int    `json:"sort_order"`
	IsActive    *bool  `json:"is_active"`
}

func (ac *ForumAdminController) SaveCategory(c *gin.Context) {
	db := config.GetDB()
	var in forumCategoryInput
	if err := c.ShouldBindJSON(&in); err != nil {
		forumBadRequest(c, "Invalid request")
		return
	}
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" || utf8.RuneCountInString(in.Name) > 80 {
		forumBadRequest(c, "Category name is required (max 80 characters)")
		return
	}
	slug := forumSlugify(in.Slug)
	if strings.TrimSpace(in.Slug) == "" {
		slug = forumSlugify(in.Name)
	}
	var cat models.ForumCategory
	if idStr := c.Param("id"); idStr != "" {
		catID, ok := utils.ParsePositiveUint(idStr)
		if !ok {
			forumBadRequest(c, "Invalid category ID")
			return
		}
		if err := db.First(&cat, catID).Error; err != nil {
			c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Category not found"})
			return
		}
	}
	var dup int64
	db.Model(&models.ForumCategory{}).Where("slug = ? AND id <> ?", slug, cat.ID).Count(&dup)
	if dup > 0 {
		forumBadRequest(c, "Slug already in use")
		return
	}
	cat.Name, cat.Slug, cat.Description, cat.SortOrder = in.Name, slug, strings.TrimSpace(in.Description), in.SortOrder
	if in.IsActive != nil {
		cat.IsActive = *in.IsActive
	} else if cat.ID == 0 {
		cat.IsActive = true
	}
	if err := db.Save(&cat).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to save category"})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Category saved", Data: cat})
}

func (ac *ForumAdminController) DeleteCategory(c *gin.Context) {
	catID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		forumBadRequest(c, "Invalid category ID")
		return
	}
	db := config.GetDB()
	var n int64
	db.Model(&models.ForumPost{}).Where("category_id = ?", catID).Count(&n)
	if n > 0 {
		forumBadRequest(c, "This category still has topics. Move or delete them first, or simply disable the category.")
		return
	}
	db.Delete(&models.ForumCategory{}, catID)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Category deleted"})
}

// ----- posts -----

type adminPostView struct {
	models.ForumPost
	Author       adminAuthorInfo     `json:"author"`
	ImageList    []string            `json:"image_list"`
	VideoList    []models.ForumVideo `json:"video_list"`
	Product      *ForumProductRef    `json:"product,omitempty"`
	OpenReports  int64               `json:"open_reports"`
	PendingReply int64               `json:"pending_replies"`
}

// GET /admin/forum/posts?status=&q=&category_id=&product_id=&page=
func (ac *ForumAdminController) ListPosts(c *gin.Context) {
	db := config.GetDB()
	page, size := pageParams(c)
	q := db.Model(&models.ForumPost{})
	if st := c.Query("status"); st != "" && st != "all" {
		q = q.Where("status = ?", st)
	}
	if cid, _ := strconv.Atoi(c.Query("category_id")); cid > 0 {
		q = q.Where("category_id = ?", cid)
	}
	if pid, _ := strconv.Atoi(c.Query("product_id")); pid > 0 {
		q = q.Where("product_id = ?", pid)
	}
	if kw := strings.TrimSpace(c.Query("q")); kw != "" {
		like := "%" + kw + "%"
		q = q.Where("(title LIKE ? OR content LIKE ?)", like, like)
	}
	if c.Query("reported") == "1" {
		q = q.Where("id IN (?)", db.Model(&models.ForumReport{}).Select("target_id").Where("target_type = ? AND status = ?", "post", "open"))
	}
	var total int64
	q.Count(&total)
	var posts []models.ForumPost
	q.Preload("Category").Order("CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC").Offset((page - 1) * size).Limit(size).Find(&posts)

	ids, cust, pids := []uint{}, []uint{}, []uint{}
	for _, p := range posts {
		ids = append(ids, p.ID)
		if p.CustomerID != nil {
			cust = append(cust, *p.CustomerID)
		}
		if p.ProductID != nil && *p.ProductID > 0 {
			pids = append(pids, *p.ProductID)
		}
	}
	authors := loadAdminAuthors(db, cust)
	prodRefs := loadForumProductRefs(db, pids)
	reportCounts, pendingCounts := map[uint]int64{}, map[uint]int64{}
	if len(ids) > 0 {
		type row struct {
			ID uint
			N  int64
		}
		var rr []row
		db.Model(&models.ForumReport{}).Select("target_id AS id, COUNT(*) AS n").Where("target_type = ? AND status = ? AND target_id IN ?", "post", "open", ids).Group("target_id").Scan(&rr)
		for _, r := range rr {
			reportCounts[r.ID] = r.N
		}
		rr = nil
		db.Model(&models.ForumReply{}).Select("post_id AS id, COUNT(*) AS n").Where("status = ? AND post_id IN ?", models.ForumStatusPending, ids).Group("post_id").Scan(&rr)
		for _, r := range rr {
			pendingCounts[r.ID] = r.N
		}
	}
	out := make([]adminPostView, 0, len(posts))
	for _, p := range posts {
		var prod *ForumProductRef
		if p.ProductID != nil {
			prod = prodRefs[*p.ProductID]
		}
		out = append(out, adminPostView{
			ForumPost:    p,
			Author:       adminAuthorFor(authors, p.CustomerID),
			ImageList:    forumParseImages(p.Images),
			VideoList:    forumParseVideos(p.Videos),
			Product:      prod,
			OpenReports:  reportCounts[p.ID],
			PendingReply: pendingCounts[p.ID],
		})
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: gin.H{"posts": out, "total": total, "page": page, "page_size": size}})
}

type adminReplyView struct {
	models.ForumReply
	Author      adminAuthorInfo `json:"author"`
	ImageList   []string        `json:"image_list"`
	PostTitle   string          `json:"post_title,omitempty"`
	OpenReports int64           `json:"open_reports"`
}

// GET /admin/forum/posts/:id — full thread including every reply state.
func (ac *ForumAdminController) GetPost(c *gin.Context) {
	postID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		forumBadRequest(c, "Invalid topic ID")
		return
	}
	db := config.GetDB()
	var post models.ForumPost
	if err := db.Preload("Category").First(&post, postID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Topic not found"})
		return
	}
	var replies []models.ForumReply
	db.Where("post_id = ?", post.ID).Order("created_at ASC").Find(&replies)
	cust := []uint{}
	if post.CustomerID != nil {
		cust = append(cust, *post.CustomerID)
	}
	for _, r := range replies {
		if r.CustomerID != nil {
			cust = append(cust, *r.CustomerID)
		}
	}
	authors := loadAdminAuthors(db, cust)
	rv := make([]adminReplyView, 0, len(replies))
	for _, r := range replies {
		var n int64
		db.Model(&models.ForumReport{}).Where("target_type = ? AND target_id = ? AND status = ?", "reply", r.ID, "open").Count(&n)
		rv = append(rv, adminReplyView{ForumReply: r, Author: adminAuthorFor(authors, r.CustomerID), ImageList: forumParseImages(r.Images), OpenReports: n})
	}
	var reports []models.ForumReport
	db.Where("target_type = ? AND target_id = ? AND status = ?", "post", post.ID, "open").Find(&reports)
	var prod *ForumProductRef
	if post.ProductID != nil && *post.ProductID > 0 {
		prod = loadForumProductRefs(db, []uint{*post.ProductID})[*post.ProductID]
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: gin.H{
		"post": adminPostView{
			ForumPost:   post,
			Author:      adminAuthorFor(authors, post.CustomerID),
			ImageList:   forumParseImages(post.Images),
			VideoList:   forumParseVideos(post.Videos),
			Product:     prod,
			OpenReports: int64(len(reports)),
		},
		"replies": rv,
		"reports": reports,
	}})
}

type adminPostInput struct {
	CategoryID   *uint                `json:"category_id"`
	PostType     *string              `json:"post_type"`
	EngineSpec   *string              `json:"engine_spec"`
	Title        *string              `json:"title"`
	Content      *string              `json:"content"`
	Images       *[]string            `json:"images"`
	Videos       *[]models.ForumVideo `json:"videos"`
	ProductID    *uint                `json:"product_id"`
	Status       *string              `json:"status"`
	RejectReason *string              `json:"reject_reason"`
	ReviewNote   *string              `json:"review_note"`
	IsPinned     *bool                `json:"is_pinned"`
	IsLocked     *bool                `json:"is_locked"`
}

func adminImages(in []string) []string {
	out := []string{}
	for _, u := range in {
		u = strings.TrimSpace(u)
		if u != "" && strings.HasPrefix(u, "/") && !strings.Contains(u, "..") && len(out) < forumMaxImages*2 {
			out = append(out, u)
		}
	}
	return out
}

// POST /admin/forum/posts — official topic, published immediately.
func (ac *ForumAdminController) CreatePost(c *gin.Context) {
	db := config.GetDB()
	var in adminPostInput
	if err := c.ShouldBindJSON(&in); err != nil || in.CategoryID == nil || in.Title == nil || in.Content == nil {
		forumBadRequest(c, "Category, title and content are required")
		return
	}
	title := forumCleanText(*in.Title)
	content := forumCleanText(*in.Content)
	if title == "" || content == "" {
		forumBadRequest(c, "Title and content are required")
		return
	}
	imgs := []string{}
	if in.Images != nil {
		imgs = adminImages(*in.Images)
	}
	vids := []models.ForumVideo{}
	if in.Videos != nil {
		validated, vmsg := forumValidVideos(*in.Videos)
		if vmsg != "" {
			forumBadRequest(c, vmsg)
			return
		}
		vids = validated
	}
	postType := models.ForumPostTypeDiscussion
	if in.PostType != nil && models.ValidForumPostType(strings.ToLower(strings.TrimSpace(*in.PostType))) {
		postType = strings.ToLower(strings.TrimSpace(*in.PostType))
	}
	engineSpec := ""
	if in.EngineSpec != nil {
		engineSpec = forumExcerpt(forumCleanText(*in.EngineSpec), 150)
	}
	post := models.ForumPost{
		CategoryID:  *in.CategoryID,
		AdminUserID: adminUserID(c),
		PostType:    postType,
		EngineSpec:  engineSpec,
		Title:       title,
		Slug:        forumSlugify(title),
		Content:     content,
		Images:      forumImagesJSON(imgs),
		Videos:      forumVideosJSON(vids),
		ProductID:   in.ProductID,
		Status:      models.ForumStatusApproved,
	}
	if in.IsPinned != nil {
		post.IsPinned = *in.IsPinned
	}
	if in.IsLocked != nil {
		post.IsLocked = *in.IsLocked
	}
	if err := db.Create(&post).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to create topic"})
		return
	}
	c.JSON(http.StatusCreated, models.APIResponse{Success: true, Message: "Topic published", Data: post})
}

// PUT /admin/forum/posts/:id — edit anything, including moderation state.
func (ac *ForumAdminController) UpdatePost(c *gin.Context) {
	postID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		forumBadRequest(c, "Invalid topic ID")
		return
	}
	db := config.GetDB()
	var post models.ForumPost
	if err := db.First(&post, postID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Topic not found"})
		return
	}
	var in adminPostInput
	if err := c.ShouldBindJSON(&in); err != nil {
		forumBadRequest(c, "Invalid request")
		return
	}
	upd := map[string]interface{}{}
	if in.CategoryID != nil {
		upd["category_id"] = *in.CategoryID
	}
	if in.Title != nil {
		t := forumCleanText(*in.Title)
		if t == "" {
			forumBadRequest(c, "Title cannot be empty")
			return
		}
		upd["title"], upd["slug"] = t, forumSlugify(t)
	}
	if in.Content != nil {
		t := forumCleanText(*in.Content)
		if t == "" {
			forumBadRequest(c, "Content cannot be empty")
			return
		}
		upd["content"] = t
	}
	if in.Images != nil {
		upd["images"] = forumImagesJSON(adminImages(*in.Images))
	}
	if in.Videos != nil {
		validated, vmsg := forumValidVideos(*in.Videos)
		if vmsg != "" {
			forumBadRequest(c, vmsg)
			return
		}
		upd["videos"] = forumVideosJSON(validated)
	}
	if in.PostType != nil && models.ValidForumPostType(strings.ToLower(strings.TrimSpace(*in.PostType))) {
		upd["post_type"] = strings.ToLower(strings.TrimSpace(*in.PostType))
	}
	if in.EngineSpec != nil {
		upd["engine_spec"] = forumExcerpt(forumCleanText(*in.EngineSpec), 150)
	}
	if in.ReviewNote != nil {
		upd["review_note"] = forumExcerpt(forumCleanText(*in.ReviewNote), 480)
	}
	if in.ProductID != nil {
		if *in.ProductID == 0 {
			upd["product_id"] = nil
		} else {
			upd["product_id"] = *in.ProductID
		}
	}
	if in.Status != nil {
		if !models.ValidForumStatus(*in.Status) {
			forumBadRequest(c, "Invalid status")
			return
		}
		upd["status"] = *in.Status
		now := time.Now()
		upd["reviewed_at"] = &now
		if uid := adminUserID(c); uid != nil {
			upd["reviewed_by"] = *uid
		}
	}
	if in.RejectReason != nil {
		upd["reject_reason"] = forumExcerpt(*in.RejectReason, 480)
	}
	if in.IsPinned != nil {
		upd["is_pinned"] = *in.IsPinned
	}
	if in.IsLocked != nil {
		upd["is_locked"] = *in.IsLocked
	}
	if len(upd) > 0 {
		db.Model(&post).Updates(upd)
	}
	if in.Status != nil && *in.Status != models.ForumStatusPending {
		now := time.Now()
		db.Model(&models.ForumReport{}).Where("target_type = ? AND target_id = ? AND status = ?", "post", post.ID, "open").
			Updates(map[string]interface{}{"status": "resolved", "resolved_at": &now})
	}
	db.Preload("Category").First(&post, post.ID)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Topic saved", Data: post})
}

// POST /admin/forum/posts/bulk-status {ids, status, reject_reason}
func (ac *ForumAdminController) BulkPostStatus(c *gin.Context) {
	var in struct {
		IDs          []uint `json:"ids"`
		Status       string `json:"status"`
		RejectReason string `json:"reject_reason"`
	}
	if err := c.ShouldBindJSON(&in); err != nil || len(in.IDs) == 0 || !models.ValidForumStatus(in.Status) {
		forumBadRequest(c, "Invalid request")
		return
	}
	db := config.GetDB()
	now := time.Now()
	upd := map[string]interface{}{
		"status":        in.Status,
		"reject_reason": forumExcerpt(in.RejectReason, 480),
		"reviewed_at":   &now,
	}
	if uid := adminUserID(c); uid != nil {
		upd["reviewed_by"] = *uid
	}
	res := db.Model(&models.ForumPost{}).Where("id IN ?", in.IDs).Updates(upd)
	if in.Status != models.ForumStatusPending {
		db.Model(&models.ForumReport{}).Where("target_type = ? AND target_id IN ? AND status = ?", "post", in.IDs, "open").
			Updates(map[string]interface{}{"status": "resolved", "resolved_at": &now})
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Updated", Data: gin.H{"updated": res.RowsAffected}})
}

func (ac *ForumAdminController) DeletePost(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	if id <= 0 {
		forumBadRequest(c, "Invalid id")
		return
	}
	deleteForumPost(config.GetDB(), uint(id))
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Topic deleted"})
}

// ----- replies -----

// GET /admin/forum/replies?status=pending
func (ac *ForumAdminController) ListReplies(c *gin.Context) {
	db := config.GetDB()
	page, size := pageParams(c)
	q := db.Model(&models.ForumReply{})
	if st := c.Query("status"); st != "" && st != "all" {
		q = q.Where("status = ?", st)
	}
	if kw := strings.TrimSpace(c.Query("q")); kw != "" {
		q = q.Where("content LIKE ?", "%"+kw+"%")
	}
	if c.Query("reported") == "1" {
		q = q.Where("id IN (?)", db.Model(&models.ForumReport{}).Select("target_id").Where("target_type = ? AND status = ?", "reply", "open"))
	}
	var total int64
	q.Count(&total)
	var replies []models.ForumReply
	q.Order("created_at DESC").Offset((page - 1) * size).Limit(size).Find(&replies)
	cust, postIDs := []uint{}, []uint{}
	for _, r := range replies {
		postIDs = append(postIDs, r.PostID)
		if r.CustomerID != nil {
			cust = append(cust, *r.CustomerID)
		}
	}
	authors := loadAdminAuthors(db, cust)
	titles := map[uint]string{}
	if len(postIDs) > 0 {
		var posts []models.ForumPost
		db.Select("id", "title").Where("id IN ?", postIDs).Find(&posts)
		for _, p := range posts {
			titles[p.ID] = p.Title
		}
	}
	out := make([]adminReplyView, 0, len(replies))
	for _, r := range replies {
		var n int64
		db.Model(&models.ForumReport{}).Where("target_type = ? AND target_id = ? AND status = ?", "reply", r.ID, "open").Count(&n)
		out = append(out, adminReplyView{ForumReply: r, Author: adminAuthorFor(authors, r.CustomerID), ImageList: forumParseImages(r.Images), PostTitle: titles[r.PostID], OpenReports: n})
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: gin.H{"replies": out, "total": total, "page": page, "page_size": size}})
}

// POST /admin/forum/posts/:id/replies — official answer.
func (ac *ForumAdminController) CreateReply(c *gin.Context) {
	postID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		forumBadRequest(c, "Invalid topic ID")
		return
	}
	db := config.GetDB()
	var post models.ForumPost
	if err := db.First(&post, postID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Topic not found"})
		return
	}
	var in struct {
		Content string   `json:"content"`
		Images  []string `json:"images"`
	}
	if err := c.ShouldBindJSON(&in); err != nil || forumCleanText(in.Content) == "" {
		forumBadRequest(c, "Reply content is required")
		return
	}
	reply := models.ForumReply{PostID: post.ID, AdminUserID: adminUserID(c), Content: forumCleanText(in.Content), Images: forumImagesJSON(adminImages(in.Images)), Status: models.ForumStatusApproved}
	if err := db.Create(&reply).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to post reply"})
		return
	}
	forumRecountReplies(db, post.ID)
	c.JSON(http.StatusCreated, models.APIResponse{Success: true, Message: "Reply posted", Data: reply})
}

// PUT /admin/forum/replies/:id {content?, status?, reject_reason?}
func (ac *ForumAdminController) UpdateReply(c *gin.Context) {
	replyID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		forumBadRequest(c, "Invalid reply ID")
		return
	}
	db := config.GetDB()
	var reply models.ForumReply
	if err := db.First(&reply, replyID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Reply not found"})
		return
	}
	var in struct {
		Content      *string   `json:"content"`
		Images       *[]string `json:"images"`
		Status       *string   `json:"status"`
		RejectReason *string   `json:"reject_reason"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		forumBadRequest(c, "Invalid request")
		return
	}
	upd := map[string]interface{}{}
	if in.Content != nil {
		t := forumCleanText(*in.Content)
		if t == "" {
			forumBadRequest(c, "Content cannot be empty")
			return
		}
		upd["content"] = t
	}
	if in.Images != nil {
		upd["images"] = forumImagesJSON(adminImages(*in.Images))
	}
	if in.Status != nil {
		if !models.ValidForumStatus(*in.Status) {
			forumBadRequest(c, "Invalid status")
			return
		}
		upd["status"] = *in.Status
	}
	if in.RejectReason != nil {
		upd["reject_reason"] = forumExcerpt(*in.RejectReason, 480)
	}
	if len(upd) > 0 {
		db.Model(&reply).Updates(upd)
	}
	if in.Status != nil && *in.Status != models.ForumStatusPending {
		now := time.Now()
		db.Model(&models.ForumReport{}).Where("target_type = ? AND target_id = ? AND status = ?", "reply", reply.ID, "open").
			Updates(map[string]interface{}{"status": "resolved", "resolved_at": &now})
	}
	forumRecountReplies(db, reply.PostID)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Reply saved"})
}

// POST /admin/forum/replies/bulk-status
func (ac *ForumAdminController) BulkReplyStatus(c *gin.Context) {
	var in struct {
		IDs    []uint `json:"ids"`
		Status string `json:"status"`
	}
	if err := c.ShouldBindJSON(&in); err != nil || len(in.IDs) == 0 || !models.ValidForumStatus(in.Status) {
		forumBadRequest(c, "Invalid request")
		return
	}
	db := config.GetDB()
	var postIDs []uint
	db.Model(&models.ForumReply{}).Where("id IN ?", in.IDs).Distinct().Pluck("post_id", &postIDs)
	res := db.Model(&models.ForumReply{}).Where("id IN ?", in.IDs).Update("status", in.Status)
	for _, pid := range postIDs {
		forumRecountReplies(db, pid)
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Updated", Data: gin.H{"updated": res.RowsAffected}})
}

func (ac *ForumAdminController) DeleteReply(c *gin.Context) {
	replyID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		forumBadRequest(c, "Invalid reply ID")
		return
	}
	db := config.GetDB()
	var reply models.ForumReply
	if err := db.First(&reply, replyID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Reply not found"})
		return
	}
	db.Where("target_type = ? AND target_id = ?", "reply", reply.ID).Delete(&models.ForumLike{})
	db.Where("target_type = ? AND target_id = ?", "reply", reply.ID).Delete(&models.ForumReport{})
	db.Delete(&reply)
	forumRecountReplies(db, reply.PostID)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Reply deleted"})
}

// ----- reports -----

// GET /admin/forum/reports?status=open
func (ac *ForumAdminController) ListReports(c *gin.Context) {
	db := config.GetDB()
	status := c.DefaultQuery("status", "open")
	var reports []models.ForumReport
	q := db.Order("created_at DESC").Limit(200)
	if status != "all" {
		q = q.Where("status = ?", status)
	}
	q.Find(&reports)
	type view struct {
		models.ForumReport
		Reporter string `json:"reporter"`
		Snippet  string `json:"snippet"`
		PostID   uint   `json:"post_id"`
	}
	cust := []uint{}
	for _, r := range reports {
		cust = append(cust, r.CustomerID)
	}
	authors := loadAdminAuthors(db, cust)
	out := make([]view, 0, len(reports))
	for _, r := range reports {
		v := view{ForumReport: r, Reporter: authors[r.CustomerID].DisplayName}
		if r.TargetType == "post" {
			var p models.ForumPost
			if db.Select("id", "title").First(&p, r.TargetID).Error == nil {
				v.Snippet, v.PostID = p.Title, p.ID
			}
		} else {
			var rp models.ForumReply
			if db.Select("id", "post_id", "content").First(&rp, r.TargetID).Error == nil {
				v.Snippet, v.PostID = forumExcerpt(rp.Content, 160), rp.PostID
			}
		}
		out = append(out, v)
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: out})
}

// PUT /admin/forum/reports/:id/resolve
func (ac *ForumAdminController) ResolveReport(c *gin.Context) {
	now := time.Now()
	config.GetDB().Model(&models.ForumReport{}).Where("id = ?", c.Param("id")).Updates(map[string]interface{}{"status": "resolved", "resolved_at": &now})
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Report resolved"})
}

// ----- settings & members -----

func (ac *ForumAdminController) GetSettings(c *gin.Context) {
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: loadForumSetting(config.GetDB())})
}

func (ac *ForumAdminController) UpdateSettings(c *gin.Context) {
	db := config.GetDB()
	s := loadForumSetting(db)
	var in struct {
		Enabled               *bool   `json:"enabled"`
		PostsNeedApproval     *bool   `json:"posts_need_approval"`
		RepliesNeedApproval   *bool   `json:"replies_need_approval"`
		BlockedWords          *string `json:"blocked_words"`
		GuidelinesTitle       *string `json:"guidelines_title"`
		GuidelinesIntro       *string `json:"guidelines_intro"`
		GuidelinesRules       *string `json:"guidelines_rules"`
		RequireGuidelinesAck  *bool   `json:"require_guidelines_ack"`
		BumpGuidelinesVersion bool    `json:"bump_guidelines_version"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		forumBadRequest(c, "Invalid request")
		return
	}
	if in.Enabled != nil {
		s.Enabled = *in.Enabled
	}
	if in.PostsNeedApproval != nil {
		s.PostsNeedApproval = *in.PostsNeedApproval
	}
	if in.RepliesNeedApproval != nil {
		s.RepliesNeedApproval = *in.RepliesNeedApproval
	}
	if in.BlockedWords != nil {
		s.BlockedWords = strings.TrimSpace(*in.BlockedWords)
	}
	if in.GuidelinesTitle != nil {
		s.GuidelinesTitle = forumExcerpt(strings.TrimSpace(*in.GuidelinesTitle), 120)
	}
	if in.GuidelinesIntro != nil {
		s.GuidelinesIntro = forumExcerpt(strings.TrimSpace(*in.GuidelinesIntro), 380)
	}
	if in.GuidelinesRules != nil {
		s.GuidelinesRules = strings.TrimSpace(*in.GuidelinesRules)
	}
	if in.RequireGuidelinesAck != nil {
		s.RequireGuidelinesAck = *in.RequireGuidelinesAck
	}
	if in.BumpGuidelinesVersion {
		if s.GuidelinesVersion < 1 {
			s.GuidelinesVersion = 1
		}
		s.GuidelinesVersion++
	}
	normalizeForumSettingDefaults(&s)
	db.Save(&s)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Settings saved", Data: s})
}

// PUT /admin/forum/members/:id {forum_banned, display_name?, clear_avatar?}
func (ac *ForumAdminController) UpdateMember(c *gin.Context) {
	memberID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		forumBadRequest(c, "Invalid member ID")
		return
	}
	db := config.GetDB()
	var cu models.Customer
	if err := db.First(&cu, memberID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Member not found"})
		return
	}
	var in struct {
		ForumBanned *bool   `json:"forum_banned"`
		DisplayName *string `json:"display_name"`
		ClearAvatar bool    `json:"clear_avatar"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		forumBadRequest(c, "Invalid request")
		return
	}
	upd := map[string]interface{}{}
	if in.ForumBanned != nil {
		upd["forum_banned"] = *in.ForumBanned
	}
	if in.DisplayName != nil {
		name := strings.TrimSpace(*in.DisplayName)
		if msg := validateDisplayName(name); msg != "" {
			forumBadRequest(c, msg)
			return
		}
		if displayNameTaken(db, name, cu.ID) {
			forumBadRequest(c, "That display name is already taken")
			return
		}
		upd["display_name"] = name
	}
	if in.ClearAvatar {
		upd["avatar_url"] = defaultAvatarFor(cu.ID)
	}
	if len(upd) > 0 {
		db.Model(&cu).Updates(upd)
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Member updated"})
}

// ensureForumDefaults seeds starter categories once so the forum is usable on day one.
func EnsureForumDefaults() {
	db := config.GetDB()
	if db == nil {
		return
	}
	loadForumSetting(db)
	var n int64
	db.Model(&models.ForumCategory{}).Count(&n)
	if n > 0 {
		return
	}
	seed := []models.ForumCategory{
		{Name: "Engine Builds & Showcase", Slug: "builds-showcase", Description: "Show off your running engines, kits and finished builds.", SortOrder: 10},
		{Name: "Stirling & Steam Engines", Slug: "stirling-steam", Description: "Hot-air, Stirling and live steam engines: setup, tuning and troubleshooting.", SortOrder: 20},
		{Name: "Gas & Nitro Model Engines", Slug: "gas-nitro-engines", Description: "Gasoline, methanol and nitro engines: first start, break-in, carburetor tuning.", SortOrder: 30},
		{Name: "RC Cars, Boats & Aircraft", Slug: "rc-vehicles", Description: "RC vehicles, radios, servos and drivetrain talk.", SortOrder: 40},
		{Name: "3D Metal Kits & Assembly", Slug: "metal-kits", Description: "Assembly tips and help for 3D metal and mechanical model kits.", SortOrder: 50},
		{Name: "Help & Questions", Slug: "help", Description: "Ask anything about choosing, running or maintaining your model.", SortOrder: 60},
	}
	for i := range seed {
		seed[i].IsActive = true
	}
	db.Create(&seed)
}
