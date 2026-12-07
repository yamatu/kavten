package controllers

import (
	"strings"
	"testing"

	"kavten-backend/models"
	"kavten-backend/services"
)

func TestIsPaidOrderExcludesRefundedAndCancelled(t *testing.T) {
	cases := []struct {
		name string
		ord  models.Order
		want bool
	}{
		{
			name: "confirmed paid order counts",
			ord:  models.Order{Status: "confirmed", PaymentStatus: "paid"},
			want: true,
		},
		{
			name: "partially refunded shipped order still counts net revenue",
			ord:  models.Order{Status: "shipped", PaymentStatus: "partially_refunded"},
			want: true,
		},
		{
			name: "cancelled order excluded",
			ord:  models.Order{Status: "cancelled", PaymentStatus: "paid"},
			want: false,
		},
		{
			name: "delivered then fully refunded order excluded",
			ord:  models.Order{Status: "delivered", PaymentStatus: "refunded"},
			want: false,
		},
		{
			name: "pending unpaid order excluded",
			ord:  models.Order{Status: "pending", PaymentStatus: "pending"},
			want: false,
		},
	}

	for _, tc := range cases {
		if got := isPaidOrder(tc.ord); got != tc.want {
			t.Errorf("%s: isPaidOrder(%+v) = %v, want %v", tc.name, tc.ord, got, tc.want)
		}
	}
}

func TestBuildOrderRefundedEmailFullAndPartial(t *testing.T) {
	order := models.Order{
		OrderNumber:    "ORD-20261207-TESTREFUND",
		CustomerName:   "Alice Builder",
		CustomerEmail:  "alice@example.com",
		Currency:       "USD",
		TotalAmount:    500.00,
		RefundedAmount: 500.00,
	}

	subj, txt, html := services.BuildOrderRefundedEmail("https://kavten.com", order, 500.00, "REFUND-LIVE-123", "Customer requested cancel", true)
	if !strings.Contains(subj, "500.00 USD") || !strings.Contains(subj, order.OrderNumber) {
		t.Fatalf("unexpected full refund subject: %q", subj)
	}
	if !strings.Contains(txt, "REFUND-LIVE-123") || !strings.Contains(html, "REFUND COMPLETED") || !strings.Contains(html, "REFUND-LIVE-123") {
		t.Fatalf("full refund email missing refund ID or badge")
	}

	order.RefundedAmount = 120.00
	subj2, txt2, html2 := services.BuildOrderRefundedEmail("https://kavten.com", order, 120.00, "REFUND-PART-456", "Partial shipping credit", false)
	if !strings.Contains(subj2, "120.00 USD") {
		t.Fatalf("unexpected partial refund subject: %q", subj2)
	}
	if !strings.Contains(txt2, "Partial Refund Processed") || !strings.Contains(html2, "PARTIAL REFUND") {
		t.Fatalf("partial refund email missing partial label")
	}
}
