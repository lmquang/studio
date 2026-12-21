import { describe, expect, it } from "vitest";
import {
  extractAttributes,
  isJsonLogicQuery,
  parseQuery,
  serializeQuery,
} from "./query";

describe("targeting query builder", () => {
  it("serializes and parses nikunjy/rules expressions", () => {
    const query = serializeQuery({
      combinator: "and",
      conditions: [
        { attribute: "email", operator: "ew", value: "@acme.com" },
        { attribute: "country", operator: "in", value: "FR, US" },
        { attribute: "beta", operator: "eq", value: "true" },
        { attribute: "companyId", operator: "pr", value: "" },
      ],
    });
    expect(query).toBe(
      'email ew "@acme.com" and country in ["FR", "US"] and beta eq true and companyId pr',
    );
    expect(parseQuery(query)).toEqual({
      combinator: "and",
      conditions: [
        { attribute: "email", operator: "ew", value: "@acme.com", negate: false },
        { attribute: "country", operator: "in", value: "FR, US", negate: false },
        { attribute: "beta", operator: "eq", value: "true", negate: false },
        { attribute: "companyId", operator: "pr", value: "", negate: false },
      ],
    });
  });

  it("handles negated clauses and detects JSONLogic queries", () => {
    const q = serializeQuery({
      combinator: "or",
      conditions: [
        { attribute: "plan", operator: "eq", value: "free", negate: true },
      ],
    });
    expect(q).toBe('not (plan eq "free")');
    expect(parseQuery(q)?.conditions[0]).toMatchObject({
      attribute: "plan",
      operator: "eq",
      value: "free",
      negate: true,
    });
    expect(isJsonLogicQuery('{"==":[{"var":"plan"},"pro"]}')).toBe(true);
    expect(parseQuery('{"==":[{"var":"plan"},"pro"]}')).toBeNull();
  });

  it("keeps quoted numeric strings quoted through a builder round trip", () => {
    const query = 'targetingKey in ["64", "4", "214"] and version eq "2"';
    const model = parseQuery(query);
    expect(model).not.toBeNull();
    expect(serializeQuery(model!)).toBe(query);
  });

  it("always serializes targetingKey values as strings", () => {
    expect(
      serializeQuery({
        combinator: "and",
        conditions: [
          { attribute: "targetingKey", operator: "in", value: "64, 4" },
          { attribute: "targetingKey", operator: "ne", value: "80" },
        ],
      }),
    ).toBe('targetingKey in ["64", "4"] and targetingKey ne "80"');
  });

  it("keeps unquoted numbers and booleans as literals", () => {
    const query = "age gt 18 and score in [1, 2] and beta eq true";
    expect(serializeQuery(parseQuery(query)!)).toBe(query);
  });

  it("extracts attribute suggestions from flagset test and enrichment contexts", () => {
    const attrs = extractAttributes({
      id: "fs-1",
      teamId: "t-1",
      name: "prod",
      description: "",
      flagCount: 0,
      enabledFlagCount: 0,
      apiKeyCount: 0,
      evaluationContextEnrichment: { env: "prod", region: "eu" },
      defaultTestingEvaluationContext: {
        targetingKey: "u1",
        attributes: { email: "a@b.com", plan: "pro" },
      },
    });
    expect(attrs).toEqual(["targetingKey", "email", "plan", "env", "region"]);
  });
});
