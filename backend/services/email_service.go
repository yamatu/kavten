package services

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"net"
	"net/url"
	"os"
	"strings"
	"time"

	"kavten-backend/models"

	"golang.org/x/crypto/bcrypt"
	"gopkg.in/gomail.v2"
	"gorm.io/gorm"
)

const (
	encPrefix = "enc:"
)

func getSettingsEncryptionKey() []byte {
	k := strings.TrimSpace(os.Getenv("SETTINGS_ENCRYPTION_KEY"))
	if k == "" {
		return nil
	}
	sum := sha256.Sum256([]byte(k))
	return sum[:]
}

func encryptString(plain string) (string, error) {
	key := getSettingsEncryptionKey()
	if len(key) == 0 {
		return plain, nil
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return "", err
	}
	ciphertext := gcm.Seal(nil, nonce, []byte(plain), nil)
	payload := append(nonce, ciphertext...)
	return encPrefix + base64.StdEncoding.EncodeToString(payload), nil
}

func decryptString(val string) (string, error) {
	if !strings.HasPrefix(val, encPrefix) {
		return val, nil
	}
	key := getSettingsEncryptionKey()
	if len(key) == 0 {
		return "", errors.New("SETTINGS_ENCRYPTION_KEY is not set")
	}
	raw, err := base64.StdEncoding.DecodeString(strings.TrimPrefix(val, encPrefix))
	if err != nil {
		return "", err
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	if len(raw) < gcm.NonceSize() {
		return "", errors.New("invalid encrypted payload")
	}
	nonce := raw[:gcm.NonceSize()]
	ciphertext := raw[gcm.NonceSize():]
	plain, err := gcm.Open(nil, nonce, ciphertext, nil)
	if err != nil {
		return "", err
	}
	return string(plain), nil
}

func normalizeSMTPHostAndPort(host string, port int) (string, int) {
	h := strings.TrimSpace(host)
	if h == "" {
		return "", port
	}

	// If the admin pasted a web URL like https://mail.example.com:8443/, extract the host part.
	if strings.Contains(h, "://") {
		if u, err := url.Parse(h); err == nil {
			if u.Host != "" {
				h = u.Host
			}
		}
	}
	// Strip any remaining path.
	if i := strings.IndexByte(h, '/'); i >= 0 {
		h = h[:i]
	}

	// If host includes an explicit port, that port always wins.
	if strings.Contains(h, ":") {
		if hostOnly, portStr, err := net.SplitHostPort(h); err == nil {
			p := 0
			fmt.Sscanf(portStr, "%d", &p)
			if p > 0 {
				return strings.TrimSpace(hostOnly), p
			}
			return strings.TrimSpace(hostOnly), port
		}
		// If SplitHostPort fails (e.g. missing port), fall through and use provided port.
	}

	return strings.TrimSpace(h), port
}

// NormalizeSMTPHostInput parses user input for SMTP host.
// Accepts inputs like "mail.example.com", "mail.example.com:587", or "https://mail.example.com:8443/".
// Returns host without port/path and the port found in the input (0 if none).
func NormalizeSMTPHostInput(input string) (string, int) {
	h, p := normalizeSMTPHostAndPort(input, 0)
	return h, p
}

func GetOrCreateEmailSetting(db *gorm.DB) (*models.EmailSetting, error) {
	var s models.EmailSetting
	if err := db.First(&s, 1).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			s = models.EmailSetting{
				ID:                               1,
				Enabled:                          false,
				Provider:                         "smtp",
				SMTPTLSMode:                      "starttls",
				SMTPPort:                         587,
				FromName:                         "Kavten",
				AliMailEndpoint:                  defaultAliMailEndpoint,
				CodeExpiryMinutes:                10,
				CodeResendSeconds:                60,
				VerificationEnabled:              false,
				MarketingEnabled:                 false,
				ShippingNotificationsEnabled:     true,
				OrderNotificationsEnabled:        false,
				OrderCreatedNotificationsEnabled: false,
				OrderPaidNotificationsEnabled:    false,
				OrderNotificationEmails:          "",
				ContactNotificationsEnabled:      true,
				ContactNotificationEmails:        "",
			}
			if e := db.Create(&s).Error; e != nil {
				return nil, e
			}
		} else {
			return nil, err
		}
	}
	return &s, nil
}

