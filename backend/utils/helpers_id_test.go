package utils

import "testing"

func TestParsePositiveUint(t *testing.T) {
	valid := map[string]uint{
		"1":      1,
		"42":     42,
		" 9876 ": 9876,
	}
	for in, want := range valid {
		got, ok := ParsePositiveUint(in)
		if !ok || got != want {
			t.Fatalf("ParsePositiveUint(%q) = (%d, %v), want (%d, true)", in, got, ok, want)
		}
	}

	invalid := []string{
		"",
		"   ",
		"0",
		"-1",
		"brands",
		"not-an-id",
		"1abc",
		"1 OR 1=1",
		"1 UNION SELECT 1",
		"999999999999999999999999999",
	}
	for _, in := range invalid {
		if got, ok := ParsePositiveUint(in); ok || got != 0 {
			t.Fatalf("ParsePositiveUint(%q) = (%d, %v), want (0, false)", in, got, ok)
		}
	}
}
