package controllers

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"

	"kavten-backend/config"
	"kavten-backend/models"
	"kavten-backend/services"
	"kavten-backend/utils"

	"github.com/gin-gonic/gin"
)

type EmailAccountController struct{}

// GET /api/v1/admin/email/accounts
func (ac *EmailAccountController) ListAccounts(c *gin.Context) {
	db := config.GetDB()
	rows, err := services.ListEmailAccounts(db)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to load email accounts", Error: err.Error()})
		return
	}
	views := make([]models.EmailAccountView, 0, len(rows))
	for _, r := range rows {
		views = append(views, r.ToView())
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: views})
}

type emailAccountUpsertReq struct {
	Name                string `json:"name"`
	Role                string `json:"role"`
	BadgeColor          string `json:"badge_color"`
	Email               string `json:"email"`
	DisplayName         string `json:"display_name"`
	ReplyTo             string `json:"reply_to"`
	Provider            string `json:"provider"`
	SMTPHost            string `json:"smtp_host"`
	SMTPPort            int    `json:"smtp_port"`
	SMTPUsername        string `json:"smtp_username"`
	SMTPPassword        string `json:"smtp_password"`
	SMTPTLSMode         string `json:"smtp_tls_mode"`
	IMAPHost            string `json:"imap_host"`
	IMAPPort            int    `json:"imap_port"`
	IMAPUsername        string `json:"imap_username"`
	IMAPPassword        string `json:"imap_password"`
	IMAPTLS             *bool  `json:"imap_tls"`
	AliMailEndpoint     string `json:"alimail_endpoint"`
	AliMailClientID     string `json:"alimail_client_id"`
	AliMailClientSecret string `json:"alimail_client_secret"`
	SignatureHTML       string `json:"signature_html"`
	SignatureText       string `json:"signature_text"`
	ForwardEnabled      *bool  `json:"forward_enabled"`
	ForwardTo           string `json:"forward_to"`
	ForwardPrefix       string `json:"forward_prefix"`
	IsDefault           *bool  `json:"is_default"`
	IsActive            *bool  `json:"is_active"`
	SortOrder           *int   `json:"sort_order"`
}

