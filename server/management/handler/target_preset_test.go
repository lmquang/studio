package handler

import (
	"net/http"
	"testing"

	"github.com/gofeatureflag/flag-management-system/server/management/internal/testutil"
	"github.com/gofeatureflag/flag-management-system/server/management/repository"
	"github.com/gofeatureflag/flag-management-system/server/management/service"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestTargetPresetHandler(t *testing.T) {
	s := newStack(t)
	svc := service.NewTargetPresetService(repository.NewTargetPresetRepo(s.db), repository.NewAuditRepo(s.db))
	h := NewTargetPresetHandler(svc)
	actor := testutil.SeedUser(t, s.db, "actor@acme.com", "Actor", true)
	co := testutil.SeedCompany(t, s.db, "Acme")
	team := testutil.SeedTeam(t, s.db, co.ID, "Platform")

	var presetID string

	t.Run("Create success", func(t *testing.T) {
		c, rec := reqCtx(http.MethodPost, `{"name":"Internal QA","description":"Staff","query":"email ew \"@acme.com\""}`)
		params(c, "teamId", team.ID)
		withClaims(c, actor.ID, true)
		require.NoError(t, h.Create(c))
		assert.Equal(t, http.StatusCreated, rec.Code)
		data := dataMap(t, decodeResp(t, rec).Data)
		assert.Equal(t, "Internal QA", data["name"])
		presetID = data["id"].(string)
	})

	t.Run("Create validation error", func(t *testing.T) {
		c, rec := reqCtx(http.MethodPost, `{"name":"","query":""}`)
		params(c, "teamId", team.ID)
		withClaims(c, actor.ID, true)
		require.NoError(t, h.Create(c))
		assert.Equal(t, http.StatusBadRequest, rec.Code)
		errs := decodeResp(t, rec).Errors
		assert.Contains(t, errs, "name")
		assert.Contains(t, errs, "query")
	})

	t.Run("Create duplicate -> 409", func(t *testing.T) {
		c, rec := reqCtx(http.MethodPost, `{"name":"internal qa","query":"country eq \"FR\""}`)
		params(c, "teamId", team.ID)
		withClaims(c, actor.ID, true)
		require.NoError(t, h.Create(c))
		assert.Equal(t, http.StatusConflict, rec.Code)
		assert.Equal(t, "target preset name already used in this team", decodeResp(t, rec).Message)
	})

	t.Run("ListByTeam and Get", func(t *testing.T) {
		c, rec := reqCtx(http.MethodGet, "")
		params(c, "teamId", team.ID)
		withClaims(c, actor.ID, true)
		require.NoError(t, h.ListByTeam(c))
		assert.Equal(t, http.StatusOK, rec.Code)
		assert.Equal(t, []string{presetID}, ids(t, decodeResp(t, rec).Data, "id"))

		c2, rec2 := reqCtx(http.MethodGet, "")
		params(c2, "id", presetID)
		withClaims(c2, actor.ID, true)
		require.NoError(t, h.Get(c2))
		assert.Equal(t, http.StatusOK, rec2.Code)
	})

	t.Run("Update and Delete", func(t *testing.T) {
		c, rec := reqCtx(http.MethodPatch, `{"description":"Updated"}`)
		params(c, "id", presetID)
		withClaims(c, actor.ID, true)
		require.NoError(t, h.Update(c))
		assert.Equal(t, http.StatusOK, rec.Code)
		assert.Equal(t, "Updated", dataMap(t, decodeResp(t, rec).Data)["description"])

		c2, rec2 := reqCtx(http.MethodDelete, "")
		params(c2, "id", presetID)
		withClaims(c2, actor.ID, true)
		require.NoError(t, h.Delete(c2))
		assert.Equal(t, http.StatusNoContent, rec2.Code)

		c3, rec3 := reqCtx(http.MethodGet, "")
		params(c3, "id", presetID)
		withClaims(c3, actor.ID, true)
		require.NoError(t, h.Get(c3))
		assert.Equal(t, http.StatusNotFound, rec3.Code)
	})
}
