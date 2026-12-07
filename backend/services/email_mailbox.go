package services

import (
	"bytes"
	"context"
	"crypto/tls"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"mime"
	"net"
	"sort"
	"strconv"
	"strings"
	"time"

	"kavten-backend/models"

	"github.com/emersion/go-imap"
	"github.com/emersion/go-imap/client"
	"github.com/emersion/go-message"
	_ "github.com/emersion/go-message/charset"
	"github.com/emersion/go-message/mail"
	"golang.org/x/text/encoding/simplifiedchinese"
	"golang.org/x/text/encoding/traditionalchinese"
	"gopkg.in/gomail.v2"
	"gorm.io/gorm"
)

func init() {
	// Register Chinese encodings (GBK, GB18030, GB2312, Big5) so QQ/AliMail/163 Chinese subjects & bodies decode cleanly.
	message.CharsetReader = func(charset string, input io.Reader) (io.Reader, error) {
		switch strings.ToLower(strings.TrimSpace(charset)) {
		case "gbk", "gb2312", "cp936", "x-gbk":
			return simplifiedchinese.GBK.NewDecoder().Reader(input), nil
		case "gb18030":
			return simplifiedchinese.GB18030.NewDecoder().Reader(input), nil
		case "big5":
			return traditionalchinese.Big5.NewDecoder().Reader(input), nil
		default:
			return input, nil
		}
	}
}

func decodeRFC2047(s string) string {
	if s == "" {
		return ""
	}
	dec := mime.WordDecoder{
		CharsetReader: func(charset string, input io.Reader) (io.Reader, error) {
			switch strings.ToLower(strings.TrimSpace(charset)) {
			case "gbk", "gb2312", "cp936", "x-gbk":
				return simplifiedchinese.GBK.NewDecoder().Reader(input), nil
			case "gb18030":
				return simplifiedchinese.GB18030.NewDecoder().Reader(input), nil
			case "big5":
				return traditionalchinese.Big5.NewDecoder().Reader(input), nil
			default:
				return input, nil
			}
		},
	}
	out, err := dec.DecodeHeader(s)
	if err != nil {
		return s
	}
	return out
}

// EnsureDefaultEmailAccounts idempotently seeds sales@kavten.com & service@kavten.com
// with sensible mail.vcocncspare.com IMAP/SMTP defaults and QQ forwarding to 836644146@qq.com.
func EnsureDefaultEmailAccounts(db *gorm.DB) {
	if db == nil || !db.Migrator().HasTable(&models.EmailAccount{}) {
		return
	}
	defaults := []models.EmailAccount{
		{
			Name:           "销售与订单 (Sales)",
			Role:           "sales",
			BadgeColor:     "#dc2626",
			Email:          "sales@kavten.com",
			DisplayName:    "Kavten Sales",
			ReplyTo:        "sales@kavten.com",
			Provider:       "imap_smtp",
			SMTPHost:       "mail.vcocncspare.com",
			SMTPPort:       465,
			SMTPUsername:   "sales@kavten.com",
			SMTPTLSMode:    "ssl",
			IMAPHost:       "mail.vcocncspare.com",
			IMAPPort:       993,
			IMAPUsername:   "sales@kavten.com",
			IMAPTLS:        true,
			ForwardEnabled: true,
			ForwardTo:      "836644146@qq.com",
			ForwardPrefix:  "[Kavten 销售 sales@]",
			SignatureHTML:  "<p style=\"margin:16px 0 0;font-size:13px;color:#4b5563\">Best regards,<br/><strong>Kavten Sales Team</strong><br/>Pre-sales, Orders &amp; Wholesale: <a href=\"mailto:sales@kavten.com\">sales@kavten.com</a><br/>After-sales &amp; Tech Support: <a href=\"mailto:service@kavten.com\">service@kavten.com</a><br/>Website: <a href=\"https://kavten.com\">https://kavten.com</a></p>",
			SignatureText:  "\n--\nBest regards,\nKavten Sales Team\nPre-sales & Orders: sales@kavten.com\nAfter-sales & Tech Support: service@kavten.com\nhttps://kavten.com",
			IsDefault:      true,
			IsActive:       true,
			SortOrder:      1,
		},
		{
			Name:           "售后与客服 (Service)",
			Role:           "service",
			BadgeColor:     "#2563eb",
			Email:          "service@kavten.com",
			DisplayName:    "Kavten Support",
			ReplyTo:        "service@kavten.com",
			Provider:       "imap_smtp",
			SMTPHost:       "mail.vcocncspare.com",
			SMTPPort:       465,
			SMTPUsername:   "service@kavten.com",
			SMTPTLSMode:    "ssl",
			IMAPHost:       "mail.vcocncspare.com",
			IMAPPort:       993,
			IMAPUsername:   "service@kavten.com",
			IMAPTLS:        true,
			ForwardEnabled: true,
			ForwardTo:      "836644146@qq.com",
			ForwardPrefix:  "[Kavten 客服 service@]",
			SignatureHTML:  "<p style=\"margin:16px 0 0;font-size:13px;color:#4b5563\">Best regards,<br/><strong>Kavten Technical Support &amp; After-Sales</strong><br/>Shipping, Manuals &amp; Warranty: <a href=\"mailto:service@kavten.com\">service@kavten.com</a><br/>Orders &amp; Wholesale: <a href=\"mailto:sales@kavten.com\">sales@kavten.com</a><br/>PDF Manuals Library: <a href=\"https://kavten.com/manuals\">https://kavten.com/manuals</a></p>",
			SignatureText:  "\n--\nBest regards,\nKavten Technical Support & After-Sales\nShipping, Manuals & Warranty: service@kavten.com\nOrders & Wholesale: sales@kavten.com\nPDF Manuals: https://kavten.com/manuals",
			IsDefault:      false,
			IsActive:       true,
			SortOrder:      2,
		},
	}

	var existingCount int64
	db.Model(&models.EmailAccount{}).Count(&existingCount)
	if existingCount == 0 {
		for _, acct := range defaults {
			_ = db.Create(&acct).Error
		}
	}

	// Ensure default admin order & contact notification recipients point to 836644146@qq.com if still empty
	if s, err := GetOrCreateEmailSetting(db); err == nil && s != nil {
		changed := false
		if strings.TrimSpace(s.OrderNotificationEmails) == "" {
			s.OrderNotificationEmails = "836644146@qq.com"
			s.OrderPaidNotificationsEnabled = true
			s.OrderCreatedNotificationsEnabled = true
			s.OrderNotificationsEnabled = true
			changed = true
		}
		if strings.TrimSpace(s.ContactNotificationEmails) == "" {
			s.ContactNotificationEmails = "836644146@qq.com"
			s.ContactNotificationsEnabled = true
			changed = true
		}
		if changed {
			_ = db.Save(s).Error
		}
	}
}

