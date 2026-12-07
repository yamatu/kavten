package services

import (
	"fmt"
	"strings"
	"time"

	"kavten-backend/models"

	"gorm.io/gorm"
)

// BuildKavtenEmailShell wraps transactional emails in a unified, crisp Kavten Model Engines layout
// with clear dual-mailbox contact routing (sales@kavten.com vs service@kavten.com).
func BuildKavtenEmailShell(siteURL, badgeText, headline, accentColor, bodyHTML string) string {
	base := strings.TrimRight(strings.TrimSpace(siteURL), "/")
	if base == "" {
		base = "https://kavten.com"
	}
	if accentColor == "" {
		accentColor = "#c41e2f"
	}
	return "<div style=\"background:#f5f0e6;padding:24px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,Helvetica,sans-serif;color:#18181b;line-height:1.6\">" +
		"<div style=\"max-width:640px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5ddd0;box-shadow:0 6px 24px rgba(24,24,27,0.06)\">" +
		// Top dark header with crimson stripe
		fmt.Sprintf("<div style=\"height:4px;background:%s\"></div>", escapeAttr(accentColor)) +
		"<div style=\"background:#18181b;padding:22px 26px;color:#ffffff\">" +
		"<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\"><tr>" +
		"<td><div style=\"font-size:20px;font-weight:900;letter-spacing:0.06em\">KAVTEN</div><div style=\"font-size:11px;color:#d4cbbd;margin-top:2px\">Working Model Engines &amp; Mechanical Kits</div></td>" +
		fmt.Sprintf("<td align=\"right\"><span style=\"display:inline-block;background:%s;color:#ffffff;font-size:11px;font-weight:700;padding:5px 11px;border-radius:999px;letter-spacing:0.03em\">%s</span></td>", escapeAttr(accentColor), escapeHTML(badgeText)) +
		"</tr></table>" +
		fmt.Sprintf("<h1 style=\"margin:16px 0 0 0;font-size:22px;font-weight:800;line-height:1.3;color:#ffffff\">%s</h1>", escapeHTML(headline)) +
		"</div>" +
		// Content area
		"<div style=\"padding:24px 26px\">" + bodyHTML + "</div>" +
		// Footer distinguishing sales@ and service@
		"<div style=\"background:#faf7f2;border-top:1px solid #ece4d6;padding:18px 26px;font-size:12px;color:#57534e\">" +
		"<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\"><tr>" +
		"<td style=\"vertical-align:top;padding-right:12px\">" +
		"<div style=\"font-weight:700;color:#18181b;margin-bottom:3px\">After-Sales, Shipping &amp; Tech Support</div>" +
		"<div><a href=\"mailto:service@kavten.com\" style=\"color:#1d4ed8;text-decoration:none;font-weight:700\">service@kavten.com</a></div>" +
		"</td>" +
		"<td style=\"vertical-align:top\">" +
		"<div style=\"font-weight:700;color:#18181b;margin-bottom:3px\">Pre-Sales, Orders &amp; Wholesale</div>" +
		"<div><a href=\"mailto:sales@kavten.com\" style=\"color:#b91c1c;text-decoration:none;font-weight:700\">sales@kavten.com</a></div>" +
		"</td>" +
		"</tr></table>" +
		fmt.Sprintf("<div style=\"margin-top:12px;padding-top:12px;border-top:1px solid #e7dfd1;font-size:11px;color:#78716c\">"+
			"<a href=\"%s/forum\" style=\"color:#18181b;text-decoration:none;font-weight:600\">Model Engine Forum</a> &nbsp;·&nbsp; "+
			"<a href=\"%s/track-order\" style=\"color:#18181b;text-decoration:none;font-weight:600\">Track Order</a> &nbsp;·&nbsp; "+
			"<a href=\"%s/contact\" style=\"color:#18181b;text-decoration:none;font-weight:600\">Contact Us</a> &nbsp;·&nbsp; WhatsApp: +86 193 0621 0855"+
			"</div>", escapeAttr(base), escapeAttr(base), escapeAttr(base)) +
		"</div>" +
		"</div></div>"
}

