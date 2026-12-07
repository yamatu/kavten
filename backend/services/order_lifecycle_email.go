package services

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/url"
	"regexp"
	"sort"
	"strings"
	"time"

	"kavten-backend/models"

	"gorm.io/gorm"
)

var (
	reEmailScriptStyle = regexp.MustCompile(`(?is)<(script|style)[^>]*>.*?</(script|style)>`)
	reEmailHTMLTag     = regexp.MustCompile(`<[^>]+>`)
	reEmailMultiSpace  = regexp.MustCompile(`[ \t]{2,}`)
	reEmailMultiNL     = regexp.MustCompile(`\n{3,}`)
)

// buildEmailMessageID returns an RFC 5322 Message-ID matching the sender's domain
// so Gmail/Outlook/QQ Mail do not penalize missing Message-ID headers.
func buildEmailMessageID(fromEmail string) string {
	domain := "kavten.com"
	if at := strings.LastIndex(fromEmail, "@"); at != -1 && at+1 < len(fromEmail) {
		if d := strings.TrimSpace(strings.ToLower(fromEmail[at+1:])); d != "" && strings.Contains(d, ".") {
			domain = d
		}
	}
	var rnd [6]byte
	_, _ = rand.Read(rnd[:])
	return fmt.Sprintf("<%d.%s@%s>", time.Now().UTC().UnixNano(), hex.EncodeToString(rnd[:]), domain)
}

// stripHTMLToPlainText derives a clean plain-text alternative when a caller provides HTML only.
func stripHTMLToPlainText(rawHTML string) string {
	s := reEmailScriptStyle.ReplaceAllString(rawHTML, "")
	s = strings.NewReplacer("<br>", "\n", "<br/>", "\n", "<br />", "\n", "</p>", "\n\n", "</div>", "\n", "</tr>", "\n", "</li>", "\n").Replace(s)
	s = reEmailHTMLTag.ReplaceAllString(s, "")
	s = strings.NewReplacer("&nbsp;", " ", "&amp;", "&", "&lt;", "<", "&gt;", ">", "&quot;", "\"", "&#39;", "'", "&times;", "x").Replace(s)
	s = reEmailMultiSpace.ReplaceAllString(s, " ")
	s = reEmailMultiNL.ReplaceAllString(s, "\n\n")
	return strings.TrimSpace(s)
}

// resolveProductImageURL returns an absolute https:// image URL for a product,
// preferring Product.Images (IsPrimary / lowest SortOrder), then ImageURLs JSON, then placeholder.
func resolveProductImageURL(siteURL string, p *models.Product) string {
	base := strings.TrimRight(strings.TrimSpace(siteURL), "/")
	if base == "" {
		base = "https://kavten.com"
	}
	fallback := base + "/images/placeholder-image.png"
	if p == nil {
		return fallback
	}
	raw := ""
	if len(p.Images) > 0 {
		imgs := make([]models.ProductImage, len(p.Images))
		copy(imgs, p.Images)
		sort.SliceStable(imgs, func(i, j int) bool {
			if imgs[i].IsPrimary != imgs[j].IsPrimary {
				return imgs[i].IsPrimary
			}
			if imgs[i].SortOrder != imgs[j].SortOrder {
				return imgs[i].SortOrder < imgs[j].SortOrder
			}
			return imgs[i].ID < imgs[j].ID
		})
		for _, img := range imgs {
			if u := strings.TrimSpace(img.URL); u != "" {
				raw = u
				break
			}
		}
	}
	if raw == "" && strings.TrimSpace(p.ImageURLs) != "" {
		var urls []string
		if err := json.Unmarshal([]byte(p.ImageURLs), &urls); err == nil {
			for _, u := range urls {
				if s := strings.TrimSpace(u); s != "" {
					raw = s
					break
				}
			}
		}
	}
	if raw == "" {
		return fallback
	}
	if strings.HasPrefix(raw, "http://") || strings.HasPrefix(raw, "https://") {
		return raw
	}
	if !strings.HasPrefix(raw, "/") {
		raw = "/" + raw
	}
	return base + raw
}

// renderKavtenPillButton renders an email-safe pill button matching kavten.com storefront buttons.
func renderKavtenPillButton(href, label, variant string) string {
	bg := "#c8282b"
	fg := "#ffffff"
	border := "#1f1b18"
	switch variant {
	case "dark":
		bg = "#1f1b18"
		fg = "#ffffff"
	case "gold":
		bg = "#f5c842"
		fg = "#1f1b18"
	case "outline":
		bg = "#ffffff"
		fg = "#1f1b18"
	}
	return fmt.Sprintf(
		"<a href=\"%s\" style=\"display:inline-block;background:%s;color:%s;border:2px solid %s;text-decoration:none;font-weight:800;font-size:13px;line-height:1.2;padding:11px 22px;border-radius:999px;letter-spacing:0.01em\">%s</a>",
		escapeAttr(href), bg, fg, border, escapeHTML(label),
	)
}

