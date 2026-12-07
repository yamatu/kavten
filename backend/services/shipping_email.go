package services

import (
	"fmt"
	"strings"
	"time"

	"kavten-backend/models"
)

func carrierTrackingURL(carrier string, tracking string) string {
	c := strings.ToLower(strings.TrimSpace(carrier))
	t := strings.TrimSpace(tracking)
	if t == "" {
		return ""
	}
	switch {
	case strings.Contains(c, "dhl"):
		return fmt.Sprintf("https://www.dhl.com/global-en/home/tracking.html?tracking-id=%s", t)
	case strings.Contains(c, "fedex"):
		return fmt.Sprintf("https://www.fedex.com/fedextrack/?trknbr=%s", t)
	case strings.Contains(c, "ups"):
		return fmt.Sprintf("https://www.ups.com/track?tracknum=%s", t)
	case strings.Contains(c, "usps"):
		return fmt.Sprintf("https://tools.usps.com/go/TrackConfirmAction?tLabels=%s", t)
	default:
		return ""
	}
}

func BuildShipmentNotificationEmail(siteURL string, order models.Order, manuals ...OrderManualAttachment) (subject, text, html string) {
	orderNo := order.OrderNumber
	if orderNo == "" {
		orderNo = fmt.Sprintf("ORDER-%d", order.ID)
	}
	carrier := strings.TrimSpace(order.ShippingCarrier)
	tracking := strings.TrimSpace(order.TrackingNumber)
	trackPage := ""
	if strings.TrimSpace(siteURL) != "" {
		trackPage = strings.TrimRight(siteURL, "/") + "/orders/track/" + orderNo
	}
	carrierURL := carrierTrackingURL(carrier, tracking)

	shippedAt := ""
	if order.ShippedAt != nil {
		shippedAt = order.ShippedAt.UTC().Format(time.RFC3339)
	}

	subject = fmt.Sprintf("Your order %s has shipped", orderNo)

	// Build items list
	itemLines := make([]string, 0)
	if len(order.Items) > 0 {
		for _, it := range order.Items {
			sku := ""
			name := ""
			if it.Product != nil {
				sku = it.Product.SKU
				name = it.Product.Name
			}
			if strings.TrimSpace(sku) == "" {
				sku = fmt.Sprintf("PID-%d", it.ProductID)
			}
			if strings.TrimSpace(name) == "" {
				name = "Product"
			}
			itemLines = append(itemLines, fmt.Sprintf("- %s | %s x%d", sku, name, it.Quantity))
		}
	}

	itemsText := ""
	if len(itemLines) > 0 {
		itemsText = "\nItems:\n" + strings.Join(itemLines, "\n") + "\n"
	}

	manualsText, manualsHTML := renderOrderManualsEmailBlock(siteURL, manuals)

	text = fmt.Sprintf(
		"Kavten Model Engines\n\nGood news - your order %s has shipped.\n\nCarrier: %s\nTracking number: %s\n%s%s\nTrack your order: %s\n%s\n\nFor shipping or technical support, reply to this email or write to service@kavten.com.\nFor new orders or wholesale, contact sales@kavten.com.\n\n--\nKavten Model Engines\n",
		orderNo,
		fallbackStr(carrier, "(not specified)"),
		fallbackStr(tracking, "(not specified)"),
		itemsText,
		manualsText,
		fallbackStr(trackPage, ""),
		optionalLine("Carrier tracking", carrierURL),
	)

	itemsHTML := ""
	if len(order.Items) > 0 {
		rows := make([]string, 0, len(order.Items))
		for _, it := range order.Items {
			sku := ""
			name := ""
			if it.Product != nil {
				sku = it.Product.SKU
				name = it.Product.Name
			}
			if strings.TrimSpace(sku) == "" {
				sku = fmt.Sprintf("PID-%d", it.ProductID)
			}
			if strings.TrimSpace(name) == "" {
				name = "Product"
			}
			rows = append(rows,
				"<tr>"+
					"<td style=\"padding:8px 10px;border-top:1px solid #e5e7eb;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:12px;color:#111827;\">"+escapeHTML(sku)+"</td>"+
					"<td style=\"padding:8px 10px;border-top:1px solid #e5e7eb;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#111827;\">"+escapeHTML(name)+"</td>"+
					fmt.Sprintf("<td style=\"padding:8px 10px;border-top:1px solid #e5e7eb;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#111827;text-align:right;\">%d</td>", it.Quantity)+
					"</tr>")
		}

		itemsHTML = "<div style=\"margin-top:14px\">" +
			"<div style=\"font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:800;color:#111827;margin:0 0 8px 0\">Items in this shipment</div>" +
			"<table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" style=\"width:100%;border:1px solid #e5e7eb;border-radius:10px;border-collapse:separate;border-spacing:0;overflow:hidden\">" +
			"<tr>" +
			"<th align=\"left\" style=\"padding:8px 10px;background:#f9fafb;border-bottom:1px solid #e5e7eb;font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:0.04em\">SKU</th>" +
			"<th align=\"left\" style=\"padding:8px 10px;background:#f9fafb;border-bottom:1px solid #e5e7eb;font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:0.04em\">Item</th>" +
			"<th align=\"right\" style=\"padding:8px 10px;background:#f9fafb;border-bottom:1px solid #e5e7eb;font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:0.04em\">Qty</th>" +
			"</tr>" +
			strings.Join(rows, "") +
			"</table>" +
			"</div>"
	}

	shippedRow := ""
	if shippedAt != "" {
		shippedRow = fmt.Sprintf("<tr><td style=\"width:140px;color:#64748b;font-size:13px;padding:3px 0\">Shipped At</td><td style=\"font-size:13px;color:#0f172a;padding:3px 0\">%s</td></tr>", escapeHTML(shippedAt))
	}
	ctaRow := "<div style=\"margin:18px 0 4px 0\">"
	if carrierURL != "" {
		ctaRow += fmt.Sprintf("<a href=\"%s\" style=\"display:inline-block;background:#c41e2f;color:#fff;text-decoration:none;font-weight:800;font-size:13px;padding:11px 20px;border-radius:8px;margin-right:8px\">Track Live Parcel →</a>", escapeAttr(carrierURL))
	}
	if trackPage != "" {
		ctaRow += fmt.Sprintf("<a href=\"%s\" style=\"display:inline-block;background:#18181b;color:#fff;text-decoration:none;font-weight:800;font-size:13px;padding:11px 20px;border-radius:8px\">View Order Status</a>", escapeAttr(trackPage))
	}
	ctaRow += "</div>"

	bodyHTML := fmt.Sprintf("<p style=\"margin:0 0 12px 0;font-size:14px;color:#27272a\">Good news — your Kavten order <strong>%s</strong> has shipped and is on its way!</p>", escapeHTML(orderNo)) +
		renderEmailOrderProgressBar(3) +
		"<div style=\"background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:16px 18px;margin:14px 0\">" +
		"<table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" style=\"width:100%\">" +
		fmt.Sprintf("<tr><td style=\"width:140px;color:#64748b;font-size:13px;padding:3px 0\">Carrier</td><td style=\"font-size:14px;font-weight:800;color:#0f172a;padding:3px 0\">%s</td></tr>", escapeHTML(fallbackStr(carrier, "International Express"))) +
		fmt.Sprintf("<tr><td style=\"width:140px;color:#64748b;font-size:13px;padding:3px 0\">Tracking #</td><td style=\"font-size:15px;font-weight:800;color:#b91c1c;font-family:ui-monospace,Menlo,Consolas,monospace;padding:3px 0\">%s</td></tr>", escapeHTML(fallbackStr(tracking, "-"))) +
		shippedRow +
		"</table>" +
		ctaRow +
		"</div>" +
		itemsHTML +
		manualsHTML

	html = BuildKavtenEmailShell(siteURL, "ORDER SHIPPED", "Your Order "+orderNo+" Has Shipped!", "#c41e2f", bodyHTML)

	return subject, text, html
}

func fallbackStr(s, fb string) string {
	ss := strings.TrimSpace(s)
	if ss == "" {
		return fb
	}
	return ss
}

func optionalLine(label, url string) string {
	if strings.TrimSpace(url) == "" {
		return ""
	}
	return fmt.Sprintf("%s: %s\n", label, url)
}

func escapeHTML(s string) string {
	r := strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", "\"", "&quot;", "'", "&#39;")
	return r.Replace(s)
}

func escapeAttr(s string) string {
	return escapeHTML(strings.TrimSpace(s))
}
