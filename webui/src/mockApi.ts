import { APIError } from "./api";
import { inferFlagType } from "./snippets";
import type {
  APIKey,
  Audit,
  Company,
  Flag,
  FlagRow,
  Flagset,
  Me,
  Member,
  Payload,
  TargetPreset,
  Team,
  Version,
} from "./types";

interface MockStore {
  me: Me;
  companies: Company[];
  companyMembers: Member[];
  teams: Team[];
  teamMembers: Record<string, Member[]>;
  flagsets: Flagset[];
  apiKeys: Record<string, APIKey[]>;
  flags: Flag[];
  targetPresets: TargetPreset[];
  versions: Record<string, Version[]>;
  audit: Audit[];
  nextAuditId: number;
}

function nowISO(offsetMs = 0) {
  return new Date(Date.now() + offsetMs).toISOString();
}

function inferRowType(payload: Payload): string {
  const t = inferFlagType(payload);
  if (t === "integer") return "int";
  if (t === "object") return "json";
  return t;
}

function summarizeRow(flag: Flag, flagsetName: string): FlagRow {
  const variations = Object.keys(flag.payload.variations ?? {});
  const def = flag.payload.defaultRule;
  let distribution: Record<string, number> | undefined;
  let progressiveRollout: { from: number; to: number } | undefined;
  if (def?.progressiveRollout) {
    progressiveRollout = {
      from: def.progressiveRollout.initial.percentage,
      to: def.progressiveRollout.end.percentage,
    };
  } else if (def?.percentage) {
    distribution = Object.fromEntries(
      Object.entries(def.percentage).filter(([, v]) => v > 0),
    );
  } else if (def?.variation) {
    distribution = { [def.variation]: 100 };
  }
  const tags = Array.isArray(flag.payload.metadata?.tags)
    ? flag.payload.metadata.tags.filter((t): t is string => typeof t === "string")
    : undefined;
  return {
    id: flag.id,
    flagsetId: flag.flagsetId,
    flagsetName,
    name: flag.name,
    type: inferRowType(flag.payload),
    disabled: flag.disabled,
    currentVersion: flag.currentVersion,
    updatedAt: flag.updatedAt,
    owner: "Local Admin",
    tags,
    distribution,
    targetingRuleCount: flag.payload.targeting?.length ?? 0,
    variations,
    progressiveRollout,
  };
}

