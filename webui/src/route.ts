import { useCallback, useEffect, useState } from "react";

export interface RouteState {
  view: string;
  team?: string;
  flag?: string;
  tab?: string;
  params: Record<string, string>;
}

const RESERVED = new Set(["team", "flag", "tab"]);

export function parseRoute(hash: string): RouteState {
  const cleaned = hash.startsWith("#") ? hash.slice(1) : hash;
  const [rawView, rawQuery = ""] = cleaned.split("?");
  const view = rawView || "flags";
  const search = new URLSearchParams(rawQuery);
  const state: RouteState = { view, params: {} };
  for (const [key, value] of search.entries()) {
    if (!value) continue;
    if (key === "team") state.team = value;
    else if (key === "flag") state.flag = value;
    else if (key === "tab") state.tab = value;
    else state.params[key] = value;
  }
  return state;
}

export function formatRoute(state: RouteState): string {
  const view = state.view || "flags";
  const search = new URLSearchParams();
  if (state.team) search.set("team", state.team);
  if (state.flag) search.set("flag", state.flag);
  if (state.tab) search.set("tab", state.tab);
  for (const [key, value] of Object.entries(state.params ?? {})) {
    if (value && !RESERVED.has(key)) search.set(key, value);
  }
  const query = search.toString();
  return query ? `#${view}?${query}` : `#${view}`;
}

export function navigateRoute(next: RouteState, replace = false) {
  const hash = formatRoute(next);
  if (window.location.hash === hash) return;
  if (replace) {
    window.history.replaceState(null, "", hash);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else {
    window.location.hash = hash;
  }
}

export function useRoute() {
  const [route, setRoute] = useState<RouteState>(() =>
    parseRoute(window.location.hash),
  );

  useEffect(() => {
    const onHash = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const update = useCallback(
    (
      patch:
        | Partial<RouteState>
        | ((current: RouteState) => RouteState),
      replace = false,
    ) => {
      const current = parseRoute(window.location.hash);
      const next =
        typeof patch === "function"
          ? patch(current)
          : {
              ...current,
              ...patch,
              params:
                patch.params !== undefined ? patch.params : current.params,
            };
      setRoute(next);
      navigateRoute(next, replace);
    },
    [],
  );

  return { route, update };
}
