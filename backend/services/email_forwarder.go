package services

import (
	"context"
	"fmt"
	"log"
	"os"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"kavten-backend/config"
	"kavten-backend/models"

	"github.com/emersion/go-imap"
	"gorm.io/gorm"
)

var (
	emailForwardOnce sync.Once
	emailForwardMu   sync.Mutex
)

// StartEmailForwardScheduler polls configured IMAP mailboxes every 60s and pushes
// newly received customer emails to the account's ForwardTo address (e.g. 836644146@qq.com)
// with a distinct badge showing whether service@ or sales@ received it.
func StartEmailForwardScheduler() {
	emailForwardOnce.Do(func() {
		go func() {
			// Initial delay so DB & migrations settle
			time.Sleep(15 * time.Second)
			ticker := time.NewTicker(60 * time.Second)
			defer ticker.Stop()
			for {
				runEmailForwardSweep()
				<-ticker.C
			}
		}()
	})
}

func runEmailForwardSweep() {
	if !emailForwardMu.TryLock() {
		return
	}
	defer emailForwardMu.Unlock()

	db := config.GetDB()
	if db == nil || !db.Migrator().HasTable(&models.EmailAccount{}) {
		return
	}
	var accounts []models.EmailAccount
	if err := db.Where("is_active = ? AND forward_enabled = ? AND forward_to <> ''", true, true).Find(&accounts).Error; err != nil {
		return
	}
	for i := range accounts {
		a := &accounts[i]
		if !isAccountConfigured(a) || strings.EqualFold(a.Provider, "alimail") {
			continue
		}
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		_, _ = SyncAndForwardAccount(ctx, db, a, false)
		cancel()
	}
}

type SyncForwardResult struct {
	AccountID   uint   `json:"account_id"`
	Email       string `json:"email"`
	Baselined   bool   `json:"baselined"`
	Checked     int    `json:"checked"`
	Forwarded   int    `json:"forwarded"`
	Skipped     int    `json:"skipped"`
	LastSeenUID uint32 `json:"last_seen_uid"`
	Error       string `json:"error,omitempty"`
}