// BuildKavtenEmailShell wraps customer emails in the authentic Kavten Workshop brand layout:
// Warm cream canvas (#FAF5EC), crisp white card with signature bold ink frame (#1F1B18),
// official Kavten piston logo, pill status badge, crimson/accent ribbon, and dual-mailbox footer.
// Note: Intentionally omits the word "Manuals" and "/manuals" from the shared footer so emails
// without matched product manuals remain clean and pass unit tests.
func BuildKavtenEmailShell(siteURL, badgeText, headline, accentColor, bodyHTML string) string {
	base := strings.TrimRight(strings.TrimSpace(siteURL), "/")
	if base == "" {
		base = "https://kavten.com"
	}
	if accentColor == "" {
		accentColor = "#c8282b"
	}
	logoURL := base + "/images/kavten-logo.png"

	badgeBg := "#fef3c7"
	badgeFg := "#1f1b18"
	switch strings.ToLower(strings.TrimSpace(accentColor)) {
	case "#15803d", "#16a34a":
		badgeBg = "#dcfce7"
		badgeFg = "#14532d"
	case "#c41e2f", "#c8282b", "#dc2626":
		badgeBg = "#fee2e2"
		badgeFg = "#991b1b"
	case "#2563eb", "#1d4ed8":
		badgeBg = "#dbeafe"
		badgeFg = "#1e3a8a"
	case "#7c3aed":
		badgeBg = "#ede9fe"
		badgeFg = "#4c1d95"
	case "#6b7280", "#57534e":
		badgeBg = "#f3f4f6"
		badgeFg = "#374151"
	}

	preheader := fmt.Sprintf("%s — %s | Kavten Working Model Engines", badgeText, headline)

	return "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1.0\"></head>" +
		"<body style=\"margin:0;padding:0;background-color:#faf5ec;-webkit-font-smoothing:antialiased\">" +
		// Hidden inbox preheader text
		fmt.Sprintf("<div style=\"display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all\">%s&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>", escapeHTML(preheader)) +
		"<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background-color:#faf5ec;padding:24px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,Helvetica,sans-serif;color:#1f1b18;line-height:1.6\">" +
		"<tr><td align=\"center\">" +
		// Main Kavten framed card
		"<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:640px;background-color:#ffffff;border:2px solid #1f1b18;border-bottom:5px solid #1f1b18;border-radius:18px;overflow:hidden\">" +
		// Top accent stripe
		fmt.Sprintf("<tr><td style=\"height:5px;background-color:%s;font-size:0;line-height:0\">&nbsp;</td></tr>", escapeAttr(accentColor)) +
		// Brand header bar with official Kavten logo + pill badge
		"<tr><td style=\"background-color:#fbf7f0;padding:18px 26px;border-bottom:1.5px solid #e7dcc9\">" +
		"<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\"><tr>" +
		fmt.Sprintf("<td style=\"vertical-align:middle\"><a href=\"%s\" style=\"text-decoration:none;display:inline-block\"><img src=\"%s\" alt=\"KAVTEN\" height=\"36\" style=\"display:block;height:36px;width:auto;border:0\" /></a></td>", escapeAttr(base), escapeAttr(logoURL)) +
		fmt.Sprintf("<td align=\"right\" style=\"vertical-align:middle\"><span style=\"display:inline-block;background-color:%s;color:%s;border:1.5px solid #1f1b18;font-size:11px;font-weight:800;padding:5px 12px;border-radius:999px;letter-spacing:0.05em;text-transform:uppercase\">%s</span></td>", badgeBg, badgeFg, escapeHTML(badgeText)) +
		"</tr></table>" +
		"</td></tr>" +
		// Hero Headline block
		"<tr><td style=\"padding:24px 26px 8px 26px;background-color:#ffffff\">" +
		"<div style=\"font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#c8282b;margin-bottom:6px\">KAVTEN WORKSHOP · WORKING MODEL ENGINES</div>" +
		fmt.Sprintf("<h1 style=\"margin:0;font-size:23px;font-weight:900;line-height:1.25;color:#1f1b18;letter-spacing:-0.01em\">%s</h1>", escapeHTML(headline)) +
		"</td></tr>" +
		// Body Content
		"<tr><td style=\"padding:12px 26px 26px 26px;background-color:#ffffff;font-size:14px;color:#3f3a34\">" +
		bodyHTML +
		"</td></tr>" +
		// Dual-mailbox Kavten Footer
		"<tr><td style=\"background-color:#fbf7f0;border-top:2px solid #1f1b18;padding:20px 26px\">" +
		"<div style=\"font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#6b6156;margin-bottom:10px\">NEED HELP FROM THE KAVTEN WORKSHOP?</div>" +
		"<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\"><tr>" +
		// Left box: service@
		"<td width=\"50%\" style=\"vertical-align:top;padding-right:6px\">" +
		"<div style=\"background-color:#ffffff;border:1.5px solid #dfd4c0;border-radius:12px;padding:11px 13px\">" +
		"<div style=\"font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:#1d4ed8;margin-bottom:3px\">After-Sales &amp; Tech Support</div>" +
		"<div style=\"font-size:13px;font-weight:800\"><a href=\"mailto:service@kavten.com\" style=\"color:#1f1b18;text-decoration:none\">service@kavten.com</a></div>" +
		"<div style=\"font-size:11px;color:#6b6156;margin-top:2px\">Shipping, setup, tuning &amp; warranty</div>" +
		"</div>" +
		"</td>" +
		// Right box: sales@
		"<td width=\"50%\" style=\"vertical-align:top;padding-left:6px\">" +
		"<div style=\"background-color:#ffffff;border:1.5px solid #dfd4c0;border-radius:12px;padding:11px 13px\">" +
		"<div style=\"font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:#c8282b;margin-bottom:3px\">Pre-Sales &amp; Wholesale</div>" +
		"<div style=\"font-size:13px;font-weight:800\"><a href=\"mailto:sales@kavten.com\" style=\"color:#1f1b18;text-decoration:none\">sales@kavten.com</a></div>" +
		"<div style=\"font-size:11px;color:#6b6156;margin-top:2px\">Orders, bulk kits &amp; partnerships</div>" +
		"</div>" +
		"</td>" +
		"</tr></table>" +
		fmt.Sprintf("<div style=\"margin-top:14px;padding-top:12px;border-top:1px solid #e5dac6;font-size:11px;color:#6b6156;text-align:center\">"+
			"<a href=\"%s/products\" style=\"color:#1f1b18;text-decoration:none;font-weight:700\">Shop Engines</a> &nbsp;·&nbsp; "+
			"<a href=\"%s/track-order\" style=\"color:#1f1b18;text-decoration:none;font-weight:700\">Track Order</a> &nbsp;·&nbsp; "+
			"<a href=\"%s/forum\" style=\"color:#1f1b18;text-decoration:none;font-weight:700\">Community Forum</a> &nbsp;·&nbsp; "+
			"<a href=\"%s/contact\" style=\"color:#1f1b18;text-decoration:none;font-weight:700\">Contact Us</a>"+
			"<div style=\"margin-top:6px;color:#8a7f72\">Kavten Model Engines &nbsp;·&nbsp; WhatsApp: +86 193 0621 0855 &nbsp;·&nbsp; <a href=\"%s\" style=\"color:#8a7f72;text-decoration:none\">kavten.com</a></div>"+
			"</div>", escapeAttr(base), escapeAttr(base), escapeAttr(base), escapeAttr(base), escapeAttr(base)) +
		"</td></tr>" +
		"</table>" +
		"</td></tr></table></body></html>"
}