func ListEmailAccounts(db *gorm.DB) ([]models.EmailAccount, error) {
	EnsureDefaultEmailAccounts(db)
	var rows []models.EmailAccount
	err := db.Order("sort_order ASC, id ASC").Find(&rows).Error
	return rows, err
}

func GetEmailAccountByID(db *gorm.DB, id uint) (*models.EmailAccount, error) {
	var acct models.EmailAccount
	if err := db.First(&acct, id).Error; err != nil {
		return nil, err
	}
	return &acct, nil
}

func isAccountConfigured(a *models.EmailAccount) bool {
	if a == nil || !a.IsActive || strings.TrimSpace(a.Email) == "" {
		return false
	}
	if strings.EqualFold(a.Provider, "alimail") {
		return strings.TrimSpace(a.AliMailClientID) != "" && strings.TrimSpace(a.AliMailClientSecret) != ""
	}
	return strings.TrimSpace(a.SMTPHost) != "" && strings.TrimSpace(a.SMTPPassword) != ""
}

// ResolveOutboundAccount picks the best active & configured EmailAccount by explicit accountID or role ("sales"|"service").
func ResolveOutboundAccount(db *gorm.DB, accountID uint, role string) *models.EmailAccount {
	if db == nil || !db.Migrator().HasTable(&models.EmailAccount{}) {
		return nil
	}
	if accountID > 0 {
		var a models.EmailAccount
		if err := db.First(&a, accountID).Error; err == nil && isAccountConfigured(&a) {
			return &a
		}
	}
	var all []models.EmailAccount
	if err := db.Where("is_active = ?", true).Order("is_default DESC, sort_order ASC, id ASC").Find(&all).Error; err != nil {
		return nil
	}
	role = strings.ToLower(strings.TrimSpace(role))
	if role != "" {
		for i := range all {
			if strings.EqualFold(all[i].Role, role) && isAccountConfigured(&all[i]) {
				return &all[i]
			}
		}
	}
	for i := range all {
		if isAccountConfigured(&all[i]) {
			return &all[i]
		}
	}
	return nil
}

// IsEmailDeliveryReady returns true if EITHER a configured EmailAccount exists OR legacy email_settings is enabled.
func IsEmailDeliveryReady(db *gorm.DB) bool {
	if ResolveOutboundAccount(db, 0, "") != nil {
		return true
	}
	if s, err := GetOrCreateEmailSetting(db); err == nil && s != nil && s.Enabled {
		return true
	}
	return false
}

// EncryptEmailSecret wraps internal encryptString for controllers.
func EncryptEmailSecret(plain string) (string, error) {
	return encryptString(strings.TrimSpace(plain))
}

func decryptAccountSecrets(a *models.EmailAccount) (smtpPass, imapPass, aliSecret string, err error) {
	if strings.TrimSpace(a.SMTPPassword) != "" {
		smtpPass, err = decryptString(a.SMTPPassword)
		if err != nil {
			return "", "", "", err
		}
	}
	if strings.TrimSpace(a.IMAPPassword) != "" {
		imapPass, err = decryptString(a.IMAPPassword)
		if err != nil {
			return "", "", "", err
		}
	} else {
		imapPass = smtpPass
	}
	if strings.TrimSpace(a.AliMailClientSecret) != "" {
		aliSecret, err = decryptString(a.AliMailClientSecret)
		if err != nil {
			return "", "", "", err
		}
	}
	return smtpPass, imapPass, aliSecret, nil
}

// ==================== IMAP CONNECTION HELPERS ====================

func dialIMAP(ctx context.Context, a *models.EmailAccount) (*client.Client, error) {
	host := strings.TrimSpace(a.IMAPHost)
	if host == "" {
		host = strings.TrimSpace(a.SMTPHost)
	}
	if host == "" {
		return nil, errors.New("IMAP host is not configured")
	}
	port := a.IMAPPort
	if port <= 0 {
		if a.IMAPTLS {
			port = 993
		} else {
			port = 143
		}
	}
	_, imapPass, _, err := decryptAccountSecrets(a)
	if err != nil {
		return nil, err
	}
	user := strings.TrimSpace(a.IMAPUsername)
	if user == "" {
		user = strings.TrimSpace(a.SMTPUsername)
	}
	if user == "" {
		user = strings.TrimSpace(a.Email)
	}
	if user == "" || imapPass == "" {
		return nil, errors.New("IMAP username and password are required")
	}

	addr := net.JoinHostPort(host, strconv.Itoa(port))
	dialer := &net.Dialer{Timeout: 15 * time.Second}
	if deadline, ok := ctx.Deadline(); ok {
		dialer.Deadline = deadline
	}

	var c *client.Client
	if a.IMAPTLS || port == 993 {
		tlsCfg := &tls.Config{ServerName: host, MinVersion: tls.VersionTLS12}
		c, err = client.DialWithDialerTLS(dialer, addr, tlsCfg)
	} else {
		c, err = client.DialWithDialer(dialer, addr)
		if err == nil {
			_ = c.StartTLS(&tls.Config{ServerName: host, MinVersion: tls.VersionTLS12})
		}
	}
	if err != nil {
		return nil, fmt.Errorf("IMAP connect failed (%s): %w", addr, err)
	}
	if err := c.Login(user, imapPass); err != nil {
		_ = c.Logout()
		return nil, fmt.Errorf("IMAP login failed for %s: %w", user, err)
	}
	return c, nil
}

