package models

import "time"

// Forum moderation states shared by posts and replies.
const (
	ForumStatusPending  = "pending"
	ForumStatusApproved = "approved"
	ForumStatusRejected = "rejected"
	ForumStatusHidden   = "hidden"
)

// ValidForumStatus reports whether s is a known moderation state.
func ValidForumStatus(s string) bool {
	switch s {
	case ForumStatusPending, ForumStatusApproved, ForumStatusRejected, ForumStatusHidden:
		return true
	}
	return false
}

// Forum post types so showcases and troubleshooting questions are clearly structured.
const (
	ForumPostTypeDiscussion = "discussion"
	ForumPostTypeShowcase   = "showcase"
	ForumPostTypeQuestion   = "question"
	ForumPostTypeGuide      = "guide"
)

func ValidForumPostType(s string) bool {
	switch s {
	case ForumPostTypeDiscussion, ForumPostTypeShowcase, ForumPostTypeQuestion, ForumPostTypeGuide:
		return true
	}
	return false
}

// ForumVideo represents a validated external video embed (YouTube, Vimeo, Bilibili)
// with its cover thumbnail so builders can showcase engine runs without taxing server storage.
type ForumVideo struct {
	URL          string `json:"url"`
	Provider     string `json:"provider"`
	VideoID      string `json:"video_id"`
	Title        string `json:"title"`
	ThumbnailURL string `json:"thumbnail_url"`
	EmbedURL     string `json:"embed_url"`
}

