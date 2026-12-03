package services

import (
	"testing"
	"time"

	"kavten-backend/models"
)

func TestPromotionDiscountedPrice(t *testing.T) {
	pct := &ActivePromotion{DiscountType: "percent", DiscountValue: 15}
	if got := pct.DiscountedPrice(699.99); got != 594.99 {
		t.Fatalf("15%% of 699.99 = %v, want 594.99", got)
	}
	fixed := &ActivePromotion{DiscountType: "fixed", DiscountValue: 50}
	if got := fixed.DiscountedPrice(329.99); got != 279.99 {
		t.Fatalf("329.99 - 50 = %v, want 279.99", got)
	}
	// A fixed discount larger than the price must never make the item free.
	if got := fixed.DiscountedPrice(40); got != 40 {
		t.Fatalf("over-discount should keep base price, got %v", got)
	}
	// Quote-only products (price 0) are never discounted.
	if got := pct.DiscountedPrice(0); got != 0 {
		t.Fatalf("zero price changed: %v", got)
	}
}

func TestPromotionMatchesCategoryTreeAndExclusions(t *testing.T) {
	children := map[uint][]uint{1: {11, 12}, 11: {111}}
	p := ExpandPromotion(models.Promotion{
		ID: 1, Scope: "categories", DiscountType: "percent", DiscountValue: 10,
		Targets: `{"category_ids":[1],"exclude_product_ids":[42]}`,
	}, children)
	if !p.Matches(7, 111, "") {
		t.Fatal("grandchild category should match")
	}
	if p.Matches(42, 11, "") {
		t.Fatal("excluded product should not match")
	}
	if p.Matches(7, 2, "") {
		t.Fatal("other category should not match")
	}

	b := ExpandPromotion(models.Promotion{Scope: "brands", Targets: `{"brands":[" TOYAN "]}`}, nil)
	if !b.Matches(1, 1, "toyan") {
		t.Fatal("brand match should be case-insensitive")
	}
}

func TestPromotionLiveWindow(t *testing.T) {
	now := time.Now()
	past, future := now.Add(-time.Hour), now.Add(time.Hour)
	if !(&ActivePromotion{StartsAt: &past, EndsAt: &future}).LiveAt(now) {
		t.Fatal("running promotion should be live")
	}
	if (&ActivePromotion{StartsAt: &future}).LiveAt(now) {
		t.Fatal("scheduled promotion should not be live")
	}
	if (&ActivePromotion{EndsAt: &past}).LiveAt(now) {
		t.Fatal("ended promotion should not be live")
	}
}