// ==================== WEBMAIL DATA STRUCTURES ====================

type WebmailFolder struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Label    string `json:"label"`
	Role     string `json:"role"` // inbox | sent | drafts | junk | trash | archive | custom
	Total    uint32 `json:"total"`
	Unread   uint32 `json:"unread"`
}

type WebmailMessageSummary struct {
	ID             string   `json:"id"` // UID string for IMAP, or AliMail message ID
	UID            uint32   `json:"uid,omitempty"`
	AccountID      uint     `json:"account_id"`
	AccountEmail   string   `json:"account_email"`
	AccountName    string   `json:"account_name"`
	AccountRole    string   `json:"account_role"`
	AccountColor   string   `json:"account_color"`
	Folder         string   `json:"folder"`
	Subject        string   `json:"subject"`
	FromName       string   `json:"from_name"`
	FromEmail      string   `json:"from_email"`
	To             []string `json:"to"`
	CC             []string `json:"cc,omitempty"`
	Date           string   `json:"date"`
	Timestamp      int64    `json:"timestamp"`
	IsRead         bool     `json:"is_read"`
	IsStarred      bool     `json:"is_starred"`
	HasAttachments bool     `json:"has_attachments"`
	MessageID      string   `json:"message_id,omitempty"`
	Size           uint32   `json:"size,omitempty"`
}

type WebmailAttachmentMeta struct {
	ID          string `json:"id"`
	Filename    string `json:"filename"`
	ContentType string `json:"content_type"`
	Size        int    `json:"size"`
}

type WebmailMessageDetail struct {
	WebmailMessageSummary
	ReplyTo     string                  `json:"reply_to,omitempty"`
	TextBody    string                  `json:"text_body"`
	HTMLBody    string                  `json:"html_body"`
	Attachments []WebmailAttachmentMeta `json:"attachments"`
}

type AccountEmailAttachment struct {
	Filename    string
	ContentType string
	Data        []byte
}

type AccountSendRequest struct {
	To              []string
	CC              []string
	BCC             []string
	ReplyTo         string
	InReplyTo       string
	References      string
	Subject         string
	Text            string
	HTML            string
	AppendSignature bool
	Headers         map[string]string
	Attachments     []AccountEmailAttachment
}

func classifyFolder(name string, attrs []string) (role string, label string) {
	lower := strings.ToLower(strings.TrimSpace(name))
	for _, a := range attrs {
		switch strings.ToLower(a) {
		case "\\sent":
			return "sent", "已发送"
		case "\\drafts":
			return "drafts", "草稿箱"
		case "\\trash":
			return "trash", "回收站"
		case "\\junk":
			return "junk", "垃圾邮件"
		case "\\archive":
			return "archive", "归档"
		}
	}
	switch {
	case lower == "inbox":
		return "inbox", "收件箱"
	case strings.Contains(lower, "sent") || strings.Contains(name, "已发送"):
		return "sent", "已发送"
	case strings.Contains(lower, "draft") || strings.Contains(name, "草稿"):
		return "drafts", "草稿箱"
	case strings.Contains(lower, "trash") || strings.Contains(lower, "deleted") || strings.Contains(name, "已删除") || strings.Contains(name, "回收"):
		return "trash", "回收站"
	case strings.Contains(lower, "junk") || strings.Contains(lower, "spam") || strings.Contains(name, "垃圾"):
		return "junk", "垃圾邮件"
	default:
		return "custom", name
	}
}

func folderSortRank(role string) int {
	switch role {
	case "inbox":
		return 0
	case "sent":
		return 1
	case "drafts":
		return 2
	case "junk":
		return 3
	case "trash":
		return 4
	case "archive":
		return 5
	default:
		return 10
	}
}

// ListAccountFolders lists IMAP (or AliMail) folders with real total & unread counts.
func ListAccountFolders(ctx context.Context, a *models.EmailAccount) ([]WebmailFolder, error) {
	if !isAccountConfigured(a) {
		return []WebmailFolder{
			{ID: "INBOX", Name: "INBOX", Label: "收件箱", Role: "inbox"},
			{ID: "Sent", Name: "Sent", Label: "已发送", Role: "sent"},
			{ID: "Drafts", Name: "Drafts", Label: "草稿箱", Role: "drafts"},
			{ID: "Trash", Name: "Trash", Label: "回收站", Role: "trash"},
		}, nil
	}
	if strings.EqualFold(a.Provider, "alimail") {
		return []WebmailFolder{
			{ID: "2", Name: "INBOX", Label: "收件箱", Role: "inbox"},
			{ID: "3", Name: "Sent", Label: "已发送", Role: "sent"},
			{ID: "1", Name: "Drafts", Label: "草稿箱", Role: "drafts"},
			{ID: "5", Name: "Junk", Label: "垃圾邮件", Role: "junk"},
			{ID: "6", Name: "Trash", Label: "回收站", Role: "trash"},
		}, nil
	}

	c, err := dialIMAP(ctx, a)
	if err != nil {
		return nil, err
	}
	defer c.Logout()

	mailboxes := make(chan *imap.MailboxInfo, 32)
	done := make(chan error, 1)
	go func() {
		done <- c.List("", "*", mailboxes)
	}()

	var infos []*imap.MailboxInfo
	for m := range mailboxes {
		infos = append(infos, m)
	}
	if err := <-done; err != nil {
		return nil, err
	}

	out := make([]WebmailFolder, 0, len(infos))
	for _, info := range infos {
		skip := false
		for _, attr := range info.Attributes {
			if strings.EqualFold(attr, "\\Noselect") {
				skip = true
				break
			}
		}
		if skip {
			continue
		}
		role, label := classifyFolder(info.Name, info.Attributes)
		f := WebmailFolder{
			ID:    info.Name,
			Name:  info.Name,
			Label: label,
			Role:  role,
		}
		if st, err := c.Status(info.Name, []imap.StatusItem{imap.StatusMessages, imap.StatusUnseen}); err == nil && st != nil {
			f.Total = st.Messages
			f.Unread = st.Unseen
		}
		out = append(out, f)
	}
	sort.SliceStable(out, func(i, j int) bool {
		ri, rj := folderSortRank(out[i].Role), folderSortRank(out[j].Role)
		if ri != rj {
			return ri < rj
		}
		return out[i].Name < out[j].Name
	})
	return out, nil
}