// ForumCategory groups discussion threads (e.g. "Stirling Engines").
type ForumCategory struct {
	ID          uint      `json:"id" gorm:"primaryKey"`
	Name        string    `json:"name" gorm:"size:80;not null"`
	Slug        string    `json:"slug" gorm:"size:100;uniqueIndex;not null"`
	Description string    `json:"description" gorm:"size:500"`
	SortOrder   int       `json:"sort_order" gorm:"default:0"`
	IsActive    bool      `json:"is_active" gorm:"default:true;index"`
	PostCount   int64     `json:"post_count" gorm:"-"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// ForumPost is a discussion thread. Exactly one of CustomerID / AdminUserID is set.
type ForumPost struct {
	ID           uint           `json:"id" gorm:"primaryKey"`
	CategoryID   uint           `json:"category_id" gorm:"not null;index"`
	Category     *ForumCategory `json:"category,omitempty" gorm:"foreignKey:CategoryID"`
	CustomerID   *uint          `json:"customer_id,omitempty" gorm:"index"`
	AdminUserID  *uint          `json:"-" gorm:"index"`
	Title        string         `json:"title" gorm:"size:200;not null"`
	Slug         string         `json:"slug" gorm:"size:220"`
	PostType     string         `json:"post_type" gorm:"size:24;default:'discussion';index"`
	EngineSpec   string         `json:"engine_spec" gorm:"size:160;default:''"`
	Content      string         `json:"content" gorm:"type:text;not null"`
	Images       string         `json:"images" gorm:"type:json"`
	Videos       string         `json:"videos" gorm:"type:json"`
	ProductID    *uint          `json:"product_id,omitempty" gorm:"index"`
	Status       string         `json:"status" gorm:"size:20;default:'pending';index"`
	RejectReason string         `json:"reject_reason,omitempty" gorm:"size:500"`
	ReviewNote   string         `json:"review_note,omitempty" gorm:"size:500;default:''"`
	ReviewedBy   *uint          `json:"reviewed_by,omitempty" gorm:"index"`
	ReviewedAt   *time.Time     `json:"reviewed_at,omitempty"`
	IsPinned     bool           `json:"is_pinned" gorm:"default:false;index"`
	IsLocked     bool           `json:"is_locked" gorm:"default:false"`
	LikeCount    int            `json:"like_count" gorm:"default:0"`
	ReplyCount   int            `json:"reply_count" gorm:"default:0"`
	ViewCount    int            `json:"view_count" gorm:"default:0"`
	LastReplyAt  *time.Time     `json:"last_reply_at" gorm:"index"`
	EditedAt     *time.Time     `json:"edited_at"`
	CreatedAt    time.Time      `json:"created_at" gorm:"index"`
	UpdatedAt    time.Time      `json:"updated_at"`
}

// ForumReply is a comment inside a thread.
type ForumReply struct {
	ID           uint       `json:"id" gorm:"primaryKey"`
	PostID       uint       `json:"post_id" gorm:"not null;index"`
	CustomerID   *uint      `json:"customer_id,omitempty" gorm:"index"`
	AdminUserID  *uint      `json:"-" gorm:"index"`
	Content      string     `json:"content" gorm:"type:text;not null"`
	Images       string     `json:"images" gorm:"type:json"`
	Status       string     `json:"status" gorm:"size:20;default:'approved';index"`
	RejectReason string     `json:"reject_reason,omitempty" gorm:"size:500"`
	LikeCount    int        `json:"like_count" gorm:"default:0"`
	EditedAt     *time.Time `json:"edited_at"`
	CreatedAt    time.Time  `json:"created_at" gorm:"index"`
	UpdatedAt    time.Time  `json:"updated_at"`
}

// ForumLike records one customer's like on a post or reply.
type ForumLike struct {
	ID         uint      `json:"id" gorm:"primaryKey"`
	CustomerID uint      `json:"customer_id" gorm:"not null;uniqueIndex:idx_forum_like_unique,priority:1"`
	TargetType string    `json:"target_type" gorm:"size:10;not null;uniqueIndex:idx_forum_like_unique,priority:2"`
	TargetID   uint      `json:"target_id" gorm:"not null;uniqueIndex:idx_forum_like_unique,priority:3;index"`
	CreatedAt  time.Time `json:"created_at"`
}

// ForumReport is a user-submitted flag for moderator attention.
type ForumReport struct {
	ID         uint       `json:"id" gorm:"primaryKey"`
	CustomerID uint       `json:"customer_id" gorm:"not null;index"`
	TargetType string     `json:"target_type" gorm:"size:10;not null;index"`
	TargetID   uint       `json:"target_id" gorm:"not null;index"`
	Reason     string     `json:"reason" gorm:"size:500"`
	Status     string     `json:"status" gorm:"size:20;default:'open';index"`
	ResolvedAt *time.Time `json:"resolved_at"`
	CreatedAt  time.Time  `json:"created_at"`
}

// ForumSetting is a single-row table holding moderation switches and community guidelines.
type ForumSetting struct {
	ID                   uint      `json:"id" gorm:"primaryKey"`
	Enabled              bool      `json:"enabled" gorm:"default:true"`
	PostsNeedApproval    bool      `json:"posts_need_approval" gorm:"default:true"`
	RepliesNeedApproval  bool      `json:"replies_need_approval" gorm:"default:false"`
	BlockedWords         string    `json:"blocked_words" gorm:"type:text"`
	GuidelinesTitle      string    `json:"guidelines_title" gorm:"size:120;default:''"`
	GuidelinesIntro      string    `json:"guidelines_intro" gorm:"size:400;default:''"`
	GuidelinesRules      string    `json:"guidelines_rules" gorm:"type:text"`
	GuidelinesVersion    int       `json:"guidelines_version" gorm:"default:1"`
	RequireGuidelinesAck bool      `json:"require_guidelines_ack" gorm:"default:true"`
	UpdatedAt            time.Time `json:"updated_at"`
}

// ProductVariant is one purchasable configuration of a product
// (e.g. "Light Gray / With 2 Battery"). Price is authoritative at checkout.
type ProductVariant struct {
	ID            uint      `json:"id" gorm:"primaryKey"`
	ProductID     uint      `json:"product_id" gorm:"not null;index"`
	Name          string    `json:"name" gorm:"size:255;not null"`
	Options       string    `json:"options" gorm:"type:json"`
	Price         float64   `json:"price" gorm:"type:decimal(10,2);not null"`
	ComparePrice  *float64  `json:"compare_price" gorm:"type:decimal(10,2)"`
	SKUSuffix     string    `json:"sku_suffix" gorm:"size:60"`
	ImageURL      string    `json:"image_url" gorm:"size:500"`
	StockQuantity *int      `json:"stock_quantity"`
	IsDefault     bool      `json:"is_default" gorm:"default:false"`
	IsActive      bool      `json:"is_active" gorm:"default:true;index"`
	SortOrder     int       `json:"sort_order" gorm:"default:0"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}