// SyncAndForwardAccount checks INBOX for new messages (UID > LastSeenUID) and pushes copies to ForwardTo.
// On the very first sync (LastSeenUID == 0), it baselines existing emails so historical inbox items do not flood QQ,
// unless forceForwardLatest == true (explicit manual test button).
func SyncAndForwardAccount(ctx context.Context, db *gorm.DB, a *models.EmailAccount, forceForwardLatest bool) (*SyncForwardResult, error) {
	res := &SyncForwardResult{
		AccountID:   a.ID,
		Email:       a.Email,
		LastSeenUID: a.LastSeenUID,
	}
	if !isAccountConfigured(a) {
		res.Error = "account password/host not configured"
		return res, fmt.Errorf("%s", res.Error)
	}
	if !a.ForwardEnabled || strings.TrimSpace(a.ForwardTo) == "" {
		res.Error = "forwarding is disabled or forward_to is empty"
		return res, nil
	}

	c, err := dialIMAP(ctx, a)
	if err != nil {
		now := time.Now()
		_ = db.Model(&models.EmailAccount{}).Where("id = ?", a.ID).Updates(map[string]any{
			"last_sync_at":    &now,
			"last_sync_error": err.Error(),
		}).Error
		res.Error = err.Error()
		return res, err
	}
	defer c.Logout()

	mbox, err := c.Select("INBOX", true)
	if err != nil {
		res.Error = err.Error()
		return res, err
	}
	now := time.Now()
	if mbox.Messages == 0 {
		_ = db.Model(&models.EmailAccount{}).Where("id = ?", a.ID).Updates(map[string]any{
			"last_sync_at":    &now,
			"last_sync_error": "",
		}).Error
		return res, nil
	}

	// Fetch UIDs of recent messages (last 50 in INBOX)
	var fromSeq uint32 = 1
	if mbox.Messages > 50 {
		fromSeq = mbox.Messages - 49
	}
	seqSet := new(imap.SeqSet)
	seqSet.AddRange(fromSeq, mbox.Messages)
	ch := make(chan *imap.Message, 50)
	done := make(chan error, 1)
	go func() {
		done <- c.Fetch(seqSet, []imap.FetchItem{imap.FetchUid}, ch)
	}()
	var uids []uint32
	for m := range ch {
		if m != nil && m.Uid > 0 {
			uids = append(uids, m.Uid)
		}
	}
	if err := <-done; err != nil {
		res.Error = err.Error()
		return res, err
	}
	sort.Slice(uids, func(i, j int) bool { return uids[i] < uids[j] })
	if len(uids) == 0 {
		return res, nil
	}
	maxUID := uids[len(uids)-1]

	// First-time baseline (avoid flooding QQ with hundreds of historical emails)
	if a.LastSeenUID == 0 && !forceForwardLatest {
		res.Baselined = true
		res.LastSeenUID = maxUID
		_ = db.Model(&models.EmailAccount{}).Where("id = ?", a.ID).Updates(map[string]any{
			"last_seen_uid":   maxUID,
			"last_sync_at":    &now,
			"last_sync_error": "",
		}).Error
		return res, nil
	}

	// Determine candidate UIDs to forward
	var targets []uint32
	if forceForwardLatest {
		targets = []uint32{maxUID}
	} else {
		for _, u := range uids {
			if u > a.LastSeenUID {
				targets = append(targets, u)
			}
		}
	}
	if len(targets) > 10 {
		// Safety cap per sweep
		targets = targets[len(targets)-10:]
	}

	_, forwardRecipients, normErr := NormalizeEmailRecipients(a.ForwardTo)
	if normErr != nil || len(forwardRecipients) == 0 {
		res.Error = "invalid forward_to email address"
		return res, normErr
	}

	siteURL := strings.TrimRight(strings.TrimSpace(os.Getenv("SITE_URL")), "/")
	if siteURL == "" {
		siteURL = "https://kavten.com"
	}

	for _, uid := range targets {
		res.Checked++
		msgKey := fmt.Sprintf("imap:%d", uid)
		if !forceForwardLatest {
			var existing models.EmailForwardLog
			if err := db.Where("account_id = ? AND message_uid = ?", a.ID, msgKey).First(&existing).Error; err == nil {
				res.Skipped++
				continue
			}
		}

		// Peek full message WITHOUT changing unread flag so user still sees unread in webmail!
		uSet := new(imap.SeqSet)
		uSet.AddNum(uid)
		section := &imap.BodySectionName{Peek: true}
		mCh := make(chan *imap.Message, 1)
		mDone := make(chan error, 1)
		go func() {
			mDone <- c.UidFetch(uSet, []imap.FetchItem{imap.FetchEnvelope, section.FetchItem()}, mCh)
		}()
		var msg *imap.Message
		for m := range mCh {
			msg = m
		}
		if err := <-mDone; err != nil || msg == nil {
			continue
		}

		fromName, fromEmail := "", ""
		subj := "(无主题)"
		dt := time.Now()
		if msg.Envelope != nil {
			fromName, fromEmail = formatImapAddress(msg.Envelope.From)
			if s := strings.TrimSpace(decodeRFC2047(msg.Envelope.Subject)); s != "" {
				subj = s
			}
			if !msg.Envelope.Date.IsZero() {
				dt = msg.Envelope.Date
			}
		}

		// Loop guard: never forward emails sent by our own forwarder or from the forward destination itself
		lowerFrom := strings.ToLower(strings.TrimSpace(fromEmail))
		isLoop := strings.EqualFold(lowerFrom, strings.ToLower(a.Email)) ||
			strings.HasPrefix(subj, "[Kavten 销售") ||
			strings.HasPrefix(subj, "[Kavten 客服")
		for _, rec := range forwardRecipients {
			if strings.EqualFold(lowerFrom, rec) {
				isLoop = true
			}
		}
		if isLoop && !forceForwardLatest {
			res.Skipped++
			_ = db.Create(&models.EmailForwardLog{
				AccountID:    a.ID,
				AccountEmail: a.Email,
				AccountRole:  a.Role,
				MessageUID:   msgKey,
				FromEmail:    fromEmail,
				Subject:      subj,
				ForwardedTo:  strings.Join(forwardRecipients, ", "),
				Status:       "skipped_loop",
			}).Error
			continue
		}

		var textBody, htmlBody string
		var atts []AccountEmailAttachment
		if br := msg.GetBody(section); br != nil {
			textBody, htmlBody, _, atts, _ = parseRawRFC822(br)
		}

		fwdSubj, fwdText, fwdHTML := buildQQForwardEmail(siteURL, a, fromName, fromEmail, subj, dt, textBody, htmlBody, len(atts))
		sendErr := SendAccountEmail(a, AccountSendRequest{
			To:          forwardRecipients,
			ReplyTo:     firstNonEmptyEmail(fromEmail, a.Email),
			Subject:     fwdSubj,
			Text:        fwdText,
			HTML:        fwdHTML,
			Attachments: atts,
			Headers: map[string]string{
				"X-Kavten-Forwarded":       "1",
				"X-Kavten-Source-Mailbox":  a.Email,
				"X-Kavten-Source-Role":     a.Role,
			},
		})

		logRow := models.EmailForwardLog{
			AccountID:    a.ID,
			AccountEmail: a.Email,
			AccountRole:  a.Role,
			MessageUID:   msgKey,
			FromEmail:    fromEmail,
			Subject:      subj,
			ForwardedTo:  strings.Join(forwardRecipients, ", "),
			Status:       "sent",
		}
		if forceForwardLatest {
			logRow.MessageUID = fmt.Sprintf("imap:%d:test:%d", uid, time.Now().Unix())
		}
		if sendErr != nil {
			logRow.Status = "failed"
			logRow.ErrorMsg = sendErr.Error()
			log.Printf("[email-forwarder] failed forwarding UID %d (%s): %v", uid, a.Email, sendErr)
		} else {
			res.Forwarded++
		}
		_ = db.Create(&logRow).Error
	}

	if maxUID > a.LastSeenUID {
		res.LastSeenUID = maxUID
		_ = db.Model(&models.EmailAccount{}).Where("id = ?", a.ID).Updates(map[string]any{
			"last_seen_uid":   maxUID,
			"last_sync_at":    &now,
			"last_sync_error": "",
		}).Error
	} else {
		_ = db.Model(&models.EmailAccount{}).Where("id = ?", a.ID).Updates(map[string]any{
			"last_sync_at":    &now,
			"last_sync_error": "",
		}).Error
	}

	return res, nil
}

