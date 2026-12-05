package services

import (
	"fmt"
	"sort"
	"strings"
	"time"

	"kavten-backend/models"

	"gorm.io/gorm"
)

// OrderManualAttachment represents a downloadable online PDF manual linked to
// one or more items in a customer's order.
type OrderManualAttachment struct {
	ID          uint
	Slug        string
	Title       string
	ModelCode   string
	DocType     string
	Language    string
	Pages       int
	DownloadURL string
	PreviewURL  string
}

// GetOrderManualsForEmail finds all active online manuals linked to products in
// the order. For English storefront emails, if a model_group+doc_type has an EN
// version, only the EN version is listed (keeping the email crisp and scannable);
// if only a non-EN version exists, it is still included.
// Returns nil/empty when none of the ordered products have linked online manuals.
func GetOrderManualsForEmail(db *gorm.DB, siteURL string, order models.Order) []OrderManualAttachment {
	if db == nil || len(order.Items) == 0 {
		return nil
	}
	if !db.Migrator().HasTable(&models.ProductManual{}) || !db.Migrator().HasTable(&models.ProductManualLink{}) {
		return nil
	}

	productIDs := make([]uint, 0, len(order.Items))
	seenPID := map[uint]bool{}
	for _, it := range order.Items {
		if it.ProductID > 0 && !seenPID[it.ProductID] {
			seenPID[it.ProductID] = true
			productIDs = append(productIDs, it.ProductID)
		}
	}
	if len(productIDs) == 0 {
		return nil
	}

	var rows []models.ProductManual
	err := db.Table("product_manuals pm").
		Select("DISTINCT pm.*").
		Joins("INNER JOIN product_manual_links pml ON pml.manual_id = pm.id").
		Where("pml.product_id IN ? AND pm.is_active = ?", productIDs, true).
		Order("pm.sort_order ASC, CASE WHEN pm.language = 'EN' THEN 0 ELSE 1 END ASC, pm.id ASC").
		Find(&rows).Error
	if err != nil || len(rows) == 0 {
		return nil
	}

	// Track which (model_group, doc_type) pairs have an EN edition available
	hasEN := map[string]bool{}
	for _, m := range rows {
		if strings.EqualFold(m.Language, "EN") {
			hasEN[m.ModelGroup+"|"+m.DocType] = true
		}
	}

	base := strings.TrimRight(strings.TrimSpace(siteURL), "/")
	if base == "" {
		base = "https://kavten.com"
	}

	out := make([]OrderManualAttachment, 0, len(rows))
	seenID := map[uint]bool{}
	for _, m := range rows {
		if seenID[m.ID] {
			continue
		}
		key := m.ModelGroup + "|" + m.DocType
		if !strings.EqualFold(m.Language, "EN") && hasEN[key] {
			continue
		}
		seenID[m.ID] = true
		out = append(out, OrderManualAttachment{
			ID:          m.ID,
			Slug:        m.Slug,
			Title:       m.Title,
			ModelCode:   m.ModelCode,
			DocType:     m.DocType,
			Language:    m.Language,
			Pages:       m.Pages,
			DownloadURL: base + "/api/v1/public/manuals/" + m.Slug + "/download",
			PreviewURL:  base + "/api/v1/public/manuals/" + m.Slug + "/download?inline=1",
		})
	}

	sort.SliceStable(out, func(i, j int) bool {
		// Manuals before wiring/base guides
		ri := manualDocTypeRank(out[i].DocType)
		rj := manualDocTypeRank(out[j].DocType)
		if ri != rj {
			return ri < rj
		}
		return out[i].ID < out[j].ID
	})
	return out
}

func manualDocTypeRank(t string) int {
	switch strings.ToLower(strings.TrimSpace(t)) {
	case "manual":
		return 0
	case "wiring":
		return 1
	case "base":
		return 2
	case "vehicle":
		return 3
	default:
		return 4
	}
}

func manualDocTypeLabel(t string) string {
	switch strings.ToLower(strings.TrimSpace(t)) {
	case "wiring":
		return "Wiring Diagram"
	case "base":
		return "Base Guide"
	case "vehicle":
		return "Chassis Manual"
	default:
		return "User Manual"
	}
}