// POST /api/v1/admin/email/accounts
func (ac *EmailAccountController) CreateAccount(c *gin.Context) {
	var req emailAccountUpsertReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid account payload", Error: err.Error()})
		return
	}
	email := strings.ToLower(strings.TrimSpace(req.Email))
	if email == "" || !strings.Contains(email, "@") {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Valid email address is required"})
		return
	}

	role := strings.ToLower(strings.TrimSpace(req.Role))
	if role == "" {
		role = "general"
	}
	badgeColor := strings.TrimSpace(req.BadgeColor)
	if badgeColor == "" {
		switch role {
		case "sales":
			badgeColor = "#dc2626"
		case "service":
			badgeColor = "#2563eb"
		default:
			badgeColor = "#0f766e"
		}
	}
	provider := strings.ToLower(strings.TrimSpace(req.Provider))
	if provider == "" {
		provider = "imap_smtp"
	}
	smtpHost := strings.TrimSpace(req.SMTPHost)
	if smtpHost == "" && provider == "imap_smtp" {
		smtpHost = "mail.vcocncspare.com"
	}
	smtpPort := req.SMTPPort
	if smtpPort <= 0 {
		smtpPort = 465
	}
	imapHost := strings.TrimSpace(req.IMAPHost)
	if imapHost == "" && provider == "imap_smtp" {
		imapHost = smtpHost
	}
	imapPort := req.IMAPPort
	if imapPort <= 0 {
		imapPort = 993
	}
	imapTLS := true
	if req.IMAPTLS != nil {
		imapTLS = *req.IMAPTLS
	}
	fwdEnabled := true
	if req.ForwardEnabled != nil {
		fwdEnabled = *req.ForwardEnabled
	}
	fwdTo := strings.TrimSpace(req.ForwardTo)
	if fwdTo == "" {
		fwdTo = "836644146@qq.com"
	}
	active := true
	if req.IsActive != nil {
		active = *req.IsActive
	}
	isDef := false
	if req.IsDefault != nil {
		isDef = *req.IsDefault
	}
	sortOrd := 10
	if req.SortOrder != nil {
		sortOrd = *req.SortOrder
	}

	acct := models.EmailAccount{
		Name:            defaultStr(req.Name, email),
		Role:            role,
		BadgeColor:      badgeColor,
		Email:           email,
		DisplayName:     defaultStr(req.DisplayName, "Kavten"),
		ReplyTo:         defaultStr(req.ReplyTo, email),
		Provider:        provider,
		SMTPHost:        smtpHost,
		SMTPPort:        smtpPort,
		SMTPUsername:    defaultStr(req.SMTPUsername, email),
		SMTPTLSMode:     defaultStr(req.SMTPTLSMode, "ssl"),
		IMAPHost:        imapHost,
		IMAPPort:        imapPort,
		IMAPUsername:    defaultStr(req.IMAPUsername, email),
		IMAPTLS:         imapTLS,
		AliMailEndpoint: defaultStr(req.AliMailEndpoint, "https://alimail-cn.aliyuncs.com"),
		AliMailClientID: strings.TrimSpace(req.AliMailClientID),
		SignatureHTML:   req.SignatureHTML,
		SignatureText:   req.SignatureText,
		ForwardEnabled:  fwdEnabled,
		ForwardTo:       fwdTo,
		ForwardPrefix:   defaultStr(req.ForwardPrefix, fmt.Sprintf("[Kavten %s]", email)),
		IsDefault:       isDef,
		IsActive:        active,
		SortOrder:       sortOrd,
	}

	if strings.TrimSpace(req.SMTPPassword) != "" {
		enc, err := services.EncryptEmailSecret(req.SMTPPassword)
		if err != nil {
			c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to encrypt SMTP password"})
			return
		}
		acct.SMTPPassword = enc
	}
	if strings.TrimSpace(req.IMAPPassword) != "" {
		enc, err := services.EncryptEmailSecret(req.IMAPPassword)
		if err != nil {
			c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to encrypt IMAP password"})
			return
		}
		acct.IMAPPassword = enc
	}
	if strings.TrimSpace(req.AliMailClientSecret) != "" {
		enc, err := services.EncryptEmailSecret(req.AliMailClientSecret)
		if err != nil {
			c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to encrypt AliMail secret"})
			return
		}
		acct.AliMailClientSecret = enc
	}

	db := config.GetDB()
	if isDef {
		_ = db.Model(&models.EmailAccount{}).Where("id > 0").Update("is_default", false).Error
	}
	if err := db.Create(&acct).Error; err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Failed to create email account (email may already exist)", Error: err.Error()})
		return
	}
	c.JSON(http.StatusCreated, models.APIResponse{Success: true, Data: acct.ToView()})
}

