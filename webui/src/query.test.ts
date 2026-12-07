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
