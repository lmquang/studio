package model

import (
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestValidateTargetPresetQuery(t *testing.T) {
	longQuery := "b" + strings.Repeat(".b", maxQueryLen/2) + ` eq "x"`
	reduceQuery := `{"==":[{"reduce":[{"var":"arr"},{"cat":[{"var":"accumulator"},{"var":"current"}]},""]},"nomatch"]}`

	tests := []struct {
		name    string
		query   string
		wantMsg string
	}{
		{"valid nikunjy query", `email ew "@acme.com" and country in ["FR", "US"]`, ""},
		{"valid jsonlogic query", `{"==":[{"var":"plan"},"pro"]}`, ""},
		{"empty query", "   ", "query is required"},
		{"query too long", longQuery, "query max 4096 characters"},
		{"jsonlogic reduce rejected", reduceQuery, "jsonlogic reduce is not allowed"},
		{"invalid nikunjy syntax", `email eq`, "invalid"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			errs := ValidateTargetPresetQuery(tt.query)
			if tt.wantMsg == "" {
				assert.Empty(t, errs)
				return
			}
			assert.NotEmpty(t, errs)
			assert.Equal(t, "query", errs[0].Field)
			assert.Contains(t, strings.ToLower(errs[0].Message), strings.ToLower(tt.wantMsg))
		})
	}
}

func FuzzValidateTargetPresetQuery(f *testing.F) {
	f.Add(`email ew "@acme.com"`)
	f.Add(`{"==":[{"var":"country"},"FR"]}`)
	f.Add("")
	f.Add(`{"reduce":[]}`)
	f.Fuzz(func(t *testing.T, query string) {
		errs := ValidateTargetPresetQuery(query)
		if strings.TrimSpace(query) == "" {
			assert.NotEmpty(t, errs)
		}
	})
}
