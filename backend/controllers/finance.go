package controllers

import (
	"bytes"
	"encoding/csv"
	"fmt"
	"math"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"

	"kavten-backend/config"
	"kavten-backend/models"
	"kavten-backend/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type FinanceController struct{}

func round2(v float64) float64 {
	return math.Round(v*100) / 100
}

func safePeriodMonth(dateStr, periodMonth string) string {
	pm := strings.TrimSpace(periodMonth)
	if len(pm) >= 7 {
		return pm[:7]
	}
	ds := strings.TrimSpace(dateStr)
	if len(ds) >= 7 {
		return ds[:7]
	}
	return time.Now().Format("2006-01")
}

func getOrInitFinanceSetting(db *gorm.DB) models.FinanceSetting {
	var s models.FinanceSetting
	if err := db.First(&s, 1).Error; err != nil {
		s = models.FinanceSetting{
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
		_ = db.Create(&s).Error
	}
	if s.USDToCNYRate <= 0 {
		s.USDToCNYRate = 6.6642
	}
	if s.TargetGrossMargin <= 0 || s.TargetGrossMargin >= 1 {
		s.TargetGrossMargin = 0.28
	}
	if s.RentMonths <= 0 {
		s.RentMonths = 6
	}
	if s.AmortizationMonths <= 0 {
		s.AmortizationMonths = 12
	}
	if s.Phase == "" {
		s.Phase = "startup"
	}
	return s
}

type FinanceCategoryBreakdown struct {
	Category   string  `json:"category"`
	AssetClass string  `json:"asset_class"`
	Count      int     `json:"count"`
	AmountCNY  float64 `json:"amount_cny"`
	Ratio      float64 `json:"ratio"`
}

type FinanceStartupOverview struct {
	SampleInventoryCNY      float64                    `json:"sample_inventory_cny"`
	SampleCount             int                        `json:"sample_count"`
	OfficeMaterialsCNY      float64                    `json:"office_materials_cny"`
	OfficeMaterialsCount    int                        `json:"office_materials_count"`
	RentCNY                 float64                    `json:"rent_cny"`
	AgencyFeeCNY            float64                    `json:"agency_fee_cny"`
	UtilitiesCNY            float64                    `json:"utilities_cny"`
	DepositCNY              float64                    `json:"deposit_cny"`
	OtherOperatingCNY       float64                    `json:"other_operating_cny"`
	TotalInvestmentCNY      float64                    `json:"total_investment_cny"`
	CostBasisCNY            float64                    `json:"cost_basis_cny"`
	ConsumablesCNY          float64                    `json:"consumables_cny"`
	DurablesCNY             float64                    `json:"durables_cny"`
	ConsumedCostCNY         float64                    `json:"consumed_cost_cny"`
	RecoverableAssetsCNY    float64                    `json:"recoverable_assets_cny"`
	MonthlyHousingCostCNY   float64                    `json:"monthly_housing_cost_cny"`
	CategoryBreakdown       []FinanceCategoryBreakdown `json:"category_breakdown"`
}

type FinanceCashSettlement struct {
	InvestorInflowCNY       float64 `json:"investor_inflow_cny"`
	OwnerSeedCNY            float64 `json:"owner_seed_cny"`
	InflowSubtotalCNY       float64 `json:"inflow_subtotal_cny"`
	WithdrawalFeesCNY       float64 `json:"withdrawal_fees_cny"`
	AvailableFundsCNY       float64 `json:"available_funds_cny"`
	OwnerPaidExpensesCNY    float64 `json:"owner_paid_expenses_cny"`
	InvestorDirectPayCNY    float64 `json:"investor_direct_pay_cny"`
	CompanyPaidExpensesCNY  float64 `json:"company_paid_expenses_cny"`
	BalanceBeforeReturnCNY  float64 `json:"balance_before_return_cny"`
	InvestorTotalInvested   float64 `json:"investor_total_invested_cny"`
	InvestorShouldBearCNY   float64 `json:"investor_should_bear_cny"`
	ShouldReturnToInvestor  float64 `json:"should_return_to_investor_cny"`
	ReturnedToInvestorCNY   float64 `json:"returned_to_investor_cny"`
	ReimbursementPaidCNY    float64 `json:"reimbursement_paid_cny"`
	SettlementDiffCNY       float64 `json:"settlement_diff_cny"`
	ReimbursementBalanceCNY float64 `json:"reimbursement_balance_cny"`
	ReimbursementCount      int     `json:"reimbursement_count"`
	OwnerCashOnHandCNY      float64 `json:"owner_cash_on_hand_cny"`
	PostSettlementCashCNY   float64 `json:"post_settlement_cash_cny"`
}

type FinanceMonthlyPoint struct {
	Month         string  `json:"month"`
	Orders        int     `json:"orders"`
	RevenueCNY    float64 `json:"revenue_cny"`
	GrossProfit   float64 `json:"gross_profit_cny"`
	OperatingExp  float64 `json:"operating_expenses_cny"`
	NetProfitCNY  float64 `json:"net_profit_cny"`
}

type FinanceProfitAndLoss struct {
	FilterMonth           string                `json:"filter_month"`
	FilterPhase           string                `json:"filter_phase"`
	PaidOrderCount        int                   `json:"paid_order_count"`
	PendingOrderCount     int                   `json:"pending_order_count"`
	RevenueUSD            float64               `json:"revenue_usd"`
	RevenueCNY            float64               `json:"revenue_cny"`
	RefundedUSD           float64               `json:"refunded_usd"`
	RefundedCNY           float64               `json:"refunded_cny"`
	NetRevenueCNY         float64               `json:"net_revenue_cny"`
	SampleSalesRevenueCNY float64               `json:"sample_sales_revenue_cny"`
	COGS_CNY              float64               `json:"cogs_cny"`
	EstimatedCOGSItems    int                   `json:"estimated_cogs_items"`
	ShippingCostCNY       float64               `json:"shipping_cost_cny"`
	OrdersMissingShipping int                   `json:"orders_missing_shipping"`
	PaymentFeeCNY         float64               `json:"payment_fee_cny"`
	ExtraOrderCostCNY     float64               `json:"extra_order_cost_cny"`
	GrossProfitCNY        float64               `json:"gross_profit_cny"`
	GrossMarginPct        float64               `json:"gross_margin_pct"`
	OperatingExpensesCNY  float64               `json:"operating_expenses_cny"`
	NetProfitCNY          float64               `json:"net_profit_cny"`
	NetMarginPct          float64               `json:"net_margin_pct"`
	MonthlyTrend          []FinanceMonthlyPoint `json:"monthly_trend"`
}

type FinanceBreakeven struct {
	AssumedGrossMargin            float64 `json:"assumed_gross_margin"`
	SalesNeededFullRecoveryCNY    float64 `json:"sales_needed_full_recovery_cny"`
	SalesNeededFullRecoveryUSD    float64 `json:"sales_needed_full_recovery_usd"`
	MonthlySales12mCNY            float64 `json:"monthly_sales_12m_cny"`
	MonthlySales12mUSD            float64 `json:"monthly_sales_12m_usd"`
	MonthlySalesCoverHousingCNY   float64 `json:"monthly_sales_cover_housing_cny"`
	MonthlySalesCoverHousingUSD   float64 `json:"monthly_sales_cover_housing_usd"`
	RecoveredGrossProfitCNY       float64 `json:"recovered_gross_profit_cny"`
	RecoveryProgressPct           float64 `json:"recovery_progress_pct"`
	RemainingToRecoverCNY         float64 `json:"remaining_to_recover_cny"`
	RemainingSalesNeededCNY       float64 `json:"remaining_sales_needed_cny"`
}

type FinanceSKUCoverage struct {
	TotalActiveProducts int64 `json:"total_active_products"`
	ProductsWithCost    int64 `json:"products_with_cost"`
	SampleLinkedCount   int   `json:"sample_linked_count"`
}

type FinanceSummary struct {
	Settings        models.FinanceSetting  `json:"settings"`
	StartupOverview FinanceStartupOverview `json:"startup_overview"`
	CashSettlement  FinanceCashSettlement  `json:"cash_settlement"`
	ProfitAndLoss   FinanceProfitAndLoss   `json:"profit_and_loss"`
	Breakeven       FinanceBreakeven       `json:"breakeven"`
	SKUCoverage     FinanceSKUCoverage     `json:"sku_cost_coverage"`
	GeneratedAt     time.Time              `json:"generated_at"`
}

type FinanceOrderProfitItem struct {
	ID            uint    `json:"id"`
	ProductID     uint    `json:"product_id"`
	ProductName   string  `json:"product_name"`
	SKU           string  `json:"sku"`
	Quantity      int     `json:"quantity"`
	UnitPriceUSD  float64 `json:"unit_price_usd"`
	TotalPriceUSD float64 `json:"total_price_usd"`
	UnitCostCNY   float64 `json:"unit_cost_cny"`
	EffectiveCost float64 `json:"effective_cost_cny"`
	CostEstimated bool    `json:"cost_estimated"`
}

type FinanceOrderProfitRow struct {
	ID                    uint                     `json:"id"`
	OrderNumber           string                   `json:"order_number"`
	CustomerName          string                   `json:"customer_name"`
	CustomerEmail         string                   `json:"customer_email"`
	Status                string                   `json:"status"`
	PaymentStatus         string                   `json:"payment_status"`
	ShippingCountry       string                   `json:"shipping_country"`
	TrackingNumber        string                   `json:"tracking_number"`
	CreatedAt             time.Time                `json:"created_at"`
	FxRate                float64                  `json:"fx_rate"`
	TotalAmountUSD        float64                  `json:"total_amount_usd"`
	ShippingFeeUSD        float64                  `json:"shipping_fee_usd"`
	RefundedAmountUSD     float64                  `json:"refunded_amount_usd"`
	NetRevenueCNY         float64                  `json:"net_revenue_cny"`
	COGS_CNY              float64                  `json:"cogs_cny"`
	HasEstimatedCOGS      bool                     `json:"has_estimated_cogs"`
	ActualShippingCostCNY float64                  `json:"actual_shipping_cost_cny"`
	MissingShippingCost   bool                     `json:"missing_shipping_cost"`
	PaymentFeeUSD         float64                  `json:"payment_fee_usd"`
	PaymentFeeCNY         float64                  `json:"payment_fee_cny"`
	PaymentFeeEstimated   bool                     `json:"payment_fee_estimated"`
	ExtraCostCNY          float64                  `json:"extra_cost_cny"`
	GrossProfitCNY        float64                  `json:"gross_profit_cny"`
	GrossMarginPct        float64                  `json:"gross_margin_pct"`
	CostNotes             string                   `json:"cost_notes"`
	Items                 []FinanceOrderProfitItem `json:"items"`
}

func isPaidOrder(o models.Order) bool {
	ps := strings.ToLower(strings.TrimSpace(o.PaymentStatus))
	st := strings.ToLower(strings.TrimSpace(o.Status))
	if st == "cancelled" || ps == "refunded" {
		return false
	}
	return ps == "paid" || ps == "partially_refunded" || st == "paid" || st == "shipped" || st == "delivered" || st == "completed"
}

func computeOrderProfitRow(o models.Order, setting models.FinanceSetting) FinanceOrderProfitRow {
	fx := o.FxRateToCNY
	if fx <= 0 {
		fx = setting.USDToCNYRate
	}
	netUSD := o.TotalAmount - o.RefundedAmount
	if netUSD < 0 {
		netUSD = 0
	}
	netRevCNY := round2(netUSD * fx)

	var cogsCNY float64
	hasEstCOGS := false
	items := make([]FinanceOrderProfitItem, 0, len(o.Items))
	for _, it := range o.Items {
		sku := ""
		pname := fmt.Sprintf("Product #%d", it.ProductID)
		var prodCost float64
		if it.Product != nil {
			sku = it.Product.SKU
			pname = it.Product.Name
			if it.Product.CostPrice != nil && *it.Product.CostPrice > 0 {
				prodCost = *it.Product.CostPrice
			}
		}
		unitCost := it.UnitCostCNY
		if unitCost <= 0 {
			unitCost = prodCost
		}
		est := false
		lineCost := 0.0
		if unitCost > 0 {
			lineCost = unitCost * float64(it.Quantity)
		} else {
			est = true
			hasEstCOGS = true
			lineCost = it.TotalPrice * fx * (1.0 - setting.TargetGrossMargin)
		}
		cogsCNY += lineCost
		items = append(items, FinanceOrderProfitItem{
			ID:            it.ID,
			ProductID:     it.ProductID,
			ProductName:   pname,
			SKU:           sku,
			Quantity:      it.Quantity,
			UnitPriceUSD:  round2(it.UnitPrice),
			TotalPriceUSD: round2(it.TotalPrice),
			UnitCostCNY:   round2(unitCost),
			EffectiveCost: round2(lineCost),
			CostEstimated: est,
		})
	}
	cogsCNY = round2(cogsCNY)

	feeUSD := o.PaymentFeeUSD
	feeEst := false
	if feeUSD <= 0 && o.TotalAmount > 0 && isPaidOrder(o) {
		feeEst = true
		feeUSD = o.TotalAmount*setting.DefaultPaymentFeeRate + setting.DefaultPaymentFeeFixedUSD
	}
	feeCNY := round2(feeUSD * fx)

	missingShip := isPaidOrder(o) && o.ActualShippingCostCNY <= 0
	grossCNY := round2(netRevCNY - cogsCNY - o.ActualShippingCostCNY - feeCNY - o.ExtraCostCNY)
	marginPct := 0.0
	if netRevCNY > 0 {
		marginPct = round2((grossCNY / netRevCNY) * 100)
	}

	return FinanceOrderProfitRow{
		ID:                    o.ID,
		OrderNumber:           o.OrderNumber,
		CustomerName:          o.CustomerName,
		CustomerEmail:         o.CustomerEmail,
		Status:                o.Status,
		PaymentStatus:         o.PaymentStatus,
		ShippingCountry:       o.ShippingCountry,
		TrackingNumber:        o.TrackingNumber,
		CreatedAt:             o.CreatedAt,
		FxRate:                fx,
		TotalAmountUSD:        round2(o.TotalAmount),
		ShippingFeeUSD:        round2(o.ShippingFee),
		RefundedAmountUSD:     round2(o.RefundedAmount),
		NetRevenueCNY:         netRevCNY,
		COGS_CNY:              cogsCNY,
		HasEstimatedCOGS:      hasEstCOGS,
		ActualShippingCostCNY: round2(o.ActualShippingCostCNY),
		MissingShippingCost:   missingShip,
		PaymentFeeUSD:         round2(feeUSD),
		PaymentFeeCNY:         feeCNY,
		PaymentFeeEstimated:   feeEst,
		ExtraCostCNY:          round2(o.ExtraCostCNY),
		GrossProfitCNY:        grossCNY,
		GrossMarginPct:        marginPct,
		CostNotes:             o.CostNotes,
		Items:                 items,
	}
}

func computeFinanceSummary(
	setting models.FinanceSetting,
	expenses []models.FinanceExpense,
	samples []models.FinanceSampleItem,
	flows []models.FinanceFundFlow,
	reimbursements []models.FinanceReimbursement,
	orders []models.Order,
	filterMonth string,
	filterPhase string,
	skuCoverage FinanceSKUCoverage,
) FinanceSummary {
	var ov FinanceStartupOverview
	var cs FinanceCashSettlement

	catMap := make(map[string]*FinanceCategoryBreakdown)
	monthlyMap := make(map[string]*FinanceMonthlyPoint)
	ensureMonth := func(m string) *FinanceMonthlyPoint {
		if m == "" {
			return nil
		}
		if p, ok := monthlyMap[m]; ok {
			return p
		}
		p := &FinanceMonthlyPoint{Month: m}
		monthlyMap[m] = p
		return p
	}

	// 1. Sample inventory rollups
	var unsoldSampleCNY, sampleSoldRevCNY, sampleSoldCostCNY float64
	sampleLinked := 0
	for _, sm := range samples {
		cost := sm.TotalCostCNY
		if cost == 0 {
			cost = float64(sm.Quantity)*sm.UnitCostCNY + sm.ShippingCostCNY
		}
		ov.SampleInventoryCNY += cost
		ov.SampleCount += sm.Quantity
		if sm.ProductID != nil && *sm.ProductID > 0 {
			sampleLinked++
		}
		if sm.Status == "sold" {
			sampleSoldRevCNY += sm.SoldRevenueCNY
			sampleSoldCostCNY += cost
		} else if sm.Status != "retired" {
			unsoldSampleCNY += cost
		}
		switch sm.Payer {
		case "investor":
			cs.InvestorDirectPayCNY += cost
		case "company":
			cs.CompanyPaidExpensesCNY += cost
		default:
			cs.OwnerPaidExpensesCNY += cost
		}
	}
	skuCoverage.SampleLinkedCount = sampleLinked

	// 2. Expenses rollups (startup overview + P&L operating expenses)
	var pnlOpExpCNY float64
	for _, ex := range expenses {
		amt := ex.AmountCNY
		switch ex.Payer {
		case "investor":
			cs.InvestorDirectPayCNY += amt
		case "company":
			cs.CompanyPaidExpensesCNY += amt
		default:
			cs.OwnerPaidExpensesCNY += amt
		}

		// Startup & full-scope breakdown
		cat := strings.TrimSpace(ex.Category)
		if cat == "" {
			cat = "其他支出"
		}
		if ex.AssetClass == "deposit" {
			ov.DepositCNY += amt
		} else if cat == "房租与物业" && strings.Contains(ex.ItemName, "中介") {
			ov.AgencyFeeCNY += amt
		} else if cat == "房租与物业" && strings.Contains(ex.ItemName, "房租") {
			ov.RentCNY += amt
		} else if cat == "房租与物业" && strings.Contains(ex.ItemName, "水电") {
			ov.UtilitiesCNY += amt
		} else if ex.Phase == "startup" {
			ov.OfficeMaterialsCNY += amt
			ov.OfficeMaterialsCount++
			if ex.AssetClass == "consumable" {
				ov.ConsumablesCNY += amt
			} else {
				ov.DurablesCNY += amt
			}
			cb, ok := catMap[cat]
			if !ok {
				cb = &FinanceCategoryBreakdown{Category: cat, AssetClass: ex.AssetClass}
				catMap[cat] = cb
			}
			cb.Count++
			cb.AmountCNY += amt
		} else {
			ov.OtherOperatingCNY += amt
			if ex.AssetClass == "durable" {
				ov.DurablesCNY += amt
			} else if ex.AssetClass == "consumable" {
				ov.ConsumablesCNY += amt
			}
		}

		// Monthly operating expense (non-deposit, non-durable OR operating_expense/consumable)
		isOperatingCost := ex.AssetClass == "consumable" || ex.AssetClass == "operating_expense"
		if isOperatingCost {
			pm := safePeriodMonth(ex.ExpenseDate, ex.PeriodMonth)
			if mp := ensureMonth(pm); mp != nil {
				mp.OperatingExp += amt
			}
			matchMonth := filterMonth == "" || pm == filterMonth
			matchPhase := filterPhase == "" || filterPhase == "all" || ex.Phase == filterPhase
			if matchMonth && matchPhase {
				pnlOpExpCNY += amt
			}
		}
	}

	ov.SampleInventoryCNY = round2(ov.SampleInventoryCNY)
	ov.OfficeMaterialsCNY = round2(ov.OfficeMaterialsCNY)
	ov.RentCNY = round2(ov.RentCNY)
	ov.AgencyFeeCNY = round2(ov.AgencyFeeCNY)
	ov.UtilitiesCNY = round2(ov.UtilitiesCNY)
	ov.DepositCNY = round2(ov.DepositCNY)
	ov.OtherOperatingCNY = round2(ov.OtherOperatingCNY)
	ov.ConsumablesCNY = round2(ov.ConsumablesCNY)
	ov.DurablesCNY = round2(ov.DurablesCNY)

	ov.TotalInvestmentCNY = round2(ov.SampleInventoryCNY + ov.OfficeMaterialsCNY + ov.RentCNY + ov.AgencyFeeCNY + ov.UtilitiesCNY + ov.DepositCNY + ov.OtherOperatingCNY)
	ov.CostBasisCNY = round2(ov.TotalInvestmentCNY - ov.DepositCNY)
	ov.ConsumedCostCNY = round2(ov.RentCNY + ov.AgencyFeeCNY + ov.UtilitiesCNY + ov.ConsumablesCNY + ov.OtherOperatingCNY)
	ov.RecoverableAssetsCNY = round2(unsoldSampleCNY + ov.DurablesCNY + ov.DepositCNY)
	if setting.RentMonths > 0 {
		ov.MonthlyHousingCostCNY = round2(setting.MonthlyRentCNY + setting.RentAgencyFeeCNY/float64(setting.RentMonths))
	}

	cats := make([]FinanceCategoryBreakdown, 0, len(catMap))
	for _, cb := range catMap {
		cb.AmountCNY = round2(cb.AmountCNY)
		if ov.OfficeMaterialsCNY > 0 {
			cb.Ratio = round2((cb.AmountCNY / ov.OfficeMaterialsCNY) * 100)
		}
		cats = append(cats, *cb)
	}
	sort.Slice(cats, func(i, j int) bool { return cats[i].AmountCNY > cats[j].AmountCNY })
	ov.CategoryBreakdown = cats

	// 3. Fund flows & investor settlement
	for _, fl := range flows {
		switch fl.FlowType {
		case "investor_inflow":
			cs.InvestorInflowCNY += fl.AmountCNY
		case "owner_capital":
			cs.OwnerSeedCNY += fl.AmountCNY
		case "fee":
			cs.WithdrawalFeesCNY += math.Abs(fl.AmountCNY)
		case "return_to_investor":
			cs.ReturnedToInvestorCNY += math.Abs(fl.AmountCNY)
		case "reimbursement_received":
			cs.ReimbursementPaidCNY += math.Abs(fl.AmountCNY)
		}
	}
	for _, rb := range reimbursements {
		cs.ReimbursementBalanceCNY += rb.AmountCNY
		cs.ReimbursementCount++
	}
	cs.InvestorInflowCNY = round2(cs.InvestorInflowCNY)
	cs.OwnerSeedCNY = round2(cs.OwnerSeedCNY)
	cs.InflowSubtotalCNY = round2(cs.InvestorInflowCNY + cs.OwnerSeedCNY)
	cs.WithdrawalFeesCNY = round2(cs.WithdrawalFeesCNY)
	cs.AvailableFundsCNY = round2(cs.InflowSubtotalCNY - cs.WithdrawalFeesCNY)
	cs.OwnerPaidExpensesCNY = round2(cs.OwnerPaidExpensesCNY)
	cs.InvestorDirectPayCNY = round2(cs.InvestorDirectPayCNY)
	cs.CompanyPaidExpensesCNY = round2(cs.CompanyPaidExpensesCNY)
	cs.BalanceBeforeReturnCNY = round2(cs.AvailableFundsCNY - cs.OwnerPaidExpensesCNY)
	cs.InvestorTotalInvested = round2(cs.InvestorInflowCNY + cs.InvestorDirectPayCNY)
	cs.InvestorShouldBearCNY = round2(ov.TotalInvestmentCNY + cs.WithdrawalFeesCNY)
	cs.ShouldReturnToInvestor = round2(cs.InvestorTotalInvested - cs.InvestorShouldBearCNY)
	cs.ReturnedToInvestorCNY = round2(cs.ReturnedToInvestorCNY)
	cs.ReimbursementPaidCNY = round2(cs.ReimbursementPaidCNY)
	cs.SettlementDiffCNY = round2(cs.ShouldReturnToInvestor - cs.ReturnedToInvestorCNY - cs.ReimbursementPaidCNY)
	cs.ReimbursementBalanceCNY = round2(cs.ReimbursementBalanceCNY)
	cs.OwnerCashOnHandCNY = round2(cs.BalanceBeforeReturnCNY - cs.ReturnedToInvestorCNY + cs.ReimbursementPaidCNY)
	cs.PostSettlementCashCNY = round2(cs.OwnerCashOnHandCNY - cs.SettlementDiffCNY)

	// 4. Orders P&L
	pnl := FinanceProfitAndLoss{
		FilterMonth:           filterMonth,
		FilterPhase:           filterPhase,
		SampleSalesRevenueCNY: round2(sampleSoldRevCNY),
		OperatingExpensesCNY:  round2(pnlOpExpCNY),
	}
	var cumulativeGrossProfitCNY float64
	if sampleSoldRevCNY > 0 {
		cumulativeGrossProfitCNY += sampleSoldRevCNY - sampleSoldCostCNY
	}
	for _, o := range orders {
		st := strings.ToLower(strings.TrimSpace(o.Status))
		if st == "cancelled" {
			continue
		}
		if !isPaidOrder(o) {
			if st == "pending" {
				pnl.PendingOrderCount++
			}
			continue
		}
		row := computeOrderProfitRow(o, setting)
		cumulativeGrossProfitCNY += row.GrossProfitCNY

		om := o.CreatedAt.Format("2006-01")
		if mp := ensureMonth(om); mp != nil {
			mp.Orders++
			mp.RevenueCNY += row.NetRevenueCNY
			mp.GrossProfit += row.GrossProfitCNY
		}

		if filterMonth != "" && om != filterMonth {
			continue
		}
		if filterPhase == "operating" && setting.StartupLockedAt != nil && o.CreatedAt.Before(*setting.StartupLockedAt) {
			continue
		}
		if filterPhase == "startup" && setting.StartupLockedAt != nil && !o.CreatedAt.Before(*setting.StartupLockedAt) {
			continue
		}

		pnl.PaidOrderCount++
		pnl.RevenueUSD += row.TotalAmountUSD
		pnl.RevenueCNY += round2(row.TotalAmountUSD * row.FxRate)
		pnl.RefundedUSD += row.RefundedAmountUSD
		pnl.RefundedCNY += round2(row.RefundedAmountUSD * row.FxRate)
		pnl.NetRevenueCNY += row.NetRevenueCNY
		pnl.COGS_CNY += row.COGS_CNY
		if row.HasEstimatedCOGS {
			for _, it := range row.Items {
				if it.CostEstimated {
					pnl.EstimatedCOGSItems++
				}
			}
		}
		pnl.ShippingCostCNY += row.ActualShippingCostCNY
		if row.MissingShippingCost {
			pnl.OrdersMissingShipping++
		}
		pnl.PaymentFeeCNY += row.PaymentFeeCNY
		pnl.ExtraOrderCostCNY += row.ExtraCostCNY
		pnl.GrossProfitCNY += row.GrossProfitCNY
	}

	if filterMonth == "" && sampleSoldRevCNY > 0 {
		pnl.NetRevenueCNY += sampleSoldRevCNY
		pnl.COGS_CNY += sampleSoldCostCNY
		pnl.GrossProfitCNY += sampleSoldRevCNY - sampleSoldCostCNY
	}

	pnl.RevenueUSD = round2(pnl.RevenueUSD)
	pnl.RevenueCNY = round2(pnl.RevenueCNY)
	pnl.RefundedUSD = round2(pnl.RefundedUSD)
	pnl.RefundedCNY = round2(pnl.RefundedCNY)
	pnl.NetRevenueCNY = round2(pnl.NetRevenueCNY)
	pnl.COGS_CNY = round2(pnl.COGS_CNY)
	pnl.ShippingCostCNY = round2(pnl.ShippingCostCNY)
	pnl.PaymentFeeCNY = round2(pnl.PaymentFeeCNY)
	pnl.ExtraOrderCostCNY = round2(pnl.ExtraOrderCostCNY)
	pnl.GrossProfitCNY = round2(pnl.GrossProfitCNY)
	pnl.NetProfitCNY = round2(pnl.GrossProfitCNY - pnl.OperatingExpensesCNY)
	if pnl.NetRevenueCNY > 0 {
		pnl.GrossMarginPct = round2((pnl.GrossProfitCNY / pnl.NetRevenueCNY) * 100)
		pnl.NetMarginPct = round2((pnl.NetProfitCNY / pnl.NetRevenueCNY) * 100)
	}

	months := make([]FinanceMonthlyPoint, 0, len(monthlyMap))
	for _, mp := range monthlyMap {
		mp.RevenueCNY = round2(mp.RevenueCNY)
		mp.GrossProfit = round2(mp.GrossProfit)
		mp.OperatingExp = round2(mp.OperatingExp)
		mp.NetProfitCNY = round2(mp.GrossProfit - mp.OperatingExp)
		months = append(months, *mp)
	}
	sort.Slice(months, func(i, j int) bool { return months[i].Month < months[j].Month })
	if len(months) > 12 {
		months = months[len(months)-12:]
	}
	pnl.MonthlyTrend = months

	// 5. Breakeven tracker
	be := FinanceBreakeven{
		AssumedGrossMargin:      setting.TargetGrossMargin,
		RecoveredGrossProfitCNY: round2(cumulativeGrossProfitCNY),
	}
	if setting.TargetGrossMargin > 0 {
		be.SalesNeededFullRecoveryCNY = round2(ov.TotalInvestmentCNY / setting.TargetGrossMargin)
		be.SalesNeededFullRecoveryUSD = round2(be.SalesNeededFullRecoveryCNY / setting.USDToCNYRate)
		if setting.AmortizationMonths > 0 {
			be.MonthlySales12mCNY = round2(be.SalesNeededFullRecoveryCNY / float64(setting.AmortizationMonths))
			be.MonthlySales12mUSD = round2(be.MonthlySales12mCNY / setting.USDToCNYRate)
		}
		be.MonthlySalesCoverHousingCNY = round2(ov.MonthlyHousingCostCNY / setting.TargetGrossMargin)
		be.MonthlySalesCoverHousingUSD = round2(be.MonthlySalesCoverHousingCNY / setting.USDToCNYRate)
		rem := ov.TotalInvestmentCNY - cumulativeGrossProfitCNY
		if rem < 0 {
			rem = 0
		}
		be.RemainingToRecoverCNY = round2(rem)
		be.RemainingSalesNeededCNY = round2(rem / setting.TargetGrossMargin)
		if ov.TotalInvestmentCNY > 0 {
			pct := (cumulativeGrossProfitCNY / ov.TotalInvestmentCNY) * 100
			if pct < 0 {
				pct = 0
			}
			if pct > 100 {
				pct = 100
			}
			be.RecoveryProgressPct = round2(pct)
		}
	}

	return FinanceSummary{
		Settings:        setting,
		StartupOverview: ov,
		CashSettlement:  cs,
		ProfitAndLoss:   pnl,
		Breakeven:       be,
		SKUCoverage:     skuCoverage,
		GeneratedAt:     time.Now(),
	}
}

func loadAllFinanceData(db *gorm.DB, filterMonth, filterPhase string) (FinanceSummary, error) {
	setting := getOrInitFinanceSetting(db)
	var expenses []models.FinanceExpense
	var samples []models.FinanceSampleItem
	var flows []models.FinanceFundFlow
	var reimbursements []models.FinanceReimbursement
	var orders []models.Order

	if err := db.Order("expense_date ASC, id ASC").Find(&expenses).Error; err != nil {
		return FinanceSummary{}, err
	}
	if err := db.Order("purchase_date ASC, id ASC").Find(&samples).Error; err != nil {
		return FinanceSummary{}, err
	}
	if err := db.Order("flow_date ASC, id ASC").Find(&flows).Error; err != nil {
		return FinanceSummary{}, err
	}
	if err := db.Order("entry_date ASC, id ASC").Find(&reimbursements).Error; err != nil {
		return FinanceSummary{}, err
	}
	if err := db.Preload("Items.Product").Order("created_at DESC").Find(&orders).Error; err != nil {
		return FinanceSummary{}, err
	}

	var cov FinanceSKUCoverage
	db.Model(&models.Product{}).Where("is_active = ?", true).Count(&cov.TotalActiveProducts)
	db.Model(&models.Product{}).Where("is_active = ? AND cost_price IS NOT NULL AND cost_price > 0", true).Count(&cov.ProductsWithCost)

	return computeFinanceSummary(setting, expenses, samples, flows, reimbursements, orders, filterMonth, filterPhase, cov), nil
}

// GET /api/v1/admin/finance/summary
func (fc *FinanceController) GetSummary(c *gin.Context) {
	db := config.GetDB()
	month := strings.TrimSpace(c.Query("month"))
	phase := strings.TrimSpace(c.Query("phase"))
	summary, err := loadAllFinanceData(db, month, phase)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to compute finance summary", Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: summary})
}

// GET /api/v1/admin/finance/settings
func (fc *FinanceController) GetSettings(c *gin.Context) {
	s := getOrInitFinanceSetting(config.GetDB())
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: s})
}

