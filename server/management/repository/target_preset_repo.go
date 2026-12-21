package repository

import (
	"context"
	"errors"

	"github.com/gofeatureflag/flag-management-system/server/management/model"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// ErrTargetPresetNameTaken means another preset in the same team has the name.
var ErrTargetPresetNameTaken = errors.New("target preset name already used in this team")

type TargetPresetRepo struct{ db *DB }

func NewTargetPresetRepo(db *DB) *TargetPresetRepo { return &TargetPresetRepo{db: db} }

const targetPresetSelect = `
	SELECT p.id, p.team_id, p.name, p.description, p.query,
	       p.created_by, u.name AS created_by_name, p.created_at, p.updated_at
	FROM target_presets p
	LEFT JOIN users u ON u.id = p.created_by`

func scanTargetPreset(row pgx.Row, p *model.TargetPreset) error {
	return row.Scan(
		&p.ID, &p.TeamID, &p.Name, &p.Description, &p.Query,
		&p.CreatedBy, &p.CreatedByName, &p.CreatedAt, &p.UpdatedAt,
	)
}

func mapTargetPresetNameTaken(err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.ConstraintName == "target_presets_team_name_unique" {
		return ErrTargetPresetNameTaken
	}
	return err
}

func (r *TargetPresetRepo) Create(
	ctx context.Context, teamID, createdBy string, req *model.CreateTargetPresetRequest,
) (*model.TargetPreset, error) {
	var id string
	err := r.db.Pool.QueryRow(ctx, `
		INSERT INTO target_presets (team_id, name, description, query, created_by)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING id`,
		teamID, req.Name, req.Description, req.Query, createdBy,
	).Scan(&id)
	if err != nil {
		return nil, mapTargetPresetNameTaken(err)
	}
	return r.GetByID(ctx, id)
}

func (r *TargetPresetRepo) GetByID(ctx context.Context, id string) (*model.TargetPreset, error) {
	var p model.TargetPreset
	err := scanTargetPreset(r.db.Pool.QueryRow(ctx, targetPresetSelect+` WHERE p.id = $1`, id), &p)
	if err != nil {
		if isNoRows(err) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &p, nil
}

// TeamID returns the team owning the target preset (used by RBAC middleware).
func (r *TargetPresetRepo) TeamID(ctx context.Context, id string) (string, error) {
	var teamID string
	err := r.db.Pool.QueryRow(ctx, `SELECT team_id FROM target_presets WHERE id = $1`, id).Scan(&teamID)
	if isNoRows(err) {
		return "", ErrNotFound
	}
	return teamID, err
}

func (r *TargetPresetRepo) ListByTeam(ctx context.Context, teamID string) ([]model.TargetPreset, error) {
	rows, err := r.db.Pool.Query(ctx, targetPresetSelect+` WHERE p.team_id = $1 ORDER BY p.name ASC`, teamID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]model.TargetPreset, 0)
	for rows.Next() {
		var p model.TargetPreset
		if err := scanTargetPreset(rows, &p); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

func (r *TargetPresetRepo) Update(
	ctx context.Context, id string, req *model.UpdateTargetPresetRequest,
) (*model.TargetPreset, error) {
	var updatedID string
	err := r.db.Pool.QueryRow(ctx, `
		UPDATE target_presets
		SET name        = COALESCE($2, name),
		    description = COALESCE($3, description),
		    query       = COALESCE($4, query),
		    updated_at  = NOW()
		WHERE id = $1
		RETURNING id`,
		id, req.Name, req.Description, req.Query,
	).Scan(&updatedID)
	if err != nil {
		if isNoRows(err) {
			return nil, ErrNotFound
		}
		return nil, mapTargetPresetNameTaken(err)
	}
	return r.GetByID(ctx, updatedID)
}

func (r *TargetPresetRepo) Delete(ctx context.Context, id string) error {
	ct, err := r.db.Pool.Exec(ctx, `DELETE FROM target_presets WHERE id = $1`, id)
	if err != nil {
		return err
	}
	if ct.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}
