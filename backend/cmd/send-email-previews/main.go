package main

import (
	"fmt"
	"log"
	"os"
	"strings"
	"time"

	"kavten-backend/models"
	"kavten-backend/services"

	"gorm.io/driver/mysql"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func main() {
	dsn := fmt.Sprintf("%s:%s@tcp(%s:%s)/%s?charset=utf8mb4&parseTime=True&loc=Local",
		os.Getenv("DB_USER"), os.Getenv("DB_PASSWORD"), os.Getenv("DB_HOST"), os.Getenv("DB_PORT"), os.Getenv("DB_NAME"))
	db, err := gorm.Open(mysql.Open(dsn), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		log.Fatalf("database connect failed: %v", err)
	}

	to := "bobkelly1314@gmail.com"
	if len(os.Args) > 1 && strings.Contains(os.Args[1], "@") {
		to = strings.TrimSpace(os.Args[1])
	}
	siteURL := "https://kavten.com"

	// Pick 3 real Kavten products with images & linked PDF manuals:
	// #928 TOYAN V8 FS-V800G 28cc, #958 SEMTO ST-NF2 7cc Twin, #924 Gas Conversion Kit
	productIDs := []uint{928, 958, 924}
	var products []models.Product
	if err := db.Preload("Images").Where("id IN ?", productIDs).Find(&products).Error; err != nil {
		log.Fatalf("failed to load products: %v", err)
	}
	if len(products) < 3 {
		if err := db.Preload("Images").Where("is_active = ?", true).Order("price DESC").Limit(3).Find(&products).Error; err != nil || len(products) == 0 {
			log.Fatalf("failed to load fallback products: %v", err)
		}
	}

	prodByID := map[uint]models.Product{}
	for _, p := range products {
		prodByID[p.ID] = p
	}
	ordered := make([]models.Product, 0, len(products))
	for _, id := range productIDs {
		if p, ok := prodByID[id]; ok {
			ordered = append(ordered, p)
		}
	}
	if len(ordered) == 0 {
		ordered = products
	}

	var items []models.OrderItem
	var subtotal float64
	for idx, p := range ordered {
		pCopy := p
		qty := 1
		if idx == 2 {
			qty = 2
		}
		lineTotal := pCopy.Price * float64(qty)
		subtotal += lineTotal
		items = append(items, models.OrderItem{
			ProductID:  pCopy.ID,
			Product:    &pCopy,
			Quantity:   qty,
			UnitPrice:  pCopy.Price,
			TotalPrice: lineTotal,
		})
	}

	shippingFee := 42.50
	discount := 50.00
	total := subtotal - discount + shippingFee
	now := time.Now().UTC()

	sampleOrder := models.Order{
		ID:              99901,
		OrderNumber:     "ORD-PREVIEW-20261207",
		CustomerName:    "吴博",
		CustomerEmail:   to,
		CustomerPhone:   "+1 (555) 234-5678",
		ShippingAddress: "742 Evergreen Terrace, Suite 4B, Austin, TX 78701",
		ShippingCountry: "US",
		Status:          "shipped",
		PaymentStatus:   "paid",
		Currency:        "USD",
		SubtotalAmount:  subtotal,
		DiscountAmount:  discount,
		CouponCode:      "BUILDER50",
		ShippingFee:     shippingFee,
		TotalAmount:     total,
		ShippingCarrier: "DHL Express",
		TrackingNumber:  "JD0146000098765432",
		ShippedAt:       &now,
		Items:           items,
	}

	manuals := services.GetOrderManualsForEmail(db, siteURL, sampleOrder)
	log.Printf("Loaded %d products and %d matched PDF manuals for preview order %s (Total $%.2f)", len(ordered), len(manuals), sampleOrder.OrderNumber, sampleOrder.TotalAmount)

	// Send via verified sales@kavten.com SMTP account
	salesAcct := services.ResolveOutboundAccount(db, 0, "sales")
	if salesAcct == nil {
		log.Fatal("no configured outbound email account found")
	}
	log.Printf("Using verified outbound account: %s (%s:%d)", salesAcct.Email, salesAcct.SMTPHost, salesAcct.SMTPPort)

	type previewItem struct {
		Tag     string
		Subject string
		Text    string
		HTML    string
		ReplyTo string
	}

	var previews []previewItem

	// 1. Order Paid & Confirmed + PDF Manuals
	s1, t1, h1 := services.BuildCustomerOrderPaidEmail(siteURL, sampleOrder, manuals)
	previews = append(previews, previewItem{"[Kavten预览 1/10 · 支付成功+说明书]", s1, t1, h1, "service@kavten.com"})

	// 2. Order Confirmed (Scheduled)
	s2, t2, h2 := services.BuildOrderLifecycleEmail(siteURL, sampleOrder, "confirmed", "Your TOYAN V8, SEMTO twin, and gas conversion kits are reserved in our workshop and queued for bench QC.", nil)
	previews = append(previews, previewItem{"[Kavten预览 2/10 · 已确认排单]", s2, t2, h2, "sales@kavten.com"})

	// 3. Bench QC & Packing
	s3, t3, h3 := services.BuildOrderLifecycleEmail(siteURL, sampleOrder, "processing", "Bench QC passed: compression verified, CDI ignition tested, double-walled export foam packed.", nil)
	previews = append(previews, previewItem{"[Kavten预览 3/10 · 质检打包中]", s3, t3, h3, "service@kavten.com"})

	// 4. Order Shipped + Carrier & Tracking + PDF Manuals
	s4, t4, h4 := services.BuildShipmentNotificationEmail(siteURL, sampleOrder, manuals...)
	previews = append(previews, previewItem{"[Kavten预览 4/10 · 已发货+单号+说明书]", s4, t4, h4, "service@kavten.com"})

	// 5. Order Delivered + First-Run Checklist
	s5, t5, h5 := services.BuildOrderLifecycleEmail(siteURL, sampleOrder, "delivered", "", nil)
	previews = append(previews, previewItem{"[Kavten预览 5/10 · 已签收+首启指南]", s5, t5, h5, "service@kavten.com"})

	// 6. Order Cancelled & Refund Notice
	s6, t6, h6 := services.BuildOrderLifecycleEmail(siteURL, sampleOrder, "cancelled", "Cancelled as requested prior to dispatch. Full PayPal refund initiated.", nil)
	previews = append(previews, previewItem{"[Kavten预览 6/10 · 取消订单与退款]", s6, t6, h6, "service@kavten.com"})

	// 7. Verified Buyer Review Invite (3 products thumbnails!)
	s7, t7, h7 := services.BuildReviewInviteEmail(siteURL, sampleOrder, siteURL+"/review/preview-verified-token-demo")
	previews = append(previews, previewItem{"[Kavten预览 7/10 · 邀请买家测评]", s7, t7, h7, "service@kavten.com"})

	// 8. Back in Stock Alert (TOYAN V8 flagship!)
	s8, t8, h8 := services.BuildBackInStockEmail(siteURL, ordered[0], nil)
	previews = append(previews, previewItem{"[Kavten预览 8/10 · 补货到货提醒]", s8, t8, h8, "sales@kavten.com"})

	// 9. Welcome Email (Builders Club)
	s9, t9, h9 := services.BuildWelcomeEmail(siteURL, "吴博")
	previews = append(previews, previewItem{"[Kavten预览 9/10 · 新用户欢迎邮件]", s9, t9, h9, "service@kavten.com"})

	// 10. Verification Code Email
	s10, t10, h10 := services.BuildVerificationCodeEmail(siteURL, services.PurposeRegister, "849271", 10)
	previews = append(previews, previewItem{"[Kavten预览 10/10 · 6位邮箱验证码]", s10, t10, h10, "service@kavten.com"})

	sent := 0
	for i, item := range previews {
		fullSubj := fmt.Sprintf("%s %s", item.Tag, item.Subject)
		err := services.SendAccountEmail(salesAcct, services.AccountSendRequest{
			To:              []string{to},
			ReplyTo:         item.ReplyTo,
			Subject:         fullSubj,
			Text:            item.Text,
			HTML:            item.HTML,
			AppendSignature: false,
		})
		if err != nil {
			log.Printf("FAIL [%d/%d] %s: %v", i+1, len(previews), fullSubj, err)
		} else {
			sent++
			log.Printf("SENT [%d/%d] %s", i+1, len(previews), fullSubj)
		}
		time.Sleep(1100 * time.Millisecond)
	}
	fmt.Printf("SUMMARY: sent=%d/%d to=%s products=%d manuals=%d\n", sent, len(previews), to, len(ordered), len(manuals))
}