// PUT /api/v1/admin/finance/settings
func (fc *FinanceController) UpdateSettings(c *gin.Context) {
	db := config.GetDB()
	s := getOrInitFinanceSetting(db)
	var req struct {
		USDToCNYRate              *float64 `json:"usd_to_cny_rate"`
		TargetGrossMargin         *float64 `json:"target_gross_margin"`
		DefaultPaymentFeeRate     *float64 `json:"default_payment_fee_rate"`
		DefaultPaymentFeeFixedUSD *float64 `json:"default_payment_fee_fixed_usd"`
		MonthlyRentCNY            *float64 `json:"monthly_rent_cny"`
		RentAgencyFeeCNY          *float64 `json:"rent_agency_fee_cny"`
		RentMonths                *int     `json:"rent_months"`
		AmortizationMonths        *int     `json:"amortization_months"`
		Notes                     *string  `json:"notes"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid settings payload", Error: err.Error()})
		return
	}
	if req.USDToCNYRate != nil && *req.USDToCNYRate > 0 {
		s.USDToCNYRate = *req.USDToCNYRate
	}
	if req.TargetGrossMargin != nil && *req.TargetGrossMargin > 0.01 && *req.TargetGrossMargin < 0.99 {
		s.TargetGrossMargin = *req.TargetGrossMargin
	}
	if req.DefaultPaymentFeeRate != nil && *req.DefaultPaymentFeeRate >= 0 && *req.DefaultPaymentFeeRate < 0.5 {
		s.DefaultPaymentFeeRate = *req.DefaultPaymentFeeRate
	}
	if req.DefaultPaymentFeeFixedUSD != nil && *req.DefaultPaymentFeeFixedUSD >= 0 {
		s.DefaultPaymentFeeFixedUSD = *req.DefaultPaymentFeeFixedUSD
	}
	if req.MonthlyRentCNY != nil && *req.MonthlyRentCNY >= 0 {
		s.MonthlyRentCNY = *req.MonthlyRentCNY
	}
	if req.RentAgencyFeeCNY != nil && *req.RentAgencyFeeCNY >= 0 {
		s.RentAgencyFeeCNY = *req.RentAgencyFeeCNY
	}
	if req.RentMonths != nil && *req.RentMonths > 0 {
		s.RentMonths = *req.RentMonths
	}
	if req.AmortizationMonths != nil && *req.AmortizationMonths > 0 {
		s.AmortizationMonths = *req.AmortizationMonths
	}
	if req.Notes != nil {
		s.Notes = *req.Notes
	}
	if err := db.Save(&s).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to save settings"})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: s})
}

// POST /api/v1/admin/finance/lock-startup
func (fc *FinanceController) ToggleStartupLock(c *gin.Context) {
	db := config.GetDB()
	s := getOrInitFinanceSetting(db)
	var req struct {
		Lock bool `json:"lock"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		req.Lock = s.Phase == "startup"
	}
	if req.Lock {
		now := time.Now()
		s.Phase = "operating"
		s.StartupLockedAt = &now
	} else {
		s.Phase = "startup"
		s.StartupLockedAt = nil
	}
	if err := db.Save(&s).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to update phase"})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: s})
}

