package models

import "time"

// EmailAccount represents a configured mailbox (e.g. sales@kavten.com, service@kavten.com, or additional mailboxes).
// Supports standard IMAP+SMTP (works with mail.vcocncspare.com, Alibaba Mail IMAP, QQ, Gmail, etc.) and AliMail Open API.
type EmailAccount struct {
	ID uint `json:"id" gorm:"primaryKey"`

	Name        string `json:"name" gorm:"size:128;not null"`                       // e.g. "销售与订单 (Sales)"
	Role        string `json:"role" gorm:"size:32;default:'general';index"`         // sales | service | general
	BadgeColor  string `json:"badge_color" gorm:"size:24;default:'#dc2626'"`        // UI & QQ push badge color
	Email       string `json:"email" gorm:"size:255;uniqueIndex;not null"`          // sales@kavten.com
	DisplayName string `json:"display_name" gorm:"size:128;default:'Kavten'"`       // Kavten Sales / Kavten Support
	ReplyTo     string `json:"reply_to" gorm:"size:255;default:''"`

	Provider string `json:"provider" gorm:"size:32;default:'imap_smtp'"` // imap_smtp | alimail

	// SMTP settings (outbound)
	SMTPHost     string `json:"smtp_host" gorm:"size:255;default:''"`
	SMTPPort     int    `json:"smtp_port" gorm:"default:465"`
	SMTPUsername string `json:"smtp_username" gorm:"size:255;default:''"`
	SMTPPassword string `json:"-" gorm:"type:text"` // encrypted at rest
	SMTPTLSMode  string `json:"smtp_tls_mode" gorm:"size:16;default:'ssl'"` // ssl | starttls | none

	// IMAP settings (inbound webmail + QQ auto-forward)
	IMAPHost     string `json:"imap_host" gorm:"size:255;default:''"`
	IMAPPort     int    `json:"imap_port" gorm:"default:993"`
	IMAPUsername string `json:"imap_username" gorm:"size:255;default:''"`
	IMAPPassword string `json:"-" gorm:"type:text"` // encrypted at rest; falls back to SMTPPassword if empty
	IMAPTLS      bool   `json:"imap_tls" gorm:"default:true"`

	// Optional AliMail API credentials (if Provider == "alimail")
	AliMailEndpoint     string `json:"alimail_endpoint" gorm:"size:255;default:'https://alimail-cn.aliyuncs.com'"`
	AliMailClientID     string `json:"alimail_client_id" gorm:"size:255;default:''"`
	AliMailClientSecret string `json:"-" gorm:"type:text"`

	// Per-account signature
	SignatureHTML string `json:"signature_html" gorm:"type:text"`
	SignatureText string `json:"signature_text" gorm:"type:text"`

	// Automatic push/copy of incoming emails to external inbox (e.g. 836644146@qq.com)
	ForwardEnabled bool   `json:"forward_enabled" gorm:"default:true"`
	ForwardTo      string `json:"forward_to" gorm:"size:500;default:'836644146@qq.com'"`
	ForwardPrefix  string `json:"forward_prefix" gorm:"size:120;default:''"`

	IsDefault bool `json:"is_default" gorm:"default:false"`
	IsActive  bool `json:"is_active" gorm:"default:true"`
	SortOrder int  `json:"sort_order" gorm:"default:10"`

	// Sync tracking for incoming auto-forwarder
	LastSeenUID   uint32     `json:"last_seen_uid" gorm:"default:0"`
	LastSyncAt    *time.Time `json:"last_sync_at"`
	LastSyncError string     `json:"last_sync_error" gorm:"type:text"`

	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func (EmailAccount) TableName() string { return "email_accounts" }

// EmailAccountView is the safe JSON response returned to the admin UI (never contains passwords).
type EmailAccountView struct {
	EmailAccount
	HasSMTPPassword  bool `json:"has_smtp_password"`
	HasIMAPPassword  bool `json:"has_imap_password"`
	HasAliMailSecret bool `json:"has_alimail_secret"`
	IsConfigured     bool `json:"is_configured"`
}

func (a EmailAccount) ToView() EmailAccountView {
	hasSMTP := a.SMTPPassword != ""
	hasIMAP := a.IMAPPassword != "" || hasSMTP
	hasAli := a.AliMailClientSecret != ""
	configured := false
	if a.Provider == "alimail" {
		configured = a.AliMailClientID != "" && hasAli && a.Email != ""
	} else {
		configured = a.SMTPHost != "" && a.Email != "" && hasSMTP
	}
	return EmailAccountView{
		EmailAccount:     a,
		HasSMTPPassword:  hasSMTP,
		HasIMAPPassword:  hasIMAP,
		HasAliMailSecret: hasAli,
		IsConfigured:     configured,
	}
}

// EmailForwardLog records every incoming message checked or pushed to external alert emails (e.g. QQ Mail).
type EmailForwardLog struct {
	ID           uint      `json:"id" gorm:"primaryKey"`
	AccountID    uint      `json:"account_id" gorm:"uniqueIndex:idx_acct_msg_uid;not null"`
	AccountEmail string    `json:"account_email" gorm:"size:255;index"`
	AccountRole  string    `json:"account_role" gorm:"size:32"`
	MessageUID   string    `json:"message_uid" gorm:"size:191;uniqueIndex:idx_acct_msg_uid;not null"`
	FromEmail    string    `json:"from_email" gorm:"size:255"`
	Subject      string    `json:"subject" gorm:"size:500"`
	ForwardedTo  string    `json:"forwarded_to" gorm:"size:500"`
	Status       string    `json:"status" gorm:"size:32;index"` // sent | skipped_baseline | skipped_loop | failed
	ErrorMsg     string    `json:"error_msg" gorm:"type:text"`
	CreatedAt    time.Time `json:"created_at"`
}

func (EmailForwardLog) TableName() string { return "email_forward_logs" }
