package service

import (
	"context"
	"strings"

	"github.com/gofeatureflag/flag-management-system/server/management/model"
	"github.com/gofeatureflag/flag-management-system/server/management/repository"
)

type TargetPresetService struct {
	repo  *repository.TargetPresetRepo
	audit *repository.AuditRepo
}

func NewTargetPresetService(repo *repository.TargetPresetRepo, audit *repository.AuditRepo) *TargetPresetService {
	return &TargetPresetService{repo: repo, audit: audit}
}

func validateTargetPresetFields(name, query *string) error {
	var errs model.ValidationErrors
	if name != nil {
		errs = append(errs, validateName(name, "name")...)
	}
	if query != nil {
		*query = strings.TrimSpace(*query)
		errs = append(errs, model.ValidateTargetPresetQuery(*query)...)
	}
	return errs.Err()
}

func (s *TargetPresetService) Create(
	ctx context.Context, actorID, teamID string, req *model.CreateTargetPresetRequest,
) (*model.TargetPreset, error) {
	req.Description = strings.TrimSpace(req.Description)
	if err := validateTargetPresetFields(&req.Name, &req.Query); err != nil {
		return nil, err
	}
	preset, err := s.repo.Create(ctx, teamID, actorID, req)
	if err != nil {
		return nil, writeError(err)
	}
	_ = s.audit.Record(ctx, nil, repository.AuditInput{
		ActorUserID: &actorID, TeamID: &teamID,
		Action: model.AuditActionCreate, TargetType: model.AuditTargetTargetPreset, TargetID: preset.ID, After: preset,
	})
	return preset, nil
}

func (s *TargetPresetService) Get(ctx context.Context, id string) (*model.TargetPreset, error) {
	return s.repo.GetByID(ctx, id)
}

func (s *TargetPresetService) TeamID(ctx context.Context, id string) (string, error) {
	return s.repo.TeamID(ctx, id)
}

func (s *TargetPresetService) ListByTeam(ctx context.Context, teamID string) ([]model.TargetPreset, error) {
	return s.repo.ListByTeam(ctx, teamID)
}

func (s *TargetPresetService) Update(
	ctx context.Context, actorID, id string, req *model.UpdateTargetPresetRequest,
) (*model.TargetPreset, error) {
	if req.Description != nil {
		trimmed := strings.TrimSpace(*req.Description)
		req.Description = &trimmed
	}
	if err := validateTargetPresetFields(req.Name, req.Query); err != nil {
		return nil, err
	}
	before, err := s.Get(ctx, id)
	if err != nil {
		return nil, err
	}
	if !changes(req.Name, before.Name) &&
		!changes(req.Description, before.Description) &&
		!changes(req.Query, before.Query) {
		return before, nil
	}
	after, err := s.repo.Update(ctx, id, req)
	if err != nil {
		return nil, writeError(err)
	}
	_ = s.audit.Record(ctx, nil, repository.AuditInput{
		ActorUserID: &actorID, TeamID: &after.TeamID,
		Action: model.AuditActionUpdate, TargetType: model.AuditTargetTargetPreset, TargetID: after.ID,
		Before: before, After: after,
	})
	return after, nil
}

func (s *TargetPresetService) Delete(ctx context.Context, actorID, id string) error {
	before, err := s.Get(ctx, id)
	if err != nil {
		return err
	}
	if err := s.repo.Delete(ctx, id); err != nil {
		return writeError(err)
	}
	_ = s.audit.Record(ctx, nil, repository.AuditInput{
		ActorUserID: &actorID, TeamID: &before.TeamID,
		Action: model.AuditActionDelete, TargetType: model.AuditTargetTargetPreset, TargetID: before.ID,
		Before: before,
	})
	return nil
}