func renderEmailOrderProgressBar(stageIndex int) string {
	steps := []string{"Placed", "Confirmed", "QC & Pack", "Shipped", "Delivered"}
	cells := make([]string, 0, len(steps))
	for i, lbl := range steps {
		done := i <= stageIndex
		bg := "#e5e7eb"
		fg := "#9ca3af"
		txtColor := "#9ca3af"
		mark := fmt.Sprintf("%d", i+1)
		if done {
			bg = "#16a34a"
			fg = "#ffffff"
			txtColor = "#111827"
			mark = "✓"
		}
		if i == stageIndex {
			bg = "#c41e2f"
			fg = "#ffffff"
			txtColor = "#c41e2f"
		}
		cells = append(cells, fmt.Sprintf(
			"<td align=\"center\" style=\"width:20%%;vertical-align:top\">"+
				"<div style=\"width:26px;height:26px;line-height:26px;border-radius:999px;background:%s;color:%s;font-size:12px;font-weight:800;margin:0 auto\">%s</div>"+
				"<div style=\"font-size:11px;font-weight:700;color:%s;margin-top:5px\">%s</div>"+
				"</td>",
			bg, fg, mark, txtColor, lbl,
		))
	}
	return "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"margin:18px 0 20px 0;background:#faf8f5;border:1px solid #ece4d6;border-radius:12px;padding:12px 6px\"><tr>" + strings.Join(cells, "") + "</tr></table>"
}

func renderEmailOrderItemsTable(order models.Order) string {
	if len(order.Items) == 0 {
		return ""
	}
	currency := fallbackStr(order.Currency, "USD")
	rows := make([]string, 0, len(order.Items))
	for _, it := range order.Items {
		name := fmt.Sprintf("Product #%d", it.ProductID)
		sku := ""
		if it.Product != nil {
			if strings.TrimSpace(it.Product.Name) != "" {
				name = strings.TrimSpace(it.Product.Name)
			}
			sku = strings.TrimSpace(it.Product.SKU)
		}
		if strings.TrimSpace(it.VariantName) != "" {
			name += " (" + strings.TrimSpace(it.VariantName) + ")"
		}
		skuLine := ""
		if sku != "" {
			skuLine = fmt.Sprintf("<div style=\"font-size:11px;color:#78716c;font-family:ui-monospace,Menlo,Consolas,monospace;margin-top:2px\">SKU: %s</div>", escapeHTML(sku))
		}
		rows = append(rows,
			"<tr>"+
				fmt.Sprintf("<td style=\"padding:10px 12px;border-top:1px solid #f1ece4;font-size:13px;color:#18181b;font-weight:600\">%s%s</td>", escapeHTML(name), skuLine)+
				fmt.Sprintf("<td align=\"center\" style=\"padding:10px 8px;border-top:1px solid #f1ece4;font-size:13px;color:#57534e\">×%d</td>", it.Quantity)+
				fmt.Sprintf("<td align=\"right\" style=\"padding:10px 12px;border-top:1px solid #f1ece4;font-size:13px;font-weight:700;color:#18181b;white-space:nowrap\">$%.2f</td>", it.TotalPrice)+
				"</tr>",
		)
	}

	totalsHTML := fmt.Sprintf(
		"<tr><td colspan=\"2\" align=\"right\" style=\"padding:8px 12px;border-top:1px solid #e5ddd0;font-size:12px;color:#57534e\">Subtotal</td><td align=\"right\" style=\"padding:8px 12px;border-top:1px solid #e5ddd0;font-size:13px;color:#18181b\">$%.2f</td></tr>",
		order.SubtotalAmount,
	)
	if order.ShippingFee > 0 {
		totalsHTML += fmt.Sprintf(
			"<tr><td colspan=\"2\" align=\"right\" style=\"padding:4px 12px;font-size:12px;color:#57534e\">Shipping</td><td align=\"right\" style=\"padding:4px 12px;font-size:13px;color:#18181b\">$%.2f</td></tr>",
			order.ShippingFee,
		)
	} else {
		totalsHTML += "<tr><td colspan=\"2\" align=\"right\" style=\"padding:4px 12px;font-size:12px;color:#57534e\">Shipping</td><td align=\"right\" style=\"padding:4px 12px;font-size:13px;color:#15803d;font-weight:700\">FREE</td></tr>"
	}
	if order.DiscountAmount > 0 {
		totalsHTML += fmt.Sprintf(
			"<tr><td colspan=\"2\" align=\"right\" style=\"padding:4px 12px;font-size:12px;color:#15803d\">Discount</td><td align=\"right\" style=\"padding:4px 12px;font-size:13px;color:#15803d\">-$%.2f</td></tr>",
			order.DiscountAmount,
		)
	}
	totalsHTML += fmt.Sprintf(
		"<tr><td colspan=\"2\" align=\"right\" style=\"padding:10px 12px;border-top:1px solid #e5ddd0;font-size:14px;font-weight:800;color:#18181b\">Total (%s)</td><td align=\"right\" style=\"padding:10px 12px;border-top:1px solid #e5ddd0;font-size:16px;font-weight:900;color:#c41e2f\">$%.2f</td></tr>",
		escapeHTML(currency), order.TotalAmount,
	)

	return "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border:1px solid #e5ddd0;border-radius:12px;border-collapse:separate;border-spacing:0;overflow:hidden;margin:16px 0\">" +
		"<tr style=\"background:#faf7f2\">" +
		"<th align=\"left\" style=\"padding:9px 12px;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#78716c\">Item</th>" +
		"<th align=\"center\" style=\"padding:9px 8px;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#78716c\">Qty</th>" +
		"<th align=\"right\" style=\"padding:9px 12px;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#78716c\">Amount</th>" +
		"</tr>" +
		strings.Join(rows, "") +
		totalsHTML +
		"</table>"
}