// renderEmailOrderProgressBar builds a connected 5-stage shipment rail in Kavten Workshop style.
func renderEmailOrderProgressBar(stageIndex int) string {
	steps := []string{"Placed", "Confirmed", "Bench QC", "Shipped", "Delivered"}
	var row strings.Builder
	row.WriteString("<div style=\"margin:18px 0;background-color:#fbf7f0;border:1.5px solid #dfd4c0;border-radius:14px;padding:16px 10px 14px 10px\">")
	row.WriteString("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\"><tr>")
	for i, lbl := range steps {
		done := i < stageIndex
		active := i == stageIndex
		bg := "#efe7d8"
		fg := "#9a8f80"
		border := "#d6cbb8"
		txtColor := "#8a7f72"
		mark := fmt.Sprintf("%d", i+1)

		if done {
			bg = "#16a34a"
			fg = "#ffffff"
			border = "#15803d"
			txtColor = "#1f1b18"
			mark = "&#10003;"
		} else if active {
			bg = "#c8282b"
			fg = "#ffffff"
			border = "#1f1b18"
			txtColor = "#c8282b"
			if stageIndex == len(steps)-1 {
				bg = "#16a34a"
				border = "#1f1b18"
				txtColor = "#15803d"
				mark = "&#10003;"
			}
		}

		leftLine := "#e2d7c4"
		rightLine := "#e2d7c4"
		if i <= stageIndex {
			leftLine = "#16a34a"
		}
		if i < stageIndex {
			rightLine = "#16a34a"
		}
		if i == 0 {
			leftLine = "transparent"
		}
		if i == len(steps)-1 {
			rightLine = "transparent"
		}

		row.WriteString("<td width=\"20%\" align=\"center\" style=\"vertical-align:top;padding:0\">")
		// Top row: connecting left bar + circle + connecting right bar
		row.WriteString("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\"><tr>")
		row.WriteString(fmt.Sprintf("<td width=\"50%%\" style=\"vertical-align:middle\"><div style=\"height:3px;background-color:%s;font-size:0;line-height:0\">&nbsp;</div></td>", leftLine))
		row.WriteString(fmt.Sprintf("<td style=\"vertical-align:middle\"><div style=\"width:28px;height:28px;line-height:26px;border-radius:999px;background-color:%s;border:2px solid %s;color:%s;font-size:12px;font-weight:900;text-align:center\">%s</div></td>", bg, border, fg, mark))
		row.WriteString(fmt.Sprintf("<td width=\"50%%\" style=\"vertical-align:middle\"><div style=\"height:3px;background-color:%s;font-size:0;line-height:0\">&nbsp;</div></td>", rightLine))
		row.WriteString("</tr></table>")
		row.WriteString(fmt.Sprintf("<div style=\"font-size:11px;font-weight:800;color:%s;margin-top:6px;line-height:1.2\">%s</div>", txtColor, lbl))
		row.WriteString("</td>")
	}
	row.WriteString("</tr></table></div>")
	return row.String()
}

