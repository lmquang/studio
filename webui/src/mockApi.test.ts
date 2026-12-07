import { beforeEach, describe, expect, it } from "vitest";
import { mockRequest, resetMockStore } from "./mockApi";
import type { Flag, FlagRow, Me, Page } from "./types";

beforeEach(() => {
  resetMockStore();
});

describe("dev mock API", () => {
  it("returns an authenticated local super admin and seeded flags", async () => {
    const me = await mockRequest<{ data: Me }>("/auth/me");
    expect(me.data.user.isSuperAdmin).toBe(true);
    const teamId = me.data.membership[0].teamId;
    const flags = await mockRequest<Page<FlagRow>>(
      `/teams/${teamId}/flags?tags=checkout,release`,
    );
    expect(flags.data.map((f) => f.name)).toEqual(["new-checkout"]);
  });

  it("supports creating, updating, and auditing flags in memory", async () => {
    const created = await mockRequest<{ data: Flag }>(
      "/flagsets/0194f000-0000-7000-8000-000000000101/flags",
      "POST",
      {
        name: "mock-test-flag",
        comment: "init",
        payload: {
          variations: { on: true, off: false },
          defaultRule: { variation: "off" },
        },
      },
    );
    expect(created.data.currentVersion).toBe(1);
    const updated = await mockRequest<{ data: Flag }>(
      `/flags/${created.data.id}`,
      "PUT",
      {
        comment: "enable",
        payload: {
          variations: { on: true, off: false },
          defaultRule: { variation: "on" },
        },
      },
    );
    expect(updated.data.currentVersion).toBe(2);
    const audit = await mockRequest<Page<{ flagId?: string; action: string }>>(
      `/audit?flagId=${created.data.id}`,
    );
    expect(audit.data.map((a) => a.action)).toEqual(["update", "create"]);
  });
});