func formatImapAddress(addrs []*imap.Address) (name, email string) {
	if len(addrs) == 0 || addrs[0] == nil {
		return "", ""
	}
	a := addrs[0]
	name = strings.TrimSpace(decodeRFC2047(a.PersonalName))
	if a.MailboxName != "" && a.HostName != "" {
		email = fmt.Sprintf("%s@%s", a.MailboxName, a.HostName)
	}
	return name, email
}

func formatImapAddressList(addrs []*imap.Address) []string {
	out := make([]string, 0, len(addrs))
	for _, a := range addrs {
		if a == nil || a.MailboxName == "" || a.HostName == "" {
			continue
		}
		addr := fmt.Sprintf("%s@%s", a.MailboxName, a.HostName)
		name := strings.TrimSpace(decodeRFC2047(a.PersonalName))
		if name != "" {
			out = append(out, fmt.Sprintf("%s <%s>", name, addr))
		} else {
			out = append(out, addr)
		}
	}
	return out
}

func hasAttachmentInBodyStructure(bs *imap.BodyStructure) bool {
	if bs == nil {
		return false
	}
	if strings.EqualFold(bs.Disposition, "attachment") {
		return true
	}
	if fn, err := bs.Filename(); err == nil && strings.TrimSpace(fn) != "" {
		if !strings.EqualFold(bs.MIMEType, "text") {
			return true
		}
	}
	for _, part := range bs.Parts {
		if hasAttachmentInBodyStructure(part) {
			return true
		}
	}
	return false
}

// ListAccountMessages lists paginated newest-first messages from one mailbox folder.
func ListAccountMessages(ctx context.Context, a *models.EmailAccount, folder string, page, pageSize int, searchQuery string, unreadOnly bool) ([]WebmailMessageSummary, uint32, error) {
	if !isAccountConfigured(a) {
		return []WebmailMessageSummary{}, 0, nil
	}
	if page < 1 {
		page = 1
	}
	if pageSize <= 0 || pageSize > 50 {
		pageSize = 25
	}
	if strings.TrimSpace(folder) == "" {
		folder = "INBOX"
	}

	if strings.EqualFold(a.Provider, "alimail") {
		return listAliMailAccountMessages(ctx, a, folder, pageSize, searchQuery, unreadOnly)
	}

	c, err := dialIMAP(ctx, a)
	if err != nil {
		return nil, 0, err
	}
	defer c.Logout()

	mbox, err := c.Select(folder, true)
	if err != nil {
		return nil, 0, fmt.Errorf("failed to select folder %s: %w", folder, err)
	}
	if mbox.Messages == 0 {
		return []WebmailMessageSummary{}, 0, nil
	}

	var uids []uint32
	q := strings.TrimSpace(searchQuery)
	if q != "" || unreadOnly {
		crit := imap.NewSearchCriteria()
		if unreadOnly {
			crit.WithoutFlags = []string{imap.SeenFlag}
		}
		if q != "" {
			crit.Text = []string{q}
		}
		uids, err = c.UidSearch(crit)
		if err != nil {
			// Fallback to full sequence fetch if server rejects TEXT search
			uids = nil
		}
	}

	seqSet := new(imap.SeqSet)
	var total uint32
	useUID := false
	if len(uids) > 0 {
		useUID = true
		sort.Slice(uids, func(i, j int) bool { return uids[i] > uids[j] })
		total = uint32(len(uids))
		start := (page - 1) * pageSize
		if start >= len(uids) {
			return []WebmailMessageSummary{}, total, nil
		}
		end := start + pageSize
		if end > len(uids) {
			end = len(uids)
		}
		for _, u := range uids[start:end] {
			seqSet.AddNum(u)
		}
	} else if q != "" || unreadOnly {
		return []WebmailMessageSummary{}, 0, nil
	} else {
		total = mbox.Messages
		if total == 0 {
			return []WebmailMessageSummary{}, 0, nil
		}
		offset := uint32((page - 1) * pageSize)
		if offset >= total {
			return []WebmailMessageSummary{}, total, nil
		}
		to := total - offset
		var from uint32 = 1
		if to > uint32(pageSize) {
			from = to - uint32(pageSize) + 1
		}
		seqSet.AddRange(from, to)
	}

	items := []imap.FetchItem{imap.FetchEnvelope, imap.FetchFlags, imap.FetchUid, imap.FetchRFC822Size, imap.FetchBodyStructure}
	messages := make(chan *imap.Message, pageSize)
	done := make(chan error, 1)
	go func() {
		if useUID {
			done <- c.UidFetch(seqSet, items, messages)
		} else {
			done <- c.Fetch(seqSet, items, messages)
		}
	}()

	out := make([]WebmailMessageSummary, 0, pageSize)
	for msg := range messages {
		if msg == nil || msg.Envelope == nil {
			continue
		}
		fromName, fromEmail := formatImapAddress(msg.Envelope.From)
		isRead := false
		isStarred := false
		for _, fl := range msg.Flags {
			if fl == imap.SeenFlag {
				isRead = true
			}
			if fl == imap.FlaggedFlag {
				isStarred = true
			}
		}
		dt := msg.Envelope.Date
		if dt.IsZero() {
			dt = time.Now()
		}
		subj := strings.TrimSpace(decodeRFC2047(msg.Envelope.Subject))
		if subj == "" {
			subj = "(无主题)"
		}
		out = append(out, WebmailMessageSummary{
			ID:             strconv.FormatUint(uint64(msg.Uid), 10),
			UID:            msg.Uid,
			AccountID:      a.ID,
			AccountEmail:   a.Email,
			AccountName:    a.Name,
			AccountRole:    a.Role,
			AccountColor:   a.BadgeColor,
			Folder:         folder,
			Subject:        subj,
			FromName:       fromName,
			FromEmail:      fromEmail,
			To:             formatImapAddressList(msg.Envelope.To),
			CC:             formatImapAddressList(msg.Envelope.Cc),
			Date:           dt.UTC().Format(time.RFC3339),
			Timestamp:      dt.Unix(),
			IsRead:         isRead,
			IsStarred:      isStarred,
			HasAttachments: hasAttachmentInBodyStructure(msg.BodyStructure),
			MessageID:      msg.Envelope.MessageId,
			Size:           msg.Size,
		})
	}
	if err := <-done; err != nil {
		return nil, 0, err
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Timestamp > out[j].Timestamp })
	return out, total, nil
}

