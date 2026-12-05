package models

import "time"

// SiteNavSetting is a single-row JSON document storing the storefront header's
// integrated utility navigation links (Community, Guides, Track Order, Contact,
// About, etc.) so admins can reorder, rename, toggle, or pin them into the
// category bar without modifying frontend code.
type SiteNavSetting struct {
	ID        uint      `json:"id" gorm:"primaryKey"`
	Data      string    `json:"-" gorm:"type:json"`
	UpdatedAt time.Time `json:"updated_at"`
}

// SiteNavItem describes one utility navigation link integrated into the
// category bar (either grouped under the right-side hub mega-menu or pinned
// directly as a tab on the bar).
type SiteNavItem struct {
	Key         string `json:"key"`
	Label       string `json:"label"`
	Description string `json:"description"`
	Href        string `json:"href"`
	Icon        string `json:"icon"`      // community | guides | track | contact | about | link
	Placement   string `json:"placement"` // category_hub | category_pin | hidden
	Badge       string `json:"badge"`
	Enabled     bool   `json:"enabled"`
	SortOrder   int    `json:"sort_order"`
}

// SiteNavConfig is the JSON payload serialized into SiteNavSetting.Data and
// exchanged with both the public storefront and admin editor.
type SiteNavConfig struct {
	HubLabel    string        `json:"hub_label"`
	HubSubtitle string        `json:"hub_subtitle"`
	Items       []SiteNavItem `json:"items"`
}
