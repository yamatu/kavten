package services

import (
	"strings"
	"testing"

	"kavten-backend/models"
)

func TestBuildCustomerOrderPaidEmail_WithAndWithoutManuals(t *testing.T) {
	order := models.Order{
		ID:            101,
		OrderNumber:   "KV-TEST-101",
		CustomerName:  "Alex Builder",
		CustomerEmail: "alex@example.com",
		Currency:      "USD",
		TotalAmount:   1299.00,
		Items: []models.OrderItem{
			{
				ProductID:  562,
				Quantity:   1,
				TotalPrice: 1299.00,
				Product:    &models.Product{SKU: "33ED3603264", Name: "TOYAN FS-V800WGPC 28cc V8 Gasoline Engine Kit"},
			},
		},
	}

	// 1. With matched manuals -> must include PDF section and direct download links
	manuals := []OrderManualAttachment{
		{
			ID:          1,
			Slug:        "toyan-fs-v800wgpc-operating-manual-en",
			Title:       "TOYAN FS-V800WGPC Operating Manual (v2.0)",
			ModelCode:   "FS-V800WGPC",
			DocType:     "manual",
			Language:    "EN",
			Pages:       64,
			DownloadURL: "https://kavten.com/api/v1/public/manuals/toyan-fs-v800wgpc-operating-manual-en/download",
			PreviewURL:  "https://kavten.com/api/v1/public/manuals/toyan-fs-v800wgpc-operating-manual-en/download?inline=1",
		},
	}
	subj, txt, html := BuildCustomerOrderPaidEmail("https://kavten.com", order, manuals)
	if !strings.Contains(subj, "KV-TEST-101") {
		t.Fatalf("expected order number in subject, got %q", subj)
	}
	if !strings.Contains(txt, "toyan-fs-v800wgpc-operating-manual-en/download") {
		t.Fatalf("expected manual download link in plain text")
	}
	if !strings.Contains(html, "Product Manuals") || !strings.Contains(html, "View PDF") {
		t.Fatalf("expected manual card in HTML")
	}

	// 2. Without matched manuals -> must completely omit manuals section
	_, txtEmpty, htmlEmpty := BuildCustomerOrderPaidEmail("https://kavten.com", order, nil)
	if strings.Contains(txtEmpty, "Manuals") || strings.Contains(txtEmpty, "/manuals") {
		t.Fatalf("expected NO manual text when order has no linked manuals, got: %s", txtEmpty)
	}
	if strings.Contains(htmlEmpty, "Product Manuals") || strings.Contains(htmlEmpty, "/manuals") {
		t.Fatalf("expected NO manual HTML block when order has no linked manuals")
	}

	// 3. Shipment email without manuals -> clean omission; with manuals -> included
	_, shipTxtEmpty, shipHTMLEmpty := BuildShipmentNotificationEmail("https://kavten.com", order)
	if strings.Contains(shipTxtEmpty, "Manuals") || strings.Contains(shipHTMLEmpty, "Product Manuals") {
		t.Fatalf("expected shipment email without manuals to omit manuals block")
	}
	_, shipTxtWith, shipHTMLWith := BuildShipmentNotificationEmail("https://kavten.com", order, manuals...)
	if !strings.Contains(shipTxtWith, "toyan-fs-v800wgpc-operating-manual-en/download") || !strings.Contains(shipHTMLWith, "Product Manuals") {
		t.Fatalf("expected shipment email with manuals to include manual block")
	}
}
