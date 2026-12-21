package handler

import (
	"github.com/gofeatureflag/flag-management-system/server/management/api/middleware"
	"github.com/gofeatureflag/flag-management-system/server/management/model"
	"github.com/gofeatureflag/flag-management-system/server/management/service"
	"github.com/labstack/echo/v5"
)

// TargetPresetHandler serves team-scoped reusable targeting presets. Access is
// enforced by the RBAC middleware on each route.
type TargetPresetHandler struct{ svc *service.TargetPresetService }

func NewTargetPresetHandler(svc *service.TargetPresetService) *TargetPresetHandler {
	return &TargetPresetHandler{svc: svc}
}

// ListByTeam godoc
// @Summary  List target presets of a team
// @Tags     target-presets
// @Produce  json
// @Param    teamId path string true "team id"
// @Success  200    {object} model.APIResponse{data=[]model.TargetPreset}
// @Failure  401    {object} model.APIResponse "no valid session"
// @Failure  403    {object} model.APIResponse "insufficient role"
// @Failure  404    {object} model.APIResponse "not found, or a malformed id"
// @Router   /teams/{teamId}/target-presets [get]
func (h *TargetPresetHandler) ListByTeam(c *echo.Context) error {
	items, err := h.svc.ListByTeam(c.Request().Context(), c.Param("teamId"))
	if err != nil {
		return writeServiceError(c, err, "failed to list target presets")
	}
	return ok(c, items)
}

// Create godoc
// @Summary  Create a target preset under a team (team editor)
// @Tags     target-presets
// @Accept   json
// @Produce  json
// @Param    teamId path string                          true "team id"
// @Param    body   body model.CreateTargetPresetRequest true "target preset"
// @Success  201    {object} model.APIResponse{data=model.TargetPreset}
// @Failure  400    {object} model.APIResponse
// @Failure  401    {object} model.APIResponse "no valid session"
// @Failure  403    {object} model.APIResponse
// @Failure  404    {object} model.APIResponse
// @Failure  409    {object} model.APIResponse "target preset name already used in the team"
// @Failure  413    {object} model.APIResponse "body larger than 256 KiB"
// @Router   /teams/{teamId}/target-presets [post]
func (h *TargetPresetHandler) Create(c *echo.Context) error {
	var req model.CreateTargetPresetRequest
	if err := c.Bind(&req); err != nil {
		return bindError(c, err)
	}
	claims := middleware.MustClaims(c)
	preset, err := h.svc.Create(c.Request().Context(), claims.UserID, c.Param("teamId"), &req)
	if err != nil {
		return writeServiceError(c, err, "failed to create target preset")
	}
	return created(c, preset)
}

// Get godoc
// @Summary  Get a target preset
// @Tags     target-presets
// @Produce  json
// @Param    id path string true "target preset id"
// @Success  200 {object} model.APIResponse{data=model.TargetPreset}
// @Failure  401 {object} model.APIResponse "no valid session"
// @Failure  403 {object} model.APIResponse "insufficient role"
// @Failure  404 {object} model.APIResponse "not found, or a malformed id"
// @Router   /target-presets/{id} [get]
func (h *TargetPresetHandler) Get(c *echo.Context) error {
	preset, err := h.svc.Get(c.Request().Context(), c.Param("id"))
	if err != nil {
		return writeServiceError(c, err, "failed to get target preset")
	}
	return ok(c, preset)
}

// Update godoc
// @Summary  Update a target preset (team editor)
// @Tags     target-presets
// @Accept   json
// @Produce  json
// @Param    id   path string                          true "target preset id"
// @Param    body body model.UpdateTargetPresetRequest true "fields to update"
// @Success  200  {object} model.APIResponse{data=model.TargetPreset}
// @Failure  400  {object} model.APIResponse
// @Failure  401  {object} model.APIResponse "no valid session"
// @Failure  403  {object} model.APIResponse
// @Failure  404  {object} model.APIResponse
// @Failure  409  {object} model.APIResponse "target preset name already used in the team"
// @Failure  413  {object} model.APIResponse "body larger than 256 KiB"
// @Router   /target-presets/{id} [patch]
func (h *TargetPresetHandler) Update(c *echo.Context) error {
	var req model.UpdateTargetPresetRequest
	if err := c.Bind(&req); err != nil {
		return bindError(c, err)
	}
	claims := middleware.MustClaims(c)
	preset, err := h.svc.Update(c.Request().Context(), claims.UserID, c.Param("id"), &req)
	if err != nil {
		return writeServiceError(c, err, "failed to update target preset")
	}
	return ok(c, preset)
}

// Delete godoc
// @Summary  Delete a target preset (team editor)
// @Tags     target-presets
// @Produce  json
// @Param    id path string true "target preset id"
// @Success  204 "No Content"
// @Failure  401 {object} model.APIResponse "no valid session"
// @Failure  403 {object} model.APIResponse
// @Failure  404 {object} model.APIResponse
// @Router   /target-presets/{id} [delete]
func (h *TargetPresetHandler) Delete(c *echo.Context) error {
	claims := middleware.MustClaims(c)
	if err := h.svc.Delete(c.Request().Context(), claims.UserID, c.Param("id")); err != nil {
		return writeServiceError(c, err, "failed to delete target preset")
	}
	return noContent(c)
}