// renderEmailOrderItemsTable renders an ink-bordered Kavten order items card with 64x64 product
// photos, SKU badges, quantities, and a crisp subtotal/shipping/discount/total summary.
func renderEmailOrderItemsTable(order models.Order, siteURLOptional ...string) string {
	if len(order.Items) == 0 {
		return ""
	}
	base := "https://kavten.com"
	if len(siteURLOptional) > 0 && strings.TrimSpace(siteURLOptional[0]) != "" {
		base = strings.TrimRight(strings.TrimSpace(siteURLOptional[0]), "/")
	}

	var b strings.Builder
	b.WriteString("<div style=\"margin:18px 0;border:2px solid #1f1b18;border-radius:14px;overflow:hidden;background-color:#ffffff\">")
	b.WriteString("<div style=\"background-color:#fbf7f0;padding:11px 16px;border-bottom:1.5px solid #e7dcc9\">")
	b.WriteString("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\"><tr>")
	b.WriteString("<td style=\"font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#1f1b18\">Order Summary</td>")
	b.WriteString(fmt.Sprintf("<td align=\"right\" style=\"font-size:11px;font-weight:700;color:#6b6156\">%d %s</td>", len(order.Items), pluralize(len(order.Items), "item", "items")))
	b.WriteString("</tr></table></div>")

	b.WriteString("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse;background-color:#ffffff\">")
	for idx, it := range order.Items {
		name := "Model Engine Kit"
		sku := ""
		prodURL := ""
		imgURL := resolveProductImageURL(base, it.Product)
		if it.Product != nil {
			if strings.TrimSpace(it.Product.Name) != "" {
				name = it.Product.Name
			}
			sku = strings.TrimSpace(it.Product.SKU)
			if strings.TrimSpace(it.Product.Slug) != "" {
				prodURL = base + "/products/" + strings.TrimSpace(it.Product.Slug)
			}
		}
		if sku == "" {
			sku = fmt.Sprintf("PID-%d", it.ProductID)
		}
		qty := it.Quantity
		if qty <= 0 {
			qty = 1
		}
		lineTotal := it.TotalPrice
		if lineTotal <= 0 && it.UnitPrice > 0 {
			lineTotal = it.UnitPrice * float64(qty)
		}
		unitPrice := it.UnitPrice
		if unitPrice <= 0 && lineTotal > 0 {
			unitPrice = lineTotal / float64(qty)
		}

		topBorder := ""
		if idx > 0 {
			topBorder = "border-top:1px solid #eee5d6;"
		}
		titleHTML := escapeHTML(name)
		if prodURL != "" {
			titleHTML = fmt.Sprintf("<a href=\"%s\" style=\"color:#1f1b18;text-decoration:none;font-weight:800\">%s</a>", escapeAttr(prodURL), escapeHTML(name))
		}

		b.WriteString("<tr>")
		// Product Thumbnail
		b.WriteString(fmt.Sprintf("<td width=\"76\" style=\"padding:12px 0 12px 14px;%svertical-align:top\">", topBorder))
		b.WriteString(fmt.Sprintf("<div style=\"width:60px;height:60px;border:1.5px solid #e6dcc9;border-radius:10px;background-color:#faf5ec;overflow:hidden;text-align:center\">"))
		b.WriteString(fmt.Sprintf("<img src=\"%s\" alt=\"%s\" width=\"60\" height=\"60\" style=\"display:block;width:60px;height:60px;object-fit:contain;border:0\" />", escapeAttr(imgURL), escapeAttr(name)))
		b.WriteString("</div></td>")
		// Product Details
		b.WriteString(fmt.Sprintf("<td style=\"padding:12px 12px;%svertical-align:top\">", topBorder))
		b.WriteString(fmt.Sprintf("<div style=\"font-size:13px;font-weight:800;color:#1f1b18;line-height:1.35\">%s</div>", titleHTML))
		b.WriteString(fmt.Sprintf("<div style=\"margin-top:5px\"><span style=\"display:inline-block;background-color:#f4ede1;border:1px solid #e2d6c1;color:#5c5349;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10px;font-weight:700;padding:2px 7px;border-radius:6px\">SKU: %s</span></div>", escapeHTML(sku)))
		b.WriteString(fmt.Sprintf("<div style=\"font-size:12px;color:#6b6156;margin-top:4px\">%s &times; %d</div>", escapeHTML(formatMoney(unitPrice)), qty))
		b.WriteString("</td>")
		// Line Total
		b.WriteString(fmt.Sprintf("<td align=\"right\" style=\"padding:12px 16px 12px 4px;%svertical-align:top;white-space:nowrap;font-size:14px;font-weight:900;color:#1f1b18\">%s</td>", topBorder, escapeHTML(formatMoney(lineTotal))))
		b.WriteString("</tr>")
	}
	b.WriteString("</table>")

	// Totals footer inside the card
	b.WriteString("<div style=\"background-color:#fbf7f0;border-top:1.5px solid #e7dcc9;padding:12px 16px\">")
	b.WriteString("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"font-size:13px\">")
	if order.SubtotalAmount > 0 {
		b.WriteString(fmt.Sprintf("<tr><td style=\"padding:3px 0;color:#5c5349\">Subtotal</td><td align=\"right\" style=\"padding:3px 0;font-weight:700;color:#1f1b18\">%s</td></tr>", escapeHTML(formatMoney(order.SubtotalAmount))))
	}
	if order.DiscountAmount > 0 {
		couponLbl := "Discount"
		if strings.TrimSpace(order.CouponCode) != "" {
			couponLbl = fmt.Sprintf("Coupon (%s)", strings.TrimSpace(order.CouponCode))
		}
		b.WriteString(fmt.Sprintf("<tr><td style=\"padding:3px 0;color:#15803d;font-weight:600\">%s</td><td align=\"right\" style=\"padding:3px 0;font-weight:700;color:#15803d\">-%s</td></tr>", escapeHTML(couponLbl), escapeHTML(formatMoney(order.DiscountAmount))))
	}
	if order.ShippingFee > 0 {
		shipLbl := "Tracked Shipping"
		if strings.TrimSpace(order.ShippingCountry) != "" {
			shipLbl = fmt.Sprintf("Tracked Shipping (%s)", strings.TrimSpace(order.ShippingCountry))
		}
		b.WriteString(fmt.Sprintf("<tr><td style=\"padding:3px 0;color:#5c5349\">%s</td><td align=\"right\" style=\"padding:3px 0;font-weight:700;color:#1f1b18\">%s</td></tr>", escapeHTML(shipLbl), escapeHTML(formatMoney(order.ShippingFee))))
	} else if order.SubtotalAmount > 0 {
		b.WriteString("<tr><td style=\"padding:3px 0;color:#5c5349\">Shipping</td><td align=\"right\" style=\"padding:3px 0;font-weight:700;color:#15803d\">Free</td></tr>")
	}
	b.WriteString(fmt.Sprintf("<tr><td style=\"padding:9px 0 2px 0;border-top:1.5px solid #dfd4c0;font-size:14px;font-weight:900;color:#1f1b18\">Total (%s)</td><td align=\"right\" style=\"padding:9px 0 2px 0;border-top:1.5px solid #dfd4c0;font-size:18px;font-weight:900;color:#c8282b\">%s</td></tr>", escapeHTML(fallbackStr(order.Currency, "USD")), escapeHTML(formatMoney(order.TotalAmount))))
	b.WriteString("</table></div></div>")
	return b.String()
}

func pluralize(n int, singular, plural string) string {
	if n == 1 {
		return singular
	}
	return plural
}

func formatMoney(v float64) string {
	return fmt.Sprintf("$%.2f", v)
}

func renderShippingDestinationBox(order models.Order) string {
	addr := strings.TrimSpace(order.ShippingAddress)
	if addr == "" {
		return ""
	}
	country := strings.TrimSpace(order.ShippingCountry)
	if country != "" {
		addr = addr + " (" + country + ")"
	}
	return "<div style=\"background-color:#fbf7f0;border:1.5px solid #dfd4c0;border-radius:12px;padding:12px 15px;margin:14px 0;font-size:13px;color:#4a433b\">" +
		"<div style=\"font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#6b6156;margin-bottom:3px\">Shipping Destination</div>" +
		"<div style=\"font-weight:700;color:#1f1b18\">" + escapeHTML(addr) + "</div>" +
		"</div>"
}