func listAliMailAccountMessages(ctx context.Context, a *models.EmailAccount, folder string, pageSize int, q string, unreadOnly bool) ([]WebmailMessageSummary, uint32, error) {
	_, _, sec, err := decryptAccountSecrets(a)
	if err != nil {
		return nil, 0, err
	}
	cli, err := NewAliMailClient(a.AliMailEndpoint, a.AliMailClientID, sec)
	if err != nil {
		return nil, 0, err
	}
	fid := folder
	switch strings.ToLower(folder) {
	case "inbox", "":
		fid = "2"
	case "sent":
		fid = "3"
	case "drafts":
		fid = "1"
	case "junk":
		fid = "5"
	case "trash":
		fid = "6"
	}
	raw, err := cli.ListMessages(ctx, a.Email, fid, "", pageSize)
	if err != nil {
		return nil, 0, err
	}
	var list []interface{}
	if v, ok := raw["messages"].([]interface{}); ok {
		list = v
	}
	out := make([]WebmailMessageSummary, 0, len(list))
	ql := strings.ToLower(strings.TrimSpace(q))
	for _, it := range list {
		m, ok := it.(map[string]interface{})
		if !ok {
			continue
		}
		isRead, _ := m["isRead"].(bool)
		if unreadOnly && isRead {
			continue
		}
		subj, _ := m["subject"].(string)
		fromEmail := ""
		fromName := ""
		if fm, ok := m["from"].(map[string]interface{}); ok {
			fromEmail, _ = fm["email"].(string)
			fromName, _ = fm["name"].(string)
		}
		if ql != "" && !strings.Contains(strings.ToLower(subj+" "+fromEmail+" "+fromName), ql) {
			continue
		}
		idStr, _ := m["id"].(string)
		dtStr, _ := m["sentDateTime"].(string)
		ts := time.Now().Unix()
		if parsed, e := time.Parse(time.RFC3339, dtStr); e == nil {
			ts = parsed.Unix()
		}
		hasAtt, _ := m["hasAttachments"].(bool)
		out = append(out, WebmailMessageSummary{
			ID:             idStr,
			AccountID:      a.ID,
			AccountEmail:   a.Email,
			AccountName:    a.Name,
			AccountRole:    a.Role,
			AccountColor:   a.BadgeColor,
			Folder:         folder,
			Subject:        fallbackStr(subj, "(无主题)"),
			FromName:       fromName,
			FromEmail:      fromEmail,
			Date:           dtStr,
			Timestamp:      ts,
			IsRead:         isRead,
			HasAttachments: hasAtt,
		})
	}
	return out, uint32(len(out)), nil
}

// parseRawRFC822 parses an RFC822 message into text, html, and attachments.
func parseRawRFC822(r io.Reader) (textBody, htmlBody, replyTo string, attachments []AccountEmailAttachment, err error) {
	mr, err := mail.CreateReader(r)
	if err != nil {
		// Fallback raw read
		b, _ := io.ReadAll(io.LimitReader(r, 2<<20))
		return string(b), "", "", nil, nil
	}
	if rt, e := mr.Header.AddressList("Reply-To"); e == nil && len(rt) > 0 {
		replyTo = rt[0].Address
	}
	for {
		p, perr := mr.NextPart()
		if perr == io.EOF {
			break
		}
		if perr != nil {
			break
		}
		switch h := p.Header.(type) {
		case *mail.InlineHeader:
			ct, _, _ := h.ContentType()
			b, _ := io.ReadAll(io.LimitReader(p.Body, 4<<20))
			if strings.EqualFold(ct, "text/html") {
				if htmlBody == "" {
					htmlBody = string(b)
				} else {
					htmlBody += "\n" + string(b)
				}
			} else if strings.HasPrefix(strings.ToLower(ct), "text/") {
				if textBody == "" {
					textBody = string(b)
				} else {
					textBody += "\n" + string(b)
				}
			}
		case *mail.AttachmentHeader:
			fn, _ := h.Filename()
			fn = decodeRFC2047(fn)
			if strings.TrimSpace(fn) == "" {
				fn = fmt.Sprintf("attachment-%d", len(attachments)+1)
			}
			ct, _, _ := h.ContentType()
			b, _ := io.ReadAll(io.LimitReader(p.Body, 20<<20))
			attachments = append(attachments, AccountEmailAttachment{
				Filename:    fn,
				ContentType: fallbackStr(ct, "application/octet-stream"),
				Data:        b,
			})
		}
	}
	return textBody, htmlBody, replyTo, attachments, nil
}

