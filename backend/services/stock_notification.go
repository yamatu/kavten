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
			if err := db.Select("id, sku, name, slug, price, stock_quantity, is_active, image_urls").First(&p, sub.ProductID).Error; err != nil {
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
	html = "<div style=\"font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;line-height:1.6;color:#1f1b18\">" +
		"<div style=\"padding:18px 22px;background:#d11b2b;border-radius:14px 14px 0 0;color:#fff\">" +
		"<div style=\"font-size:20px;font-weight:800\">KAVTEN</div>" +
		"<div style=\"font-size:13px;opacity:0.9;margin-top:2px\">Back in stock</div></div>" +
		"<div style=\"border:2px solid #1f1b18;border-top:none;border-radius:0 0 14px 14px;padding:22px;background:#fff\">" +
		"<p style=\"margin:0 0 8px 0;font-size:15px\">Good news!</p>" +
		fmt.Sprintf("<p style=\"margin:0 0 16px 0;font-size:15px\"><b>%s</b> is back in stock and can be ordered again.</p>", escapeHTML(name)) +
		fmt.Sprintf("<p style=\"margin:0 0 18px 0\"><a href=\"%s\" style=\"display:inline-block;background:#d11b2b;color:#fff;text-decoration:none;font-weight:800;font-size:14px;padding:12px 20px;border-radius:999px\">Order now</a></p>", escapeAttr(link)) +
		"<p style=\"margin:0 0 6px 0;font-size:13px;color:#6b7280\">Stock is limited, so it may sell out again.</p>" +
		"<p style=\"margin:16px 0 0 0;font-size:12px;color:#9ca3af\">You are receiving this one-time email because you asked to be notified when this item was available. We will not email you about it again.</p>" +
		"</div></div>"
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
