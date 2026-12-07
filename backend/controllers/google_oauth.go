package controllers

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"kavten-backend/config"
	"kavten-backend/models"
	"kavten-backend/services"
	"kavten-backend/utils"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

type GoogleOAuthController struct{}

const googleOAuthStateCookie = "kavten_google_oauth_state"

func oauthSiteBaseURL() string {
	u := strings.TrimRight(strings.TrimSpace(os.Getenv("PUBLIC_SITE_URL")), "/")
	if u == "" {
		u = strings.TrimRight(strings.TrimSpace(os.Getenv("SITE_URL")), "/")
	}
	if u == "" {
		u = "https://kavten.com"
	}
	return u
}

func googleRedirectURI() string {
	return oauthSiteBaseURL() + "/api/v1/customer/auth/google/callback"
}

func getOrCreateOAuthSetting(db *gorm.DB) (*models.OAuthSetting, error) {
	var s models.OAuthSetting
	err := db.First(&s, 1).Error
	if err == gorm.ErrRecordNotFound {
		s = models.OAuthSetting{ID: 1}
		if err := db.Create(&s).Error; err != nil {
			return nil, err
		}
		return &s, nil
	}
	if err != nil {
		return nil, err
	}
	return &s, nil
}

// resolveGoogleOAuthCreds checks DB oauth_settings first, falling back to env GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET.
func resolveGoogleOAuthCreds(db *gorm.DB) (enabled bool, clientID string, clientSecret string) {
	if db != nil {
		if s, err := getOrCreateOAuthSetting(db); err == nil && s != nil {
			cid := strings.TrimSpace(s.GoogleClientID)
			csec := ""
			if strings.TrimSpace(s.GoogleClientSecret) != "" {
				if dec, derr := services.DecryptEmailSecret(s.GoogleClientSecret); derr == nil {
					csec = strings.TrimSpace(dec)
				}
			}
			if cid != "" && csec != "" {
				return s.GoogleEnabled, cid, csec
			}
		}
	}
	envID := strings.TrimSpace(os.Getenv("GOOGLE_CLIENT_ID"))
	envSec := strings.TrimSpace(os.Getenv("GOOGLE_CLIENT_SECRET"))
	if envID != "" && envSec != "" {
		return true, envID, envSec
	}
	return false, "", ""
}

func sanitizeOAuthReturnURL(raw string) string {
	r := strings.TrimSpace(raw)
	if r == "" || !strings.HasPrefix(r, "/") || strings.HasPrefix(r, "//") || strings.Contains(r, "://") {
		return "/account"
	}
	return r
}

func oauthStateSecret() []byte {
	sec := strings.TrimSpace(os.Getenv("JWT_SECRET"))
	if sec == "" {
		sec = "kavten-google-oauth-fallback-key"
	}
	sum := sha256.Sum256([]byte("google-oauth-state:" + sec))
	return sum[:]
}

func signOAuthState(nonce, returnURL string) string {
	payload := nonce + "|" + returnURL
	mac := hmac.New(sha256.New, oauthStateSecret())
	mac.Write([]byte(payload))
	sig := hex.EncodeToString(mac.Sum(nil))
	raw := payload + "|" + sig
	return base64.RawURLEncoding.EncodeToString([]byte(raw))
}

func verifyOAuthState(encoded string) (nonce, returnURL string, ok bool) {
	decoded, err := base64.RawURLEncoding.DecodeString(strings.TrimSpace(encoded))
	if err != nil {
		return "", "", false
	}
	parts := strings.SplitN(string(decoded), "|", 3)
	if len(parts) != 3 {
		return "", "", false
	}
	payload := parts[0] + "|" + parts[1]
	mac := hmac.New(sha256.New, oauthStateSecret())
	mac.Write([]byte(payload))
	expected := hex.EncodeToString(mac.Sum(nil))
	if !hmac.Equal([]byte(parts[2]), []byte(expected)) {
		return "", "", false
	}
	return parts[0], sanitizeOAuthReturnURL(parts[1]), true
}

// GET /api/v1/public/auth/google/config
func (gc *GoogleOAuthController) GetPublicConfig(c *gin.Context) {
	enabled, cid, csec := resolveGoogleOAuthCreds(config.GetDB())
	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data: gin.H{
			"enabled": enabled && cid != "" && csec != "",
		},
	})
}

// GET /api/v1/admin/oauth/google
func (gc *GoogleOAuthController) GetAdminSettings(c *gin.Context) {
	db := config.GetDB()
	s, err := getOrCreateOAuthSetting(db)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to load Google OAuth settings"})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data: models.GoogleOAuthAdminView{
			GoogleEnabled:         s.GoogleEnabled,
			GoogleClientID:        s.GoogleClientID,
			HasGoogleClientSecret: strings.TrimSpace(s.GoogleClientSecret) != "",
			AuthorizedOrigin:      oauthSiteBaseURL(),
			RedirectURI:           googleRedirectURI(),
		},
	})
}