function createInitialStore(): MockStore {
  const companyId = "0194f000-0000-7000-8000-000000000010";
  const teamId = "0194f000-0000-7000-8000-000000000020";
  const stagingId = "0194f000-0000-7000-8000-000000000101";
  const prodId = "0194f000-0000-7000-8000-000000000102";

  const checkoutStagingPayload: Payload = {
    variations: { on: true, off: false },
    targeting: [
      {
        name: "internal-qa",
        query: 'email ew "@acme.com" and country in ["US", "FR"]',
        variation: "on",
      },
    ],
    defaultRule: { percentage: { on: 50, off: 50 } },
    bucketingKey: "companyId",
    scheduledRollout: [
      {
        date: nowISO(3 * 86400000),
        defaultRule: { variation: "on" },
      },
    ],
    metadata: {
      tags: ["checkout", "release"],
      description: "New streamlined checkout flow",
      issueUrl: "https://github.com/acme/web/issues/412",
    },
  };

  const checkoutProdPayload: Payload = {
    variations: { on: true, off: false },
    targeting: [
      {
        name: "internal-qa",
        query: 'email ew "@acme.com"',
        variation: "on",
      },
    ],
    defaultRule: { percentage: { on: 10, off: 90 } },
    bucketingKey: "companyId",
    metadata: {
      tags: ["checkout"],
      description: "New streamlined checkout flow",
    },
  };

  const darkModePayload: Payload = {
    variations: { dark: true, light: false },
    targeting: [],
    defaultRule: {
      progressiveRollout: {
        initial: {
          variation: "light",
          percentage: 0,
          date: nowISO(-2 * 86400000),
        },
        end: {
          variation: "dark",
          percentage: 100,
          date: nowISO(5 * 86400000),
        },
      },
    },
    metadata: { tags: ["ui", "beta"], description: "Adaptive dark mode" },
  };

  const bannerPayload: Payload = {
    variations: {
      promo: "Spring Sale — 20% off",
      standard: "Welcome to Acme",
    },
    targeting: [],
    defaultRule: { variation: "standard" },
    experimentation: {
      start: nowISO(-86400000),
      end: nowISO(7 * 86400000),
    },
    metadata: { tags: ["marketing"] },
  };

  const rateLimitPayload: Payload = {
    variations: { high: 500, standard: 100 },
    targeting: [],
    defaultRule: { variation: "standard" },
    metadata: { tags: ["ops"], description: "API requests per minute" },
  };

  const flags: Flag[] = [
    {
      id: "0194f000-0000-7000-8000-000000001001",
      flagsetId: stagingId,
      name: "new-checkout",
      disabled: false,
      currentVersion: 2,
      updatedAt: nowISO(-3600000),
      payload: checkoutStagingPayload,
    },
    {
      id: "0194f000-0000-7000-8000-000000001002",
      flagsetId: prodId,
      name: "new-checkout",
      disabled: false,
      currentVersion: 1,
      updatedAt: nowISO(-86400000),
      payload: checkoutProdPayload,
    },
    {
      id: "0194f000-0000-7000-8000-000000001003",
      flagsetId: stagingId,
      name: "dark-mode-beta",
      disabled: false,
      currentVersion: 1,
      updatedAt: nowISO(-7200000),
      payload: darkModePayload,
    },
    {
      id: "0194f000-0000-7000-8000-000000001004",
      flagsetId: stagingId,
      name: "banner-copy",
      disabled: false,
      currentVersion: 1,
      updatedAt: nowISO(-14400000),
      payload: bannerPayload,
    },
    {
      id: "0194f000-0000-7000-8000-000000001005",
      flagsetId: prodId,
      name: "banner-copy",
      disabled: false,
      currentVersion: 1,
      updatedAt: nowISO(-14400000),
      payload: bannerPayload,
    },
    {
      id: "0194f000-0000-7000-8000-000000001006",
      flagsetId: prodId,
      name: "rate-limit-max",
      disabled: true,
      currentVersion: 1,
      updatedAt: nowISO(-43200000),
      payload: rateLimitPayload,
    },
  ];

  const versions: Record<string, Version[]> = {
    [flags[0].id]: [
      {
        id: "v-1001-2",
        versionNumber: 2,
        payload: checkoutStagingPayload,
        comment: "Ramp staging to 50% and schedule GA",
        createdAt: nowISO(-3600000),
        createdByName: "Local Admin",
      },
      {
        id: "v-1001-1",
        versionNumber: 1,
        payload: checkoutProdPayload,
        comment: "Initial checkout rollout",
        createdAt: nowISO(-86400000),
        createdByName: "Local Admin",
      },
    ],
  };
  for (const f of flags.slice(1)) {
    versions[f.id] = [
      {
        id: `v-${f.id}-1`,
        versionNumber: 1,
        payload: f.payload,
        comment: "Initial version",
        createdAt: f.updatedAt,
        createdByName: "Local Admin",
      },
    ];
  }

  return {
    me: {
      user: {
        id: "user-admin",
        email: "admin@local.io",
        name: "Local Admin",
        isSuperAdmin: true,
        companyId,
        companyRole: "admin",
      },
      company: {
        companyId,
        companyDisplayName: "Acme Corp (Mock)",
        role: "admin",
      },
      membership: [{ teamId, teamName: "Core Platform", role: "admin" }],
    },
    companies: [
      {
        id: companyId,
        displayName: "Acme Corp (Mock)",
        description: "Local UI preview workspace (no backend required).",
      },
    ],
    companyMembers: [
      {
        id: "user-admin",
        userId: "user-admin",
        email: "admin@local.io",
        name: "Local Admin",
        role: "admin",
      },
      {
        id: "user-alice",
        userId: "user-alice",
        email: "alice@acme.com",
        name: "Alice Nguyen",
        role: "member",
      },
      {
        id: "user-bob",
        userId: "user-bob",
        email: "bob@acme.com",
        name: "Bob Tran",
        role: "member",
      },
    ],
    teams: [
      {
        id: teamId,
        companyId,
        name: "Core Platform",
        description: "Checkout, UI experiments, and platform toggles.",
      },
    ],
    teamMembers: {
      [teamId]: [
        {
          id: "user-admin",
          userId: "user-admin",
          email: "admin@local.io",
          name: "Local Admin",
          role: "admin",
        },
        {
          id: "user-alice",
          userId: "user-alice",
          email: "alice@acme.com",
          name: "Alice Nguyen",
          role: "editor",
        },
      ],
    },
    flagsets: [
      {
        id: stagingId,
        teamId,
        name: "staging",
        description: "Pre-production verification environment.",
        flagCount: 3,
        enabledFlagCount: 3,
        apiKeyCount: 1,
        evaluationContextEnrichment: { env: "staging" },
        defaultTestingEvaluationContext: {
          targetingKey: "user-123",
          attributes: {
            email: "alice@acme.com",
            country: "FR",
            companyId: "acme-1",
          },
        },
      },
      {
        id: prodId,
        teamId,
        name: "production",
        description: "Live customer traffic.",
        flagCount: 3,
        enabledFlagCount: 2,
        apiKeyCount: 1,
        evaluationContextEnrichment: { env: "production" },
        defaultTestingEvaluationContext: {
          targetingKey: "user-123",
          attributes: {
            email: "customer@example.com",
            country: "US",
            companyId: "cust-9",
          },
        },
      },
    ],
    apiKeys: {
      [stagingId]: [
        {
          id: "key-stg-1",
          label: "relay-proxy-staging",
          apiKey: "goff_mock_staging_key_9f8e7d6c",
          createdAt: nowISO(-7 * 86400000),
        },
      ],
      [prodId]: [
        {
          id: "key-prod-1",
          label: "relay-proxy-production",
          apiKey: "goff_mock_prod_key_1a2b3c4d",
          createdAt: nowISO(-14 * 86400000),
        },
      ],
    },
    flags,
    targetPresets: [
      {
        id: "0194f000-0000-7000-8000-000000002001",
        teamId,
        name: "Internal QA",
        description: "Acme staff accounts for early rollout verification",
        query: 'email ew "@acme.com"',
        createdBy: "user-admin",
        createdByName: "Local Admin",
        createdAt: nowISO(-7 * 86400000),
        updatedAt: nowISO(-7 * 86400000),
      },
      {
        id: "0194f000-0000-7000-8000-000000002002",
        teamId,
        name: "Beta EU",
        description: "Beta customers in France and Germany",
        query: 'country in ["FR", "DE"] and plan eq "beta"',
        createdBy: "user-admin",
        createdByName: "Local Admin",
        createdAt: nowISO(-3 * 86400000),
        updatedAt: nowISO(-3 * 86400000),
      },
    ],
    versions,
    audit: [
      {
        id: 1,
        occurredAt: nowISO(-3600000),
        actorUserId: "user-admin",
        actorEmail: "admin@local.io",
        teamId,
        flagsetId: stagingId,
        flagId: flags[0].id,
        action: "update",
        targetType: "flag",
        targetId: flags[0].id,
        before: { payload: checkoutProdPayload },
        after: { payload: checkoutStagingPayload },
      },
    ],
    nextAuditId: 2,
  };
}