// ==================== EXPENSES ====================

func (fc *FinanceController) ListExpenses(c *gin.Context) {
	db := config.GetDB()
	q := db.Model(&models.FinanceExpense{})
	if phase := strings.TrimSpace(c.Query("phase")); phase != "" && phase != "all" {
		q = q.Where("phase = ?", phase)
	}
	if cat := strings.TrimSpace(c.Query("category")); cat != "" && cat != "all" {
		q = q.Where("category = ?", cat)
	}
	if payer := strings.TrimSpace(c.Query("payer")); payer != "" && payer != "all" {
		q = q.Where("payer = ?", payer)
	}
	if search := strings.TrimSpace(c.Query("search")); search != "" {
		like := "%" + search + "%"
		q = q.Where("item_name LIKE ? OR notes LIKE ? OR category LIKE ?", like, like, like)
	}
	var rows []models.FinanceExpense
	if err := q.Order("expense_date DESC, id DESC").Find(&rows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to load expenses"})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: rows})
}

type financeExpenseReq struct {
	ExpenseDate       string  `json:"expense_date"`
	PeriodMonth       string  `json:"period_month"`
	Phase             string  `json:"phase"`
	Category          string  `json:"category"`
	AssetClass        string  `json:"asset_class"`
	ItemName          string  `json:"item_name" binding:"required"`
	Quantity          float64 `json:"quantity"`
	UnitPriceCNY      float64 `json:"unit_price_cny"`
	AmountCNY         float64 `json:"amount_cny"`
	Payer             string  `json:"payer"`
	PaymentStatus     string  `json:"payment_status"`
	IsReimbursable    bool    `json:"is_reimbursable"`
	SyncReimbursement bool    `json:"sync_reimbursement"`
	Notes             string  `json:"notes"`
	Source            string  `json:"source"`
}

func (fc *FinanceController) CreateExpense(c *gin.Context) {
	var req financeExpenseReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid expense payload", Error: err.Error()})
		return
	}
	db := config.GetDB()
	setting := getOrInitFinanceSetting(db)
	if req.Quantity == 0 {
		req.Quantity = 1
	}
	if req.AmountCNY == 0 && req.UnitPriceCNY != 0 {
		req.AmountCNY = round2(req.Quantity * req.UnitPriceCNY)
	}
	if req.UnitPriceCNY == 0 && req.Quantity > 0 {
		req.UnitPriceCNY = round2(req.AmountCNY / req.Quantity)
	}
	expDate := strings.TrimSpace(req.ExpenseDate)
	if expDate == "" {
		expDate = time.Now().Format("2006-01-02")
	}
	phase := strings.TrimSpace(req.Phase)
	if phase == "" {
		phase = setting.Phase
	}
	payer := strings.TrimSpace(req.Payer)
	if payer == "" {
		payer = "self"
	}
	assetClass := strings.TrimSpace(req.AssetClass)
	if assetClass == "" {
		if req.Category == "耗材与日用" {
			assetClass = "consumable"
		} else if req.Category == "工具与测量" || req.Category == "家具与仓储" || req.Category == "数码与拍摄" || req.Category == "电气与安全" || req.Category == "办公与清洁" {
			assetClass = "durable"
		} else {
			assetClass = "operating_expense"
		}
	}
	row := models.FinanceExpense{
		ExpenseDate:    expDate,
		PeriodMonth:    safePeriodMonth(expDate, req.PeriodMonth),
		Phase:          phase,
		Category:       defaultStr(req.Category, "其他支出"),
		AssetClass:     assetClass,
		ItemName:       strings.TrimSpace(req.ItemName),
		Quantity:       req.Quantity,
		UnitPriceCNY:   req.UnitPriceCNY,
		AmountCNY:      round2(req.AmountCNY),
		Payer:          payer,
		PaymentStatus:  defaultStr(req.PaymentStatus, "paid"),
		IsReimbursable: req.IsReimbursable || req.SyncReimbursement,
		Notes:          strings.TrimSpace(req.Notes),
		Source:         defaultStr(req.Source, "manual"),
	}
	err := db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&row).Error; err != nil {
			return err
		}
		if req.SyncReimbursement && payer == "self" {
			eid := row.ID
			rb := models.FinanceReimbursement{
				EntryDate: expDate,
				Title:     row.ItemName,
				AmountCNY: row.AmountCNY,
				ExpenseID: &eid,
				Notes:     defaultStr(row.Notes, "自动同步自支出明细"),
			}
			if err := tx.Create(&rb).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to create expense", Error: err.Error()})
		return
	}
	c.JSON(http.StatusCreated, models.APIResponse{Success: true, Data: row})
}

