import { describe, expect, it } from "vitest";
import {
  canEdit,
  experimentationStatus,
  initialPayload,
  payloadChanges,
  progressivePercentNow,
  renameVariation,
  validatePayload,
} from "./payload";
import { objectJSON } from "./ui";

describe("flag payloads", () => {
  it.each(["boolean", "string", "int", "float", "number", "json"])(
    "creates valid %s defaults",
    (type) => {
      expect(validatePayload(initialPayload(type))).toEqual([]);
    },
  );
  it("distinguishes int and float initial variation values", () => {
    const intP = initialPayload("int");
    const floatP = initialPayload("float");
    expect(Number.isInteger(intP.variations.on)).toBe(true);
    expect(Number.isInteger(floatP.variations.on)).toBe(false);
  });
  it("rejects percentages that do not sum to 100", () => {
    const p = initialPayload("boolean");
    p.defaultRule = { percentage: { on: 75, off: 15 } };
    expect(validatePayload(p)).toContain(
      "Default rule: percentages must total 100.",
    );
  });
  it("rejects references to deleted variations", () => {
    const p = initialPayload("boolean");
    p.defaultRule = { variation: "missing" };
    expect(validatePayload(p)).toContain(
      "Default rule: variation does not exist.",
    );
  });
  it("rejects empty targeting queries even when disabled", () => {
    const p = initialPayload("boolean");
    p.targeting = [{ disable: true, query: "", variation: "on" }];
    expect(validatePayload(p)).toContain("Rule 1: query is required.");
  });
  it("keeps enabled state outside the payload", () => {
    const p = { ...initialPayload("boolean"), disable: true };
    expect(validatePayload(p)).toContain(
      "Use the flag status toggle, not payload.disable.",
    );
  });
  it("reports changed top-level sections without dropping custom fields", () => {
    const p = { ...initialPayload("boolean"), metadata: { custom: { a: 1 } } };
    const next = { ...p, defaultRule: { variation: "on" } };
    expect(payloadChanges(p, next)).toEqual(["defaultRule"]);
    expect(next.metadata).toEqual(p.metadata);
  });
  it.each(["null", "[]", "1", '"hello"'])(
    "rejects non-object JSON: %s",
    (text) => {
      expect(() => objectJSON(text)).toThrow("Expected a JSON object.");
    },
  );
  it.each(["viewer", "member", undefined])(
    "does not grant write access to %s",
    (role) => expect(canEdit(role)).toBe(false),
  );
  it.each(["admin", "editor"])("grants write access to %s", (role) =>
    expect(canEdit(role)).toBe(true),
  );
  it("renames a variation key in place and updates rule and scheduled references", () => {
    const p = {
      variations: { on: true, off: false },
      defaultRule: { percentage: { on: 30, off: 70 } },
      targeting: [{ name: "r1", query: 'plan eq "pro"', variation: "on" }],
      scheduledRollout: [
        {
          date: "2030-01-01T00:00:00.000Z",
          defaultRule: { variation: "on" },
        },
      ],
    };
    const next = renameVariation(p, "on", "enabled");
    expect(Object.keys(next.variations)).toEqual(["enabled", "off"]);
    expect(next.defaultRule.percentage).toEqual({ enabled: 30, off: 70 });
    expect(next.targeting?.[0].variation).toBe("enabled");
    expect(next.scheduledRollout?.[0].defaultRule?.variation).toBe("enabled");
  });
  it("computes experimentation status and progressive rollout percent", () => {
    const now = new Date("2026-06-15T00:00:00.000Z");
    expect(
      experimentationStatus(
        {
          start: "2026-06-20T00:00:00.000Z",
          end: "2026-06-30T00:00:00.000Z",
        },
        now,
      ),
    ).toBe("upcoming");
    expect(
      experimentationStatus(
        {
          start: "2026-06-01T00:00:00.000Z",
          end: "2026-06-30T00:00:00.000Z",
        },
        now,
      ),
    ).toBe("running");
    expect(
      experimentationStatus(
        {
          start: "2026-05-01T00:00:00.000Z",
          end: "2026-06-01T00:00:00.000Z",
        },
        now,
      ),
    ).toBe("ended");
    expect(
      progressivePercentNow(
        {
          initial: {
            variation: "off",
            percentage: 0,
            date: "2026-06-10T00:00:00.000Z",
          },
          end: {
            variation: "on",
            percentage: 100,
            date: "2026-06-20T00:00:00.000Z",
          },
        },
        now,
      ),
    ).toBe(50);
  });
  it("validates experimentation end after start", () => {
    const p = {
      ...initialPayload("boolean"),
      experimentation: {
        start: "2026-06-20T00:00:00.000Z",
        end: "2026-06-10T00:00:00.000Z",
      },
    };
    expect(validatePayload(p)).toContain(
      "Experimentation: end date must be after start date.",
    );
  });
});
