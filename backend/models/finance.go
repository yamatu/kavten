package models

import "time"

// FinanceSetting stores global financial accounting parameters (single-row ID=1).
type FinanceSetting struct {
	ID                         uint       `json:"id" gorm:"primaryKey"`
	USDToCNYRate               float64    `json:"usd_to_cny_rate" gorm:"type:decimal(10,4);default:6.6642"`
	TargetGrossMargin          float64    `json:"target_gross_margin" gorm:"type:decimal(6,4);default:0.2800"`
	DefaultPaymentFeeRate      float64    `json:"default_payment_fee_rate" gorm:"type:decimal(6,4);default:0.0440"`
	DefaultPaymentFeeFixedUSD  float64    `json:"default_payment_fee_fixed_usd" gorm:"type:decimal(10,2);default:0.30"`
	MonthlyRentCNY             float64    `json:"monthly_rent_cny" gorm:"type:decimal(10,2);default:1400.00"`
	RentAgencyFeeCNY           float64    `json:"rent_agency_fee_cny" gorm:"type:decimal(10,2);default:595.00"`
	RentMonths                 int        `json:"rent_months" gorm:"default:6"`
	AmortizationMonths         int        `json:"amortization_months" gorm:"default:12"`
	Phase                      string     `json:"phase" gorm:"size:24;default:'startup'"` // startup | operating
	StartupLockedAt            *time.Time `json:"startup_locked_at"`
	Notes                      string     `json:"notes" gorm:"type:text"`
	CreatedAt                  time.Time  `json:"created_at"`
	UpdatedAt                  time.Time  `json:"updated_at"`
}

func (FinanceSetting) TableName() string { return "finance_settings" }

// FinanceExpense records startup and ongoing operating expenditures (or refunds as negative amounts).
type FinanceExpense struct {
	ID             uint      `json:"id" gorm:"primaryKey"`
	ExpenseDate    string    `json:"expense_date" gorm:"size:16;index"` // YYYY-MM-DD or YYYY-MM
	PeriodMonth    string    `json:"period_month" gorm:"size:10;index"` // YYYY-MM
	Phase          string    `json:"phase" gorm:"size:24;default:'startup';index"` // startup | operating
	Category       string    `json:"category" gorm:"size:64;index"`
	AssetClass     string    `json:"asset_class" gorm:"size:32;default:'operating_expense';index"` // consumable | durable | operating_expense | deposit
	ItemName       string    `json:"item_name" gorm:"size:255;not null"`
	Quantity       float64   `json:"quantity" gorm:"type:decimal(10,2);default:1"`
	UnitPriceCNY   float64   `json:"unit_price_cny" gorm:"type:decimal(12,4);default:0"`
	AmountCNY      float64   `json:"amount_cny" gorm:"type:decimal(12,2);not null"`
	Payer          string    `json:"payer" gorm:"size:24;default:'self';index"` // self | investor | company
	PaymentStatus  string    `json:"payment_status" gorm:"size:24;default:'paid'"` // paid | pending | refunded
	IsReimbursable bool      `json:"is_reimbursable" gorm:"default:false"`
	Notes          string    `json:"notes" gorm:"type:text"`
	Source         string    `json:"source" gorm:"size:24;default:'manual'"` // manual | import | ai_agent
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

func (FinanceExpense) TableName() string { return "finance_expenses" }

// FinanceSampleItem tracks sample engines, accessories, and inventory lots (cost basis in CNY).
type FinanceSampleItem struct {
	ID              uint      `json:"id" gorm:"primaryKey"`
	BatchName       string    `json:"batch_name" gorm:"size:120;index"`
	PurchaseDate    string    `json:"purchase_date" gorm:"size:16;index"`
	SupplierSKU     string    `json:"supplier_sku" gorm:"size:64;index"`
	ModelName       string    `json:"model_name" gorm:"size:255;not null"`
	Version         string    `json:"version" gorm:"size:64"` // Kit 散件 | 成品 | 配件
	ProductID       *uint     `json:"product_id" gorm:"index"`
	Product         *Product  `json:"product,omitempty" gorm:"foreignKey:ProductID"`
	Quantity        int       `json:"quantity" gorm:"default:1"`
	UnitCostCNY     float64   `json:"unit_cost_cny" gorm:"type:decimal(12,2);default:0"`
	ShippingCostCNY float64   `json:"shipping_cost_cny" gorm:"type:decimal(12,2);default:0"`
	TotalCostCNY    float64   `json:"total_cost_cny" gorm:"type:decimal(12,2);default:0"`
	LeadTime        string    `json:"lead_time" gorm:"size:64"`
	Payer           string    `json:"payer" gorm:"size:24;default:'self';index"` // self | investor | company
	PaymentStatus   string    `json:"payment_status" gorm:"size:24;default:'paid'"`
	Status          string    `json:"status" gorm:"size:32;default:'in_stock';index"` // in_stock | filming | repairing | sold | retired
	SoldOrderID     *uint     `json:"sold_order_id" gorm:"index"`
	SoldRevenueCNY  float64   `json:"sold_revenue_cny" gorm:"type:decimal(12,2);default:0"`
	Notes           string    `json:"notes" gorm:"type:text"`
	CreatedAt       time.Time `json:"created_at"`
	UpdatedAt       time.Time `json:"updated_at"`
}

func (FinanceSampleItem) TableName() string { return "finance_sample_inventory" }

// FinanceFundFlow records capital inflows, FX settlements, bank/withdrawal fees, and investor returns.
type FinanceFundFlow struct {
	ID               uint      `json:"id" gorm:"primaryKey"`
	FlowDate         string    `json:"flow_date" gorm:"size:16;index"`
	FlowType         string    `json:"flow_type" gorm:"size:32;index"` // investor_inflow | owner_capital | fee | return_to_investor | reimbursement_received
	Party            string    `json:"party" gorm:"size:64"`
	Channel          string    `json:"channel" gorm:"size:100"`
	AmountCNY        float64   `json:"amount_cny" gorm:"type:decimal(12,2);not null"`
	OriginalCurrency string    `json:"original_currency" gorm:"size:10;default:'CNY'"`
	OriginalAmount   float64   `json:"original_amount" gorm:"type:decimal(12,2);default:0"`
	FxRate           float64   `json:"fx_rate" gorm:"type:decimal(10,4);default:1"`
	Notes            string    `json:"notes" gorm:"type:text"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
}

func (FinanceFundFlow) TableName() string { return "finance_fund_flows" }

// FinanceReimbursement records owner out-of-pocket advances (positive) and investor reimbursements / returns (negative).
type FinanceReimbursement struct {
	ID        uint      `json:"id" gorm:"primaryKey"`
	EntryDate string    `json:"entry_date" gorm:"size:16;index"`
	Title     string    `json:"title" gorm:"size:255;not null"`
	AmountCNY float64   `json:"amount_cny" gorm:"type:decimal(12,2);not null"`
	ExpenseID *uint     `json:"expense_id" gorm:"index"`
	SampleID  *uint     `json:"sample_id" gorm:"index"`
	Notes     string    `json:"notes" gorm:"type:text"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func (FinanceReimbursement) TableName() string { return "finance_reimbursements" }
