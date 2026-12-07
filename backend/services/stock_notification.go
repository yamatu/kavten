package services

import (
	"errors"
	"fmt"
	"log"
	"os"
	"strings"
	"sync"
	"time"

	"kavten-backend/config"
	"kavten-backend/models"

	"gorm.io/gorm"
)

// ErrStockNotifyEmailDisabled is returned when back-in-stock emails cannot be
// sent because the store email channel is switched off.
var ErrStockNotifyEmailDisabled = errors.New("email is disabled: enable it under Admin > Email to send back-in-stock notifications")

const stockNotifyMaxAttempts = 3

// stockNotifyMu keeps the scheduler and a manual "send now" from emailing the
// same subscriber twice.
var stockNotifyMu sync.Mutex

// StockNotifyResult summarises one processing run.
type StockNotifyResult struct {
	Sent    int `json:"sent"`
	Failed  int `json:"failed"`
	Waiting int `json:"waiting"` // still sold out, left pending
}

// ProductIsSoldOut reports whether a product (or the chosen configuration)
// cannot currently be ordered.
func ProductIsSoldOut(product models.Product, variant *models.ProductVariant) bool {
	if product.StockQuantity <= 0 {
		return true
	}
	if variant != nil && variant.StockQuantity != nil && *variant.StockQuantity <= 0 {
		return true
	}
	return false
}

func stockNotifySiteURL() string {
	base := strings.TrimSpace(os.Getenv("SITE_URL"))
	if base == "" {
		base = "https://kavten.com"
	}
	return strings.TrimRight(base, "/")
}

// ProcessStockNotifications emails pending subscribers whose product is back
// in stock. productID 0 processes every product.
func ProcessStockNotifications(db *gorm.DB, productID uint) (StockNotifyResult, error) {
	var result StockNotifyResult
	if db == nil {
		return result, errors.New("database unavailable")
	}
	setting, err := GetOrCreateEmailSetting(db)
	if err != nil {
		return result, err
	}
	if !setting.Enabled {
		return result, ErrStockNotifyEmailDisabled
	}

	stockNotifyMu.Lock()
	defer stockNotifyMu.Unlock()

	q := db.Model(&models.StockNotification{}).Where("status = ?", models.StockNotifyPending)
	if productID > 0 {
		q = q.Where("product_id = ?", productID)
	}
	var pending []models.StockNotification
	if err := q.Order("id ASC").Limit(300).Find(&pending).Error; err != nil {
		return result, err
	}
	if len(pending) == 0 {
		return result, nil
	}

	products := map[uint]*models.Product{}
	variants := map[uint]*models.ProductVariant{}
	for _, sub := range pending {
		product, ok := products[sub.ProductID]
		if !ok {
			var p models.Product
			if err := db.Preload("Images").Select("id, sku, name, slug, price, stock_quantity, is_active, image_urls").First(&p, sub.ProductID).Error; err != nil {
				product = nil
			} else {
				product = &p
			}
			products[sub.ProductID] = product
		}
		if product == nil || !product.IsActive {
			result.Waiting++
			continue
		}
		var variant *models.ProductVariant
		if sub.VariantID != nil {
			v, ok := variants[*sub.VariantID]
			if !ok {
				var row models.ProductVariant
				if err := db.First(&row, *sub.VariantID).Error; err == nil && row.ProductID == product.ID && row.IsActive {
					v = &row
				}
				variants[*sub.VariantID] = v
			}
			variant = v
		}
		if ProductIsSoldOut(*product, variant) || product.Price <= 0 {
			result.Waiting++
			continue
		}

		subject, text, html := BuildBackInStockEmail(stockNotifySiteURL(), *product, variant)
		sendErr := SendEmail(db, EmailSendOptions{To: sub.Email, Subject: subject, Text: text, HTML: html})
		now := time.Now()
		if sendErr == nil {
			result.Sent++
			_ = db.Model(&models.StockNotification{}).Where("id = ?", sub.ID).Updates(map[string]interface{}{
				"status": models.StockNotifySent, "notified_at": now, "last_error": "", "attempts": sub.Attempts + 1,
			}).Error
			continue
		}
		result.Failed++
		msg := sendErr.Error()
		if len(msg) > 480 {
			msg = msg[:480]
		}
		updates := map[string]interface{}{"attempts": sub.Attempts + 1, "last_error": msg}
		if sub.Attempts+1 >= stockNotifyMaxAttempts {
			updates["status"] = models.StockNotifyFailed
		}
		_ = db.Model(&models.StockNotification{}).Where("id = ?", sub.ID).Updates(updates).Error
	}
	return result, nil
}

