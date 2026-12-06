package controllers

import (
	"encoding/json"
	"io"
	"math"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"kavten-backend/config"
	"kavten-backend/models"
	"kavten-backend/services"
	"kavten-backend/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// ProductMediaController manages product configurations (variants) and videos.
type ProductMediaController struct{}

// ProductVideo is one entry of products.video_urls.
type ProductVideo struct {
	Type      string `json:"type"` // youtube | vimeo | file
	URL       string `json:"url"`
	VideoID   string `json:"video_id,omitempty"`
	Title     string `json:"title,omitempty"`
	Thumbnail string `json:"thumbnail,omitempty"`
}

type variantOption struct {
	Name  string `json:"name"`
	Value string `json:"value"`
}

type variantInput struct {
	ID            uint            `json:"id"`
	Name          string          `json:"name"`
	Options       []variantOption `json:"options"`
	Price         float64         `json:"price"`
	ComparePrice  *float64        `json:"compare_price"`
	SKUSuffix     string          `json:"sku_suffix"`
	ImageURL      string          `json:"image_url"`
	StockQuantity *int            `json:"stock_quantity"`
	IsDefault     bool            `json:"is_default"`
	IsActive      bool            `json:"is_active"`
}

func refreshProductPublic(c *gin.Context, productID uint, reason string) {
	var p models.Product
	if config.GetDB().Select("id", "sku").First(&p, productID).Error != nil {
		return
	}
	path := services.BuildProductPublicPath(p.SKU)
	services.InvalidatePublicCaches(c.Request.Context(), reason, []string{path})
	services.TriggerNextRevalidate([]string{p.SKU}, []string{path}, false)
}

// GET /admin/products/:id/variants
func (pc *ProductMediaController) GetVariants(c *gin.Context) {
	vs := []models.ProductVariant{}
	config.GetDB().Where("product_id = ?", c.Param("id")).Order("sort_order ASC, id ASC").Find(&vs)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: vs})
}

