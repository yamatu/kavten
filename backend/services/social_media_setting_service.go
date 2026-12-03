package services

import (
	"errors"
	"fmt"
	"net/url"
	"strings"

	"kavten-backend/models"

	"gorm.io/gorm"
)

var socialPlatformDomains = map[string][]string{
	"X":         {"x.com", "twitter.com"},
	"Facebook":  {"facebook.com", "fb.com"},
	"Instagram": {"instagram.com"},
	"LinkedIn":  {"linkedin.com"},
	"YouTube":   {"youtube.com", "youtu.be", "m.youtube.com"},
	"TikTok":    {"tiktok.com"},
	"WhatsApp":  {"wa.me", "whatsapp.com", "api.whatsapp.com", "web.whatsapp.com"},
}

type SocialMediaSettingService struct {
	db *gorm.DB
}

type SocialMediaValidationError struct {
	err error
}

func (e *SocialMediaValidationError) Error() string {
	return e.err.Error()
}

func IsSocialMediaValidationError(err error) bool {
	var validationErr *SocialMediaValidationError
	return errors.As(err, &validationErr)
}

func NewSocialMediaSettingService(db *gorm.DB) *SocialMediaSettingService {
	return &SocialMediaSettingService{db: db}
}

func (s *SocialMediaSettingService) GetOrCreate() (*models.SocialMediaSetting, error) {
	var setting models.SocialMediaSetting
	if err := s.db.First(&setting, 1).Error; err == nil {
		return &setting, nil
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}

	// Start empty: every social profile is configured by the operator in the
	// admin panel. Seeding defaults here used to leak another site's accounts
	// (and a personal LinkedIn profile) onto this storefront.
	setting.ID = 1
	if err := s.db.Create(&setting).Error; err != nil {
		return nil, err
	}
	return &setting, nil
}

func (s *SocialMediaSettingService) Update(req models.SocialMediaSettingRequest) (*models.SocialMediaSetting, error) {
	setting, err := s.GetOrCreate()
	if err != nil {
		return nil, err
	}

	values := []struct {
		platform string
		raw      string
		target   *string
	}{
		{platform: "X", raw: req.XURL, target: &setting.XURL},
		{platform: "Facebook", raw: req.FacebookURL, target: &setting.FacebookURL},
		{platform: "Instagram", raw: req.InstagramURL, target: &setting.InstagramURL},
		{platform: "LinkedIn", raw: req.LinkedInURL, target: &setting.LinkedInURL},
		{platform: "YouTube", raw: req.YouTubeURL, target: &setting.YouTubeURL},
		{platform: "TikTok", raw: req.TikTokURL, target: &setting.TikTokURL},
		{platform: "WhatsApp", raw: req.WhatsAppURL, target: &setting.WhatsAppURL},
	}

	for _, value := range values {
		normalized, normalizeErr := NormalizeSocialMediaURL(value.platform, value.raw)
		if normalizeErr != nil {
			return nil, &SocialMediaValidationError{err: normalizeErr}
		}
		*value.target = normalized
	}

	if err := s.db.Save(setting).Error; err != nil {
		return nil, err
	}
	return setting, nil
}

func NormalizeSocialMediaURL(platform, raw string) (string, error) {
	value := strings.TrimSpace(raw)
	if value == "" {
		return "", nil
	}

	parsed, err := url.ParseRequestURI(value)
	if err != nil || parsed.Hostname() == "" || (parsed.Scheme != "https" && parsed.Scheme != "http") {
		return "", fmt.Errorf("%s URL must be a complete http or https URL", platform)
	}
	if parsed.User != nil {
		return "", fmt.Errorf("%s URL must not contain credentials", platform)
	}

	allowedDomains, ok := socialPlatformDomains[platform]
	if !ok {
		return "", fmt.Errorf("unsupported social platform: %s", platform)
	}
	host := strings.ToLower(strings.TrimSuffix(parsed.Hostname(), "."))
	for _, domain := range allowedDomains {
		if host == domain || strings.HasSuffix(host, "."+domain) {
			return parsed.String(), nil
		}
	}

	return "", fmt.Errorf("%s URL must use %s", platform, strings.Join(allowedDomains, " or "))
}
