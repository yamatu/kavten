package services

import (
	"kavten-backend/models"
	"sort"
	"strings"
	"time"
)

// CategoryPreviewProduct is a compact product summary returned on top-level
// category nodes when `?with_previews=1` is requested for storefront mega-menus.
type CategoryPreviewProduct struct {
	ID           uint     `json:"id"`
	SKU          string   `json:"sku"`
	Name         string   `json:"name"`
	Slug         string   `json:"slug"`
	Brand        string   `json:"brand,omitempty"`
	Price        float64  `json:"price"`
	ComparePrice *float64 `json:"compare_price,omitempty"`
	ImageURL     string   `json:"image_url,omitempty"`
}

// CategoryNode is a JSON-friendly representation of Category with computed path and deep children.
// It intentionally omits heavy product relations while retaining lightweight translations.
type CategoryNode struct {
	ID          uint   `json:"id"`
	Name        string `json:"name"`
	Slug        string `json:"slug"`
	Path        string `json:"path"`
	Description string `json:"description"`
	ImageURL    string `json:"image_url"`
	ParentID    *uint  `json:"parent_id"`
	SortOrder   int    `json:"sort_order"`
	IsActive    bool   `json:"is_active"`
	// ProductCount is the number of active products in this node and all of
	// its descendants. Populated by AttachCategoryProductCounts.
	ProductCount    int64                        `json:"product_count"`
	CreatedAt       time.Time                    `json:"created_at"`
	UpdatedAt       time.Time                    `json:"updated_at"`
	Translations    []models.CategoryTranslation `json:"translations,omitempty"`
	Children        []CategoryNode               `json:"children,omitempty"`
	PreviewProducts []CategoryPreviewProduct     `json:"preview_products,omitempty"`
}

// categorySort sorts categories by sort_order then name.
func categorySort(a, b models.Category) bool {
	if a.SortOrder != b.SortOrder {
		return a.SortOrder < b.SortOrder
	}
	return strings.ToLower(a.Name) < strings.ToLower(b.Name)
}

func buildNode(c models.Category, path string, children []CategoryNode) CategoryNode {
	return CategoryNode{
		ID:           c.ID,
		Name:         c.Name,
		Slug:         c.Slug,
		Path:         path,
		Description:  c.Description,
		ImageURL:     c.ImageURL,
		ParentID:     c.ParentID,
		SortOrder:    c.SortOrder,
		IsActive:     c.IsActive,
		CreatedAt:    c.CreatedAt,
		UpdatedAt:    c.UpdatedAt,
		Translations: c.Translations,
		Children:     children,
	}
}

// BuildCategoryTree builds a full-depth tree from a flat list of categories.
// The input list should contain all categories you want included (e.g. filtered by is_active).
func BuildCategoryTree(categories []models.Category) []CategoryNode {
	childrenByParent := map[uint][]models.Category{}
	roots := make([]models.Category, 0)

	for _, c := range categories {
		if c.ParentID == nil {
			roots = append(roots, c)
			continue
		}
		childrenByParent[*c.ParentID] = append(childrenByParent[*c.ParentID], c)
	}

	sort.Slice(roots, func(i, j int) bool { return categorySort(roots[i], roots[j]) })

	var walk func(cat models.Category, parentPath string) CategoryNode
	walk = func(cat models.Category, parentPath string) CategoryNode {
		path := cat.Slug
		if parentPath != "" {
			path = parentPath + "/" + cat.Slug
		}

		kids := childrenByParent[cat.ID]
		sort.Slice(kids, func(i, j int) bool { return categorySort(kids[i], kids[j]) })
		childNodes := make([]CategoryNode, 0, len(kids))
		for _, k := range kids {
			childNodes = append(childNodes, walk(k, path))
		}
		return buildNode(cat, path, childNodes)
	}

	out := make([]CategoryNode, 0, len(roots))
	for _, r := range roots {
		out = append(out, walk(r, ""))
	}
	return out
}

// FlattenCategoryTree flattens a tree (preorder) into a slice.
func FlattenCategoryTree(tree []CategoryNode) []CategoryNode {
	out := make([]CategoryNode, 0)
	var walk func(nodes []CategoryNode)
	walk = func(nodes []CategoryNode) {
		for _, n := range nodes {
			out = append(out, n)
			if len(n.Children) > 0 {
				walk(n.Children)
			}
		}
	}
	walk(tree)
	return out
}

// AttachCategoryProductCounts fills each node's ProductCount with its direct
// count plus all descendants, so storefront listings can sort and label
// brands without issuing one request per category.
func AttachCategoryProductCounts(tree []CategoryNode, directCounts map[uint]int64) {
	var walk func(node *CategoryNode) int64
	walk = func(node *CategoryNode) int64 {
		total := directCounts[node.ID]
		for index := range node.Children {
			total += walk(&node.Children[index])
		}
		node.ProductCount = total
		return total
	}
	for index := range tree {
		walk(&tree[index])
	}
}

// AttachCategoryFallbackImages populates empty ImageURL fields from direct
// category product thumbnails or the first descendant that has an image.
func AttachCategoryFallbackImages(tree []CategoryNode, fallbackImages map[uint]string) {
	var walk func(node *CategoryNode) string
	walk = func(node *CategoryNode) string {
		firstChildImg := ""
		for index := range node.Children {
			childImg := walk(&node.Children[index])
			if firstChildImg == "" && childImg != "" {
				firstChildImg = childImg
			}
		}
		if strings.TrimSpace(node.ImageURL) == "" {
			if img := strings.TrimSpace(fallbackImages[node.ID]); img != "" {
				node.ImageURL = img
			} else if firstChildImg != "" {
				node.ImageURL = firstChildImg
			}
		}
		return strings.TrimSpace(node.ImageURL)
	}
	for index := range tree {
		walk(&tree[index])
	}
}

// AttachCategoryPreviewProducts attaches showcase products to top-level nodes.
func AttachCategoryPreviewProducts(tree []CategoryNode, previewsByRoot map[uint][]CategoryPreviewProduct) {
	for index := range tree {
		if items, ok := previewsByRoot[tree[index].ID]; ok && len(items) > 0 {
			tree[index].PreviewProducts = items
		}
	}
}