// renderOrderManualsEmailBlock builds the plain-text and HTML manuals sections.
// Returns empty strings when manuals is empty so emails with no matched docs
// stay completely clean with zero mention of online documentation.
func renderOrderManualsEmailBlock(siteURL string, manuals []OrderManualAttachment) (textBlock string, htmlBlock string) {
	if len(manuals) == 0 {
		return "", ""
	}
	base := strings.TrimRight(strings.TrimSpace(siteURL), "/")
	if base == "" {
		base = "https://kavten.com"
	}
	manualsHub := base + "/manuals"

	// Plain text
	lines := make([]string, 0, len(manuals)+3)
	lines = append(lines, "\nProduct Manuals & Wiring Guides (PDF):")
	for _, m := range manuals {
		meta := manualDocTypeLabel(m.DocType)
		if m.Pages > 0 {
			meta = fmt.Sprintf("%s · %dp · %s", meta, m.Pages, m.Language)
		}
		lines = append(lines, fmt.Sprintf("- %s (%s)\n  Download PDF: %s", m.Title, meta, m.DownloadURL))
	}
	lines = append(lines, fmt.Sprintf("All manuals & wiring diagrams: %s\n", manualsHub))
	textBlock = strings.Join(lines, "\n")

	// HTML
	cards := make([]string, 0, len(manuals))
	for _, m := range manuals {
		badge := manualDocTypeLabel(m.DocType)
		metaParts := []string{badge}
		if m.Pages > 0 {
			metaParts = append(metaParts, fmt.Sprintf("%d pages", m.Pages))
		}
		if m.Language != "" {
			metaParts = append(metaParts, m.Language)
		}
		meta := strings.Join(metaParts, " · ")

		cards = append(cards,
			"<tr><td style=\"padding:10px 12px;border-top:1px solid #eadfce;\">"+
				"<div style=\"font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:700;color:#1f1b18;margin:0 0 3px 0\">"+escapeHTML(m.Title)+"</div>"+
				"<div style=\"font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#6b6156;margin:0 0 8px 0\">"+escapeHTML(meta)+"</div>"+
				"<a href=\""+escapeAttr(m.PreviewURL)+"\" style=\"display:inline-block;background:#c41e2f;color:#ffffff;text-decoration:none;font-weight:700;font-size:12px;padding:6px 12px;border-radius:8px;margin-right:8px\">View PDF</a>"+
				"<a href=\""+escapeAttr(m.DownloadURL)+"\" style=\"display:inline-block;background:#ffffff;color:#1f1b18;border:1px solid #d7cbb8;text-decoration:none;font-weight:700;font-size:12px;padding:6px 12px;border-radius:8px\">Download</a>"+
				"</td></tr>")
	}

	htmlBlock = "<div style=\"margin-top:18px;border:1px solid #e5d7c3;border-radius:12px;background:#fbf7f0;overflow:hidden\">" +
		"<div style=\"padding:12px 14px;background:#f5ecdd;border-bottom:1px solid #e5d7c3\">" +
		"<div style=\"font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:800;color:#1f1b18;margin:0\">Product Manuals &amp; Wiring Diagrams (PDF)</div>" +
		"<div style=\"font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#5c5349;margin-top:2px\">Download your model's official PDF manuals before your parcel arrives.</div>" +
		"</div>" +
		"<table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" style=\"width:100%;border-collapse:collapse;background:#ffffff\">" +
		strings.Join(cards, "") +
		"</table>" +
		"<div style=\"padding:10px 14px;background:#fbf7f0;border-top:1px solid #eadfce;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#5c5349\">" +
		"Need another language or wiring guide? Browse the full <a href=\"" + escapeAttr(manualsHub) + "\" style=\"color:#c41e2f;font-weight:700;text-decoration:none\">Kavten Manuals Library</a>." +
		"</div>" +
		"</div>"

	return textBlock, htmlBlock
}