// BuildOrderLifecycleEmail creates a polished Kavten Workshop customer status email for any stage:
// confirmed | processing | shipped | delivered | cancelled.
func BuildOrderLifecycleEmail(siteURL string, order models.Order, stage string, customNote string, manuals []OrderManualAttachment) (subject, text, html string) {
	base := strings.TrimRight(strings.TrimSpace(siteURL), "/")
	if base == "" {
		base = "https://kavten.com"
	}
	orderNo := strings.TrimSpace(order.OrderNumber)
	if orderNo == "" {
		orderNo = fmt.Sprintf("ORDER-%d", order.ID)
	}
	name := fallbackStr(strings.TrimSpace(order.CustomerName), "Builder")
	trackURL := base + "/orders/track/" + orderNo
	carrier := strings.TrimSpace(order.ShippingCarrier)
	tracking := strings.TrimSpace(order.TrackingNumber)
	carrierTrackURL := buildCarrierTrackingURL(carrier, tracking)

	var (
		badge      string
		headline   string
		accent     string
		introHTML  string
		stageIndex int
		showBar    = true
	)

	switch strings.ToLower(strings.TrimSpace(stage)) {
	case "confirmed":
		badge = "ORDER CONFIRMED"
		headline = fmt.Sprintf("Order %s is Confirmed", orderNo)
		accent = "#15803d"
		stageIndex = 1
		subject = fmt.Sprintf("Order Confirmed: %s — Kavten Model Engines", orderNo)
		introHTML = fmt.Sprintf("<p style=\"margin:0 0 12px 0\">Hi <strong>%s</strong>,</p><p style=\"margin:0 0 14px 0\">Great news — your order <strong>%s</strong> has been confirmed and scheduled into our workshop queue. Our technicians will inspect your model engine components and pack everything securely promptly after bench inspection and protective export packing.</p>", escapeHTML(name), escapeHTML(orderNo))
	case "processing":
		badge = "BENCH QC & PACKING"
		headline = fmt.Sprintf("We're Preparing Order %s", orderNo)
		accent = "#d97706"
		stageIndex = 2
		subject = fmt.Sprintf("Bench QC & Packing Started: %s — Kavten Model Engines", orderNo)
		introHTML = fmt.Sprintf("<p style=\"margin:0 0 12px 0\">Hi <strong>%s</strong>,</p><p style=\"margin:0 0 14px 0\">Your order <strong>%s</strong> is currently on our workshop bench for quality inspection, foam-insert cushioning, and export packing. As soon as your parcel is handed to the carrier, we'll email your live tracking number.</p>", escapeHTML(name), escapeHTML(orderNo))
	case "shipped":
		badge = "ORDER SHIPPED"
		headline = fmt.Sprintf("Order %s Has Shipped!", orderNo)
		accent = "#c8282b"
		stageIndex = 3
		subject = fmt.Sprintf("Your Kavten Order %s Has Shipped!", orderNo)
		introHTML = fmt.Sprintf("<p style=\"margin:0 0 12px 0\">Hi <strong>%s</strong>,</p><p style=\"margin:0 0 14px 0\">Your parcel is officially on its way! You can follow every scan milestone using the tracking details below.</p>", escapeHTML(name))
	case "delivered":
		badge = "DELIVERED"
		headline = fmt.Sprintf("Order %s Has Been Delivered!", orderNo)
		accent = "#15803d"
		stageIndex = 4
		subject = fmt.Sprintf("Delivered: Your Kavten Order %s Has Arrived!", orderNo)
		introHTML = fmt.Sprintf("<p style=\"margin:0 0 12px 0\">Hi <strong>%s</strong>,</p><p style=\"margin:0 0 14px 0\">According to carrier records, your order <strong>%s</strong> has arrived! We hope you enjoy unboxing and firing up your new kit. If you need any assembly, wiring, or carburetor break-in guidance, reply directly to <a href=\"mailto:service@kavten.com\" style=\"color:#1d4ed8;font-weight:700;text-decoration:none\">service@kavten.com</a>.</p>", escapeHTML(name), escapeHTML(orderNo))
	case "cancelled":
		badge = "ORDER CANCELLED"
		headline = fmt.Sprintf("Order %s Has Been Cancelled", orderNo)
		accent = "#57534e"
		showBar = false
		subject = fmt.Sprintf("Order Cancelled: %s — Kavten Model Engines", orderNo)
		introHTML = fmt.Sprintf("<p style=\"margin:0 0 12px 0\">Hi <strong>%s</strong>,</p><p style=\"margin:0 0 14px 0\">This email confirms that order <strong>%s</strong> has been cancelled. If a payment was captured, your refund will be returned to your original payment method according to PayPal / your card issuer processing schedule. Questions? Reply anytime to <a href=\"mailto:service@kavten.com\" style=\"color:#1d4ed8;font-weight:700;text-decoration:none\">service@kavten.com</a>.</p>", escapeHTML(name), escapeHTML(orderNo))
	default:
		badge = "ORDER UPDATE"
		headline = fmt.Sprintf("Update on Order %s", orderNo)
		accent = "#c8282b"
		stageIndex = 1
		subject = fmt.Sprintf("Order Update: %s — Kavten Model Engines", orderNo)
		introHTML = fmt.Sprintf("<p style=\"margin:0 0 12px 0\">Hi <strong>%s</strong>,</p><p style=\"margin:0 0 14px 0\">There is a new update on your Kavten order <strong>%s</strong>.</p>", escapeHTML(name), escapeHTML(orderNo))
	}

	var body strings.Builder
	body.WriteString(introHTML)

	if showBar {
		body.WriteString(renderEmailOrderProgressBar(stageIndex))
	}

	if strings.TrimSpace(customNote) != "" {
		body.WriteString("<div style=\"background-color:#fffbeb;border:1.5px solid #1f1b18;border-radius:12px;padding:12px 15px;margin:14px 0;font-size:13px;color:#451a03\">")
		body.WriteString("<div style=\"font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#b45309;margin-bottom:3px\">Workshop Note</div>")
		body.WriteString("<div style=\"font-weight:600;color:#1f1b18\">" + escapeHTML(strings.TrimSpace(customNote)) + "</div>")
		body.WriteString("</div>")
	}

	if tracking != "" || carrier != "" {
		body.WriteString("<div style=\"background-color:#fbf7f0;border:2px solid #1f1b18;border-radius:14px;padding:16px 18px;margin:16px 0\">")
		body.WriteString("<div style=\"font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.07em;color:#c8282b;margin-bottom:10px\">Shipment &amp; Carrier Details</div>")
		body.WriteString("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"font-size:13px\">")
		if carrier != "" {
			body.WriteString(fmt.Sprintf("<tr><td style=\"padding:4px 0;color:#6b6156;width:130px\">Carrier</td><td style=\"padding:4px 0;font-weight:800;color:#1f1b18\">%s</td></tr>", escapeHTML(carrier)))
		}
		if tracking != "" {
			body.WriteString(fmt.Sprintf("<tr><td style=\"padding:4px 0;color:#6b6156\">Tracking Number</td><td style=\"padding:4px 0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:14px;font-weight:900;color:#c8282b\">%s</td></tr>", escapeHTML(tracking)))
		}
		body.WriteString("</table>")
		body.WriteString("<div style=\"margin-top:14px\">")
		if carrierTrackURL != "" {
			body.WriteString(renderKavtenPillButton(carrierTrackURL, "Track Live Parcel →", "primary"))
			body.WriteString("&nbsp;&nbsp;")
			body.WriteString(renderKavtenPillButton(trackURL, "Order Status", "outline"))
		} else {
			body.WriteString(renderKavtenPillButton(trackURL, "Track My Order →", "primary"))
		}
		body.WriteString("</div></div>")
	} else {
		body.WriteString("<div style=\"margin:18px 0\">" + renderKavtenPillButton(trackURL, "Track My Order →", "primary") + "</div>")
	}

	if strings.EqualFold(stage, "delivered") {
		body.WriteString("<div style=\"background-color:#f0fdf4;border:1.5px solid #16a34a;border-radius:12px;padding:13px 16px;margin:14px 0;font-size:13px;color:#14532d\">")
		body.WriteString("<div style=\"font-weight:800;margin-bottom:4px\">First-Run Workshop Checklist</div>")
		body.WriteString("<div>Inspect fasteners after shipping, verify fuel/oil mix &amp; ignition polarity before first start, and share your first run in the <a href=\"" + escapeAttr(base+"/forum") + "\" style=\"color:#15803d;font-weight:800\">Kavten Community Forum</a>!</div>")
		body.WriteString("</div>")
	}

	body.WriteString(renderShippingDestinationBox(order))
	body.WriteString(renderEmailOrderItemsTable(order, base))

	manualsText, manualsHTML := renderOrderManualsEmailBlock(base, manuals)
	body.WriteString(manualsHTML)

	html = BuildKavtenEmailShell(base, badge, headline, accent, body.String())

	// Plain text version
	var txt strings.Builder
	txt.WriteString(fmt.Sprintf("Kavten Model Engines — %s\n\n", headline))
	txt.WriteString(fmt.Sprintf("Hi %s,\nOrder: %s\nStatus: %s\n", name, orderNo, stage))
	if strings.TrimSpace(customNote) != "" {
		txt.WriteString(fmt.Sprintf("Workshop note: %s\n", strings.TrimSpace(customNote)))
	}
	if carrier != "" {
		txt.WriteString(fmt.Sprintf("Carrier: %s\n", carrier))
	}
	if tracking != "" {
		txt.WriteString(fmt.Sprintf("Tracking Number: %s\n", tracking))
	}
	if carrierTrackURL != "" {
		txt.WriteString(fmt.Sprintf("Carrier Tracking: %s\n", carrierTrackURL))
	}
	txt.WriteString(fmt.Sprintf("Track Order: %s\n", trackURL))
	if len(order.Items) > 0 {
		txt.WriteString("\nItems:\n")
		for _, it := range order.Items {
			sku := fmt.Sprintf("PID-%d", it.ProductID)
			pName := "Model Engine Kit"
			if it.Product != nil {
				if strings.TrimSpace(it.Product.SKU) != "" {
					sku = it.Product.SKU
				}
				if strings.TrimSpace(it.Product.Name) != "" {
					pName = it.Product.Name
				}
			}
			txt.WriteString(fmt.Sprintf("- %s | %s x%d (%s)\n", sku, pName, it.Quantity, formatMoney(it.TotalPrice)))
		}
		txt.WriteString(fmt.Sprintf("Total: %s %s\n", formatMoney(order.TotalAmount), fallbackStr(order.Currency, "USD")))
	}
	txt.WriteString(manualsText)
	txt.WriteString("\nAfter-Sales & Shipping Support: service@kavten.com\nPre-Sales & Orders: sales@kavten.com\nhttps://kavten.com\n")
	text = txt.String()

	return subject, text, html
}