func firstNonEmptyEmail(values ...string) string {
	for _, v := range values {
		if strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return ""
}

type EmailSendOptions struct {
	To          string
	CC          []string
	BCC         []string
	Subject     string
	Text        string
	HTML        string
	ReplyTo     string
	Headers     map[string]string
	AccountID   uint
	AccountRole string // "sales" | "service" | ""
}

func SendEmail(db *gorm.DB, opts EmailSendOptions) error {
	// First try configured multi-account mailbox (sales@kavten.com / service@kavten.com / custom)
	if acct := ResolveOutboundAccount(db, opts.AccountID, opts.AccountRole); acct != nil {
		return SendAccountEmail(acct, AccountSendRequest{
			To:      []string{strings.TrimSpace(opts.To)},
			CC:      opts.CC,
			BCC:     opts.BCC,
			ReplyTo: firstNonEmptyEmail(opts.ReplyTo, acct.ReplyTo, acct.Email),
			Subject: opts.Subject,
			Text:    opts.Text,
			HTML:    opts.HTML,
			Headers: opts.Headers,
		})
	}
	s, err := GetOrCreateEmailSetting(db)
	if err != nil {
		return err
	}
	if !s.Enabled {
		return errors.New("email is disabled")
	}
	provider := strings.ToLower(strings.TrimSpace(s.Provider))
	if provider == "" {
		provider = "smtp"
	}
	if provider == "resend" {
		return sendResendEmail(db, s, opts)
	}
	if provider == "alimail" {
		return sendAliMailEmail(s, opts)
	}
	if provider != "smtp" {
		return fmt.Errorf("unsupported email provider: %s", s.Provider)
	}
	host, port := normalizeSMTPHostAndPort(s.SMTPHost, s.SMTPPort)
	if host == "" || port == 0 {
		return errors.New("smtp is not configured")
	}
	if s.FromEmail == "" {
		return errors.New("from_email is required")
	}
	pass, err := decryptString(s.SMTPPassword)
	if err != nil {
		return err
	}

	msg := gomail.NewMessage()
	msg.SetHeader("From", msg.FormatAddress(s.FromEmail, s.FromName))
	msg.SetHeader("To", opts.To)
	msg.SetHeader("Subject", opts.Subject)
	replyTo := strings.TrimSpace(opts.ReplyTo)
	if replyTo == "" {
		replyTo = strings.TrimSpace(s.ReplyTo)
	}
	if replyTo != "" {
		msg.SetHeader("Reply-To", replyTo)
	}
	for k, v := range opts.Headers {
		msg.SetHeader(k, v)
	}

	text := strings.TrimSpace(opts.Text)
	html := strings.TrimSpace(opts.HTML)
	if text == "" && html == "" {
		text = "(no content)"
	}
	if html != "" {
		msg.SetBody("text/html", html)
		if text != "" {
			msg.AddAlternative("text/plain", text)
		}
	} else {
		msg.SetBody("text/plain", text)
	}

	d := gomail.NewDialer(host, port, s.SMTPUsername, pass)
	tlsMode := strings.ToLower(strings.TrimSpace(s.SMTPTLSMode))
	if tlsMode == "ssl" {
		d.SSL = true
	}
	// starttls is default for gomail when SSL=false.
	// For "none", some servers allow plain on port 25.
	// We keep gomail default behavior; users can set port/tls mode accordingly.

	return d.DialAndSend(msg)
}

func sendResendEmail(db *gorm.DB, s *models.EmailSetting, opts EmailSendOptions) error {
	apiKey, err := GetDecryptedResendAPIKey(s)
	if err != nil {
		return err
	}
	if s.FromEmail == "" {
		return errors.New("from_email is required")
	}
	client := NewResendClient(apiKey)

	from := s.FromEmail
	if s.FromName != "" {
		from = fmt.Sprintf("%s <%s>", s.FromName, s.FromEmail)
	}

	req := ResendSendEmailRequest{
		From:    from,
		To:      []string{opts.To},
		Subject: opts.Subject,
		HTML:    opts.HTML,
		Text:    opts.Text,
		ReplyTo: firstNonEmptyEmail(strings.TrimSpace(opts.ReplyTo), strings.TrimSpace(s.ReplyTo)),
		Headers: opts.Headers,
	}
	_, err = client.SendEmail(req)
	return err
}

type VerificationPurpose string

const (
	PurposeRegister    VerificationPurpose = "register"
	PurposeReset       VerificationPurpose = "reset"
	PurposeAdminReset  VerificationPurpose = "admin_reset"
	PurposeGuestReview VerificationPurpose = "guest_review"
)

func GenerateVerificationCode() (string, error) {
	// 6 digits
	b := make([]byte, 3)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	val := int(b[0])<<16 | int(b[1])<<8 | int(b[2])
	code := fmt.Sprintf("%06d", val%1000000)
	return code, nil
}

func CreateAndSendVerificationCode(db *gorm.DB, email string, purpose VerificationPurpose) error {
	s, err := GetOrCreateEmailSetting(db)
	if err != nil {
		return err
	}
	if !s.Enabled {
		return errors.New("email is disabled")
	}
	if purpose != PurposeGuestReview && !s.VerificationEnabled {
		return errors.New("email verification is disabled")
	}

	normalizedEmail := strings.ToLower(strings.TrimSpace(email))
	if normalizedEmail == "" {
		return errors.New("email is required")
	}

	// basic resend throttling
	var last models.EmailVerificationCode
	if err := db.Where("email = ? AND purpose = ?", normalizedEmail, string(purpose)).Order("created_at DESC").First(&last).Error; err == nil {
		min := s.CodeResendSeconds
		if min <= 0 {
			min = 60
		}
		if time.Since(last.CreatedAt) < time.Duration(min)*time.Second {
			return fmt.Errorf("please wait %d seconds before requesting another code", min)
		}
	}

	code, err := GenerateVerificationCode()
	if err != nil {
		return err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(code), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	expMin := s.CodeExpiryMinutes
	if expMin <= 0 {
		expMin = 10
	}
	rec := models.EmailVerificationCode{
		Email:     normalizedEmail,
		Purpose:   string(purpose),
		CodeHash:  string(hash),
		ExpiresAt: time.Now().Add(time.Duration(expMin) * time.Minute),
	}
	if err := db.Create(&rec).Error; err != nil {
		return err
	}

	subject := "Your Kavten verification code"
	if purpose == PurposeReset || purpose == PurposeAdminReset {
		subject = "Reset your Kavten password"
	} else if purpose == PurposeGuestReview {
		subject = "Verify your Kavten order to post a review"
	}

	text := fmt.Sprintf(
		"Kavten\n\nYour verification code is: %s\n\nThis code expires in %d minutes.\nIf you did not request this, you can ignore this email.\n\n--\nKavten — Working Model Engines & Community\n",
		code, expMin,
	)
	html := fmt.Sprintf(
		"<div style=\"font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;line-height:1.55;color:#1f1b18;background:#fbf7f0;border:2px solid #1f1b18;border-radius:16px;padding:24px\">"+
			"<div style=\"font-size:11px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:#d11b2b;margin-bottom:8px\">Kavten Workshop</div>"+
			"<h2 style=\"margin:0 0 12px 0;font-size:22px;color:#1f1b18\">Your Verification Code</h2>"+
			"<p style=\"margin:0 0 16px 0;font-size:14px;color:#575049\">Enter the 6-digit code below to continue:</p>"+
			"<div style=\"font-size:30px;font-weight:800;letter-spacing:8px;background:#ffffff;border:2px solid #1f1b18;border-radius:12px;padding:14px 20px;display:inline-block;color:#1f1b18\">%s</div>"+
			"<p style=\"margin:16px 0 0 0;font-size:13px;color:#665d54\">Expires in %d minutes. If you did not request this, you can safely ignore this email.</p>"+
			"<hr style=\"border:none;border-top:1px solid #e6dccd;margin:20px 0\"/>"+
			"<div style=\"font-size:12px;color:#665d54\">Kavten — Working Model Engines &amp; Community</div>"+
			"</div>",
		code, expMin,
	)

	headers := map[string]string{
		"X-Entity-Ref-ID": fmt.Sprintf("verify:%s:%d", string(purpose), rec.ID),
	}

	if sendErr := SendEmail(db, EmailSendOptions{To: normalizedEmail, Subject: subject, Text: text, HTML: html, Headers: headers}); sendErr != nil {
		// Remove unsent code so the resend throttle does not lock out a user after a transient mail error.
		_ = db.Delete(&rec).Error
		return sendErr
	}
	return nil
}

// SendWelcomeEmail sends a lightweight greeting when a new member registers
// (only called when admin has enabled email delivery).
func SendWelcomeEmail(db *gorm.DB, toEmail string, displayName string) error {
	to := strings.ToLower(strings.TrimSpace(toEmail))
	if to == "" {
		return nil
	}
	name := strings.TrimSpace(displayName)
	if name == "" {
		name = "Builder"
	}
	subject := "Welcome to the Kavten Community!"
	text := fmt.Sprintf(
		"Hi %s,\n\nWelcome to Kavten! Your account is ready — you can now share builds and start discussions in our Community Forum, track orders, and customize your builder profile anytime.\n\nHappy building,\nKavten — Working Model Engines & Community\n",
		name,
	)
	html := fmt.Sprintf(
		"<div style=\"font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;line-height:1.6;color:#1f1b18;background:#fbf7f0;border:2px solid #1f1b18;border-radius:16px;padding:24px\">"+
			"<div style=\"font-size:11px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:#d11b2b;margin-bottom:8px\">Kavten Builders Club</div>"+
			"<h2 style=\"margin:0 0 12px 0;font-size:22px;color:#1f1b18\">Welcome to Kavten, %s!</h2>"+
			"<p style=\"margin:0 0 14px 0;font-size:14px;color:#575049\">Your account is all set. Jump into the Community Forum to share engine runs, ask tuning questions, or keep track of your model engine orders.</p>"+
			"<hr style=\"border:none;border-top:1px solid #e6dccd;margin:20px 0\"/>"+
			"<div style=\"font-size:12px;color:#665d54\">Kavten — Working Model Engines &amp; Community</div>"+
			"</div>",
		strings.ReplaceAll(strings.ReplaceAll(name, "<", "&lt;"), ">", "&gt;"),
	)
	return SendEmail(db, EmailSendOptions{
		To:      to,
		Subject: subject,
		Text:    text,
		HTML:    html,
		Headers: map[string]string{"X-Entity-Ref-ID": "welcome:" + to},
	})
}

// MaxVerificationAttempts is the number of failed tries allowed per code.
const MaxVerificationAttempts = 5

func VerifyEmailCode(db *gorm.DB, email string, purpose VerificationPurpose, code string) error {
	normalizedEmail := strings.ToLower(strings.TrimSpace(email))
	if normalizedEmail == "" {
		return errors.New("invalid or expired code")
	}
	normalizedCode := strings.TrimSpace(code)
	if normalizedCode == "" {
		return errors.New("invalid or expired code")
	}

	var rec models.EmailVerificationCode
	if err := db.Where("email = ? AND purpose = ? AND used_at IS NULL AND expires_at > ?", normalizedEmail, string(purpose), time.Now()).
		Order("created_at DESC").First(&rec).Error; err != nil {
		return errors.New("invalid or expired code")
	}

	if rec.Attempts >= MaxVerificationAttempts {
		// Burn the code: too many wrong guesses.
		now := time.Now()
		_ = db.Model(&models.EmailVerificationCode{}).Where("id = ?", rec.ID).Update("used_at", &now).Error
		return errors.New("too many failed attempts, please request a new code")
	}

	if err := bcrypt.CompareHashAndPassword([]byte(rec.CodeHash), []byte(normalizedCode)); err != nil {
		// Atomically count the failed attempt so concurrent guesses cannot race
		// past the limit.
		db.Model(&models.EmailVerificationCode{}).
			Where("id = ? AND attempts < ?", rec.ID, MaxVerificationAttempts).
			UpdateColumn("attempts", gorm.Expr("attempts + 1"))
		return errors.New("invalid or expired code")
	}
	now := time.Now()
	if err := db.Model(&models.EmailVerificationCode{}).Where("id = ?", rec.ID).Update("used_at", &now).Error; err != nil {
		return err
	}
	return nil
}

func UpdateSMTPPassword(db *gorm.DB, setting *models.EmailSetting, newPassword string) error {
	enc, err := encryptString(newPassword)
	if err != nil {
		return err
	}
	setting.SMTPPassword = enc
	return nil
}

func UpdateResendAPIKey(db *gorm.DB, setting *models.EmailSetting, apiKey string) error {
	enc, err := encryptString(apiKey)
	if err != nil {
		return err
	}
	setting.ResendAPIKey = enc
	return nil
}

func UpdateResendWebhookSecret(db *gorm.DB, setting *models.EmailSetting, secret string) error {
	enc, err := encryptString(secret)
	if err != nil {
		return err
	}
	setting.ResendWebhookSecret = enc
	return nil
}

func UpdateAliMailClientSecret(db *gorm.DB, setting *models.EmailSetting, secret string) error {
	enc, err := encryptString(secret)
	if err != nil {
		return err
	}
	setting.AliMailClientSecret = enc
	return nil
}

func GetDecryptedResendAPIKey(setting *models.EmailSetting) (string, error) {
	if setting == nil {
		return "", errors.New("missing settings")
	}
	apiKey, err := decryptString(setting.ResendAPIKey)
	if err != nil {
		return "", err
	}
	apiKey = strings.TrimSpace(apiKey)
	if apiKey == "" {
		return "", errors.New("resend api key is not configured")
	}
	return apiKey, nil
}

func GetDecryptedAliMailClientSecret(setting *models.EmailSetting) (string, error) {
	if setting == nil {
		return "", errors.New("missing settings")
	}
	secret, err := decryptString(setting.AliMailClientSecret)
	if err != nil {
		return "", err
	}
	secret = strings.TrimSpace(secret)
	if secret == "" {
		return "", errors.New("alimail secret is not configured")
	}
	return secret, nil
}

// BuildReviewInviteEmail builds a Kavten-styled email inviting a verified buyer
// to rate the items in their order via a signed one-click link.
func BuildReviewInviteEmail(siteURL string, order models.Order, inviteURL string) (string, string, string) {
	name := strings.TrimSpace(order.CustomerName)
	if name == "" {
		name = "Builder"
	}
	esc := func(s string) string {
		r := strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", "\"", "&quot;")
		return r.Replace(s)
	}

	itemNames := make([]string, 0, len(order.Items))
	itemHTML := strings.Builder{}
	for _, it := range order.Items {
		title := ""
		if it.Product != nil && strings.TrimSpace(it.Product.Name) != "" {
			title = strings.TrimSpace(it.Product.Name)
		} else {
			title = fmt.Sprintf("Item #%d", it.ProductID)
		}
		itemNames = append(itemNames, title)
		itemHTML.WriteString("<li style=\"margin:6px 0;font-size:14px;color:#1f1b18;font-weight:600\">")
		itemHTML.WriteString(esc(title))
		itemHTML.WriteString("</li>")
	}

	firstItem := "your Kavten model"
	if len(itemNames) > 0 {
		firstItem = itemNames[0]
		if len(firstItem) > 64 {
			firstItem = firstItem[:64] + "..."
		}
	}

	subject := fmt.Sprintf("How is %s running? Share a verified review", firstItem)
	text := fmt.Sprintf(
		"Hi %s,\n\nThanks for ordering from Kavten (Order %s)!\n\nWe'd love to hear how your build is going. Because your order is verified, you can leave a Verified Buyer review in one click — no account required:\n\n%s\n\nItems in your order:\n- %s\n\nNeed tuning tips or want to show off your first start? Visit our Model Engine Forum anytime at %s/forum.\n\nHappy building,\nKavten — Working Model Engines & Community\n",
		name,
		order.OrderNumber,
		inviteURL,
		strings.Join(itemNames, "\n- "),
		strings.TrimRight(siteURL, "/"),
	)

	bodyHTML := fmt.Sprintf(
		"<p style=\"margin:0 0 14px 0;font-size:14px;color:#27272a\">Hi <strong>%s</strong>, thanks for your Kavten order <strong>%s</strong>! Your honest build review helps fellow enthusiasts pick the right model engine and tuning setup.</p>"+
			"<div style=\"background:#faf7f2;border:1px solid #e5ddd0;border-radius:12px;padding:14px 18px;margin:16px 0\">"+
			"<div style=\"font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#78716c;margin-bottom:6px\">Purchased Engine / Kit</div>"+
			"<ul style=\"margin:0;padding-left:18px\">%s</ul>"+
			"</div>"+
			"<div style=\"margin:22px 0;text-align:center\"><a href=\"%s\" style=\"display:inline-block;background:#c41e2f;color:#ffffff;text-decoration:none;font-weight:800;font-size:15px;padding:13px 28px;border-radius:10px\">★★★★★ &nbsp;Write Your Verified Review (No Login Needed)</a></div>"+
			"<p style=\"margin:12px 0 0 0;font-size:13px;color:#57534e;text-align:center\">This one-click verified buyer link stays active for 60 days. Need tuning help first? Reply to <a href=\"mailto:service@kavten.com\" style=\"color:#1d4ed8;font-weight:700\">service@kavten.com</a> or visit our <a href=\"%s/forum\" style=\"color:#c41e2f;font-weight:700\">Model Engine Forum</a>.</p>",
		esc(name),
		esc(order.OrderNumber),
		itemHTML.String(),
		esc(inviteURL),
		esc(strings.TrimRight(siteURL, "/")),
	)
	html := BuildKavtenEmailShell(siteURL, "VERIFIED REVIEW INVITE", fmt.Sprintf("How is your build going, %s?", name), "#c41e2f", bodyHTML)
	return subject, text, html
}
