package services

import "testing"

func TestNormalizeSocialMediaURL(t *testing.T) {
	tests := []struct {
		name     string
		platform string
		raw      string
		want     string
		wantErr  bool
	}{
		{name: "blank disables platform", platform: "X", raw: "  ", want: ""},
		{name: "x profile", platform: "X", raw: "https://x.com/kavten", want: "https://x.com/kavten"},
		{name: "legacy twitter profile", platform: "X", raw: "https://twitter.com/kavten", want: "https://twitter.com/kavten"},
		{name: "linkedin subdomain", platform: "LinkedIn", raw: "https://www.linkedin.com/company/kavten", want: "https://www.linkedin.com/company/kavten"},
		{name: "wrong platform domain", platform: "Instagram", raw: "https://example.com/kavten", wantErr: true},
		{name: "javascript scheme", platform: "Facebook", raw: "javascript:alert(1)", wantErr: true},
		{name: "domain suffix attack", platform: "Facebook", raw: "https://facebook.com.attacker.test/kavten", wantErr: true},
		{name: "credentials rejected", platform: "LinkedIn", raw: "https://user:pass@linkedin.com/company/kavten", wantErr: true},

		// YouTube
		{name: "youtube handle", platform: "YouTube", raw: "https://youtube.com/@kavten?si=pi9dLpU5fYMAh-1v", want: "https://youtube.com/@kavten?si=pi9dLpU5fYMAh-1v"},
		{name: "youtube short link", platform: "YouTube", raw: "https://youtu.be/abc123", want: "https://youtu.be/abc123"},
		{name: "youtube rejects other host", platform: "YouTube", raw: "https://vimeo.com/kavten", wantErr: true},

		// TikTok
		{name: "tiktok profile", platform: "TikTok", raw: "https://www.tiktok.com/@kavtendiy", want: "https://www.tiktok.com/@kavtendiy"},
		{name: "tiktok rejects lookalike", platform: "TikTok", raw: "https://tiktok.com.attacker.test/@kavtendiy", wantErr: true},

		// WhatsApp
		{name: "whatsapp message link", platform: "WhatsApp", raw: "https://wa.me/message/7L4YVHYQ5JBQJ1", want: "https://wa.me/message/7L4YVHYQ5JBQJ1"},
		{name: "whatsapp api host", platform: "WhatsApp", raw: "https://api.whatsapp.com/send?phone=8613301553506", want: "https://api.whatsapp.com/send?phone=8613301553506"},
		{name: "whatsapp rejects other host", platform: "WhatsApp", raw: "https://telegram.me/kavten", wantErr: true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := NormalizeSocialMediaURL(tt.platform, tt.raw)
			if tt.wantErr {
				if err == nil {
					t.Fatalf("expected an error, got %q", got)
				}
				return
			}
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if got != tt.want {
				t.Fatalf("got %q, want %q", got, tt.want)
			}
		})
	}
}