func buildCarrierTrackingURL(carrier, tracking string) string {
	t := strings.TrimSpace(tracking)
	if t == "" {
		return ""
	}
	c := strings.ToLower(strings.TrimSpace(carrier))
	switch {
	case strings.Contains(c, "dhl"):
		return "https://www.dhl.com/global-en/home/tracking.html?tracking-id=" + t
	case strings.Contains(c, "fedex"):
		return "https://www.fedex.com/fedextrack/?trknbr=" + t
	case strings.Contains(c, "ups"):
		return "https://www.ups.com/track?tracknum=" + t
	case strings.Contains(c, "usps"):
		return "https://tools.usps.com/go/TrackConfirmAction?tLabels=" + t
	default:
		return "https://t.17track.net/en#nums=" + t
	}
}

// SendOrderLifecycleEmail sends the stage progress email to the customer using service@kavten.com (or sales@ for confirmed).
func SendOrderLifecycleEmail(db *gorm.DB, siteURL string, orderID uint, stage string, customNote string) error {
	if db == nil || orderID == 0 || !IsEmailDeliveryReady(db) {
		return fmt.Errorf("email delivery is not configured yet")
	}
	var order models.Order
	if err := db.Preload("Items.Product.Images").First(&order, orderID).Error; err != nil {
		return err
	}
	to := strings.TrimSpace(order.CustomerEmail)
	if to == "" {
		return fmt.Errorf("order has no customer email")
	}

	manuals := GetOrderManualsForEmail(db, siteURL, order)
	subj, txt, html := BuildOrderLifecycleEmail(siteURL, order, stage, customNote, manuals)

	role := "service"
	replyTo := "service@kavten.com"
	if strings.EqualFold(stage, "confirmed") {
		role = "sales"
	}

	err := SendEmail(db, EmailSendOptions{
		To:          to,
		Subject:     subj,
		Text:        txt,
		HTML:        html,
		ReplyTo:     replyTo,
		AccountRole: role,
		Headers: map[string]string{
			"X-Entity-Ref-ID": fmt.Sprintf("order-%s:%s:%d", stage, order.OrderNumber, time.Now().Unix()),
		},
	})
	if err == nil {
		now := time.Now()
		if strings.EqualFold(stage, "shipped") {
			_ = db.Model(&models.Order{}).Where("id = ?", order.ID).Update("shipped_email_sent_at", &now).Error
		} else if strings.EqualFold(stage, "confirmed") && order.CustomerPaidEmailSentAt == nil {
			_ = db.Model(&models.Order{}).Where("id = ?", order.ID).Update("customer_paid_email_sent_at", &now).Error
		}
	}
	return err
}