// GetAccountMessageDetail loads a full message (HTML, text, attachments metadata) and marks it read.
func GetAccountMessageDetail(ctx context.Context, a *models.EmailAccount, folder, msgID string) (*WebmailMessageDetail, []AccountEmailAttachment, error) {
	if !isAccountConfigured(a) {
		return nil, nil, errors.New("mailbox account is not configured")
	}
	if strings.TrimSpace(folder) == "" {
		folder = "INBOX"
	}
	if strings.EqualFold(a.Provider, "alimail") {
		_, _, sec, err := decryptAccountSecrets(a)
		if err != nil {
			return nil, nil, err
		}
		cli, err := NewAliMailClient(a.AliMailEndpoint, a.AliMailClientID, sec)
		if err != nil {
			return nil, nil, err
		}
		raw, err := cli.GetMessage(ctx, a.Email, msgID)
		if err != nil {
			return nil, nil, err
		}
		msgMap := raw
		if inner, ok := raw["message"].(map[string]interface{}); ok {
			msgMap = inner
		}
		subj, _ := msgMap["subject"].(string)
		fromEmail, fromName := "", ""
		if fm, ok := msgMap["from"].(map[string]interface{}); ok {
			fromEmail, _ = fm["email"].(string)
			fromName, _ = fm["name"].(string)
		}
		htmlB, textB := "", ""
		if bm, ok := msgMap["body"].(map[string]interface{}); ok {
			htmlB, _ = bm["bodyHtml"].(string)
			textB, _ = bm["bodyText"].(string)
		}
		dtStr, _ := msgMap["sentDateTime"].(string)
		det := &WebmailMessageDetail{
			WebmailMessageSummary: WebmailMessageSummary{
				ID:           msgID,
				AccountID:    a.ID,
				AccountEmail: a.Email,
				AccountName:  a.Name,
				AccountRole:  a.Role,
				AccountColor: a.BadgeColor,
				Folder:       folder,
				Subject:      fallbackStr(subj, "(无主题)"),
				FromName:     fromName,
				FromEmail:    fromEmail,
				Date:         dtStr,
				IsRead:       true,
			},
			TextBody: textB,
			HTMLBody: htmlB,
		}
		return det, nil, nil
	}

	uid64, err := strconv.ParseUint(strings.TrimSpace(msgID), 10, 32)
	if err != nil || uid64 == 0 {
		return nil, nil, errors.New("invalid IMAP message UID")
	}
	uid := uint32(uid64)

	c, err := dialIMAP(ctx, a)
	if err != nil {
		return nil, nil, err
	}
	defer c.Logout()

	if _, err := c.Select(folder, false); err != nil {
		return nil, nil, err
	}

	seqSet := new(imap.SeqSet)
	seqSet.AddNum(uid)
	section := &imap.BodySectionName{} // automatically marks \Seen when fetched on non-readonly select
	items := []imap.FetchItem{imap.FetchEnvelope, imap.FetchFlags, imap.FetchUid, section.FetchItem()}
	ch := make(chan *imap.Message, 1)
	done := make(chan error, 1)
	go func() {
		done <- c.UidFetch(seqSet, items, ch)
	}()

	var msg *imap.Message
	for m := range ch {
		msg = m
	}
	if err := <-done; err != nil {
		return nil, nil, err
	}
	if msg == nil {
		return nil, nil, errors.New("message not found")
	}

	bodyReader := msg.GetBody(section)
	var textBody, htmlBody, replyTo string
	var rawAtts []AccountEmailAttachment
	if bodyReader != nil {
		textBody, htmlBody, replyTo, rawAtts, _ = parseRawRFC822(bodyReader)
	}

	attMeta := make([]WebmailAttachmentMeta, 0, len(rawAtts))
	for idx, att := range rawAtts {
		attMeta = append(attMeta, WebmailAttachmentMeta{
			ID:          strconv.Itoa(idx),
			Filename:    att.Filename,
			ContentType: att.ContentType,
			Size:        len(att.Data),
		})
	}

	fromName, fromEmail := "", ""
	var toList, ccList []string
	var dt time.Time
	subj := "(无主题)"
	mid := ""
	if msg.Envelope != nil {
		fromName, fromEmail = formatImapAddress(msg.Envelope.From)
		toList = formatImapAddressList(msg.Envelope.To)
		ccList = formatImapAddressList(msg.Envelope.Cc)
		dt = msg.Envelope.Date
		if s := strings.TrimSpace(decodeRFC2047(msg.Envelope.Subject)); s != "" {
			subj = s
		}
		mid = msg.Envelope.MessageId
	}
	isStarred := false
	for _, fl := range msg.Flags {
		if fl == imap.FlaggedFlag {
			isStarred = true
		}
	}

	detail := &WebmailMessageDetail{
		WebmailMessageSummary: WebmailMessageSummary{
			ID:             strconv.FormatUint(uint64(uid), 10),
			UID:            uid,
			AccountID:      a.ID,
			AccountEmail:   a.Email,
			AccountName:    a.Name,
			AccountRole:    a.Role,
			AccountColor:   a.BadgeColor,
			Folder:         folder,
			Subject:        subj,
			FromName:       fromName,
			FromEmail:      fromEmail,
			To:             toList,
			CC:             ccList,
			Date:           dt.UTC().Format(time.RFC3339),
			Timestamp:      dt.Unix(),
			IsRead:         true,
			IsStarred:      isStarred,
			HasAttachments: len(attMeta) > 0,
			MessageID:      mid,
		},
		ReplyTo:     replyTo,
		TextBody:    textBody,
		HTMLBody:    htmlBody,
		Attachments: attMeta,
	}
	return detail, rawAtts, nil
}