// BuildCustomerOrderPaidEmail creates the customer-facing order confirmation email
// sent right after payment is confirmed, including PDF manuals only when matched.
func BuildCustomerOrderPaidEmail(siteURL string, order models.Order, manuals []OrderManualAttachment) (subject, text, html string) {
	orderNo := strings.TrimSpace(order.OrderNumber)
	if orderNo == "" {
		orderNo = fmt.Sprintf("ORDER-%d", order.ID)
	}
	currency := strings.TrimSpace(order.Currency)
	if currency == "" {
		currency = "USD"
	}
	formatMoney := func(v float64) string {
		return fmt.Sprintf("%.2f %s", v, currency)
	}

	base := strings.TrimRight(strings.TrimSpace(siteURL), "/")
	if base == "" {
		base = "https://kavten.com"
	}
	trackPage := base + "/orders/track/" + orderNo

	customerName := strings.TrimSpace(order.CustomerName)
	if customerName == "" {
		customerName = "Maker"
	}

	subject = fmt.Sprintf("Order confirmed: %s — Kavten Model Engines", orderNo)

	itemLines := make([]string, 0, len(order.Items))
	rows := make([]string, 0, len(order.Items))
	for _, it := range order.Items {
		sku := ""
		name := ""
		if it.Product != nil {
			sku = it.Product.SKU
			name = it.Product.Name
		}
		if strings.TrimSpace(it.VariantName) != "" {
			name = strings.TrimSpace(name + " (" + it.VariantName + ")")
		}
		if strings.TrimSpace(sku) == "" {
			sku = fmt.Sprintf("PID-%d", it.ProductID)
		}
		if strings.TrimSpace(name) == "" {
			name = "Model Engine Item"
		}
		itemLines = append(itemLines, fmt.Sprintf("- %s | %s x%d | %s", sku, name, it.Quantity, formatMoney(it.TotalPrice)))
		rows = append(rows,
			"<tr>"+
				"<td style=\"padding:8px 10px;border-top:1px solid #e5e7eb;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:12px;color:#1f1b18;\">"+escapeHTML(sku)+"</td>"+
				"<td style=\"padding:8px 10px;border-top:1px solid #e5e7eb;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#1f1b18;\">"+escapeHTML(name)+"</td>"+
				fmt.Sprintf("<td style=\"padding:8px 10px;border-top:1px solid #e5e7eb;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#1f1b18;text-align:right;\">%d</td>", it.Quantity)+
				"<td style=\"padding:8px 10px;border-top:1px solid #e5e7eb;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#1f1b18;text-align:right;\">"+escapeHTML(formatMoney(it.TotalPrice))+"</td>"+
				"</tr>")
	}

	manualsText, manualsHTML := renderOrderManualsEmailBlock(base, manuals)

	text = fmt.Sprintf(
		"Hi %s,\n\nThank you for your order with Kavten Model Engines! Your payment for order %s has been confirmed, and our workshop team is preparing your parcel.\n\nOrder Summary:\n%s\n\nTotal Paid: %s\n%s\nTrack your order anytime: %s\n\nQuestions about setup, fuel, or spare parts? Reply to this email or reach us at sales@kavten.com.\n\n--\nKavten Model Engines\nhttps://kavten.com\n",
		customerName,
		orderNo,
		strings.Join(itemLines, "\n"),
		formatMoney(order.TotalAmount),
		manualsText,
		trackPage,
	)

	itemsHTML := ""
	if len(rows) > 0 {
		itemsHTML = "<div style=\"margin-top:14px\">" +
			"<div style=\"font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:800;color:#1f1b18;margin:0 0 8px 0\">Order Items</div>" +
			"<table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" style=\"width:100%;border:1px solid #e5e7eb;border-radius:10px;border-collapse:separate;border-spacing:0;overflow:hidden\">" +
			"<tr>" +
			"<th align=\"left\" style=\"padding:8px 10px;background:#f9fafb;border-bottom:1px solid #e5e7eb;font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:0.04em\">SKU</th>" +
			"<th align=\"left\" style=\"padding:8px 10px;background:#f9fafb;border-bottom:1px solid #e5e7eb;font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:0.04em\">Item</th>" +
			"<th align=\"right\" style=\"padding:8px 10px;background:#f9fafb;border-bottom:1px solid #e5e7eb;font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:0.04em\">Qty</th>" +
			"<th align=\"right\" style=\"padding:8px 10px;background:#f9fafb;border-bottom:1px solid #e5e7eb;font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:0.04em\">Total</th>" +
			"</tr>" +
			strings.Join(rows, "") +
			"</table>" +
			"</div>"
	}

	html = "<div style=\"font-family:Arial,Helvetica,sans-serif;max-width:660px;margin:0 auto;line-height:1.6;color:#1f1b18\">" +
		"<div style=\"padding:20px 22px;background:#1f1b18;color:#ffffff;border-radius:14px 14px 0 0;\">" +
		"<div style=\"font-size:18px;font-weight:800;letter-spacing:-0.01em\">Kavten Model Engines</div>" +
		"<div style=\"font-size:13px;color:#f5d57a;margin-top:4px;font-weight:600\">Payment Confirmed · Order " + escapeHTML(orderNo) + "</div>" +
		"</div>" +
		"<div style=\"border:1px solid #e5dfd3;border-top:none;border-radius:0 0 14px 14px;padding:20px 22px;background:#ffffff\">" +
		fmt.Sprintf("<p style=\"margin:0 0 10px 0\">Hi %s,</p>", escapeHTML(customerName)) +
		fmt.Sprintf("<p style=\"margin:0 0 14px 0;color:#4b433b\">Thank you for your order! Your payment of <b>%s</b> has been confirmed, and our team is preparing your items for dispatch (typically 1–3 business days).</p>", escapeHTML(formatMoney(order.TotalAmount))) +
		itemsHTML +
		manualsHTML +
		fmt.Sprintf("<p style=\"margin:18px 0 0 0\"><a href=\"%s\" style=\"display:inline-block;background:#1f1b18;color:#ffffff;text-decoration:none;font-weight:800;font-size:13px;padding:10px 16px;border-radius:10px\">Track Your Order</a></p>", escapeAttr(trackPage)) +
		"<p style=\"margin:16px 0 0 0;font-size:12px;color:#6b6156\">Questions about setup, fuel mix, or spare parts? Reply to this email or write to <a href=\"mailto:sales@kavten.com\" style=\"color:#c41e2f;text-decoration:none\">sales@kavten.com</a>.</p>" +
		"</div>" +
		"</div>"

	return subject, text, html
}