// PUT /admin/products/:id/variants — replaces the full configuration list.
// The product's base price is synced to the default (or cheapest) variant so
// listings, feeds and structured data stay consistent with checkout.
func (pc *ProductMediaController) SaveVariants(c *gin.Context) {
	productID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		forumBadRequest(c, "Invalid product ID")
		return
	}
	db := config.GetDB()
	var product models.Product
	if err := db.Select("id", "sku", "price").First(&product, productID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Product not found"})
		return
	}
	var in struct {
		Variants []variantInput `json:"variants"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		forumBadRequest(c, "Invalid request")
		return
	}
	if len(in.Variants) > 200 {
		forumBadRequest(c, "Too many configurations (max 200)")
		return
	}
	seen := map[string]bool{}
	for i := range in.Variants {
		v := &in.Variants[i]
		v.Name = strings.TrimSpace(v.Name)
		cleanOpts := []variantOption{}
		for _, o := range v.Options {
			o.Name, o.Value = strings.TrimSpace(o.Name), strings.TrimSpace(o.Value)
			if o.Name != "" && o.Value != "" {
				cleanOpts = append(cleanOpts, o)
			}
		}
		v.Options = cleanOpts
		if v.Name == "" && len(v.Options) > 0 {
			parts := []string{}
			for _, o := range v.Options {
				parts = append(parts, o.Value)
			}
			v.Name = strings.Join(parts, " / ")
		}
		if v.Name == "" {
			forumBadRequest(c, "Every configuration needs a name or option values")
			return
		}
		if len(v.Options) == 0 {
			v.Options = []variantOption{{Name: "Option", Value: v.Name}}
		}
		key := strings.ToLower(v.Name)
		if seen[key] {
			forumBadRequest(c, "Duplicate configuration: "+v.Name)
			return
		}
		seen[key] = true
		if v.Price <= 0 || math.IsNaN(v.Price) || v.Price > 1_000_000 {
			forumBadRequest(c, "Invalid price for configuration: "+v.Name)
			return
		}
		v.Price = math.Round(v.Price*100) / 100
	}

	err := db.Transaction(func(tx *gorm.DB) error {
		keep := []uint{}
		defaultIdx := -1
		for i, v := range in.Variants {
			if v.IsDefault && v.IsActive && defaultIdx < 0 {
				defaultIdx = i
			}
		}
		if defaultIdx < 0 {
			for i, v := range in.Variants {
				if v.IsActive && (defaultIdx < 0 || v.Price < in.Variants[defaultIdx].Price) {
					defaultIdx = i
				}
			}
		}
		for i, v := range in.Variants {
			opts, _ := json.Marshal(v.Options)
			row := models.ProductVariant{
				ProductID: product.ID, Name: v.Name, Options: string(opts), Price: v.Price, ComparePrice: v.ComparePrice,
				SKUSuffix: strings.TrimSpace(v.SKUSuffix), ImageURL: strings.TrimSpace(v.ImageURL), StockQuantity: v.StockQuantity,
				IsDefault: i == defaultIdx, IsActive: v.IsActive, SortOrder: i,
			}
			if v.ID > 0 {
				var existing models.ProductVariant
				if tx.Where("id = ? AND product_id = ?", v.ID, product.ID).First(&existing).Error == nil {
					row.ID, row.CreatedAt = existing.ID, existing.CreatedAt
				}
			}
			if err := tx.Save(&row).Error; err != nil {
				return err
			}
			keep = append(keep, row.ID)
		}
		del := tx.Where("product_id = ?", product.ID)
		if len(keep) > 0 {
			del = del.Where("id NOT IN ?", keep)
		}
		if err := del.Delete(&models.ProductVariant{}).Error; err != nil {
			return err
		}
		if defaultIdx >= 0 {
			return tx.Model(&models.Product{}).Where("id = ?", product.ID).UpdateColumn("price", in.Variants[defaultIdx].Price).Error
		}
		return nil
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to save configurations"})
		return
	}
	refreshProductPublic(c, product.ID, "product:variants")
	vs := []models.ProductVariant{}
	db.Where("product_id = ?", product.ID).Order("sort_order ASC, id ASC").Find(&vs)
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Configurations saved", Data: vs})
}

var (
	ytIDRe    = regexp.MustCompile(`^[A-Za-z0-9_-]{11}$`)
	vimeoIDRe = regexp.MustCompile(`^[0-9]{6,12}$`)
)

// normalizeVideo converts a pasted link into a safe, embeddable entry.
func normalizeVideo(v ProductVideo) (ProductVideo, string) {
	raw := strings.TrimSpace(v.URL)
	v.Title = strings.TrimSpace(v.Title)
	if len(v.Title) > 150 {
		v.Title = v.Title[:150]
	}
	if strings.HasPrefix(raw, "/uploads/videos/") && !strings.Contains(raw, "..") {
		v.Type, v.URL, v.VideoID = "file", raw, ""
		if v.Thumbnail != "" && (!strings.HasPrefix(v.Thumbnail, "/") || strings.Contains(v.Thumbnail, "..")) {
			v.Thumbnail = ""
		}
		return v, ""
	}
	u, err := url.Parse(raw)
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") {
		return v, "Unsupported video link: " + raw
	}
	host := strings.TrimPrefix(strings.ToLower(u.Hostname()), "www.")
	host = strings.TrimPrefix(host, "m.")
	id := ""
	switch host {
	case "youtube.com", "youtube-nocookie.com", "music.youtube.com":
		if u.Path == "/watch" {
			id = u.Query().Get("v")
		} else {
			for _, p := range []string{"/embed/", "/shorts/", "/live/", "/v/"} {
				if strings.HasPrefix(u.Path, p) {
					id = strings.Split(strings.TrimPrefix(u.Path, p), "/")[0]
				}
			}
		}
	case "youtu.be":
		id = strings.Split(strings.TrimPrefix(u.Path, "/"), "/")[0]
	case "vimeo.com", "player.vimeo.com":
		parts := strings.Split(strings.Trim(u.Path, "/"), "/")
		for _, p := range parts {
			if vimeoIDRe.MatchString(p) {
				id = p
			}
		}
		if id == "" {
			return v, "Could not read the Vimeo video id from: " + raw
		}
		return ProductVideo{Type: "vimeo", VideoID: id, URL: "https://vimeo.com/" + id, Title: v.Title}, ""
	default:
		return v, "Only YouTube, Vimeo or uploaded video files are supported: " + raw
	}
	if !ytIDRe.MatchString(id) {
		return v, "Could not read the YouTube video id from: " + raw
	}
	return ProductVideo{Type: "youtube", VideoID: id, URL: "https://www.youtube.com/watch?v=" + id, Title: v.Title,
		Thumbnail: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg"}, ""
}

// GET /admin/products/:id/videos
func (pc *ProductMediaController) GetVideos(c *gin.Context) {
	productID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		forumBadRequest(c, "Invalid product ID")
		return
	}
	var p models.Product
	if err := config.GetDB().Select("id", "video_urls").First(&p, productID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Product not found"})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: ParseProductVideos(p.VideoURLs)})
}

// ParseProductVideos accepts both the new object list and a legacy list of URL strings.
func ParseProductVideos(raw string) []ProductVideo {
	out := []ProductVideo{}
	raw = strings.TrimSpace(raw)
	if raw == "" || raw == "null" {
		return out
	}
	var list []ProductVideo
	if json.Unmarshal([]byte(raw), &list) == nil {
		return list
	}
	var urls []string
	if json.Unmarshal([]byte(raw), &urls) == nil {
		for _, u := range urls {
			if v, msg := normalizeVideo(ProductVideo{URL: u}); msg == "" {
				out = append(out, v)
			}
		}
	}
	return out
}

// PUT /admin/products/:id/videos {videos:[{url,title,thumbnail}]}
func (pc *ProductMediaController) SaveVideos(c *gin.Context) {
	productID, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		forumBadRequest(c, "Invalid product ID")
		return
	}
	db := config.GetDB()
	var p models.Product
	if err := db.Select("id").First(&p, productID).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Product not found"})
		return
	}
	var in struct {
		Videos []ProductVideo `json:"videos"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		forumBadRequest(c, "Invalid request")
		return
	}
	if len(in.Videos) > 12 {
		forumBadRequest(c, "At most 12 videos per product")
		return
	}
	out := make([]ProductVideo, 0, len(in.Videos))
	for _, v := range in.Videos {
		if strings.TrimSpace(v.URL) == "" {
			continue
		}
		nv, msg := normalizeVideo(v)
		if msg != "" {
			forumBadRequest(c, msg)
			return
		}
		out = append(out, nv)
	}
	b, _ := json.Marshal(out)
	if err := db.Model(&models.Product{}).Where("id = ?", p.ID).UpdateColumn("video_urls", string(b)).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to save videos"})
		return
	}
	refreshProductPublic(c, p.ID, "product:videos")
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Videos saved", Data: out})
}

