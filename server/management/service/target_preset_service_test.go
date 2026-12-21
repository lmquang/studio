package service_test

import (
	"testing"

	"github.com/gofeatureflag/flag-management-system/server/management/internal/testutil"
	"github.com/gofeatureflag/flag-management-system/server/management/model"
	"github.com/gofeatureflag/flag-management-system/server/management/repository"
	"github.com/gofeatureflag/flag-management-system/server/management/service"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func newTargetPresetService(db *repository.DB) *service.TargetPresetService {
	return service.NewTargetPresetService(repository.NewTargetPresetRepo(db), repository.NewAuditRepo(db))
}

func TestTargetPresetServiceCRUD(t *testing.T) {
	db := testutil.StartPostgres(t)
	svc := newTargetPresetService(db)
	ctx := t.Context()
	team := testutil.SeedTeam(t, db, testutil.SeedCompany(t, db, "Acme").ID, "Platform")
	actor := testutil.SeedUser(t, db, "actor@acme.com", "Actor", true)

	created, err := svc.Create(ctx, actor.ID, team.ID, &model.CreateTargetPresetRequest{
		Name:        " Internal QA ",
		Description: " Staff ",
		Query:       ` email ew "@acme.com" `,
	})
	require.NoError(t, err)
	assert.Equal(t, "Internal QA", created.Name)
	assert.Equal(t, "Staff", created.Description)
	assert.Equal(t, `email ew "@acme.com"`, created.Query)
	assert.Equal(t, team.ID, created.TeamID)
	assert.Equal(t, 1, auditCount(t, db, model.AuditActionCreate, model.AuditTargetTargetPreset))

	t.Run("case-insensitive duplicate name -> conflict", func(t *testing.T) {
		_, err := svc.Create(ctx, actor.ID, team.ID, &model.CreateTargetPresetRequest{
			Name:  "internal qa",
			Query: `country eq "FR"`,
		})
		assert.ErrorIs(t, err, service.ErrConflict)
	})

	t.Run("invalid query rejected", func(t *testing.T) {
		_, err := svc.Create(ctx, actor.ID, team.ID, &model.CreateTargetPresetRequest{
			Name:  "Broken",
			Query: `email eq`,
		})
		var verrs model.ValidationErrors
		require.ErrorAs(t, err, &verrs)
		assert.Equal(t, "query", verrs[0].Field)
	})

	t.Run("get, teamID, and list", func(t *testing.T) {
		got, err := svc.Get(ctx, created.ID)
		require.NoError(t, err)
		assert.Equal(t, created.ID, got.ID)
		tid, err := svc.TeamID(ctx, created.ID)
		require.NoError(t, err)
		assert.Equal(t, team.ID, tid)
		_, err = svc.TeamID(ctx, "00000000-0000-0000-0000-000000000000")
		assert.ErrorIs(t, err, service.ErrNotFound)
		list, err := svc.ListByTeam(ctx, team.ID)
		require.NoError(t, err)
		assert.Len(t, list, 1)
	})

	t.Run("no-op update skips audit", func(t *testing.T) {
		same, err := svc.Update(ctx, actor.ID, created.ID, &model.UpdateTargetPresetRequest{
			Name: new("Internal QA"),
		})
		require.NoError(t, err)
		assert.Equal(t, created.ID, same.ID)
		assert.Equal(t, 0, auditCount(t, db, model.AuditActionUpdate, model.AuditTargetTargetPreset))
	})

	t.Run("update and delete with audit", func(t *testing.T) {
		updated, err := svc.Update(ctx, actor.ID, created.ID, &model.UpdateTargetPresetRequest{
			Description: new("Updated"),
			Query:       new(`email ew "@corp.io"`),
		})
		require.NoError(t, err)
		assert.Equal(t, "Updated", updated.Description)
		assert.Equal(t, `email ew "@corp.io"`, updated.Query)
		assert.Equal(t, 1, auditCount(t, db, model.AuditActionUpdate, model.AuditTargetTargetPreset))

		require.NoError(t, svc.Delete(ctx, actor.ID, created.ID))
		assert.Equal(t, 1, auditCount(t, db, model.AuditActionDelete, model.AuditTargetTargetPreset))
		_, err = svc.Get(ctx, created.ID)
		assert.ErrorIs(t, err, service.ErrNotFound)
	})
}
