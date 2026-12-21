package api

import (
	"github.com/gofeatureflag/flag-management-system/server/management/api/middleware"
	"github.com/gofeatureflag/flag-management-system/server/management/model"
	"github.com/labstack/echo/v5"
)

func registerTargetPresetRoutes(g *echo.Group, h Handlers, s Services) {
	if h.TargetPresets == nil || s.TargetPresets == nil {
		return
	}
	g.GET("/teams/:teamId/target-presets", h.TargetPresets.ListByTeam,
		middleware.RequireTeamRole(s.Teams, "teamId", model.RoleViewer))
	g.POST("/teams/:teamId/target-presets", h.TargetPresets.Create,
		middleware.RequireTeamRole(s.Teams, "teamId", model.RoleEditor))

	viewer := middleware.RequireTargetPresetRole(s.Teams, s.TargetPresets, "id", model.RoleViewer)
	editor := middleware.RequireTargetPresetRole(s.Teams, s.TargetPresets, "id", model.RoleEditor)
	tp := g.Group("/target-presets/:id")
	tp.GET("", h.TargetPresets.Get, viewer)
	tp.PATCH("", h.TargetPresets.Update, editor)
	tp.DELETE("", h.TargetPresets.Delete, editor)
}