// UpdateAccountMessageFlags marks a message read/unread or starred/unstarred via IMAP STORE.
func UpdateAccountMessageFlags(ctx context.Context, a *models.EmailAccount, folder, msgID string, seen *bool, starred *bool) error {
	if strings.EqualFold(a.Provider, "alimail") {
		return nil
	}
	uid64, err := strconv.ParseUint(strings.TrimSpace(msgID), 10, 32)
	if err != nil || uid64 == 0 {
		return errors.New("invalid IMAP message UID")
	}
	c, err := dialIMAP(ctx, a)
	if err != nil {
		return err
	}
	defer c.Logout()
	if _, err := c.Select(fallbackStr(folder, "INBOX"), false); err != nil {
		return err
	}
	seqSet := new(imap.SeqSet)
	seqSet.AddNum(uint32(uid64))

	if seen != nil {
		item := imap.FormatFlagsOp(imap.AddFlags, true)
		if !*seen {
			item = imap.FormatFlagsOp(imap.RemoveFlags, true)
		}
		if err := c.UidStore(seqSet, item, []interface{}{imap.SeenFlag}, nil); err != nil {
			return err
		}
	}
	if starred != nil {
		item := imap.FormatFlagsOp(imap.AddFlags, true)
		if !*starred {
			item = imap.FormatFlagsOp(imap.RemoveFlags, true)
		}
		if err := c.UidStore(seqSet, item, []interface{}{imap.FlaggedFlag}, nil); err != nil {
			return err
		}
	}
	return nil
}

// DeleteAccountMessage moves an IMAP message to Trash (or permanently expunges if already in Trash or permanent=true).
func DeleteAccountMessage(ctx context.Context, a *models.EmailAccount, folder, msgID string, permanent bool) error {
	if strings.EqualFold(a.Provider, "alimail") {
		return errors.New("delete is supported on IMAP accounts")
	}
	uid64, err := strconv.ParseUint(strings.TrimSpace(msgID), 10, 32)
	if err != nil || uid64 == 0 {
		return errors.New("invalid IMAP message UID")
	}
	c, err := dialIMAP(ctx, a)
	if err != nil {
		return err
	}
	defer c.Logout()

	folder = fallbackStr(folder, "INBOX")
	if _, err := c.Select(folder, false); err != nil {
		return err
	}
	seqSet := new(imap.SeqSet)
	seqSet.AddNum(uint32(uid64))

	if !permanent && !strings.Contains(strings.ToLower(folder), "trash") {
		// Try copying to Trash before marking deleted
		for _, trashCand := range []string{"Trash", "INBOX.Trash", "Deleted Messages", "Deleted Items"} {
			if err := c.UidCopy(seqSet, trashCand); err == nil {
				break
			}
		}
	}
	item := imap.FormatFlagsOp(imap.AddFlags, true)
	if err := c.UidStore(seqSet, item, []interface{}{imap.DeletedFlag}, nil); err != nil {
		return err
	}
	return c.Expunge(nil)
}

// SendAccountEmail sends an email via the specified EmailAccount (SMTP or AliMail) and optionally appends to Sent.
func SendAccountEmail(a *models.EmailAccount, req AccountSendRequest) error {
	if a == nil || !isAccountConfigured(a) {
		return errors.New("selected email account is not configured")
	}
	if len(req.To) == 0 {
		return errors.New("at least one recipient is required")
	}

	htmlBody := strings.TrimSpace(req.HTML)
	textBody := strings.TrimSpace(req.Text)
	if req.AppendSignature {
		if strings.TrimSpace(a.SignatureHTML) != "" {
			if htmlBody == "" && textBody != "" {
				htmlBody = "<div style=\"font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.65;color:#111827;white-space:pre-wrap\">" + escapeHTML(textBody) + "</div>"
			}
			htmlBody += "\n" + a.SignatureHTML
		}
		if strings.TrimSpace(a.SignatureText) != "" {
			textBody += "\n" + a.SignatureText
		}
	}
	if htmlBody == "" && textBody == "" {
		textBody = "(no content)"
	}

	if strings.EqualFold(a.Provider, "alimail") {
		_, _, sec, err := decryptAccountSecrets(a)
		if err != nil {
			return err
		}
		cli, err := NewAliMailClient(a.AliMailEndpoint, a.AliMailClientID, sec)
		if err != nil {
			return err
		}
		toRecs := make([]aliMailAddress, 0, len(req.To))
		for _, t := range req.To {
			toRecs = append(toRecs, aliMailAddress{Email: strings.TrimSpace(t)})
		}
		var replyTo []aliMailAddress
		rt := firstNonEmptyEmail(req.ReplyTo, a.ReplyTo, a.Email)
		if rt != "" {
			replyTo = []aliMailAddress{{Email: rt}}
		}
		ctx, cancel := context.WithTimeout(context.Background(), 35*time.Second)
		defer cancel()
		draftID, err := cli.CreateDraft(ctx, a.Email, aliMailMessageRequest{
			Subject:      req.Subject,
			From:         aliMailAddress{Email: a.Email, Name: a.DisplayName},
			ToRecipients: toRecs,
			ReplyTo:      replyTo,
			Body:         aliMailMessageBody{BodyText: textBody, BodyHTML: htmlBody},
		})
		if err != nil {
			return err
		}
		return cli.SendDraft(ctx, a.Email, draftID)
	}

	smtpPass, _, _, err := decryptAccountSecrets(a)
	if err != nil {
		return err
	}
	host, port := normalizeSMTPHostAndPort(a.SMTPHost, a.SMTPPort)
	if host == "" || port == 0 {
		return errors.New("SMTP host/port not configured")
	}
	username := firstNonEmptyEmail(a.SMTPUsername, a.Email)

	msg := gomail.NewMessage()
	msg.SetHeader("From", msg.FormatAddress(a.Email, fallbackStr(a.DisplayName, "Kavten")))
	msg.SetHeader("To", req.To...)
	if len(req.CC) > 0 {
		msg.SetHeader("Cc", req.CC...)
	}
	if len(req.BCC) > 0 {
		msg.SetHeader("Bcc", req.BCC...)
	}
	msg.SetHeader("Subject", req.Subject)
	if rt := firstNonEmptyEmail(req.ReplyTo, a.ReplyTo, a.Email); rt != "" {
		msg.SetHeader("Reply-To", rt)
	}
	if strings.TrimSpace(req.InReplyTo) != "" {
		msg.SetHeader("In-Reply-To", strings.TrimSpace(req.InReplyTo))
	}
	if strings.TrimSpace(req.References) != "" {
		msg.SetHeader("References", strings.TrimSpace(req.References))
	}
	for k, v := range req.Headers {
		msg.SetHeader(k, v)
	}

	// RFC 5322 headers for inbox deliverability (prevent Gmail spam penalty)
	if _, hasID := req.Headers["Message-ID"]; !hasID {
		msg.SetHeader("Message-ID", buildEmailMessageID(a.Email))
	}
	msg.SetHeader("Date", time.Now().UTC().Format(time.RFC1123Z))

	// RFC 2046 Section 5.1.4: multipart/alternative MUST order text/plain FIRST and text/html LAST
	// because email clients (Gmail, Apple Mail, Outlook) render the LAST supported part.
	if htmlBody != "" {
		if textBody == "" {
			textBody = stripHTMLToPlainText(htmlBody)
		}
		if textBody != "" {
			msg.SetBody("text/plain", textBody)
			msg.AddAlternative("text/html", htmlBody)
		} else {
			msg.SetBody("text/html", htmlBody)
		}
	} else {
		msg.SetBody("text/plain", textBody)
	}

	for _, att := range req.Attachments {
		attCopy := att
		msg.Attach(attCopy.Filename, gomail.SetCopyFunc(func(w io.Writer) error {
			_, e := w.Write(attCopy.Data)
			return e
		}))
	}

	d := gomail.NewDialer(host, port, username, smtpPass)
	tlsMode := strings.ToLower(strings.TrimSpace(a.SMTPTLSMode))
	if tlsMode == "ssl" || port == 465 {
		d.SSL = true
	}
	d.TLSConfig = &tls.Config{ServerName: host, MinVersion: tls.VersionTLS12}

	if err := d.DialAndSend(msg); err != nil {
		return fmt.Errorf("SMTP send failed (%s:%d): %w", host, port, err)
	}

	// Best-effort IMAP APPEND into Sent folder so sent replies appear in Thunderbird / AliMail / Webmail
	go appendCopyToIMAPSent(a, msg)

	return nil
}