// SendCustomerOrderPaidEmail sends the post-purchase confirmation email (with
// matched PDF manual links, if any) to the buyer exactly once per order.
func SendCustomerOrderPaidEmail(db *gorm.DB, siteURL string, orderID uint) error {
	if db == nil || orderID == 0 {
		return nil
	}
	s, err := GetOrCreateEmailSetting(db)
	if err != nil || !s.Enabled {
		return err
	}

	var order models.Order
	if err := db.Preload("Items.Product").First(&order, orderID).Error; err != nil {
		return err
	}
	to := strings.TrimSpace(order.CustomerEmail)
	if to == "" || order.CustomerPaidEmailSentAt != nil {
		return nil
	}

	// Atomically claim the send slot so concurrent PayPal capture + webhook cannot double-send.
	now := time.Now()
	res := db.Model(&models.Order{}).
		Where("id = ? AND customer_paid_email_sent_at IS NULL", order.ID).
		Update("customer_paid_email_sent_at", &now)
	if res.Error != nil || res.RowsAffected == 0 {
		return res.Error
	}

	manuals := GetOrderManualsForEmail(db, siteURL, order)
	subj, txt, html := BuildCustomerOrderPaidEmail(siteURL, order, manuals)
	headerID := fmt.Sprintf("customer-order-paid:%s:%d", orderNoForHeader(order), order.ID)
	if sendErr := SendEmail(db, EmailSendOptions{
		To:      to,
		Subject: subj,
		Text:    txt,
		HTML:    html,
		Headers: map[string]string{"X-Entity-Ref-ID": headerID},
	}); sendErr != nil {
		// Release the lock on send failure so a retry can succeed later
		_ = db.Model(&models.Order{}).Where("id = ?", order.ID).Update("customer_paid_email_sent_at", nil).Error
		return sendErr
	}
	return nil
}