func (fc *FinanceController) UpdateExpense(c *gin.Context) {
	id, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid expense ID"})
		return
	}
	var req financeExpenseReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid payload", Error: err.Error()})
		return
	}
	db := config.GetDB()
	var row models.FinanceExpense
	if err := db.First(&row, id).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Expense not found"})
		return
	}
	if strings.TrimSpace(req.ExpenseDate) != "" {
		row.ExpenseDate = strings.TrimSpace(req.ExpenseDate)
		row.PeriodMonth = safePeriodMonth(row.ExpenseDate, req.PeriodMonth)
	}
	if req.Phase != "" {
		row.Phase = req.Phase
	}
	if req.Category != "" {
		row.Category = req.Category
	}
	if req.AssetClass != "" {
		row.AssetClass = req.AssetClass
	}
	row.ItemName = strings.TrimSpace(req.ItemName)
	if req.Quantity > 0 {
		row.Quantity = req.Quantity
	}
	row.UnitPriceCNY = req.UnitPriceCNY
	row.AmountCNY = round2(req.AmountCNY)
	if req.Payer != "" {
		row.Payer = req.Payer
	}
	if req.PaymentStatus != "" {
		row.PaymentStatus = req.PaymentStatus
	}
	row.IsReimbursable = req.IsReimbursable
	row.Notes = strings.TrimSpace(req.Notes)

	if err := db.Save(&row).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to update expense"})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: row})
}

