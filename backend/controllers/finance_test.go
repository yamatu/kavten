package controllers

import (
	"math"
	"testing"
	"time"

	"kavten-backend/models"
)

func assertClose(t *testing.T, label string, got, want float64) {
	t.Helper()
	if math.Abs(got-want) > 0.015 {
		t.Fatalf("%s mismatch: got %.2f, want %.2f", label, got, want)
	}
}

func TestComputeFinanceSummaryMatchesStartupLedgerAndOrderPnL(t *testing.T) {
	setting := models.FinanceSetting{
		ID:                        1,
		USDToCNYRate:              6.6642,
		TargetGrossMargin:         0.28,
		DefaultPaymentFeeRate:     0.044,
		DefaultPaymentFeeFixedUSD: 0.30,
		MonthlyRentCNY:            1400,
		RentAgencyFeeCNY:          595,
		RentMonths:                6,
		AmortizationMonths:        12,
		Phase:                     "startup",
	}

	samples := []models.FinanceSampleItem{
		{Quantity: 14, TotalCostCNY: 22564, Payer: "self", Status: "in_stock"},
		{Quantity: 1, TotalCostCNY: 1500, Payer: "self", Status: "in_stock"},
		{Quantity: 4, TotalCostCNY: 3355, Payer: "self", Status: "in_stock"},
	}

	expenses := []models.FinanceExpense{
		{ExpenseDate: "2026-11-18", Phase: "startup", Category: "耗材与日用", AssetClass: "consumable", ItemName: "耗材合计", AmountCNY: 1247.99, Payer: "self"},
		{ExpenseDate: "2026-11-18", Phase: "startup", Category: "工具与测量", AssetClass: "durable", ItemName: "耐用品合计", AmountCNY: 8005.62, Payer: "self"},
		{ExpenseDate: "2026-11-18", Phase: "startup", Category: "房租与物业", AssetClass: "operating_expense", ItemName: "房租（6个月）", AmountCNY: 8400, Payer: "investor"},
		{ExpenseDate: "2026-11-18", Phase: "startup", Category: "房租与物业", AssetClass: "operating_expense", ItemName: "租房中介费", AmountCNY: 595, Payer: "investor"},
		{ExpenseDate: "2026-11-18", Phase: "startup", Category: "房租与物业", AssetClass: "operating_expense", ItemName: "水电费（妈妈付）", AmountCNY: 276, Payer: "investor"},
		{ExpenseDate: "2026-11-30", Phase: "startup", Category: "房租与物业", AssetClass: "operating_expense", ItemName: "水电费（本人充值）", AmountCNY: 390.87, Payer: "self"},
		{ExpenseDate: "2026-11-18", Phase: "startup", Category: "房租与物业", AssetClass: "deposit", ItemName: "房租押金（可退）", AmountCNY: 1400, Payer: "investor"},
	}

	flows := []models.FinanceFundFlow{
		{FlowDate: "2026-11-16", FlowType: "investor_inflow", AmountCNY: 5500},
		{FlowDate: "2026-11-17", FlowType: "investor_inflow", AmountCNY: 10000},
		{FlowDate: "2026-11-17", FlowType: "investor_inflow", AmountCNY: 5000},
		{FlowDate: "2026-11-20", FlowType: "investor_inflow", AmountCNY: 63318.36},
		{FlowDate: "2026-11-18", FlowType: "owner_capital", AmountCNY: 9675.22},
		{FlowDate: "2026-11-18", FlowType: "fee", AmountCNY: 5},
		{FlowDate: "2026-11-20", FlowType: "return_to_investor", AmountCNY: 36000},
		{FlowDate: "2026-11-21", FlowType: "return_to_investor", AmountCNY: 17000},
	}

	reimbursements := []models.FinanceReimbursement{
		{EntryDate: "2026-11-21", Title: "期初", AmountCNY: 47.68},
		{EntryDate: "2026-12-01", Title: "后续净垫付", AmountCNY: 6202.44},
	}

	// Simulate 1 real paid order ($1,000 USD, SKU cost ¥4,380, actual shipping ¥280, PayPal fee $44.30)
	skuCost := 4380.0
	orders := []models.Order{
		{
			ID:                    1,
			OrderNumber:           "KV-TEST-001",
			Status:                "shipped",
			PaymentStatus:         "paid",
			TotalAmount:           1000.00,
			ActualShippingCostCNY: 280.00,
			PaymentFeeUSD:         44.30,
			FxRateToCNY:           7.00,
			CreatedAt:             time.Date(2026, 12, 7, 10, 0, 0, 0, time.UTC),
			Items: []models.OrderItem{
				{ID: 1, ProductID: 10, Quantity: 1, UnitPrice: 1000.00, TotalPrice: 1000.00, Product: &models.Product{ID: 10, SKU: "FS-V800", Name: "TOYAN V8", CostPrice: &skuCost}},
			},
		},
	}

	sum := computeFinanceSummary(setting, expenses, samples, flows, reimbursements, orders, "", "", FinanceSKUCoverage{TotalActiveProducts: 1481, ProductsWithCost: 15})

	// 1. Verify exact startup sheet reconciliation to the fen!
	assertClose(t, "TotalInvestmentCNY", sum.StartupOverview.TotalInvestmentCNY, 47734.48)
	assertClose(t, "CostBasisCNY", sum.StartupOverview.CostBasisCNY, 46334.48)
	assertClose(t, "ConsumedCostCNY", sum.StartupOverview.ConsumedCostCNY, 10909.86)
	assertClose(t, "RecoverableAssetsCNY", sum.StartupOverview.RecoverableAssetsCNY, 36824.62)
	assertClose(t, "MonthlyHousingCostCNY", sum.StartupOverview.MonthlyHousingCostCNY, 1499.17)

	// 2. Verify cash & mother settlement reconciliation!
	assertClose(t, "AvailableFundsCNY", sum.CashSettlement.AvailableFundsCNY, 93488.58)
	assertClose(t, "OwnerPaidExpensesCNY", sum.CashSettlement.OwnerPaidExpensesCNY, 37063.48)
	assertClose(t, "InvestorDirectPayCNY", sum.CashSettlement.InvestorDirectPayCNY, 10671.00)
	assertClose(t, "InvestorTotalInvested", sum.CashSettlement.InvestorTotalInvested, 94489.36)
	assertClose(t, "InvestorShouldBearCNY", sum.CashSettlement.InvestorShouldBearCNY, 47739.48)
	assertClose(t, "ShouldReturnToInvestor", sum.CashSettlement.ShouldReturnToInvestor, 46749.88)
	assertClose(t, "SettlementDiffCNY", sum.CashSettlement.SettlementDiffCNY, -6250.12)
	assertClose(t, "OwnerCashOnHandCNY", sum.CashSettlement.OwnerCashOnHandCNY, 3425.10)
	assertClose(t, "PostSettlementCashCNY", sum.CashSettlement.PostSettlementCashCNY, 9675.22)
	assertClose(t, "ReimbursementBalanceCNY", sum.CashSettlement.ReimbursementBalanceCNY, 6250.12)

	// 3. Verify order P&L math: Revenue ¥7,000 - COGS ¥4,380 - Ship ¥280 - Fee ¥310.10 = Gross ¥2,029.90
	assertClose(t, "NetRevenueCNY", sum.ProfitAndLoss.NetRevenueCNY, 7000.00)
	assertClose(t, "COGS_CNY", sum.ProfitAndLoss.COGS_CNY, 4380.00)
	assertClose(t, "ShippingCostCNY", sum.ProfitAndLoss.ShippingCostCNY, 280.00)
	assertClose(t, "PaymentFeeCNY", sum.ProfitAndLoss.PaymentFeeCNY, 310.10)
	assertClose(t, "GrossProfitCNY", sum.ProfitAndLoss.GrossProfitCNY, 2029.90)
	// NetProfit = Gross 2029.90 - Consumed/OpExp 10909.86 = -8879.96
	assertClose(t, "NetProfitCNY", sum.ProfitAndLoss.NetProfitCNY, -8879.96)
}