// PUT /api/v1/admin/email/accounts/:id
func (ac *EmailAccountController) UpdateAccount(c *gin.Context) {
	id, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid account ID"})
		return
	}
	var req emailAccountUpsertReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid payload", Error: err.Error()})
		return
	}
	db := config.GetDB()
	var acct models.EmailAccount
	if err := db.First(&acct, id).Error; err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Email account not found"})
		return
	}

	if strings.TrimSpace(req.Name) != "" {
		acct.Name = strings.TrimSpace(req.Name)
	}
	if strings.TrimSpace(req.Role) != "" {
		acct.Role = strings.ToLower(strings.TrimSpace(req.Role))
	}
	if strings.TrimSpace(req.BadgeColor) != "" {
		acct.BadgeColor = strings.TrimSpace(req.BadgeColor)
	}
	if strings.TrimSpace(req.Email) != "" {
		acct.Email = strings.ToLower(strings.TrimSpace(req.Email))
	}
	if strings.TrimSpace(req.DisplayName) != "" {
		acct.DisplayName = strings.TrimSpace(req.DisplayName)
	}
	acct.ReplyTo = strings.TrimSpace(req.ReplyTo)
	if strings.TrimSpace(req.Provider) != "" {
		acct.Provider = strings.ToLower(strings.TrimSpace(req.Provider))
	}
	if strings.TrimSpace(req.SMTPHost) != "" {
		acct.SMTPHost = strings.TrimSpace(req.SMTPHost)
	}
	if req.SMTPPort > 0 {
		acct.SMTPPort = req.SMTPPort
	}
	if strings.TrimSpace(req.SMTPUsername) != "" {
		acct.SMTPUsername = strings.TrimSpace(req.SMTPUsername)
	}
	if strings.TrimSpace(req.SMTPTLSMode) != "" {
		acct.SMTPTLSMode = strings.ToLower(strings.TrimSpace(req.SMTPTLSMode))
	}
	if strings.TrimSpace(req.IMAPHost) != "" {
		acct.IMAPHost = strings.TrimSpace(req.IMAPHost)
	}
	if req.IMAPPort > 0 {
		acct.IMAPPort = req.IMAPPort
	}
	if strings.TrimSpace(req.IMAPUsername) != "" {
		acct.IMAPUsername = strings.TrimSpace(req.IMAPUsername)
	}
	if req.IMAPTLS != nil {
		acct.IMAPTLS = *req.IMAPTLS
	}
	if strings.TrimSpace(req.AliMailEndpoint) != "" {
		acct.AliMailEndpoint = strings.TrimSpace(req.AliMailEndpoint)
	}
	if req.AliMailClientID != "" {
		acct.AliMailClientID = strings.TrimSpace(req.AliMailClientID)
	}
	acct.SignatureHTML = req.SignatureHTML
	acct.SignatureText = req.SignatureText
	if req.ForwardEnabled != nil {
		acct.ForwardEnabled = *req.ForwardEnabled
	}
	acct.ForwardTo = strings.TrimSpace(req.ForwardTo)
	if strings.TrimSpace(req.ForwardPrefix) != "" {
		acct.ForwardPrefix = strings.TrimSpace(req.ForwardPrefix)
	}
	if req.IsActive != nil {
		acct.IsActive = *req.IsActive
	}
	if req.SortOrder != nil {
		acct.SortOrder = *req.SortOrder
	}
	if req.IsDefault != nil {
		acct.IsDefault = *req.IsDefault
		if acct.IsDefault {
			_ = db.Model(&models.EmailAccount{}).Where("id <> ?", acct.ID).Update("is_default", false).Error
		}
	}

	if strings.TrimSpace(req.SMTPPassword) != "" {
		enc, err := services.EncryptEmailSecret(req.SMTPPassword)
		if err != nil {
			c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to encrypt SMTP password"})
			return
		}
		acct.SMTPPassword = enc
	}
	if strings.TrimSpace(req.IMAPPassword) != "" {
		enc, err := services.EncryptEmailSecret(req.IMAPPassword)
		if err != nil {
			c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to encrypt IMAP password"})
			return
		}
		acct.IMAPPassword = enc
	}
	if strings.TrimSpace(req.AliMailClientSecret) != "" {
		enc, err := services.EncryptEmailSecret(req.AliMailClientSecret)
		if err != nil {
			c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to encrypt AliMail secret"})
			return
		}
		acct.AliMailClientSecret = enc
	}

	if err := db.Save(&acct).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to update email account", Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: acct.ToView()})
}

// DELETE /api/v1/admin/email/accounts/:id
func (ac *EmailAccountController) DeleteAccount(c *gin.Context) {
	id, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid account ID"})
		return
	}
	if err := config.GetDB().Delete(&models.EmailAccount{}, id).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to delete email account"})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Deleted"})
}

// POST /api/v1/admin/email/accounts/:id/test
func (ac *EmailAccountController) TestAccount(c *gin.Context) {
	id, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid account ID"})
		return
	}
	acct, err := services.GetEmailAccountByID(config.GetDB(), id)
	if err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Account not found"})
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 25*time.Second)
	defer cancel()
	result := services.TestAccountConnection(ctx, acct)
	okConn := result["imap_ok"] == true && result["smtp_ok"] == true
	c.JSON(http.StatusOK, models.APIResponse{Success: okConn, Message: fmt.Sprintf("%v", result["message"]), Data: result})
}