func (fc *FinanceController) DeleteExpense(c *gin.Context) {
	id, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid expense ID"})
		return
	}
	db := config.GetDB()
	if err := db.Delete(&models.FinanceExpense{}, id).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to delete expense"})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Deleted"})
}

// ==================== SAMPLES / INVENTORY ====================

func (fc *FinanceController) ListSamples(c *gin.Context) {
	db := config.GetDB()
	var rows []models.FinanceSampleItem
	if err := db.Preload("Product").Order("purchase_date DESC, id ASC").Find(&rows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to load samples"})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: rows})
}

type financeSampleReq struct {
	BatchName         string  `json:"batch_name"`
	PurchaseDate      string  `json:"purchase_date"`
	SupplierSKU       string  `json:"supplier_sku"`
	ModelName         string  `json:"model_name" binding:"required"`
	Version           string  `json:"version"`
	ProductID         *uint   `json:"product_id"`
	Quantity          int     `json:"quantity"`
	UnitCostCNY       float64 `json:"unit_cost_cny"`
	ShippingCostCNY   float64 `json:"shipping_cost_cny"`
	TotalCostCNY      float64 `json:"total_cost_cny"`
	LeadTime          string  `json:"lead_time"`
	Payer             string  `json:"payer"`
	PaymentStatus     string  `json:"payment_status"`
	Status            string  `json:"status"`
	SoldOrderID       *uint   `json:"sold_order_id"`
	SoldRevenueCNY    float64 `json:"sold_revenue_cny"`
	Notes             string  `json:"notes"`
	SyncProductCost   bool    `json:"sync_product_cost"`
	SyncReimbursement bool    `json:"sync_reimbursement"`
}

func (fc *FinanceController) CreateSample(c *gin.Context) {
	var req financeSampleReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid sample payload", Error: err.Error()})
		return
	}
	db := config.GetDB()
	if req.Quantity <= 0 {
		req.Quantity = 1
	}
	total := req.TotalCostCNY
	if total == 0 {
		total = round2(float64(req.Quantity)*req.UnitCostCNY + req.ShippingCostCNY)
	}
	pDate := strings.TrimSpace(req.PurchaseDate)
	if pDate == "" {
		pDate = time.Now().Format("2006-01-02")
	}
	row := models.FinanceSampleItem{
		BatchName:       defaultStr(req.BatchName, "样品采购"),
		PurchaseDate:    pDate,
		SupplierSKU:     strings.TrimSpace(req.SupplierSKU),
		ModelName:       strings.TrimSpace(req.ModelName),
		Version:         defaultStr(req.Version, "Kit 散件"),
		ProductID:       req.ProductID,
		Quantity:        req.Quantity,
		UnitCostCNY:     round2(req.UnitCostCNY),
		ShippingCostCNY: round2(req.ShippingCostCNY),
		TotalCostCNY:    round2(total),
		LeadTime:        strings.TrimSpace(req.LeadTime),
		Payer:           defaultStr(req.Payer, "self"),
		PaymentStatus:   defaultStr(req.PaymentStatus, "paid"),
		Status:          defaultStr(req.Status, "in_stock"),
		SoldOrderID:     req.SoldOrderID,
		SoldRevenueCNY:  round2(req.SoldRevenueCNY),
		Notes:           strings.TrimSpace(req.Notes),
	}
	err := db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&row).Error; err != nil {
			return err
		}
		if req.SyncProductCost && row.ProductID != nil && *row.ProductID > 0 && row.UnitCostCNY > 0 {
			if err := tx.Model(&models.Product{}).Where("id = ?", *row.ProductID).Update("cost_price", row.UnitCostCNY).Error; err != nil {
				return err
			}
		}
		if req.SyncReimbursement && row.Payer == "self" {
			sid := row.ID
			rb := models.FinanceReimbursement{
				EntryDate: pDate,
				Title:     fmt.Sprintf("样品采购：%s", row.ModelName),
				AmountCNY: row.TotalCostCNY,
				SampleID:  &sid,
				Notes:     row.BatchName,
			}
			if err := tx.Create(&rb).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to create sample", Error: err.Error()})
		return
	}
	c.JSON(http.StatusCreated, models.APIResponse{Success: true, Data: row})
}

