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
	if _, hasID := opts.Headers["Message-ID"]; !hasID {
		msg.SetHeader("Message-ID", buildEmailMessageID(s.FromEmail))
	}
	msg.SetHeader("Date", time.Now().UTC().Format(time.RFC1123Z))

	if html != "" {
		if text == "" {
			text = stripHTMLToPlainText(html)
		}
		if text != "" {
			msg.SetBody("text/plain", text)
			msg.AddAlternative("text/html", html)
		} else {
			msg.SetBody("text/html", html)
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

	subject, text, html := BuildVerificationCodeEmail("https://kavten.com", purpose, code, expMin)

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
	subject, text, html := BuildWelcomeEmail("https://kavten.com", name)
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

// BuildVerificationCodeEmail builds a Kavten Workshop branded 6-digit verification code email.
func BuildVerificationCodeEmail(siteURL string, purpose VerificationPurpose, code string, expMin int) (string, string, string) {
	if expMin <= 0 {
		expMin = 10
	}
	base := strings.TrimRight(strings.TrimSpace(siteURL), "/")
	if base == "" {
		base = "https://kavten.com"
	}
	subject := "Your Kavten Verification Code"
	headline := "Verify Your Email Address"
	badge := "VERIFICATION CODE"
	intro := "Use the one-time 6-digit security code below to complete your sign-in or registration:"
	if purpose == PurposeReset || purpose == PurposeAdminReset {
		subject = "Reset Your Kavten Password"
		headline = "Password Reset Security Code"
		badge = "PASSWORD RESET"
		intro = "We received a request to reset your Kavten account password. Enter the 6-digit code below to continue:"
	} else if purpose == PurposeGuestReview {
		subject = "Verify Your Kavten Order to Post a Review"
		headline = "Verify Your Order for Review"
		badge = "VERIFIED REVIEW"
		intro = "Enter the 6-digit code below to confirm your purchase and publish your Verified Buyer review:"
	}

	text := fmt.Sprintf(
		"Kavten Model Engines\n\n%s\n\nYour verification code is: %s\n\nThis code expires in %d minutes.\nIf you did not request this, you can safely ignore this email.\n\nAfter-Sales & Support: service@kavten.com\nOrders & Wholesale: sales@kavten.com\n%s\n",
		headline, code, expMin, base,
	)
	bodyHTML := fmt.Sprintf(
		"<p style=\"margin:0 0 18px 0;font-size:14px;color:#3f3a34\">%s</p>"+
			"<div style=\"text-align:center;margin:20px 0\">"+
			"<div style=\"display:inline-block;background-color:#fbf7f0;border:2px solid #1f1b18;border-bottom:4px solid #1f1b18;border-radius:14px;padding:18px 34px\">"+
			"<div style=\"font-size:10px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#6b6156;margin-bottom:6px\">ONE-TIME SECURITY CODE</div>"+
			"<div style=\"font-size:34px;font-weight:900;letter-spacing:10px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#c8282b;padding-left:10px\">%s</div>"+
			"</div></div>"+
			"<div style=\"background-color:#fffbeb;border:1.5px solid #e7d39a;border-radius:12px;padding:12px 15px;font-size:13px;color:#5c4514;text-align:center\">This code expires in <strong>%d minutes</strong>. If you did not request this code, no action is needed.</div>",
		escapeHTML(intro), escapeHTML(code), expMin,
	)
	html := BuildKavtenEmailShell(base, badge, headline, "#1f1b18", bodyHTML)
	return subject, text, html
}

// BuildWelcomeEmail builds a Kavten Workshop branded welcome email for newly registered builders.
func BuildWelcomeEmail(siteURL string, displayName string) (string, string, string) {
	base := strings.TrimRight(strings.TrimSpace(siteURL), "/")
	if base == "" {
		base = "https://kavten.com"
	}
	name := strings.TrimSpace(displayName)
	if name == "" {
		name = "Builder"
	}
	subject := "Welcome to the Kavten Builders Club!"
	text := fmt.Sprintf(
		"Hi %s,\n\nWelcome to Kavten Model Engines! Your builder account is ready — you can now track your model engine shipments, share your builds and first-start videos in our Community Forum, and get direct tuning help from our technicians.\n\nExplore working model engines: %s/products\nVisit the Community Forum: %s/forum\n\nHappy building,\nKavten Model Engines\nAfter-Sales & Tech Support: service@kavten.com\nPre-Sales & Wholesale: sales@kavten.com\n",
		name, base, base,
	)
	bodyHTML := fmt.Sprintf(
		"<p style=\"margin:0 0 12px 0\">Hi <strong>%s</strong>,</p>"+
			"<p style=\"margin:0 0 16px 0\">Welcome to the <strong>Kavten Builders Club</strong>! Your account is all set and ready for your next miniature engine build.</p>"+
			"<table role=\"presentation\" width=\"100%%\" cellpadding=\"0\" cellspacing=\"0\" style=\"margin:16px 0\">"+
			"<tr><td style=\"padding:10px 14px;background-color:#fbf7f0;border:1.5px solid #dfd4c0;border-radius:12px\">"+
			"<div style=\"font-size:12px;font-weight:800;color:#c8282b;margin-bottom:6px;text-transform:uppercase;letter-spacing:0.06em\">What You Can Do Right Now</div>"+
			"<div style=\"font-size:13px;color:#3f3a34;line-height:1.75\">"+
			"&#8226; <strong>Track Orders Live</strong> — Follow bench QC, carrier handoff, and door-to-door delivery.<br/>"+
			"&#8226; <strong>Join the Model Engine Forum</strong> — Share first-start clips, carburetor tips, and custom stands.<br/>"+
			"&#8226; <strong>Direct Workshop Support</strong> — Reach technicians anytime at <a href=\"mailto:service@kavten.com\" style=\"color:#1d4ed8;font-weight:700;text-decoration:none\">service@kavten.com</a>."+
			"</div></td></tr></table>"+
			"<div style=\"margin:20px 0 6px 0;text-align:center\">%s&nbsp;&nbsp;%s</div>",
		escapeHTML(name),
		renderKavtenPillButton(base+"/products", "Explore Model Engines →", "primary"),
		renderKavtenPillButton(base+"/forum", "Visit Community Forum", "outline"),
	)
	html := BuildKavtenEmailShell(base, "BUILDERS CLUB", fmt.Sprintf("Welcome to Kavten, %s!", name), "#c8282b", bodyHTML)
	return subject, text, html
}

// BuildReviewInviteEmail builds a Kavten Workshop branded email inviting a verified buyer
// to rate the items in their order via a signed one-click link, complete with product thumbnails.
func BuildReviewInviteEmail(siteURL string, order models.Order, inviteURL string) (string, string, string) {
	base := strings.TrimRight(strings.TrimSpace(siteURL), "/")
	if base == "" {
		base = "https://kavten.com"
	}
	name := strings.TrimSpace(order.CustomerName)
	if name == "" {
		name = "Builder"
	}

	itemNames := make([]string, 0, len(order.Items))
	var cardsHTML strings.Builder
	cardsHTML.WriteString("<div style=\"margin:18px 0;border:2px solid #1f1b18;border-radius:14px;overflow:hidden;background-color:#ffffff\">")
	cardsHTML.WriteString("<div style=\"background-color:#fbf7f0;padding:10px 16px;border-bottom:1.5px solid #e7dcc9;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#1f1b18\">Engines &amp; Kits in Your Order</div>")
	cardsHTML.WriteString("<table role=\"presentation\" width=\"100%%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-collapse:collapse\">")
	for idx, it := range order.Items {
		title := fmt.Sprintf("Item #%d", it.ProductID)
		sku := fmt.Sprintf("PID-%d", it.ProductID)
		if it.Product != nil {
			if strings.TrimSpace(it.Product.Name) != "" {
				title = strings.TrimSpace(it.Product.Name)
			}
			if strings.TrimSpace(it.Product.SKU) != "" {
				sku = strings.TrimSpace(it.Product.SKU)
			}
		}
		itemNames = append(itemNames, title)
		imgURL := resolveProductImageURL(base, it.Product)
		topBorder := ""
		if idx > 0 {
			topBorder = "border-top:1px solid #eee5d6;"
		}
		cardsHTML.WriteString("<tr>")
		cardsHTML.WriteString(fmt.Sprintf("<td width=\"74\" style=\"padding:11px 0 11px 14px;%svertical-align:middle\"><div style=\"width:58px;height:58px;border:1.5px solid #e6dcc9;border-radius:10px;background-color:#faf5ec;overflow:hidden\"><img src=\"%s\" alt=\"%s\" width=\"58\" height=\"58\" style=\"display:block;width:58px;height:58px;object-fit:contain;border:0\" /></div></td>", topBorder, escapeAttr(imgURL), escapeAttr(title)))
		cardsHTML.WriteString(fmt.Sprintf("<td style=\"padding:11px 14px;%svertical-align:middle\"><div style=\"font-size:13px;font-weight:800;color:#1f1b18;line-height:1.35\">%s</div><div style=\"font-size:11px;color:#6b6156;margin-top:3px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace\">SKU: %s</div></td>", topBorder, escapeHTML(title), escapeHTML(sku)))
		cardsHTML.WriteString("</tr>")
	}
	cardsHTML.WriteString("</table></div>")

	firstItem := "your Kavten model"
	if len(itemNames) > 0 {
		firstItem = itemNames[0]
		if len(firstItem) > 64 {
			firstItem = firstItem[:64] + "..."
		}
	}

	subject := fmt.Sprintf("How is %s running? Share a verified review", firstItem)
	text := fmt.Sprintf(
		"Hi %s,\n\nThanks for ordering from Kavten (Order %s)!\n\nWe'd love to hear how your build is going. Because your order is verified, you can leave a Verified Buyer review in one click — no account required:\n\n%s\n\nItems in your order:\n- %s\n\nNeed tuning tips or want to show off your first start? Visit our Model Engine Forum anytime at %s/forum.\n\nHappy building,\nKavten Model Engines\nAfter-Sales & Tech Support: service@kavten.com\nPre-Sales & Wholesale: sales@kavten.com\n",
		name,
		order.OrderNumber,
		inviteURL,
		strings.Join(itemNames, "\n- "),
		base,
	)

	bodyHTML := fmt.Sprintf(
		"<p style=\"margin:0 0 12px 0\">Hi <strong>%s</strong>,</p>"+
			"<p style=\"margin:0 0 14px 0\">Thanks again for your Kavten order <strong>%s</strong>! Fellow builders love seeing real bench feedback, assembly notes, and first-start impressions before choosing their next engine.</p>"+
			"%s"+
			"<div style=\"background-color:#fffbeb;border:2px solid #1f1b18;border-radius:14px;padding:18px 16px;margin:18px 0;text-align:center\">"+
			"<div style=\"font-size:24px;letter-spacing:6px;color:#eab308;margin-bottom:8px\">&#9733;&#9733;&#9733;&#9733;&#9733;</div>"+
			"<div style=\"font-size:14px;font-weight:800;color:#1f1b18;margin-bottom:14px\">Rate your build in 30 seconds — no login needed</div>"+
			"%s"+
			"<div style=\"font-size:11px;color:#6b6156;margin-top:10px\">Verified Buyer badge included automatically · Link valid for 60 days</div>"+
			"</div>"+
			"<p style=\"margin:10px 0 0 0;font-size:13px;color:#5c5349;text-align:center\">Need tuning or startup help before reviewing? Write to <a href=\"mailto:service@kavten.com\" style=\"color:#1d4ed8;font-weight:700;text-decoration:none\">service@kavten.com</a> or post in the <a href=\"%s/forum\" style=\"color:#c8282b;font-weight:700;text-decoration:none\">Model Engine Forum</a>.</p>",
		escapeHTML(name),
		escapeHTML(order.OrderNumber),
		cardsHTML.String(),
		renderKavtenPillButton(inviteURL, "Write Your Verified Review →", "primary"),
		escapeAttr(base),
	)
	html := BuildKavtenEmailShell(base, "VERIFIED REVIEW INVITE", fmt.Sprintf("How is your build going, %s?", name), "#c8282b", bodyHTML)
	return subject, text, html
}