// PUT /api/v1/admin/oauth/google
func (gc *GoogleOAuthController) UpdateAdminSettings(c *gin.Context) {
	var req struct {
		GoogleEnabled      *bool  `json:"google_enabled"`
		GoogleClientID     string `json:"google_client_id"`
		GoogleClientSecret string `json:"google_client_secret"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "Invalid request payload"})
		return
	}
	db := config.GetDB()
	s, err := getOrCreateOAuthSetting(db)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to load settings"})
		return
	}
	if req.GoogleEnabled != nil {
		s.GoogleEnabled = *req.GoogleEnabled
	}
	if cid := strings.TrimSpace(req.GoogleClientID); cid != "" || !s.GoogleEnabled {
		if cid != "" {
			s.GoogleClientID = cid
		}
	}
	if csec := strings.TrimSpace(req.GoogleClientSecret); csec != "" {
		enc, encErr := services.EncryptEmailSecret(csec)
		if encErr != nil {
			c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to encrypt Google client secret"})
			return
		}
		s.GoogleClientSecret = enc
	}
	if s.GoogleEnabled && (strings.TrimSpace(s.GoogleClientID) == "" || strings.TrimSpace(s.GoogleClientSecret) == "") {
		c.JSON(http.StatusBadRequest, models.APIResponse{Success: false, Message: "请先填写完整的 Google Client ID 和 Client Secret 再启用登录"})
		return
	}
	if err := db.Save(s).Error; err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{Success: false, Message: "Failed to save Google OAuth settings"})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "Google 登录配置已保存",
		Data: models.GoogleOAuthAdminView{
			GoogleEnabled:         s.GoogleEnabled,
			GoogleClientID:        s.GoogleClientID,
			HasGoogleClientSecret: strings.TrimSpace(s.GoogleClientSecret) != "",
			AuthorizedOrigin:      oauthSiteBaseURL(),
			RedirectURI:           googleRedirectURI(),
		},
	})
}

// GET /api/v1/customer/auth/google/start?returnUrl=/account
func (gc *GoogleOAuthController) StartLogin(c *gin.Context) {
	enabled, clientID, clientSecret := resolveGoogleOAuthCreds(config.GetDB())
	if !enabled || clientID == "" || clientSecret == "" {
		c.Redirect(http.StatusFound, oauthSiteBaseURL()+"/login?google_error=not_configured")
		return
	}
	returnURL := sanitizeOAuthReturnURL(c.Query("returnUrl"))
	var rnd [16]byte
	_, _ = rand.Read(rnd[:])
	nonce := hex.EncodeToString(rnd[:])
	state := signOAuthState(nonce, returnURL)

	// Store CSRF state in HttpOnly SameSite=Lax cookie for 10 minutes
	secure := strings.HasPrefix(oauthSiteBaseURL(), "https://")
	c.SetSameSite(http.SameSiteLaxMode)
	c.SetCookie(googleOAuthStateCookie, state, 600, "/", "", secure, true)

	q := url.Values{}
	q.Set("client_id", clientID)
	q.Set("redirect_uri", googleRedirectURI())
	q.Set("response_type", "code")
	q.Set("scope", "openid email profile")
	q.Set("state", state)
	q.Set("prompt", "select_account")

	c.Redirect(http.StatusFound, "https://accounts.google.com/o/oauth2/v2/auth?"+q.Encode())
}

// GET /api/v1/customer/auth/google/callback
func (gc *GoogleOAuthController) Callback(c *gin.Context) {
	base := oauthSiteBaseURL()
	fail := func(code string) {
		c.Redirect(http.StatusFound, base+"/login?google_error="+url.QueryEscape(code))
	}

	if errParam := strings.TrimSpace(c.Query("error")); errParam != "" {
		fail(errParam)
		return
	}
	code := strings.TrimSpace(c.Query("code"))
	state := strings.TrimSpace(c.Query("state"))
	cookieState, cookieErr := c.Cookie(googleOAuthStateCookie)
	// Clear state cookie immediately
	secure := strings.HasPrefix(base, "https://")
	c.SetSameSite(http.SameSiteLaxMode)
	c.SetCookie(googleOAuthStateCookie, "", -1, "/", "", secure, true)

	if code == "" || state == "" || cookieErr != nil || !hmac.Equal([]byte(state), []byte(cookieState)) {
		fail("invalid_state")
		return
	}
	_, returnURL, ok := verifyOAuthState(state)
	if !ok {
		fail("invalid_state")
		return
	}

	db := config.GetDB()
	enabled, clientID, clientSecret := resolveGoogleOAuthCreds(db)
	if !enabled || clientID == "" || clientSecret == "" {
		fail("not_configured")
		return
	}

	// 1. Exchange authorization code for access token
	ctx, cancel := context.WithTimeout(c.Request.Context(), 15*time.Second)
	defer cancel()

	form := url.Values{}
	form.Set("code", code)
	form.Set("client_id", clientID)
	form.Set("client_secret", clientSecret)
	form.Set("redirect_uri", googleRedirectURI())
	form.Set("grant_type", "authorization_code")

	tokenReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, "https://oauth2.googleapis.com/token", strings.NewReader(form.Encode()))
	tokenReq.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	httpCli := &http.Client{Timeout: 15 * time.Second}
	tokenResp, err := httpCli.Do(tokenReq)
	if err != nil {
		fail("token_exchange_failed")
		return
	}
	defer tokenResp.Body.Close()
	tokenRaw, _ := io.ReadAll(io.LimitReader(tokenResp.Body, 1<<20))
	if tokenResp.StatusCode < 200 || tokenResp.StatusCode >= 300 {
		fail("token_exchange_rejected")
		return
	}
	var tokenData struct {
		AccessToken string `json:"access_token"`
	}
	if err := json.Unmarshal(tokenRaw, &tokenData); err != nil || tokenData.AccessToken == "" {
		fail("invalid_token_response")
		return
	}

	// 2. Fetch verified user profile from Google OIDC userinfo
	userReq, _ := http.NewRequestWithContext(ctx, http.MethodGet, "https://openidconnect.googleapis.com/v1/userinfo", nil)
	userReq.Header.Set("Authorization", "Bearer "+tokenData.AccessToken)
	userResp, err := httpCli.Do(userReq)
	if err != nil {
		fail("userinfo_failed")
		return
	}
	defer userResp.Body.Close()
	userRaw, _ := io.ReadAll(io.LimitReader(userResp.Body, 1<<20))
	if userResp.StatusCode < 200 || userResp.StatusCode >= 300 {
		fail("userinfo_rejected")
		return
	}
	var profile struct {
		Sub           string `json:"sub"`
		Email         string `json:"email"`
		EmailVerified bool   `json:"email_verified"`
		Name          string `json:"name"`
		Picture       string `json:"picture"`
	}
	if err := json.Unmarshal(userRaw, &profile); err != nil || strings.TrimSpace(profile.Sub) == "" || strings.TrimSpace(profile.Email) == "" {
		fail("invalid_profile")
		return
	}
	if !profile.EmailVerified {
		fail("email_not_verified")
		return
	}

	email := strings.ToLower(strings.TrimSpace(profile.Email))
	sub := strings.TrimSpace(profile.Sub)
	fullName := strings.TrimSpace(profile.Name)
	if fullName == "" {
		fullName = strings.Split(email, "@")[0]
	}

	// 3. Find existing customer by google_id or email, or create a brand-new verified customer
	var customer models.Customer
	now := time.Now()
	found := false
	if err := db.Where("google_id = ?", sub).First(&customer).Error; err == nil {
		found = true
	} else if err := db.Where("LOWER(email) = ?", email).First(&customer).Error; err == nil {
		found = true
	}

	if found {
		if !customer.IsActive {
			fail("account_inactive")
			return
		}
		updates := map[string]interface{}{
			"last_login_at": &now,
			"is_verified":   true,
		}
		if customer.GoogleID == nil || *customer.GoogleID == "" {
			updates["google_id"] = sub
		}
		if strings.TrimSpace(customer.AvatarURL) == "" && strings.TrimSpace(profile.Picture) != "" {
			updates["avatar_url"] = strings.TrimSpace(profile.Picture)
		}
		if strings.TrimSpace(customer.FullName) == "" {
			updates["full_name"] = fullName
		}
		_ = db.Model(&models.Customer{}).Where("id = ?", customer.ID).Updates(updates).Error
	} else {
		var rndPass [24]byte
		_, _ = rand.Read(rndPass[:])
		hash, _ := bcrypt.GenerateFromPassword([]byte(hex.EncodeToString(rndPass[:])), bcrypt.DefaultCost)
		subCopy := sub
		customer = models.Customer{
			Email:       email,
			Password:    string(hash),
			FullName:    fullName,
			AvatarURL:   strings.TrimSpace(profile.Picture),
			GoogleID:    &subCopy,
			IsActive:    true,
			IsVerified:  true,
			LastLoginAt: &now,
		}
		if err := db.Create(&customer).Error; err != nil {
			fail("account_create_failed")
			return
		}
		go func(addr, nm string) {
			if services.IsEmailDeliveryReady(config.GetDB()) {
				_ = services.SendWelcomeEmail(config.GetDB(), addr, nm)
			}
		}(customer.Email, customer.FullName)
	}

	// 4. Issue standard customer JWT HttpOnly cookie and redirect back to frontend login handoff
	jwtToken, err := utils.GenerateCustomerJWT(customer.ID, customer.Email)
	if err != nil {
		fail("token_sign_failed")
		return
	}
	utils.SetAuthCookie(c, utils.CustomerAuthCookieName, jwtToken, utils.CustomerJWTTTL())

	dest := fmt.Sprintf("%s/login?google_auth=success&returnUrl=%s", base, url.QueryEscape(returnURL))
	c.Redirect(http.StatusFound, dest)
}