func (fc *FinanceController) UpdateSample(c *gin.Context) {
	id, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid sample ID"})
		return
	}
	var req financeSampleReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid payload", Error: err.Error()})
		return
	}
	db := config.GetDB()
	var row models.FinanceSampleItem
	if err := db.First(&row, id).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Sample item not found"})
		return
	}
	row.BatchName = defaultStr(req.BatchName, row.BatchName)
	row.PurchaseDate = defaultStr(req.PurchaseDate, row.PurchaseDate)
	row.SupplierSKU = strings.TrimSpace(req.SupplierSKU)
	row.ModelName = strings.TrimSpace(req.ModelName)
	row.Version = defaultStr(req.Version, row.Version)
	row.ProductID = req.ProductID
	if req.Quantity > 0 {
		row.Quantity = req.Quantity
	}
	row.UnitCostCNY = round2(req.UnitCostCNY)
	row.ShippingCostCNY = round2(req.ShippingCostCNY)
	if req.TotalCostCNY > 0 {
		row.TotalCostCNY = round2(req.TotalCostCNY)
	} else {
		row.TotalCostCNY = round2(float64(row.Quantity)*row.UnitCostCNY + row.ShippingCostCNY)
	}
	row.LeadTime = strings.TrimSpace(req.LeadTime)
	row.Payer = defaultStr(req.Payer, row.Payer)
	row.PaymentStatus = defaultStr(req.PaymentStatus, row.PaymentStatus)
	row.Status = defaultStr(req.Status, row.Status)
	row.SoldOrderID = req.SoldOrderID
	row.SoldRevenueCNY = round2(req.SoldRevenueCNY)
	row.Notes = strings.TrimSpace(req.Notes)

	err := db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Save(&row).Error; err != nil {
			return err
		}
		if req.SyncProductCost && row.ProductID != nil && *row.ProductID > 0 && row.UnitCostCNY > 0 {
			return tx.Model(&models.Product{}).Where("id = ?", *row.ProductID).Update("cost_price", row.UnitCostCNY).Error
		}
		return nil
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to update sample"})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: row})
}

func (fc *FinanceController) DeleteSample(c *gin.Context) {
	id, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid sample ID"})
		return
	}
	if err := config.GetDB().Delete(&models.FinanceSampleItem{}, id).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to delete sample"})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Deleted"})
}

// ==================== FUND FLOWS ====================

func (fc *FinanceController) ListFundFlows(c *gin.Context) {
	var rows []models.FinanceFundFlow
	if err := config.GetDB().Order("flow_date DESC, id DESC").Find(&rows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to load fund flows"})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: rows})
}

func (fc *FinanceController) CreateFundFlow(c *gin.Context) {
	var req models.FinanceFundFlow
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid fund flow payload", Error: err.Error()})
		return
	}
	if strings.TrimSpace(req.FlowDate) == "" {
		req.FlowDate = time.Now().Format("2006-01-02")
	}
	if strings.TrimSpace(req.OriginalCurrency) == "" {
		req.OriginalCurrency = "CNY"
	}
	if req.FxRate <= 0 {
		req.FxRate = 1
	}
	req.ID = 0
	req.AmountCNY = round2(req.AmountCNY)
	if err := config.GetDB().Create(&req).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to create fund flow"})
		return
	}
	c.JSON(http.StatusCreated, models.APIResponse{Success: true, Data: req})
}

func (fc *FinanceController) DeleteFundFlow(c *gin.Context) {
	id, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid fund flow ID"})
		return
	}
	if err := config.GetDB().Delete(&models.FinanceFundFlow{}, id).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to delete fund flow"})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Deleted"})
}

// ==================== REIMBURSEMENTS (垫付台账) ====================

type FinanceReimbursementRow struct {
	models.FinanceReimbursement
	RunningBalanceCNY float64 `json:"running_balance_cny"`
}

func (fc *FinanceController) ListReimbursements(c *gin.Context) {
	var rows []models.FinanceReimbursement
	if err := config.GetDB().Order("id ASC").Find(&rows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to load reimbursements"})
		return
	}
	out := make([]FinanceReimbursementRow, 0, len(rows))
	running := 0.0
	for _, r := range rows {
		running = round2(running + r.AmountCNY)
		out = append(out, FinanceReimbursementRow{FinanceReimbursement: r, RunningBalanceCNY: running})
	}
	// Return newest first while preserving chronological running balance
	for i, j := 0, len(out)-1; i < j; i, j = i+1, j-1 {
		out[i], out[j] = out[j], out[i]
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: out})
}

func (fc *FinanceController) CreateReimbursement(c *gin.Context) {
	var req models.FinanceReimbursement
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid reimbursement payload", Error: err.Error()})
		return
	}
	if strings.TrimSpace(req.EntryDate) == "" {
		req.EntryDate = time.Now().Format("2006-01-02")
	}
	req.ID = 0
	req.Title = strings.TrimSpace(req.Title)
	req.AmountCNY = round2(req.AmountCNY)
	if err := config.GetDB().Create(&req).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to create reimbursement"})
		return
	}
	c.JSON(http.StatusCreated, models.APIResponse{Success: true, Data: req})
}

func (fc *FinanceController) DeleteReimbursement(c *gin.Context) {
	id, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid reimbursement ID"})
		return
	}
	if err := config.GetDB().Delete(&models.FinanceReimbursement{}, id).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to delete reimbursement"})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Deleted"})
}

// ==================== ORDER PROFIT LEDGER ====================

func (fc *FinanceController) ListOrderProfits(c *gin.Context) {
	db := config.GetDB()
	setting := getOrInitFinanceSetting(db)
	q := db.Preload("Items.Product").Order("created_at DESC")
	if status := strings.TrimSpace(c.Query("status")); status != "" && status != "all" {
		q = q.Where("status = ?", status)
	}
	if search := strings.TrimSpace(c.Query("search")); search != "" {
		like := "%" + search + "%"
		q = q.Where("order_number LIKE ? OR customer_name LIKE ? OR customer_email LIKE ?", like, like, like)
	}
	var orders []models.Order
	if err := q.Limit(200).Find(&orders).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to load orders"})
		return
	}
	rows := make([]FinanceOrderProfitRow, 0, len(orders))
	for _, o := range orders {
		rows = append(rows, computeOrderProfitRow(o, setting))
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: rows})
}