func appendCopyToIMAPSent(a *models.EmailAccount, msg *gomail.Message) {
	if a == nil || strings.EqualFold(a.Provider, "alimail") || strings.TrimSpace(a.IMAPHost) == "" {
		return
	}
	var buf bytes.Buffer
	if _, err := msg.WriteTo(&buf); err != nil {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	c, err := dialIMAP(ctx, a)
	if err != nil {
		return
	}
	defer c.Logout()

	sentCandidates := []string{"Sent", "INBOX.Sent", "Sent Messages", "Sent Items"}
	for _, f := range sentCandidates {
		if err := c.Append(f, []string{imap.SeenFlag}, time.Now(), bytes.NewReader(buf.Bytes())); err == nil {
			return
		}
	}
}

// TestAccountConnection validates IMAP login + SMTP auth and returns diagnostic details.
func TestAccountConnection(ctx context.Context, a *models.EmailAccount) map[string]interface{} {
	res := map[string]interface{}{
		"email":   a.Email,
		"imap_ok": false,
		"smtp_ok": false,
	}

	if strings.EqualFold(a.Provider, "alimail") {
		folders, err := ListAccountFolders(ctx, a)
		if err != nil {
			res["error"] = err.Error()
			return res
		}
		res["imap_ok"] = true
		res["smtp_ok"] = true
		res["folders_count"] = len(folders)
		res["message"] = "AliMail Open API 连接正常"
		return res
	}

	// 1. Test IMAP
	c, err := dialIMAP(ctx, a)
	if err != nil {
		res["imap_error"] = err.Error()
	} else {
		res["imap_ok"] = true
		if st, e := c.Status("INBOX", []imap.StatusItem{imap.StatusMessages, imap.StatusUnseen}); e == nil && st != nil {
			res["inbox_total"] = st.Messages
			res["inbox_unread"] = st.Unseen
		}
		_ = c.Logout()
	}

	// 2. Test SMTP auth
	smtpPass, _, _, err := decryptAccountSecrets(a)
	if err != nil {
		res["smtp_error"] = err.Error()
	} else {
		host, port := normalizeSMTPHostAndPort(a.SMTPHost, a.SMTPPort)
		d := gomail.NewDialer(host, port, firstNonEmptyEmail(a.SMTPUsername, a.Email), smtpPass)
		if strings.ToLower(strings.TrimSpace(a.SMTPTLSMode)) == "ssl" || port == 465 {
			d.SSL = true
		}
		d.TLSConfig = &tls.Config{ServerName: host, MinVersion: tls.VersionTLS12}
		closer, err := d.Dial()
		if err != nil {
			res["smtp_error"] = err.Error()
		} else {
			res["smtp_ok"] = true
			_ = closer.Close()
		}
	}

	if res["imap_ok"] == true && res["smtp_ok"] == true {
		res["message"] = fmt.Sprintf("IMAP (%s:%d) 与 SMTP (%s:%d) 均认证成功！", a.IMAPHost, a.IMAPPort, a.SMTPHost, a.SMTPPort)
	}
	return res
}

// Helper for base64 encoding attachment preview if ever needed
var _ = base64.StdEncoding

// DecryptEmailSecret decrypts an AES-GCM encrypted secret stored via EncryptEmailSecret.
func DecryptEmailSecret(val string) (string, error) {
	return decryptString(val)
}
