package model

import (
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/thomaspoignant/go-feature-flag/modules/core/flag"
)

// TargetPreset is a reusable, team-scoped targeting query that editors copy
// into flag targeting rules. Editing or deleting a preset does not mutate flags
// that previously copied it.
type TargetPreset struct {
	ID            string    `db:"id" json:"id"`
	TeamID        string    `db:"team_id" json:"teamId"`
	Name          string    `db:"name" json:"name"`
	Description   string    `db:"description" json:"description"`
	Query         string    `db:"query" json:"query"`
	CreatedBy     *string   `db:"created_by" json:"createdBy,omitempty"`
	CreatedByName *string   `db:"created_by_name" json:"createdByName,omitempty"`
	CreatedAt     time.Time `db:"created_at" json:"createdAt"`
	UpdatedAt     time.Time `db:"updated_at" json:"updatedAt"`
}

type CreateTargetPresetRequest struct {
	Name        string `json:"name" validate:"required" example:"Internal QA"`
	Description string `json:"description" example:"Staff accounts"`
	Query       string `json:"query" validate:"required" example:"email ew \"@acme.com\""`
}

type UpdateTargetPresetRequest struct {
	Name        *string `json:"name,omitempty"`
	Description *string `json:"description,omitempty"`
	Query       *string `json:"query,omitempty"`
}

// ValidateTargetPresetQuery checks a preset's targeting query against the same
// length, JSONLogic reduce, and GOFF core syntax rules enforced on flag rules.
func ValidateTargetPresetQuery(query string) ValidationErrors {
	const field = "query"
	q := strings.TrimSpace(query)
	if q == "" {
		return ValidationErrors{{Field: field, Message: "query is required"}}
	}
	if utf8.RuneCountInString(q) > maxQueryLen {
		return ValidationErrors{{Field: field, Message: fmt.Sprintf("query max %d characters", maxQueryLen)}}
	}
	var sample any = true
	rule := flag.Rule{Query: &q, VariationResult: new("on")}
	if rule.GetQueryFormat() == flag.JSONLogicQueryFormat && usesJSONLogicReduce(q) {
		return ValidationErrors{{Field: field, Message: "jsonlogic reduce is not allowed"}}
	}
	if err := rule.IsValid(false, map[string]*any{"on": &sample}); err != nil {
		return ValidationErrors{{Field: field, Message: err.Error()}}
	}
	return nil
}