// POST /api/v1/admin/email/accounts/:id/sync-forward
func (ac *EmailAccountController) SyncForwardAccount(c *gin.Context) {
	id, ok := utils.ParsePositiveUint(c.Param("id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid account ID"})
		return
	}
	acct, err := services.GetEmailAccountByID(config.GetDB(), id)
	if err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Account not found"})
		return
	}
	forceLatest := c.Query("test_latest") == "1"
	ctx, cancel := context.WithTimeout(c.Request.Context(), 35*time.Second)
	defer cancel()
	res, err := services.SyncAndForwardAccount(ctx, config.GetDB(), acct, forceLatest)
	if err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: err.Error(), Data: res})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: res})
}

// GET /api/v1/admin/email/forward-logs
func (ac *EmailAccountController) ListForwardLogs(c *gin.Context) {
	var rows []models.EmailForwardLog
	if err := config.GetDB().Order("created_at DESC, id DESC").Limit(100).Find(&rows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to load forward logs"})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: rows})
}

// ==================== THUNDERBIRD-GRADE MULTI-ACCOUNT WEBMAIL ====================

// GET /api/v1/admin/email/webmail/folders?account_id=1
func (ac *EmailAccountController) WebmailFolders(c *gin.Context) {
	db := config.GetDB()
	idStr := strings.TrimSpace(c.Query("account_id"))
	if idStr == "" || idStr == "all" {
		// Return unified virtual folders + aggregate unread counts across configured accounts
		accounts, _ := services.ListEmailAccounts(db)
		var totalInbox, unreadInbox uint32
		ctx, cancel := context.WithTimeout(c.Request.Context(), 20*time.Second)
		defer cancel()
		for i := range accounts {
			folders, err := services.ListAccountFolders(ctx, &accounts[i])
			if err != nil {
				continue
			}
			for _, f := range folders {
				if f.Role == "inbox" {
					totalInbox += f.Total
					unreadInbox += f.Unread
				}
			}
		}
		c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: []services.WebmailFolder{
			{ID: "INBOX", Name: "INBOX", Label: "全部收件箱 (聚合)", Role: "inbox", Total: totalInbox, Unread: unreadInbox},
		}})
		return
	}
	id, ok := utils.ParsePositiveUint(idStr)
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid account_id"})
		return
	}
	acct, err := services.GetEmailAccountByID(db, id)
	if err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Account not found"})
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 25*time.Second)
	defer cancel()
	folders, err := services.ListAccountFolders(ctx, acct)
	if err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: fmt.Sprintf("读取文件夹失败 (%s): %s", acct.Email, err.Error()), Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: folders})
}

// GET /api/v1/admin/email/webmail/messages?account_id=all|1&folder=INBOX&page=1&page_size=25&q=&unread_only=0
func (ac *EmailAccountController) WebmailMessages(c *gin.Context) {
	db := config.GetDB()
	idStr := strings.TrimSpace(c.DefaultQuery("account_id", "all"))
	folder := strings.TrimSpace(c.DefaultQuery("folder", "INBOX"))
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "25"))
	query := strings.TrimSpace(c.Query("q"))
	unreadOnly := c.Query("unread_only") == "1" || c.Query("unread_only") == "true"

	ctx, cancel := context.WithTimeout(c.Request.Context(), 35*time.Second)
	defer cancel()

	if idStr == "" || idStr == "all" {
		accounts, err := services.ListEmailAccounts(db)
		if err != nil {
			c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to load accounts"})
			return
		}
		var combined []services.WebmailMessageSummary
		var warnings []string
		for i := range accounts {
			a := &accounts[i]
			if !a.IsActive {
				continue
			}
			msgs, _, mErr := services.ListAccountMessages(ctx, a, folder, 1, pageSize, query, unreadOnly)
			if mErr != nil {
				warnings = append(warnings, fmt.Sprintf("%s: %s", a.Email, mErr.Error()))
				continue
			}
			combined = append(combined, msgs...)
		}
		sort.Slice(combined, func(i, j int) bool { return combined[i].Timestamp > combined[j].Timestamp })
		total := len(combined)
		if len(combined) > pageSize {
			combined = combined[:pageSize]
		}
		c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: gin.H{
			"messages": combined,
			"total":    total,
			"page":     1,
			"warnings": warnings,
		}})
		return
	}

	id, ok := utils.ParsePositiveUint(idStr)
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid account_id"})
		return
	}
	acct, err := services.GetEmailAccountByID(db, id)
	if err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Account not found"})
		return
	}
	msgs, total, err := services.ListAccountMessages(ctx, acct, folder, page, pageSize, query, unreadOnly)
	if err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: fmt.Sprintf("拉取邮件失败 (%s): %s", acct.Email, err.Error()), Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: gin.H{
		"messages": msgs,
		"total":    total,
		"page":     page,
	}})
}