// BuildOrderLifecycleEmail creates a polished customer status update email for any order stage.
func BuildOrderLifecycleEmail(siteURL string, order models.Order, stage string, customNote string, manuals []OrderManualAttachment) (subject, text, html string) {
	base := strings.TrimRight(strings.TrimSpace(siteURL), "/")
	if base == "" {
		base = "https://kavten.com"
	}
	orderNo := fallbackStr(order.OrderNumber, fmt.Sprintf("ORDER-%d", order.ID))
	name := fallbackStr(order.CustomerName, "Builder")
	trackURL := base + "/orders/track/" + orderNo
	carrier := strings.TrimSpace(order.ShippingCarrier)
	tracking := strings.TrimSpace(order.TrackingNumber)
	carrierTrackURL := buildCarrierTrackingURL(carrier, tracking)

	stage = strings.ToLower(strings.TrimSpace(stage))
	stageIdx := 1
	badge := "ORDER UPDATE"
	headline := fmt.Sprintf("Update on Order %s", orderNo)
	accent := "#c41e2f"
	leadCopy := ""

	switch stage {
	case "confirmed":
		stageIdx = 1
		badge = "ORDER CONFIRMED"
		headline = "Payment Received & Order Confirmed"
		accent = "#15803d"
		subject = fmt.Sprintf("Order Confirmed: %s — Kavten Model Engines", orderNo)
		leadCopy = fmt.Sprintf("Hi %s, thank you for ordering with Kavten! We have received your payment for order <strong>%s</strong> and queued your engine kit(s) for workshop quality check.", escapeHTML(name), escapeHTML(orderNo))
	case "processing":
		stageIdx = 2
		badge = "QC & PACKING"
		headline = "Your Engine Is on the QC Bench & Being Packed"
		accent = "#1d4ed8"
		subject = fmt.Sprintf("QC & Packing in Progress: Order %s — Kavten", orderNo)
		leadCopy = fmt.Sprintf("Hi %s, great news — our workshop technicians are inspecting accessories, verifying components, and foam-packing your order <strong>%s</strong> for safe international transit. We will send your tracking number as soon as the carrier picks it up.", escapeHTML(name), escapeHTML(orderNo))
	case "shipped":
		stageIdx = 3
		badge = "SHIPPED"
		headline = "Your Order Is on the Way!"
		accent = "#c41e2f"
		if tracking != "" {
			subject = fmt.Sprintf("Your Kavten Order %s Has Shipped (Tracking: %s)", orderNo, tracking)
		} else {
			subject = fmt.Sprintf("Your Kavten Order %s Has Shipped!", orderNo)
		}
		leadCopy = fmt.Sprintf("Hi %s, your order <strong>%s</strong> has left our workshop and is now in transit!", escapeHTML(name), escapeHTML(orderNo))
	case "delivered":
		stageIdx = 4
		badge = "DELIVERED"
		headline = "Your Kavten Parcel Has Been Delivered!"
		accent = "#15803d"
		subject = fmt.Sprintf("Delivered: Kavten Order %s — Setup Manuals & Support", orderNo)
		leadCopy = fmt.Sprintf("Hi %s, carrier records show your order <strong>%s</strong> has arrived! Before your first start-up, check the PDF manuals below or drop any tuning questions to <a href=\"mailto:service@kavten.com\" style=\"color:#1d4ed8;font-weight:700\">service@kavten.com</a>.", escapeHTML(name), escapeHTML(orderNo))
	case "cancelled":
		stageIdx = -1
		badge = "ORDER CANCELLED"
		headline = fmt.Sprintf("Order %s Has Been Cancelled", orderNo)
		accent = "#57534e"
		subject = fmt.Sprintf("Order Cancelled: %s — Kavten Model Engines", orderNo)
		leadCopy = fmt.Sprintf("Hi %s, your order <strong>%s</strong> has been cancelled as requested. If payment was captured, your refund will be returned to the original payment method. Questions? Email <a href=\"mailto:service@kavten.com\" style=\"color:#1d4ed8;font-weight:700\">service@kavten.com</a>.", escapeHTML(name), escapeHTML(orderNo))
	default:
		subject = fmt.Sprintf("Order Status Update: %s — Kavten Model Engines", orderNo)
		leadCopy = fmt.Sprintf("Hi %s, here is the latest status update for your Kavten order <strong>%s</strong>.", escapeHTML(name), escapeHTML(orderNo))
	}

	var body strings.Builder
	body.WriteString(fmt.Sprintf("<p style=\"margin:0 0 12px 0;font-size:14px;color:#27272a\">%s</p>", leadCopy))

	if strings.TrimSpace(customNote) != "" {
		body.WriteString("<div style=\"background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:12px 14px;margin:12px 0;font-size:13px;color:#92400e\">")
		body.WriteString("<strong>Note from our workshop team:</strong><br/>")
		body.WriteString(escapeHTML(strings.TrimSpace(customNote)))
		body.WriteString("</div>")
	}

	if stageIdx >= 0 {
		body.WriteString(renderEmailOrderProgressBar(stageIdx))
	}

	// Tracking card if carrier or tracking number exists
	if tracking != "" || carrier != "" {
		body.WriteString("<div style=\"background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:16px 18px;margin:16px 0\">")
		body.WriteString("<div style=\"font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#475569;margin-bottom:8px\">Shipment &amp; Tracking Details</div>")
		body.WriteString("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"font-size:13px\">")
		body.WriteString(fmt.Sprintf("<tr><td style=\"padding:3px 0;color:#64748b;width:130px\">Carrier</td><td style=\"padding:3px 0;font-weight:700;color:#0f172a\">%s</td></tr>", escapeHTML(fallbackStr(carrier, "International Express"))))
		if tracking != "" {
			body.WriteString(fmt.Sprintf("<tr><td style=\"padding:3px 0;color:#64748b\">Tracking #</td><td style=\"padding:3px 0;font-weight:800;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:14px;color:#b91c1c\">%s</td></tr>", escapeHTML(tracking)))
		}
		if order.ShippedAt != nil && !order.ShippedAt.IsZero() {
			body.WriteString(fmt.Sprintf("<tr><td style=\"padding:3px 0;color:#64748b\">Dispatched</td><td style=\"padding:3px 0;color:#0f172a\">%s UTC</td></tr>", order.ShippedAt.UTC().Format("2006-01-02 15:04")))
		}
		body.WriteString("</table>")
		if carrierTrackURL != "" {
			body.WriteString(fmt.Sprintf("<div style=\"margin-top:12px\"><a href=\"%s\" style=\"display:inline-block;background:#c41e2f;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;padding:10px 18px;border-radius:8px;margin-right:8px\">Track Live Parcel →</a><a href=\"%s\" style=\"display:inline-block;background:#18181b;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;padding:10px 18px;border-radius:8px\">View Order Status</a></div>", escapeAttr(carrierTrackURL), escapeAttr(trackURL)))
		}
		body.WriteString("</div>")
	} else {
		body.WriteString(fmt.Sprintf("<div style=\"margin:16px 0\"><a href=\"%s\" style=\"display:inline-block;background:#c41e2f;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:11px 22px;border-radius:8px\">Track My Order →</a></div>", escapeAttr(trackURL)))
	}

	// Shipping address summary
	if strings.TrimSpace(order.ShippingAddress) != "" {
		body.WriteString("<div style=\"background:#faf7f2;border:1px solid #ece4d6;border-radius:10px;padding:12px 16px;margin:14px 0;font-size:12px;color:#44403c\">")
		body.WriteString("<strong style=\"color:#18181b\">Shipping Destination:</strong> ")
		body.WriteString(escapeHTML(strings.TrimSpace(order.ShippingAddress)))
		if strings.TrimSpace(order.ShippingCountry) != "" {
			body.WriteString(" (" + escapeHTML(strings.TrimSpace(order.ShippingCountry)) + ")")
		}
		body.WriteString("</div>")
	}

	body.WriteString(renderEmailOrderItemsTable(order))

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
		return "https://www.dhl.com/en/express/tracking.html?AWB=" + t
	case strings.Contains(c, "fedex"):
		return "https://www.fedex.com/fedextrack/?trknbr=" + t
	case strings.Contains(c, "ups"):
		return "https://www.ups.com/track?tracknum=" + t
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
	if err := db.Preload("Items.Product").First(&order, orderID).Error; err != nil {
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