func buildQQForwardEmail(siteURL string, a *models.EmailAccount, fromName, fromEmail, origSubject string, dt time.Time, origText, origHTML string, attCount int) (subject, text, html string) {
	prefix := strings.TrimSpace(a.ForwardPrefix)
	roleLabel := "通用邮箱"
	bannerBg := "#0f766e"
	if strings.EqualFold(a.Role, "service") {
		if prefix == "" {
			prefix = "[Kavten 客服 service@]"
		}
		roleLabel = "客服 / 售后 / 技术支持邮箱"
		bannerBg = "#1d4ed8" // crisp royal blue for service@
	} else if strings.EqualFold(a.Role, "sales") {
		if prefix == "" {
			prefix = "[Kavten 销售 sales@]"
		}
		roleLabel = "销售 / 订单 / 询盘邮箱"
		bannerBg = "#b91c1c" // crisp crimson for sales@
	} else {
		if prefix == "" {
			prefix = fmt.Sprintf("[Kavten %s]", a.Email)
		}
		if a.BadgeColor != "" {
			bannerBg = a.BadgeColor
		}
	}

	subject = fmt.Sprintf("%s %s", prefix, origSubject)
	fromDisplay := fromEmail
	if fromName != "" && fromEmail != "" {
		fromDisplay = fmt.Sprintf("%s <%s>", fromName, fromEmail)
	}
	webmailLink := strings.TrimRight(siteURL, "/") + "/admin/email?account_id=" + strconv.FormatUint(uint64(a.ID), 10)
	timeStr := dt.Local().Format("2006-01-02 15:04:05")

	text = fmt.Sprintf(
		"【Kavten 邮件自动抄送推送】\n接收邮箱：%s (%s)\n发件人：%s\n时间：%s\n附件数：%d\n后台邮局直达：%s\n\n================ 原邮件内容 ================\n%s",
		a.Email, roleLabel, fromDisplay, timeStr, attCount, webmailLink, fallbackStr(origText, "(HTML 邮件，请以网页视图查看)"),
	)

	bodyBlock := origHTML
	if strings.TrimSpace(bodyBlock) == "" {
		bodyBlock = "<div style=\"white-space:pre-wrap;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.65;color:#111827\">" + escapeHTML(origText) + "</div>"
	}

	attBadge := ""
	if attCount > 0 {
		attBadge = fmt.Sprintf("<span style=\"display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,0.2);font-size:12px\">📎 含 %d 个附件（已随本邮件附上）</span>", attCount)
	}

	html = "<div style=\"font-family:Arial,Helvetica,sans-serif;max-width:720px;margin:0 auto;color:#111827\">" +
		fmt.Sprintf("<div style=\"background:%s;color:#ffffff;padding:16px 20px;border-radius:12px 12px 0 0\">", escapeAttr(bannerBg)) +
		fmt.Sprintf("<div style=\"font-size:12px;font-weight:700;letter-spacing:0.05em;opacity:0.9\">KAVTEN 邮件实时推送 · %s %s</div>", escapeHTML(roleLabel), attBadge) +
		fmt.Sprintf("<div style=\"font-size:18px;font-weight:800;margin-top:4px\">收件邮箱：%s</div>", escapeHTML(a.Email)) +
		"</div>" +
		"<div style=\"border:1px solid #e5e7eb;border-top:none;background:#f8fafc;padding:14px 20px;font-size:13px;line-height:1.7\">" +
		fmt.Sprintf("<div><strong>发件人：</strong>%s</div>", escapeHTML(fromDisplay)) +
		fmt.Sprintf("<div><strong>原主题：</strong>%s</div>", escapeHTML(origSubject)) +
		fmt.Sprintf("<div><strong>收到时间：</strong>%s</div>", escapeHTML(timeStr)) +
		fmt.Sprintf("<div style=\"margin-top:10px\"><a href=\"%s\" style=\"display:inline-block;background:#111827;color:#ffffff;text-decoration:none;font-weight:700;font-size:12px;padding:8px 14px;border-radius:8px\">打开 Kavten 后台邮局（使用 %s 回复）→</a></div>", escapeAttr(webmailLink), escapeHTML(a.Email)) +
		"</div>" +
		"<div style=\"border:1px solid #e5e7eb;border-top:none;border-radius:0 0 12px 12px;background:#ffffff;padding:20px\">" +
		bodyBlock +
		"</div>" +
		"</div>"

	return subject, text, html
}