// GET /api/v1/admin/email/webmail/messages/:id?account_id=1&folder=INBOX
func (ac *EmailAccountController) WebmailMessageDetail(c *gin.Context) {
	acctID, ok := utils.ParsePositiveUint(c.Query("account_id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "account_id is required"})
		return
	}
	acct, err := services.GetEmailAccountByID(config.GetDB(), acctID)
	if err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Account not found"})
		return
	}
	folder := c.DefaultQuery("folder", "INBOX")
	msgID := strings.TrimSpace(c.Param("id"))
	ctx, cancel := context.WithTimeout(c.Request.Context(), 35*time.Second)
	defer cancel()
	detail, _, err := services.GetAccountMessageDetail(ctx, acct, folder, msgID)
	if err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: fmt.Sprintf("读取邮件详情失败 (%s): %s", acct.Email, err.Error()), Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Data: detail})
}

// GET /api/v1/admin/email/webmail/messages/:id/attachments/:attId?account_id=1&folder=INBOX
func (ac *EmailAccountController) WebmailAttachmentDownload(c *gin.Context) {
	acctID, ok := utils.ParsePositiveUint(c.Query("account_id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "account_id is required"})
		return
	}
	acct, err := services.GetEmailAccountByID(config.GetDB(), acctID)
	if err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Account not found"})
		return
	}
	attIdx, err := strconv.Atoi(c.Param("attId"))
	if err != nil || attIdx < 0 {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid attachment index"})
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 40*time.Second)
	defer cancel()
	_, atts, err := services.GetAccountMessageDetail(ctx, acct, c.DefaultQuery("folder", "INBOX"), c.Param("id"))
	if err != nil || attIdx >= len(atts) {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Attachment not found"})
		return
	}
	att := atts[attIdx]
	c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=%q", att.Filename))
	c.Data(http.StatusOK, att.ContentType, att.Data)
}