func (fc *FinanceController) UpdateOrderCosts(c *gin.Context) {
	id, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid order ID"})
		return
	}
	var req struct {
		ActualShippingCostCNY *float64 `json:"actual_shipping_cost_cny"`
		ExtraCostCNY          *float64 `json:"extra_cost_cny"`
		PaymentFeeUSD         *float64 `json:"payment_fee_usd"`
		FxRateToCNY           *float64 `json:"fx_rate_to_cny"`
		CostNotes             *string  `json:"cost_notes"`
		SyncProductCosts      bool     `json:"sync_product_costs"`
		Items                 []struct {
			OrderItemID uint    `json:"order_item_id"`
			UnitCostCNY float64 `json:"unit_cost_cny"`
		} `json:"items"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid cost payload", Error: err.Error()})
		return
	}
	db := config.GetDB()
	var order models.Order
	if err := db.Preload("Items.Product").First(&order, id).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Order not found"})
		return
	}
	err := db.Transaction(func(tx *gorm.DB) error {
		updates := map[string]any{}
		if req.ActualShippingCostCNY != nil && *req.ActualShippingCostCNY >= 0 {
			updates["actual_shipping_cost_cny"] = round2(*req.ActualShippingCostCNY)
		}
		if req.ExtraCostCNY != nil && *req.ExtraCostCNY >= 0 {
			updates["extra_cost_cny"] = round2(*req.ExtraCostCNY)
		}
		if req.PaymentFeeUSD != nil && *req.PaymentFeeUSD >= 0 {
			updates["payment_fee_usd"] = round2(*req.PaymentFeeUSD)
		}
		if req.FxRateToCNY != nil && *req.FxRateToCNY >= 0 {
			updates["fx_rate_to_cny"] = *req.FxRateToCNY
		}
		if req.CostNotes != nil {
			updates["cost_notes"] = strings.TrimSpace(*req.CostNotes)
		}
		if len(updates) > 0 {
			if err := tx.Model(&models.Order{}).Where("id = ?", order.ID).Updates(updates).Error; err != nil {
				return err
			}
		}
		itemMap := make(map[uint]models.OrderItem, len(order.Items))
		for _, it := range order.Items {
			itemMap[it.ID] = it
		}
		for _, iu := range req.Items {
			oi, ok := itemMap[iu.OrderItemID]
			if !ok {
				continue
			}
			val := round2(math.Max(0, iu.UnitCostCNY))
			if err := tx.Model(&models.OrderItem{}).Where("id = ? AND order_id = ?", oi.ID, order.ID).Update("unit_cost_cny", val).Error; err != nil {
				return err
			}
			if req.SyncProductCosts && val > 0 && oi.ProductID > 0 {
				if err := tx.Model(&models.Product{}).Where("id = ?", oi.ProductID).Update("cost_price", val).Error; err != nil {
					return err
				}
			}
		}
		return nil
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to save order costs", Error: err.Error()})
		return
	}
	_ = db.Preload("Items.Product").First(&order, id).Error
	row := computeOrderProfitRow(order, getOrInitFinanceSetting(db))
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: row})
}

// ==================== SKU COST MANAGER ====================

type FinanceProductCostRow struct {
	ID              uint     `json:"id"`
	SKU             string   `json:"sku"`
	Name            string   `json:"name"`
	Brand           string   `json:"brand"`
	PriceUSD        float64  `json:"price_usd"`
	PriceCNY        float64  `json:"price_cny"`
	CostPriceCNY    *float64 `json:"cost_price_cny"`
	WeightKG        *float64 `json:"weight_kg"`
	StockQuantity   int      `json:"stock_quantity"`
	EstMarginPct    *float64 `json:"est_margin_pct"`
}

func (fc *FinanceController) ListProductCosts(c *gin.Context) {
	db := config.GetDB()
	setting := getOrInitFinanceSetting(db)
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	if page < 1 {
		page = 1
	}
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "30"))
	if pageSize < 1 || pageSize > 100 {
		pageSize = 30
	}
	q := db.Model(&models.Product{}).Where("is_active = ?", true)
	if brand := strings.TrimSpace(c.Query("brand")); brand != "" && brand != "all" {
		q = q.Where("brand = ?", brand)
	}
	if missing := strings.TrimSpace(c.Query("missing_cost")); missing == "true" {
		q = q.Where("cost_price IS NULL OR cost_price <= 0")
	} else if missing == "false" {
		q = q.Where("cost_price IS NOT NULL AND cost_price > 0")
	}
	if search := strings.TrimSpace(c.Query("search")); search != "" {
		like := "%" + search + "%"
		q = q.Where("name LIKE ? OR sku LIKE ? OR brand LIKE ?", like, like, like)
	}

	var total int64
	q.Count(&total)

	var prods []models.Product
	if err := q.Order("(cost_price IS NOT NULL AND cost_price > 0) DESC, price DESC, id ASC").Offset((page - 1) * pageSize).Limit(pageSize).Find(&prods).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to load products"})
		return
	}
	out := make([]FinanceProductCostRow, 0, len(prods))
	for _, p := range prods {
		priceCNY := round2(p.Price * setting.USDToCNYRate)
		var estMargin *float64
		if p.CostPrice != nil && *p.CostPrice > 0 && priceCNY > 0 {
			m := round2(((priceCNY - *p.CostPrice) / priceCNY) * 100)
			estMargin = &m
		}
		out = append(out, FinanceProductCostRow{
			ID:            p.ID,
			SKU:           p.SKU,
			Name:          p.Name,
			Brand:         p.Brand,
			PriceUSD:      round2(p.Price),
			PriceCNY:      priceCNY,
			CostPriceCNY:  p.CostPrice,
			WeightKG:      p.Weight,
			StockQuantity: p.StockQuantity,
			EstMarginPct:  estMargin,
		})
	}
	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data: gin.H{
			"items":       out,
			"total":       total,
			"page":        page,
			"page_size":   pageSize,
			"total_pages": int(math.Ceil(float64(total) / float64(pageSize))),
		},
	})
}

func (fc *FinanceController) BatchUpdateProductCosts(c *gin.Context) {
	var req struct {
		Items []struct {
			ProductID    uint    `json:"product_id"`
			SKU          string  `json:"sku"`
			CostPriceCNY float64 `json:"cost_price_cny"`
		} `json:"items" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid batch payload", Error: err.Error()})
		return
	}
	db := config.GetDB()
	updated := 0
	err := db.Transaction(func(tx *gorm.DB) error {
		for _, it := range req.Items {
			if it.CostPriceCNY < 0 {
				continue
			}
			val := round2(it.CostPriceCNY)
			var res *gorm.DB
			if it.ProductID > 0 {
				res = tx.Model(&models.Product{}).Where("id = ?", it.ProductID).Update("cost_price", val)
			} else if strings.TrimSpace(it.SKU) != "" {
				res = tx.Model(&models.Product{}).Where("sku = ?", strings.TrimSpace(it.SKU)).Update("cost_price", val)
			} else {
				continue
			}
			if res.Error != nil {
				return res.Error
			}
			if res.RowsAffected > 0 {
				updated++
			}
		}
		return nil
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to update SKU costs", Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: gin.H{"updated": updated}})
}

// ==================== AI FINANCE AGENT GATEWAY (BATCH IMPORT + EXPORT) ====================

// POST /api/v1/admin/finance/batch-import
func (fc *FinanceController) BatchImport(c *gin.Context) {
	var req struct {
		DryRun         bool                          `json:"dry_run"`
		Expenses       []financeExpenseReq           `json:"expenses"`
		Samples        []financeSampleReq            `json:"samples"`
		FundFlows      []models.FinanceFundFlow      `json:"fund_flows"`
		Reimbursements []models.FinanceReimbursement `json:"reimbursements"`
		ProductCosts   []struct {
			ProductID    uint    `json:"product_id"`
			SKU          string  `json:"sku"`
			CostPriceCNY float64 `json:"cost_price_cny"`
		} `json:"product_costs"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid JSON batch payload", Error: err.Error()})
		return
	}
	if req.DryRun {
		c.JSON(http.StatusOK, models.APIResponse{
			Success: true,
			Data: gin.H{
				"dry_run":        true,
				"expenses":       len(req.Expenses),
				"samples":        len(req.Samples),
				"fund_flows":     len(req.FundFlows),
				"reimbursements": len(req.Reimbursements),
				"product_costs":  len(req.ProductCosts),
			},
		})
		return
	}
	db := config.GetDB()
	setting := getOrInitFinanceSetting(db)
	counts := map[string]int{"expenses": 0, "samples": 0, "fund_flows": 0, "reimbursements": 0, "product_costs": 0}

	err := db.Transaction(func(tx *gorm.DB) error {
		for _, er := range req.Expenses {
			if strings.TrimSpace(er.ItemName) == "" {
				continue
			}
			qty := er.Quantity
			if qty == 0 {
				qty = 1
			}
			amt := er.AmountCNY
			if amt == 0 && er.UnitPriceCNY != 0 {
				amt = round2(qty * er.UnitPriceCNY)
			}
			dt := defaultStr(er.ExpenseDate, time.Now().Format("2006-01-02"))
			ac := er.AssetClass
			if ac == "" {
				if er.Category == "耗材与日用" {
					ac = "consumable"
				} else if er.Category == "工具与测量" || er.Category == "家具与仓储" || er.Category == "数码与拍摄" || er.Category == "电气与安全" || er.Category == "办公与清洁" {
					ac = "durable"
				} else {
					ac = "operating_expense"
				}
			}
			row := models.FinanceExpense{
				ExpenseDate:    dt,
				PeriodMonth:    safePeriodMonth(dt, er.PeriodMonth),
				Phase:          defaultStr(er.Phase, setting.Phase),
				Category:       defaultStr(er.Category, "其他支出"),
				AssetClass:     ac,
				ItemName:       strings.TrimSpace(er.ItemName),
				Quantity:       qty,
				UnitPriceCNY:   er.UnitPriceCNY,
				AmountCNY:      round2(amt),
				Payer:          defaultStr(er.Payer, "self"),
				PaymentStatus:  defaultStr(er.PaymentStatus, "paid"),
				IsReimbursable: er.IsReimbursable || er.SyncReimbursement,
				Notes:          strings.TrimSpace(er.Notes),
				Source:         defaultStr(er.Source, "ai_agent"),
			}
			if err := tx.Create(&row).Error; err != nil {
				return err
			}
			counts["expenses"]++
			if er.SyncReimbursement && row.Payer == "self" {
				eid := row.ID
				rb := models.FinanceReimbursement{
					EntryDate: dt,
					Title:     row.ItemName,
					AmountCNY: row.AmountCNY,
					ExpenseID: &eid,
					Notes:     defaultStr(row.Notes, "AI批量记账自动同步"),
				}
				if err := tx.Create(&rb).Error; err != nil {
					return err
				}
				counts["reimbursements"]++
			}
		}
		for _, sr := range req.Samples {
			if strings.TrimSpace(sr.ModelName) == "" {
				continue
			}
			qty := sr.Quantity
			if qty <= 0 {
				qty = 1
			}
			tot := sr.TotalCostCNY
			if tot == 0 {
				tot = round2(float64(qty)*sr.UnitCostCNY + sr.ShippingCostCNY)
			}
			row := models.FinanceSampleItem{
				BatchName:       defaultStr(sr.BatchName, "样品采购"),
				PurchaseDate:    defaultStr(sr.PurchaseDate, time.Now().Format("2006-01-02")),
				SupplierSKU:     strings.TrimSpace(sr.SupplierSKU),
				ModelName:       strings.TrimSpace(sr.ModelName),
				Version:         defaultStr(sr.Version, "Kit 散件"),
				ProductID:       sr.ProductID,
				Quantity:        qty,
				UnitCostCNY:     round2(sr.UnitCostCNY),
				ShippingCostCNY: round2(sr.ShippingCostCNY),
				TotalCostCNY:    round2(tot),
				LeadTime:        strings.TrimSpace(sr.LeadTime),
				Payer:           defaultStr(sr.Payer, "self"),
				PaymentStatus:   defaultStr(sr.PaymentStatus, "paid"),
				Status:          defaultStr(sr.Status, "in_stock"),
				Notes:           strings.TrimSpace(sr.Notes),
			}
			if err := tx.Create(&row).Error; err != nil {
				return err
			}
			counts["samples"]++
			if sr.SyncProductCost && row.ProductID != nil && *row.ProductID > 0 && row.UnitCostCNY > 0 {
				_ = tx.Model(&models.Product{}).Where("id = ?", *row.ProductID).Update("cost_price", row.UnitCostCNY).Error
			}
		}
		for _, fl := range req.FundFlows {
			fl.ID = 0
			fl.FlowDate = defaultStr(fl.FlowDate, time.Now().Format("2006-01-02"))
			fl.OriginalCurrency = defaultStr(fl.OriginalCurrency, "CNY")
			if fl.FxRate <= 0 {
				fl.FxRate = 1
			}
			fl.AmountCNY = round2(fl.AmountCNY)
			if err := tx.Create(&fl).Error; err != nil {
				return err
			}
			counts["fund_flows"]++
		}
		for _, rb := range req.Reimbursements {
			if strings.TrimSpace(rb.Title) == "" {
				continue
			}
			rb.ID = 0
			rb.EntryDate = defaultStr(rb.EntryDate, time.Now().Format("2006-01-02"))
			rb.AmountCNY = round2(rb.AmountCNY)
			if err := tx.Create(&rb).Error; err != nil {
				return err
			}
			counts["reimbursements"]++
		}
		for _, pc := range req.ProductCosts {
			if pc.CostPriceCNY < 0 {
				continue
			}
			val := round2(pc.CostPriceCNY)
			if pc.ProductID > 0 {
				res := tx.Model(&models.Product{}).Where("id = ?", pc.ProductID).Update("cost_price", val)
				if res.RowsAffected > 0 {
					counts["product_costs"]++
				}
			} else if strings.TrimSpace(pc.SKU) != "" {
				res := tx.Model(&models.Product{}).Where("sku = ?", strings.TrimSpace(pc.SKU)).Update("cost_price", val)
				if res.RowsAffected > 0 {
					counts["product_costs"]++
				}
			}
		}
		return nil
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Batch import failed", Error: err.Error()})
		return
	}
	summary, _ := loadAllFinanceData(db, "", "")
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: gin.H{"imported": counts, "summary": summary}})
}

// GET /api/v1/admin/finance/export?format=json|csv
func (fc *FinanceController) ExportSnapshot(c *gin.Context) {
	db := config.GetDB()
	summary, err := loadAllFinanceData(db, "", "")
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Export failed"})
		return
	}
	var expenses []models.FinanceExpense
	var samples []models.FinanceSampleItem
	var flows []models.FinanceFundFlow
	var reimbursements []models.FinanceReimbursement
	db.Order("expense_date ASC, id ASC").Find(&expenses)
	db.Order("purchase_date ASC, id ASC").Find(&samples)
	db.Order("flow_date ASC, id ASC").Find(&flows)
	db.Order("id ASC").Find(&reimbursements)

	format := strings.ToLower(strings.TrimSpace(c.DefaultQuery("format", "json")))
	if format == "csv" {
		var buf bytes.Buffer
		buf.WriteString("\xEF\xBB\xBF") // UTF-8 BOM for Excel Chinese support
		w := csv.NewWriter(&buf)
		_ = w.Write([]string{"板块", "日期", "类别/类型", "项目名称", "数量", "金额(元)", "支付方/对象", "状态/属性", "备注"})
		for _, sm := range samples {
			_ = w.Write([]string{"样品存货", sm.PurchaseDate, sm.BatchName, sm.ModelName, strconv.Itoa(sm.Quantity), fmt.Sprintf("%.2f", sm.TotalCostCNY), sm.Payer, sm.Status, sm.Notes})
		}
		for _, ex := range expenses {
			_ = w.Write([]string{"支出明细", ex.ExpenseDate, ex.Category, ex.ItemName, fmt.Sprintf("%.2f", ex.Quantity), fmt.Sprintf("%.2f", ex.AmountCNY), ex.Payer, ex.AssetClass, ex.Notes})
		}
		for _, fl := range flows {
			_ = w.Write([]string{"资金流水", fl.FlowDate, fl.FlowType, fl.Channel, "1", fmt.Sprintf("%.2f", fl.AmountCNY), fl.Party, fl.OriginalCurrency, fl.Notes})
		}
		for _, rb := range reimbursements {
			_ = w.Write([]string{"垫付台账", rb.EntryDate, "应收妈妈", rb.Title, "1", fmt.Sprintf("%.2f", rb.AmountCNY), "本人垫付", "", rb.Notes})
		}
		w.Flush()
		c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=kavten-finance-%s.csv", time.Now().Format("2006-01-02")))
		c.Data(http.StatusOK, "text/csv; charset=utf-8", buf.Bytes())
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data: gin.H{
			"schema_version": "1.0",
			"exported_at":    time.Now(),
			"summary":        summary,
			"expenses":       expenses,
			"samples":        samples,
			"fund_flows":     flows,
			"reimbursements": reimbursements,
		},
	})
}
