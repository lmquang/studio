import { describe, expect, it } from "vitest";
import { formatRoute, parseRoute } from "./route";

describe("hash route parsing and formatting", () => {
  it("defaults empty or bare hash to flags view", () => {
    expect(parseRoute("")).toEqual({ view: "flags", params: {} });
    expect(parseRoute("#")).toEqual({ view: "flags", params: {} });
    expect(parseRoute("#flags")).toEqual({ view: "flags", params: {} });
  });

  it("parses view and query parameters from hash", () => {
    expect(
      parseRoute("#flags?team=t1&flag=f9&tab=history&tags=beta,prod"),
    ).toEqual({
      view: "flags",
      team: "t1",
      flag: "f9",
      tab: "history",
      params: { tags: "beta,prod" },
    });
  });

  it("formats route omitting empty values and round-trips", () => {
    const state = {
      view: "audit",
      team: "team-1",
      params: { flagId: "flag-2", flagsetId: "fs-3", empty: "" },
    };
    const hash = formatRoute(state);
    expect(hash).toBe("#audit?team=team-1&flagId=flag-2&flagsetId=fs-3");
    expect(parseRoute(hash)).toEqual({
      view: "audit",
      team: "team-1",
      params: { flagId: "flag-2", flagsetId: "fs-3" },
    });
  });

  it("keeps bare hash when no params are present", () => {
    expect(formatRoute({ view: "flagsets", params: {} })).toBe("#flagsets");
  });
});