// BuildBackInStockEmail renders the shopper-facing back-in-stock message.
func BuildBackInStockEmail(siteURL string, product models.Product, variant *models.ProductVariant) (subject, text, html string) {
	name := fallbackStr(strings.TrimSpace(product.Name), product.SKU)
	if variant != nil && strings.TrimSpace(variant.Name) != "" {
		name = fmt.Sprintf("%s (%s)", name, strings.TrimSpace(variant.Name))
	}
	link := fmt.Sprintf("%s/products/%s", strings.TrimRight(siteURL, "/"), product.Slug)
	subject = fmt.Sprintf("Back in stock: %s", name)
	text = fmt.Sprintf(
		"Good news!\n\n%s is back in stock at Kavten and can be ordered again.\n\nOrder now: %s\n\nStock is limited, so it may sell out again.\n\nYou are receiving this one-time email because you asked to be notified when this item was available. We will not email you about it again.\n",
		name, link,
	)
	base := strings.TrimRight(strings.TrimSpace(siteURL), "/")
	if base == "" {
		base = "https://kavten.com"
	}
	imgURL := resolveProductImageURL(base, &product)
	priceVal := product.Price
	if variant != nil && variant.Price > 0 {
		priceVal = variant.Price
	}
	bodyHTML := "<p style=\"margin:0 0 14px 0\">Good news — the model engine kit you requested an alert for is freshly restocked in the Kavten workshop and ready to ship.</p>" +
		"<div style=\"margin:18px 0;border:2px solid #1f1b18;border-radius:14px;overflow:hidden;background-color:#fbf7f0\">" +
		"<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\"><tr>" +
		fmt.Sprintf("<td width=\"114\" style=\"padding:14px 0 14px 14px;vertical-align:middle\"><div style=\"width:96px;height:96px;border:1.5px solid #e6dcc9;border-radius:12px;background-color:#ffffff;overflow:hidden\"><img src=\"%s\" alt=\"%s\" width=\"96\" height=\"96\" style=\"display:block;width:96px;height:96px;object-fit:contain;border:0\" /></div></td>", escapeAttr(imgURL), escapeAttr(name)) +
		"<td style=\"padding:14px 16px;vertical-align:middle\">" +
		fmt.Sprintf("<div style=\"font-size:15px;font-weight:900;color:#1f1b18;line-height:1.35\"><a href=\"%s\" style=\"color:#1f1b18;text-decoration:none\">%s</a></div>", escapeAttr(link), escapeHTML(name)) +
		fmt.Sprintf("<div style=\"margin-top:6px\"><span style=\"display:inline-block;background-color:#ffffff;border:1px solid #dfd4c0;color:#5c5349;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px\">SKU: %s</span></div>", escapeHTML(fallbackStr(product.SKU, "KAVTEN"))) +
		fmt.Sprintf("<div style=\"margin-top:8px;font-size:20px;font-weight:900;color:#c8282b\">%s <span style=\"font-size:11px;font-weight:700;color:#15803d;background-color:#dcfce7;padding:2px 8px;border-radius:999px;vertical-align:middle\">IN STOCK</span></div>", escapeHTML(formatMoney(priceVal))) +
		"</td></tr></table></div>" +
		"<div style=\"margin:20px 0 14px 0;text-align:center\">" + renderKavtenPillButton(link, "Order Now Before It Sells Out →", "primary") + "</div>" +
		"<p style=\"margin:0;font-size:12px;color:#6b6156;text-align:center\">Batch stock is limited and may sell out quickly. This is a one-time restock alert — we won't email you again for this request.</p>"
	html = BuildKavtenEmailShell(base, "BACK IN STOCK", "Back in Stock: "+name, "#c8282b", bodyHTML)
	return subject, text, html
}

// StartStockNotificationScheduler sends back-in-stock emails every 10 minutes.
// It is a no-op while email is disabled, so subscriptions simply wait.
func StartStockNotificationScheduler() {
	db := config.GetDB()
	if db == nil {
		return
	}
	go func() {
		t := time.NewTicker(10 * time.Minute)
		defer t.Stop()
		for range t.C {
			res, err := ProcessStockNotifications(db, 0)
			if err != nil {
				if !errors.Is(err, ErrStockNotifyEmailDisabled) {
					log.Printf("stock notify: %v", err)
				}
				continue
			}
			if res.Sent > 0 || res.Failed > 0 {
				log.Printf("stock notify: sent=%d failed=%d waiting=%d", res.Sent, res.Failed, res.Waiting)
			}
		}
	}()
}