// PATCH /api/v1/admin/email/webmail/messages/:id/flags
func (ac *EmailAccountController) WebmailUpdateFlags(c *gin.Context) {
	var req struct {
		AccountID uint   `json:"account_id" binding:"required"`
		Folder    string `json:"folder"`
		Seen      *bool  `json:"seen"`
		Starred   *bool  `json:"starred"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid payload"})
		return
	}
	acct, err := services.GetEmailAccountByID(config.GetDB(), req.AccountID)
	if err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Account not found"})
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 20*time.Second)
	defer cancel()
	if err := services.UpdateAccountMessageFlags(ctx, acct, req.Folder, c.Param("id"), req.Seen, req.Starred); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Failed to update flags", Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Updated"})
}

// DELETE /api/v1/admin/email/webmail/messages/:id?account_id=1&folder=INBOX&permanent=0
func (ac *EmailAccountController) WebmailDeleteMessage(c *gin.Context) {
	acctID, ok := utils.ParsePositiveUint(c.Query("account_id"))
	if !ok {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "account_id is required"})
		return
	}
	acct, err := services.GetEmailAccountByID(config.GetDB(), acctID)
	if err != nil {
		c.JSON(http.StatusNotFound, models.APIResponse{Success: false, Message: "Account not found"})
		return
	}
	permanent := c.Query("permanent") == "1"
	ctx, cancel := context.WithTimeout(c.Request.Context(), 25*time.Second)
	defer cancel()
	if err := services.DeleteAccountMessage(ctx, acct, c.DefaultQuery("folder", "INBOX"), c.Param("id"), permanent); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Failed to delete message", Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: "Deleted"})
}

// POST /api/v1/admin/email/webmail/send (accepts JSON or multipart/form-data with attachments)
func (ac *EmailAccountController) WebmailSend(c *gin.Context) {
	db := config.GetDB()
	var (
		accountID       uint
		toRaw           string
		ccRaw           string
		bccRaw          string
		subject         string
		textBody        string
		htmlBody        string
		inReplyTo       string
		references      string
		appendSignature = true
		attachments     []services.AccountEmailAttachment
	)

	ct := strings.ToLower(c.GetHeader("Content-Type"))
	if strings.Contains(ct, "multipart/form-data") {
		if err := c.Request.ParseMultipartForm(25 << 20); err != nil {
			c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Failed to parse attachments", Error: err.Error()})
			return
		}
		if aid, err := strconv.ParseUint(strings.TrimSpace(c.PostForm("account_id")), 10, 32); err == nil {
			accountID = uint(aid)
		}
		toRaw = c.PostForm("to")
		ccRaw = c.PostForm("cc")
		bccRaw = c.PostForm("bcc")
		subject = strings.TrimSpace(c.PostForm("subject"))
		textBody = c.PostForm("text")
		htmlBody = c.PostForm("html")
		inReplyTo = c.PostForm("in_reply_to")
		references = c.PostForm("references")
		if v := strings.TrimSpace(c.PostForm("append_signature")); v == "false" || v == "0" {
			appendSignature = false
		}
		if form := c.Request.MultipartForm; form != nil && len(form.File["attachments"]) > 0 {
			for _, fh := range form.File["attachments"] {
				if fh.Size > 15<<20 {
					continue
				}
				f, err := fh.Open()
				if err != nil {
					continue
				}
				data, _ := io.ReadAll(io.LimitReader(f, 15<<20))
				_ = f.Close()
				attachments = append(attachments, services.AccountEmailAttachment{
					Filename:    fh.Filename,
					ContentType: fh.Header.Get("Content-Type"),
					Data:        data,
				})
			}
		}
	} else {
		var req struct {
			AccountID       uint   `json:"account_id"`
			To              string `json:"to" binding:"required"`
			CC              string `json:"cc"`
			BCC             string `json:"bcc"`
			Subject         string `json:"subject" binding:"required"`
			Text            string `json:"text"`
			HTML            string `json:"html"`
			InReplyTo       string `json:"in_reply_to"`
			References      string `json:"references"`
			AppendSignature *bool  `json:"append_signature"`
		}
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid email payload", Error: err.Error()})
			return
		}
		accountID = req.AccountID
		toRaw = req.To
		ccRaw = req.CC
		bccRaw = req.BCC
		subject = strings.TrimSpace(req.Subject)
		textBody = req.Text
		htmlBody = req.HTML
		inReplyTo = req.InReplyTo
		references = req.References
		if req.AppendSignature != nil {
			appendSignature = *req.AppendSignature
		}
	}

	_, toList, err := services.NormalizeEmailRecipients(toRaw)
	if err != nil || len(toList) == 0 {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Please enter at least one valid recipient email"})
		return
	}
	_, ccList, _ := services.NormalizeEmailRecipients(ccRaw)
	_, bccList, _ := services.NormalizeEmailRecipients(bccRaw)
	if subject == "" {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Subject is required"})
		return
	}

	acct := services.ResolveOutboundAccount(db, accountID, "")
	if acct == nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "No configured email account found. Please enter the SMTP/IMAP password for sales@ or service@ in Mailbox Accounts first."})
		return
	}

	sendErr := services.SendAccountEmail(acct, services.AccountSendRequest{
		To:              toList,
		CC:              ccList,
		BCC:             bccList,
		ReplyTo:         acct.Email,
		InReplyTo:       inReplyTo,
		References:      references,
		Subject:         subject,
		Text:            textBody,
		HTML:            htmlBody,
		AppendSignature: appendSignature,
		Attachments:     attachments,
	})
	if sendErr != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: fmt.Sprintf("发送失败 (%s): %s", acct.Email, sendErr.Error()), Error: sendErr.Error()})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{Success: true, Message: fmt.Sprintf("Sent from %s", acct.Email), Data: gin.H{"from": acct.Email, "to": toList}})
}