let store = createInitialStore();

export function resetMockStore() {
  store = createInitialStore();
}

function syncFlagsetCounts() {
  for (const fs of store.flagsets) {
    const fsFlags = store.flags.filter((f) => f.flagsetId === fs.id);
    fs.flagCount = fsFlags.length;
    fs.enabledFlagCount = fsFlags.filter((f) => !f.disabled).length;
    fs.apiKeyCount = (store.apiKeys[fs.id] ?? []).length;
  }
}

function recordAudit(entry: Omit<Audit, "id" | "occurredAt" | "actorEmail" | "actorUserId">) {
  store.audit.unshift({
    id: store.nextAuditId++,
    occurredAt: nowISO(),
    actorUserId: store.me.user.id,
    actorEmail: store.me.user.email,
    ...entry,
  });
}

function paginate<T>(items: T[], search: URLSearchParams) {
  const page = Math.max(1, Number(search.get("page") || "1"));
  const pageSize = Math.max(1, Number(search.get("pageSize") || "25"));
  const start = (page - 1) * pageSize;
  return {
    data: items.slice(start, start + pageSize),
    total: items.length,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(items.length / pageSize)),
  };
}

export async function mockRequest<T>(
  rawPath: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const [pathname, rawQuery = ""] = rawPath.split("?");
  const search = new URLSearchParams(rawQuery);
  const data = (value: unknown) => ({ data: value }) as T;

  if (pathname === "/auth/me") return data(store.me);
  if (pathname === "/config") return data({ monoCompany: true });
  if (pathname === "/auth/logout") return undefined as T;

  if (pathname === "/companies" && method === "GET") return data(store.companies);
  if (pathname.startsWith("/companies/") && pathname.endsWith("/members")) {
    if (method === "GET") return data(store.companyMembers);
    if (method === "POST") {
      const { email, role } = body as { email: string; role: string };
      const member: Member = {
        id: `user-${Date.now()}`,
        userId: `user-${Date.now()}`,
        email,
        name: email.split("@")[0],
        role,
      };
      store.companyMembers.push(member);
      return data(member);
    }
  }
  const companyMatch = /^\/companies\/([^/]+)$/.exec(pathname);
  if (companyMatch) {
    const company = store.companies.find((c) => c.id === companyMatch[1]);
    if (!company) throw new APIError(404, "Company not found");
    if (method === "GET") return data(company);
    if (method === "PATCH") {
      Object.assign(company, body);
      return data(company);
    }
  }
  if (/^\/companies\/[^/]+\/teams$/.test(pathname) && method === "POST") {
    const { name, description } = body as { name: string; description: string };
    const team: Team = {
      id: `team-${Date.now()}`,
      companyId: store.companies[0].id,
      name,
      description,
    };
    store.teams.push(team);
    store.teamMembers[team.id] = [store.companyMembers[0]];
    return data(team);
  }

  if (pathname === "/teams" && method === "GET") return data(store.teams);

  const teamAddable = /^\/teams\/([^/]+)\/addable-members$/.exec(pathname);
  if (teamAddable && method === "GET") {
    const existing = new Set(
      (store.teamMembers[teamAddable[1]] ?? []).map((m) => m.userId),
    );
    return data(store.companyMembers.filter((m) => !existing.has(m.userId)));
  }

  const teamMembers = /^\/teams\/([^/]+)\/members$/.exec(pathname);
  if (teamMembers) {
    const list = (store.teamMembers[teamMembers[1]] ??= []);
    if (method === "GET") return data(list);
    if (method === "POST") {
      const { email, role } = body as { email: string; role: string };
      const base = store.companyMembers.find((m) => m.email === email);
      const member: Member = {
        id: base?.id ?? `user-${Date.now()}`,
        userId: base?.userId ?? `user-${Date.now()}`,
        email,
        name: base?.name ?? email.split("@")[0],
        role,
      };
      list.push(member);
      return data(member);
    }
  }

  const teamFlagsets = /^\/teams\/([^/]+)\/flagsets$/.exec(pathname);
  if (teamFlagsets) {
    syncFlagsetCounts();
    if (method === "GET") {
      return data(store.flagsets.filter((f) => f.teamId === teamFlagsets[1]));
    }
    if (method === "POST") {
      const input = body as Partial<Flagset>;
      const fs: Flagset = {
        id: `0194f000-0000-7000-8000-${String(Date.now()).slice(-12)}`,
        teamId: teamFlagsets[1],
        name: input.name ?? "new-flagset",
        description: input.description ?? "",
        flagCount: 0,
        enabledFlagCount: 0,
        apiKeyCount: 0,
        evaluationContextEnrichment: input.evaluationContextEnrichment,
        defaultTestingEvaluationContext: input.defaultTestingEvaluationContext,
      };
      store.flagsets.push(fs);
      store.apiKeys[fs.id] = [];
      return data(fs);
    }
  }

  const teamTags = /^\/teams\/([^/]+)\/tags$/.exec(pathname);
  if (teamTags && method === "GET") {
    const tags = new Set<string>();
    for (const f of store.flags) {
      const list = f.payload.metadata?.tags;
      if (Array.isArray(list)) {
        for (const t of list) if (typeof t === "string") tags.add(t);
      }
    }
    return data([...tags].sort());
  }

  const teamOwners = /^\/teams\/([^/]+)\/owners$/.exec(pathname);
  if (teamOwners && method === "GET") {
    return data([{ id: "user-admin", name: "Local Admin" }]);
  }

  const teamFlags = /^\/teams\/([^/]+)\/flags$/.exec(pathname);
  if (teamFlags && method === "GET") {
    const fsById = new Map(store.flagsets.map((fs) => [fs.id, fs.name]));
    let rows = store.flags.map((f) =>
      summarizeRow(f, fsById.get(f.flagsetId) ?? "unknown"),
    );
    const name = search.get("name")?.toLowerCase() ?? "";
    const fsId = search.get("flagsetId") ?? "";
    const disabled = search.get("disabled") ?? "";
    const type = search.get("type") ?? "";
    const owner = search.get("owner") ?? "";
    const reqTags = (search.get("tags") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (name) rows = rows.filter((r) => r.name.toLowerCase().includes(name));
    if (fsId) rows = rows.filter((r) => r.flagsetId === fsId);
    if (disabled) rows = rows.filter((r) => String(r.disabled) === disabled);
    if (type) rows = rows.filter((r) => r.type === type);
    if (owner === "__unassigned__") rows = rows.filter((r) => !r.owner);
    if (reqTags.length) {
      rows = rows.filter((r) => reqTags.every((t) => r.tags?.includes(t)));
    }
    const sort = search.get("sort") || "updated";
    const order =
      search.get("order") || (sort === "updated" ? "desc" : "asc");
    const dir = order === "asc" ? 1 : -1;
    rows.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name) * dir;
      if (sort === "state") return (Number(a.disabled) - Number(b.disabled)) * dir;
      return (Date.parse(a.updatedAt) - Date.parse(b.updatedAt)) * dir;
    });
    return paginate(rows, search) as T;
  }

  const fsMatch = /^\/flagsets\/([^/]+)$/.exec(pathname);
  if (fsMatch) {
    syncFlagsetCounts();
    const idx = store.flagsets.findIndex((f) => f.id === fsMatch[1]);
    if (idx === -1) throw new APIError(404, "Flagset not found");
    if (method === "GET") return data(store.flagsets[idx]);
    if (method === "PATCH") {
      Object.assign(store.flagsets[idx], body);
      return data(store.flagsets[idx]);
    }
    if (method === "DELETE") {
      store.flagsets.splice(idx, 1);
      return undefined as T;
    }
  }

  const fsKeys = /^\/flagsets\/([^/]+)\/api-keys$/.exec(pathname);
  if (fsKeys) {
    const list = (store.apiKeys[fsKeys[1]] ??= []);
    if (method === "GET") return data(list);
    if (method === "POST") {
      const { label } = body as { label: string };
      const key: APIKey = {
        id: `key-${Date.now()}`,
        label,
        apiKey: `goff_mock_${Math.random().toString(36).slice(2, 14)}`,
        createdAt: nowISO(),
      };
      list.push(key);
      syncFlagsetCounts();
      return data(key);
    }
  }

  const fsKeyDel = /^\/flagsets\/([^/]+)\/api-keys\/([^/]+)$/.exec(pathname);
  if (fsKeyDel && method === "DELETE") {
    store.apiKeys[fsKeyDel[1]] = (store.apiKeys[fsKeyDel[1]] ?? []).filter(
      (k) => k.id !== fsKeyDel[2],
    );
    syncFlagsetCounts();
    return undefined as T;
  }

  const fsFlags = /^\/flagsets\/([^/]+)\/flags$/.exec(pathname);
  if (fsFlags && method === "POST") {
    const { name, payload, comment } = body as {
      name: string;
      payload: Payload;
      comment?: string;
    };
    const flag: Flag = {
      id: `0194f000-0000-7000-8000-${String(Date.now()).slice(-12)}`,
      flagsetId: fsFlags[1],
      name,
      disabled: false,
      currentVersion: 1,
      updatedAt: nowISO(),
      payload,
    };
    store.flags.unshift(flag);
    store.versions[flag.id] = [
      {
        id: `v-${flag.id}-1`,
        versionNumber: 1,
        payload,
        comment: comment ?? "",
        createdAt: flag.updatedAt,
        createdByName: store.me.user.name,
      },
    ];
    recordAudit({
      teamId: store.teams[0]?.id,
      flagsetId: flag.flagsetId,
      flagId: flag.id,
      action: "create",
      targetType: "flag",
      targetId: flag.id,
      after: { payload },
    });
    syncFlagsetCounts();
    return data(flag);
  }

  const flagMatch = /^\/flags\/([^/]+)$/.exec(pathname);
  if (flagMatch) {
    const idx = store.flags.findIndex((f) => f.id === flagMatch[1]);
    if (idx === -1) throw new APIError(404, "Flag not found");
    const flag = store.flags[idx];
    if (method === "GET") return data(flag);
    if (method === "PUT") {
      const { payload, comment } = body as {
        payload: Payload;
        comment?: string;
      };
      const beforePayload = flag.payload;
      flag.payload = payload;
      flag.currentVersion += 1;
      flag.updatedAt = nowISO();
      (store.versions[flag.id] ??= []).unshift({
        id: `v-${flag.id}-${flag.currentVersion}`,
        versionNumber: flag.currentVersion,
        payload,
        comment: comment ?? "",
        createdAt: flag.updatedAt,
        createdByName: store.me.user.name,
      });
      recordAudit({
        teamId: store.teams[0]?.id,
        flagsetId: flag.flagsetId,
        flagId: flag.id,
        action: "update",
        targetType: "flag",
        targetId: flag.id,
        before: { payload: beforePayload },
        after: { payload },
      });
      return data(flag);
    }
    if (method === "DELETE") {
      store.flags.splice(idx, 1);
      recordAudit({
        teamId: store.teams[0]?.id,
        flagsetId: flag.flagsetId,
        flagId: flag.id,
        action: "delete",
        targetType: "flag",
        targetId: flag.id,
        before: { payload: flag.payload },
      });
      syncFlagsetCounts();
      return undefined as T;
    }
  }

  const flagDisable = /^\/flags\/([^/]+)\/disable$/.exec(pathname);
  if (flagDisable && method === "POST") {
    const flag = store.flags.find((f) => f.id === flagDisable[1]);
    if (!flag) throw new APIError(404, "Flag not found");
    const prev = flag.disabled;
    flag.disabled = (body as { disabled: boolean }).disabled;
    flag.updatedAt = nowISO();
    recordAudit({
      teamId: store.teams[0]?.id,
      flagsetId: flag.flagsetId,
      flagId: flag.id,
      action: "update",
      targetType: "flag",
      targetId: flag.id,
      before: { disabled: prev },
      after: { disabled: flag.disabled },
    });
    syncFlagsetCounts();
    return undefined as T;
  }

  const flagEval = /^\/flags\/([^/]+)\/evaluate$/.exec(pathname);
  if (flagEval && method === "POST") {
    const flag = store.flags.find((f) => f.id === flagEval[1]);
    if (!flag) throw new APIError(404, "Flag not found");
    const defKey =
      flag.payload.defaultRule?.variation ??
      Object.keys(flag.payload.defaultRule?.percentage ?? {})[0] ??
      Object.keys(flag.payload.variations)[0];
    return data({
      value: flag.disabled ? null : flag.payload.variations[defKey],
      variationType: flag.disabled ? "SdkDefault" : defKey,
      reason: flag.disabled ? "DISABLED" : "DEFAULT",
      failed: false,
      trackEvents: flag.payload.trackEvents !== false,
      cacheable: true,
      flagType: inferRowType(flag.payload),
      metadata: { mockEvaluator: true },
    });
  }

  const flagVersions = /^\/flags\/([^/]+)\/versions$/.exec(pathname);
  if (flagVersions && method === "GET") {
    return paginate(store.versions[flagVersions[1]] ?? [], search) as T;
  }

  const flagRollback = /^\/flags\/([^/]+)\/versions\/(\d+)\/rollback$/.exec(
    pathname,
  );
  if (flagRollback && method === "POST") {
    const flag = store.flags.find((f) => f.id === flagRollback[1]);
    const targetVer = (store.versions[flagRollback[1]] ?? []).find(
      (v) => v.versionNumber === Number(flagRollback[2]),
    );
    if (!flag || !targetVer) throw new APIError(404, "Version not found");
    const beforePayload = flag.payload;
    flag.payload = targetVer.payload;
    flag.currentVersion += 1;
    flag.updatedAt = nowISO();
    (store.versions[flag.id] ??= []).unshift({
      id: `v-${flag.id}-${flag.currentVersion}`,
      versionNumber: flag.currentVersion,
      payload: targetVer.payload,
      comment:
        (body as { comment?: string })?.comment ||
        `Rolled back to version ${targetVer.versionNumber}`,
      createdAt: flag.updatedAt,
      createdByName: store.me.user.name,
    });
    recordAudit({
      teamId: store.teams[0]?.id,
      flagsetId: flag.flagsetId,
      flagId: flag.id,
      action: "rollback",
      targetType: "flag",
      targetId: flag.id,
      before: { payload: beforePayload },
      after: { payload: targetVer.payload },
    });
    return data(flag);
  }

  const teamPresets = /^\/teams\/([^/]+)\/target-presets$/.exec(pathname);
  if (teamPresets) {
    if (method === "GET") {
      return data(
        store.targetPresets
          .filter((p) => p.teamId === teamPresets[1])
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
    }
    if (method === "POST") {
      const input = body as { name?: string; description?: string; query?: string };
      const name = (input.name ?? "").trim();
      const query = (input.query ?? "").trim();
      const description = (input.description ?? "").trim();
      if (!name) {
        throw new APIError(400, "validation failed", { name: ["name is required"] });
      }
      if (!query) {
        throw new APIError(400, "validation failed", { query: ["query is required"] });
      }
      if (
        store.targetPresets.some(
          (p) =>
            p.teamId === teamPresets[1] &&
            p.name.toLowerCase() === name.toLowerCase(),
        )
      ) {
        throw new APIError(409, "target preset name already used in this team");
      }
      const now = nowISO();
      const preset: TargetPreset = {
        id: `0194f000-0000-7000-8000-${String(Date.now()).slice(-12)}`,
        teamId: teamPresets[1],
        name,
        description,
        query,
        createdBy: store.me.user.id,
        createdByName: store.me.user.name,
        createdAt: now,
        updatedAt: now,
      };
      store.targetPresets.push(preset);
      recordAudit({
        teamId: teamPresets[1],
        action: "create",
        targetType: "target_preset",
        targetId: preset.id,
        after: preset,
      });
      return data(preset);
    }
  }

  const presetMatch = /^\/target-presets\/([^/]+)$/.exec(pathname);
  if (presetMatch) {
    const idx = store.targetPresets.findIndex((p) => p.id === presetMatch[1]);
    if (idx === -1) throw new APIError(404, "Target preset not found");
    const current = store.targetPresets[idx];
    if (method === "GET") return data(current);
    if (method === "PATCH") {
      const input = body as { name?: string; description?: string; query?: string };
      const nextName = input.name !== undefined ? input.name.trim() : current.name;
      const nextQuery = input.query !== undefined ? input.query.trim() : current.query;
      const nextDesc =
        input.description !== undefined ? input.description.trim() : current.description;
      if (!nextName) {
        throw new APIError(400, "validation failed", { name: ["name is required"] });
      }
      if (!nextQuery) {
        throw new APIError(400, "validation failed", { query: ["query is required"] });
      }
      if (
        store.targetPresets.some(
          (p) =>
            p.id !== current.id &&
            p.teamId === current.teamId &&
            p.name.toLowerCase() === nextName.toLowerCase(),
        )
      ) {
        throw new APIError(409, "target preset name already used in this team");
      }
      const before = { ...current };
      const updated: TargetPreset = {
        ...current,
        name: nextName,
        description: nextDesc,
        query: nextQuery,
        updatedAt: nowISO(),
      };
      store.targetPresets[idx] = updated;
      recordAudit({
        teamId: current.teamId,
        action: "update",
        targetType: "target_preset",
        targetId: current.id,
        before,
        after: updated,
      });
      return data(updated);
    }
    if (method === "DELETE") {
      store.targetPresets.splice(idx, 1);
      recordAudit({
        teamId: current.teamId,
        action: "delete",
        targetType: "target_preset",
        targetId: current.id,
        before: current,
      });
      return undefined as T;
    }
  }

  if (pathname === "/audit" && method === "GET") {
    let items = [...store.audit];
    const teamId = search.get("teamId");
    const flagsetId = search.get("flagsetId");
    const flagId = search.get("flagId");
    const actorId = search.get("actorId");
    const action = search.get("action");
    if (teamId) items = items.filter((a) => a.teamId === teamId);
    if (flagsetId) items = items.filter((a) => a.flagsetId === flagsetId);
    if (flagId) items = items.filter((a) => a.flagId === flagId);
    if (actorId) items = items.filter((a) => a.actorUserId === actorId);
    if (action) items = items.filter((a) => a.action === action);
    return paginate(items, search) as T;
  }

  throw new APIError(404, `Mock endpoint not implemented: ${method} ${pathname}`);
}