// BuildOrderShippingAdjustedEmail builds a Kavten Workshop branded email notifying the customer
// that their shipping method / fee (e.g. DHL Express quote) has been updated, with a direct web payment button.
func BuildOrderShippingAdjustedEmail(siteURL string, order models.Order, prevShippingFee float64, quoteNote string) (subject, text, html string) {
	base := strings.TrimRight(strings.TrimSpace(siteURL), "/")
	if base == "" {
		base = "https://kavten.com"
	}
	orderNo := strings.TrimSpace(order.OrderNumber)
	if orderNo == "" {
		orderNo = fmt.Sprintf("ORDER-%d", order.ID)
	}
	name := fallbackStr(strings.TrimSpace(order.CustomerName), "Builder")
	carrier := fallbackStr(strings.TrimSpace(order.ShippingCarrier), "Express Shipping")
	payURL := base + "/orders/pay/" + orderNo
	trackURL := base + "/orders/track/" + orderNo
	currency := fallbackStr(strings.TrimSpace(order.Currency), "USD")

	subject = fmt.Sprintf("Updated Shipping & Payment Ready (%s): Order %s — Kavten", carrier, orderNo)

	var body strings.Builder
	body.WriteString(fmt.Sprintf("<p style=\"margin:0 0 12px 0\">Hi <strong>%s</strong>,</p>", escapeHTML(name)))
	body.WriteString(fmt.Sprintf("<p style=\"margin:0 0 14px 0\">We have updated the shipping fee for your order <strong>%s</strong> as requested. Your updated order total is now ready for secure online payment via PayPal or Credit / Debit Card.</p>", escapeHTML(orderNo)))

	// Highlighted Shipping Adjustment Box
	body.WriteString("<div style=\"background-color:#fffbeb;border:2px solid #1f1b18;border-radius:14px;padding:16px 18px;margin:16px 0\">")
	body.WriteString("<div style=\"font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.07em;color:#b45309;margin-bottom:10px\">Updated Shipping Quote</div>")
	body.WriteString("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"font-size:13px\">")
	body.WriteString(fmt.Sprintf("<tr><td style=\"padding:4px 0;color:#6b6156;width:150px\">Shipping Method</td><td style=\"padding:4px 0;font-weight:800;color:#1f1b18\">%s</td></tr>", escapeHTML(carrier)))
	if prevShippingFee != order.ShippingFee {
		body.WriteString(fmt.Sprintf("<tr><td style=\"padding:4px 0;color:#6b6156\">Previous Shipping</td><td style=\"padding:4px 0;color:#78716c;text-decoration:line-through\">%s</td></tr>", escapeHTML(formatMoney(prevShippingFee))))
	}
	shipVal := "FREE ($0.00)"
	if order.ShippingFee > 0 {
		shipVal = fmt.Sprintf("%s %s", formatMoney(order.ShippingFee), currency)
	}
	body.WriteString(fmt.Sprintf("<tr><td style=\"padding:4px 0;color:#6b6156\">Updated Shipping Fee</td><td style=\"padding:4px 0;font-weight:900;color:#c8282b\">%s</td></tr>", escapeHTML(shipVal)))
	body.WriteString(fmt.Sprintf("<tr><td style=\"padding:6px 0 2px 0;border-top:1px solid #ead8a8;font-weight:800;color:#1f1b18\">New Total Due</td><td style=\"padding:6px 0 2px 0;border-top:1px solid #ead8a8;font-size:18px;font-weight:900;color:#c8282b\">%s %s</td></tr>", escapeHTML(formatMoney(order.TotalAmount)), escapeHTML(currency)))
	body.WriteString("</table>")
	if strings.TrimSpace(quoteNote) != "" {
		body.WriteString("<div style=\"margin-top:10px;padding-top:10px;border-top:1px dashed #e2c985;font-size:13px;color:#451a03\"><strong>Workshop Note:</strong> " + escapeHTML(strings.TrimSpace(quoteNote)) + "</div>")
	}
	body.WriteString("<div style=\"margin-top:16px;text-align:center\">" + renderKavtenPillButton(payURL, "Review & Complete Payment →", "primary") + "&nbsp;&nbsp;" + renderKavtenPillButton(trackURL, "View Order Details", "outline") + "</div>")
	body.WriteString("</div>")

	body.WriteString(renderShippingDestinationBox(order))
	body.WriteString(renderEmailOrderItemsTable(order, base))

	html = BuildKavtenEmailShell(base, "SHIPPING QUOTE UPDATED", fmt.Sprintf("Order %s Updated — Ready to Pay", orderNo), "#d97706", body.String())

	var txt strings.Builder
	txt.WriteString(fmt.Sprintf("Kavten Model Engines — Updated Shipping Quote for Order %s\n\n", orderNo))
	txt.WriteString(fmt.Sprintf("Hi %s,\nWe have updated your shipping method (%s) and total due.\n\n", name, carrier))
	txt.WriteString(fmt.Sprintf("Subtotal: %s\nUpdated Shipping Fee: %s\nNew Total Due: %s %s\n", formatMoney(order.SubtotalAmount), formatMoney(order.ShippingFee), formatMoney(order.TotalAmount), currency))
	if strings.TrimSpace(quoteNote) != "" {
		txt.WriteString(fmt.Sprintf("Workshop Note: %s\n", strings.TrimSpace(quoteNote)))
	}
	txt.WriteString(fmt.Sprintf("\nComplete secure payment online: %s\nView order status: %s\n\nQuestions? Reply to service@kavten.com or WhatsApp +86 193 0621 0855.\n", payURL, trackURL))
	text = txt.String()
	return subject, text, html
}

// SendOrderShippingAdjustedEmail delivers the updated shipping & payment-link email to the customer.
func SendOrderShippingAdjustedEmail(db *gorm.DB, siteURL string, orderID uint, prevShippingFee float64, quoteNote string) error {
	if db == nil || orderID == 0 || !IsEmailDeliveryReady(db) {
		return fmt.Errorf("email delivery is not configured yet")
	}
	var order models.Order
	if err := db.Preload("Items.Product.Images").First(&order, orderID).Error; err != nil {
		return err
	}
	to := strings.TrimSpace(order.CustomerEmail)
	if to == "" {
		return fmt.Errorf("order has no customer email")
	}
	subj, txt, html := BuildOrderShippingAdjustedEmail(siteURL, order, prevShippingFee, quoteNote)
	return SendEmail(db, EmailSendOptions{
		To:          to,
		Subject:     subj,
		Text:        txt,
		HTML:        html,
		ReplyTo:     "service@kavten.com",
		AccountRole: "sales",
		Headers: map[string]string{
			"X-Entity-Ref-ID": fmt.Sprintf("order-ship-adjust:%s:%d", order.OrderNumber, time.Now().Unix()),
		},
	})
}


