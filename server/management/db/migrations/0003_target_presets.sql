-- +goose Up
-- +goose StatementBegin
CREATE TABLE target_presets (
    id          UUID PRIMARY KEY DEFAULT uuidv7(),
    team_id     UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    name        CITEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    query       TEXT NOT NULL,
    created_by  UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT target_presets_team_name_unique UNIQUE (team_id, name)
);
CREATE INDEX idx_target_presets_team ON target_presets(team_id);

ALTER TABLE audit_log DROP CONSTRAINT IF EXISTS audit_log_target_type_check;
ALTER TABLE audit_log ADD CONSTRAINT audit_log_target_type_check CHECK (target_type IN (
    'company','company_member','team','team_member','flagset','api_key','flag','target_preset'
));
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
ALTER TABLE audit_log DROP CONSTRAINT IF EXISTS audit_log_target_type_check;
ALTER TABLE audit_log ADD CONSTRAINT audit_log_target_type_check CHECK (target_type IN (
    'company','company_member','team','team_member','flagset','api_key','flag'
));
DROP TABLE IF EXISTS target_presets;
-- +goose StatementEnd
