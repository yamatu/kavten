package controllers

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"kavten-backend/models"

	"github.com/gin-gonic/gin"
)

const forumMaxVideos = 4

var (
	forumYTIDRe = regexp.MustCompile(`^[A-Za-z0-9_-]{11}$`)

	mdImageRe    = regexp.MustCompile(`!\[[^\]]*\]\([^)]+\)`)
	mdVideoTagRe = regexp.MustCompile(`\[video:youtube:[A-Za-z0-9_-]+\]`)
	mdHeadingRe  = regexp.MustCompile(`(?m)^#{1,4}\s+`)
	mdDecorRe    = regexp.MustCompile("[*_`>~]+")
)

// forumStripRichMarkup turns rich markdown/inline-media forum text into crisp plain text for excerpts.
func forumStripRichMarkup(s string) string {
	s = mdImageRe.ReplaceAllString(s, " ")
	s = mdVideoTagRe.ReplaceAllString(s, " ")
	s = mdHeadingRe.ReplaceAllString(s, "")
	s = mdDecorRe.ReplaceAllString(s, "")
	return s
}

func forumVideosJSON(list []models.ForumVideo) string {
	if len(list) == 0 {
		return "[]"
	}
	b, _ := json.Marshal(list)
	return string(b)
}

func forumParseVideos(raw string) []models.ForumVideo {
	out := []models.ForumVideo{}
	if strings.TrimSpace(raw) == "" {
		return out
	}
	_ = json.Unmarshal([]byte(raw), &out)
	return out
}

func parseVideoProviderAndID(rawURL string) (provider, videoID, canonicalURL string, err error) {
	trimmed := strings.TrimSpace(rawURL)
	if trimmed == "" {
		return "", "", "", errors.New("Video URL is required")
	}
	if !strings.HasPrefix(trimmed, "http://") && !strings.HasPrefix(trimmed, "https://") {
		trimmed = "https://" + trimmed
	}
	u, parseErr := url.Parse(trimmed)
	if parseErr != nil || u == nil || u.Host == "" {
		return "", "", "", errors.New("Please enter a valid YouTube video URL")
	}
	host := strings.ToLower(strings.TrimPrefix(u.Hostname(), "www."))
	host = strings.TrimPrefix(host, "m.")
	path := strings.Trim(u.Path, "/")
	parts := strings.Split(path, "/")

	switch host {
	case "youtube.com", "youtube-nocookie.com":
		id := ""
		if path == "watch" {
			id = u.Query().Get("v")
		} else if len(parts) >= 2 && (parts[0] == "shorts" || parts[0] == "embed" || parts[0] == "live") {
			id = parts[1]
		}
		if forumYTIDRe.MatchString(id) {
			return "youtube", id, "https://www.youtube.com/watch?v=" + id, nil
		}
		return "", "", "", errors.New("Could not find a valid YouTube video ID in that link")

	case "youtu.be":
		if len(parts) >= 1 && forumYTIDRe.MatchString(parts[0]) {
			id := parts[0]
			return "youtube", id, "https://www.youtube.com/watch?v=" + id, nil
		}
		return "", "", "", errors.New("Could not find a valid YouTube video ID in that link")
	}

	return "", "", "", errors.New("Only YouTube video links are supported (youtube.com or youtu.be)")
}

func fetchJSONWithTimeout(ctx context.Context, targetURL string, out interface{}) error {
	reqCtx, cancel := context.WithTimeout(ctx, 3500*time.Millisecond)
	defer cancel()
	req, err := http.NewRequestWithContext(reqCtx, http.MethodGet, targetURL, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", "KavtenForumBot/1.0 (+https://kavten.com)")
	req.Header.Set("Accept", "application/json")
	client := &http.Client{Timeout: 4 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("status %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 256*1024))
	if err != nil {
		return err
	}
	return json.Unmarshal(body, out)
}

// ResolveForumVideoURL validates a video link against the allowlist and resolves its cover thumbnail and title.
func ResolveForumVideoURL(ctx context.Context, rawURL string) (models.ForumVideo, error) {
	provider, id, canonical, err := parseVideoProviderAndID(rawURL)
	if err != nil {
		return models.ForumVideo{}, err
	}

	v := models.ForumVideo{
		URL:      canonical,
		Provider: provider,
		VideoID:  id,
	}

	switch provider {
	case "youtube":
		v.ThumbnailURL = "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg"
		v.EmbedURL = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0"
		v.Title = "YouTube Video"
		var oe struct {
			Title        string `json:"title"`
			ThumbnailURL string `json:"thumbnail_url"`
		}
		oembedURL := "https://www.youtube.com/oembed?url=" + url.QueryEscape(canonical) + "&format=json"
		if fetchJSONWithTimeout(ctx, oembedURL, &oe) == nil {
			if strings.TrimSpace(oe.Title) != "" {
				v.Title = forumExcerpt(forumCleanText(oe.Title), 140)
			}
			if strings.HasPrefix(oe.ThumbnailURL, "https://") {
				v.ThumbnailURL = oe.ThumbnailURL
			}
		}
	}

	return v, nil
}

// forumValidVideos sanitizes video attachments using strict provider/ID allowlist validation.
func forumValidVideos(in []models.ForumVideo) ([]models.ForumVideo, string) {
	if len(in) == 0 {
		return []models.ForumVideo{}, ""
	}
	if len(in) > forumMaxVideos {
		return nil, fmt.Sprintf("You can attach at most %d videos", forumMaxVideos)
	}
	out := make([]models.ForumVideo, 0, len(in))
	seen := map[string]bool{}
	for _, item := range in {
		raw := strings.TrimSpace(item.URL)
		if raw == "" {
			continue
		}
		provider, id, canonical, err := parseVideoProviderAndID(raw)
		if err != nil {
			return nil, err.Error()
		}
		key := provider + ":" + id
		if seen[key] {
			continue
		}
		seen[key] = true

		clean := models.ForumVideo{
			URL:      canonical,
			Provider: provider,
			VideoID:  id,
			Title:    forumExcerpt(forumCleanText(item.Title), 140),
		}
		clean.EmbedURL = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0"
		if strings.HasPrefix(item.ThumbnailURL, "https://i.ytimg.com/") || strings.HasPrefix(item.ThumbnailURL, "https://img.youtube.com/") {
			clean.ThumbnailURL = item.ThumbnailURL
		} else {
			clean.ThumbnailURL = "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg"
		}
		if clean.Title == "" {
			clean.Title = "YouTube Video"
		}
		out = append(out, clean)
	}
	return out, ""
}

// POST /api/v1/customer/forum/video-preview & /api/v1/admin/forum/video-preview
func (fc *ForumController) VideoPreview(c *gin.Context) {
	var in struct {
		URL string `json:"url"`
	}
	if err := c.ShouldBindJSON(&in); err != nil || strings.TrimSpace(in.URL) == "" {
		forumBadRequest(c, "Please enter a YouTube video URL")
		return
	}
	video, err := ResolveForumVideoURL(c.Request.Context(), in.URL)
	if err != nil {
		forumBadRequest(c, err.Error())
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: video})
}