// BuildOrderRefundedEmail builds a Kavten-branded email confirming a completed PayPal refund (full or partial).
func BuildOrderRefundedEmail(siteURL string, order models.Order, refundAmount float64, providerRefundID string, reason string, isFullRefund bool) (subject, text, html string) {
	base := strings.TrimRight(strings.TrimSpace(siteURL), "/")
	if base == "" {
		base = "https://kavten.com"
	}
	orderNo := strings.TrimSpace(order.OrderNumber)
	name := strings.TrimSpace(order.CustomerName)
	if name == "" {
		name = "Valued Builder"
	}
	currency := strings.ToUpper(strings.TrimSpace(order.Currency))
	if currency == "" {
		currency = "USD"
	}
	trackURL := base + "/orders/track/" + url.PathEscape(orderNo)
	shopURL := base + "/products"

	refundTypeLabel := "Partial Refund Processed"
	badge := "PARTIAL REFUND"
	if isFullRefund {
		refundTypeLabel = "Full Refund Processed"
		badge = "REFUND COMPLETED"
	}
	subject = fmt.Sprintf("Refund Confirmed (%s %s): Order %s — Kavten Model Engines", formatMoney(refundAmount), currency, orderNo)

	var body strings.Builder
	body.WriteString(fmt.Sprintf("<p style=\"margin:0 0 12px 0;font-size:15px;color:#1f1b18\">Hi <strong>%s</strong>,</p>", escapeHTML(name)))
	if isFullRefund {
		body.WriteString(fmt.Sprintf("<p style=\"margin:0 0 16px 0;font-size:14px;line-height:1.65;color:#4a433b\">Your full refund for order <strong>#%s</strong> has been processed back to your original PayPal / card payment method. Depending on your bank or card issuer, funds typically reflect within several business days.</p>", escapeHTML(orderNo)))
	} else {
		body.WriteString(fmt.Sprintf("<p style=\"margin:0 0 16px 0;font-size:14px;line-height:1.65;color:#4a433b\">A partial refund for order <strong>#%s</strong> has been processed back to your original PayPal / card payment method. Depending on your bank or card issuer, funds typically reflect within several business days.</p>", escapeHTML(orderNo)))
	}

	body.WriteString("<div style=\"margin:16px 0;padding:16px 18px;background:#f0fdf4;border:2px solid #16a34a;border-radius:14px\">")
	body.WriteString("<div style=\"font-size:11px;font-weight:900;letter-spacing:0.08em;text-transform:uppercase;color:#15803d;margin-bottom:8px\">Refund Receipt</div>")
	body.WriteString("<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"font-size:13px;color:#1f1b18\">")
	body.WriteString(fmt.Sprintf("<tr><td style=\"padding:4px 0;color:#4a433b;width:165px\">Order Number</td><td style=\"padding:4px 0;font-weight:800\">#%s</td></tr>", escapeHTML(orderNo)))
	body.WriteString(fmt.Sprintf("<tr><td style=\"padding:4px 0;color:#4a433b\">Refunded Amount</td><td style=\"padding:4px 0;font-size:17px;font-weight:900;color:#15803d\">%s %s</td></tr>", escapeHTML(formatMoney(refundAmount)), escapeHTML(currency)))
	body.WriteString(fmt.Sprintf("<tr><td style=\"padding:4px 0;color:#4a433b\">Total Refunded to Date</td><td style=\"padding:4px 0;font-weight:700\">%s %s</td></tr>", escapeHTML(formatMoney(order.RefundedAmount)), escapeHTML(currency)))
	if strings.TrimSpace(providerRefundID) != "" {
		body.WriteString(fmt.Sprintf("<tr><td style=\"padding:4px 0;color:#4a433b\">PayPal Refund ID</td><td style=\"padding:4px 0;font-family:monospace;font-weight:700\">%s</td></tr>", escapeHTML(strings.TrimSpace(providerRefundID))))
	}
	if strings.TrimSpace(reason) != "" {
		body.WriteString(fmt.Sprintf("<tr><td style=\"padding:4px 0;color:#4a433b\">Note</td><td style=\"padding:4px 0\">%s</td></tr>", escapeHTML(strings.TrimSpace(reason))))
	}
	body.WriteString("</table>")
	body.WriteString("<div style=\"margin-top:14px;text-align:center\">" + renderKavtenPillButton(trackURL, "View Order Details", "primary") + "&nbsp;&nbsp;" + renderKavtenPillButton(shopURL, "Browse Model Engines", "outline") + "</div>")
	body.WriteString("</div>")

	body.WriteString(renderEmailOrderItemsTable(order, base))

	html = BuildKavtenEmailShell(base, badge, fmt.Sprintf("%s — Order #%s", refundTypeLabel, orderNo), "#16a34a", body.String())

	var txt strings.Builder
	txt.WriteString(fmt.Sprintf("Kavten Model Engines — %s for Order #%s\n\n", refundTypeLabel, orderNo))
	txt.WriteString(fmt.Sprintf("Hi %s,\nYour refund of %s %s has been processed back to your original PayPal / card payment method.\n", name, formatMoney(refundAmount), currency))
	if strings.TrimSpace(providerRefundID) != "" {
		txt.WriteString(fmt.Sprintf("PayPal Refund ID: %s\n", strings.TrimSpace(providerRefundID)))
	}
	if strings.TrimSpace(reason) != "" {
		txt.WriteString(fmt.Sprintf("Note: %s\n", strings.TrimSpace(reason)))
	}
	txt.WriteString(fmt.Sprintf("\nView order details: %s\nQuestions? Contact service@kavten.com or WhatsApp +86 193 0621 0855.\n", trackURL))
	text = txt.String()
	return subject, text, html
}

// SendOrderRefundedEmail sends a branded refund confirmation email to the buyer.
func SendOrderRefundedEmail(db *gorm.DB, siteURL string, orderID uint, refundAmount float64, providerRefundID string, reason string, isFullRefund bool) error {
	if db == nil || orderID == 0 || !IsEmailDeliveryReady(db) {
		return fmt.Errorf("email delivery is not configured yet")
	}
	var order models.Order
	if err := db.Preload("Items.Product.Images").First(&order, orderID).Error; err != nil {
		return err
	}
	to := strings.TrimSpace(order.CustomerEmail)
	if to == "" {
		return fmt.Errorf("order has no customer email")
	}
	subj, txt, html := BuildOrderRefundedEmail(siteURL, order, refundAmount, providerRefundID, reason, isFullRefund)
	return SendEmail(db, EmailSendOptions{
		To:          to,
		Subject:     subj,
		Text:        txt,
		HTML:        html,
		ReplyTo:     "service@kavten.com",
		AccountRole: "sales",
		Headers: map[string]string{
			"X-Entity-Ref-ID": fmt.Sprintf("order-refund:%s:%d", order.OrderNumber, time.Now().Unix()),
		},
	})
}