// POST /admin/products/videos/upload (multipart "file") — MP4 / WebM / MOV up to 1 GB.
func (pc *ProductMediaController) UploadVideo(c *gin.Context) {
	fh, err := c.FormFile("file")
	if err != nil {
		forumBadRequest(c, "No video file provided")
		return
	}
	const maxVideo = 1 << 30
	if fh.Size > maxVideo {
		forumBadRequest(c, "Video is too large (max 1 GB)")
		return
	}
	src, err := fh.Open()
	if err != nil {
		forumBadRequest(c, "Could not read video")
		return
	}
	defer src.Close()
	head := make([]byte, 16)
	if _, err := io.ReadFull(src, head); err != nil {
		forumBadRequest(c, "Could not read video")
		return
	}
	ext := ""
	switch {
	case string(head[4:8]) == "ftyp":
		brand := string(head[8:12])
		if brand == "qt  " {
			ext = ".mov"
		} else {
			ext = ".mp4"
		}
	case head[0] == 0x1A && head[1] == 0x45 && head[2] == 0xDF && head[3] == 0xA3:
		ext = ".webm"
	default:
		forumBadRequest(c, "Unsupported video format. Please upload MP4 (H.264 recommended), WebM or MOV")
		return
	}
	if _, err := src.Seek(0, io.SeekStart); err != nil {
		forumBadRequest(c, "Could not read video")
		return
	}
	month := time.Now().Format("200601")
	dir := filepath.Join(getUploadRoot(), "videos", month)
	if err := os.MkdirAll(dir, 0755); err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to store video"})
		return
	}
	name := randomToken(12) + ext
	dst, err := os.Create(filepath.Join(dir, name))
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to store video"})
		return
	}
	if _, err := io.Copy(dst, io.LimitReader(src, maxVideo)); err != nil {
		dst.Close()
		os.Remove(filepath.Join(dir, name))
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to store video"})
		return
	}
	dst.Close()
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: gin.H{
		"url": "/uploads/videos/" + month + "/" + name, "type": "file", "size": fh.Size,
	}})
}
