import { Select } from "./Select";
import { useState } from "react";
import { request } from "./api";
import {
  Empty,
  ErrorBox,
  Field,
  Loading,
  Modal,
  Pager,
  date,
  useResource,
} from "./ui";
import { DiffView } from "./DiffView";
import type { RouteState } from "./route";
import type { Audit as AuditEntry, Flagset, Page, Team } from "./types";
export function Audit({
  teams,
  flagsets = [],
  route,
  onRoute,
}: {
  teams: Team[];
  flagsets?: Flagset[];
  route?: RouteState;
  onRoute?: (
    patch: Partial<RouteState> | ((current: RouteState) => RouteState),
    replace?: boolean,
  ) => void;
}) {
  const [team, setTeam] = useState(route?.params.teamId ?? "");
  const [flagsetId, setFlagsetId] = useState(route?.params.flagsetId ?? "");
  const [actorId, setActorId] = useState(route?.params.actorId ?? "");
  const [action, setAction] = useState(route?.params.action ?? "");
  const [from, setFrom] = useState(route?.params.from ?? "");
  const [to, setTo] = useState(route?.params.to ?? "");
  const [flagId, setFlagId] = useState(route?.params.flagId ?? "");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AuditEntry>();
  const params = new URLSearchParams({
    teamId: team,
    flagsetId,
    actorId,
    action,
    flagId,
    page: String(page),
    pageSize: "25",
    ...(from ? { from: new Date(from).toISOString() } : {}),
    ...(to ? { to: new Date(to).toISOString() } : {}),
  });
  const resource = useResource(
    () => request<Page<AuditEntry>>(`/audit?${params}`),
    [params.toString()],
  );
  const filter = (key: string, setter: (s: string) => void, v: string) => {
    setter(v);
    setPage(1);
    onRoute?.(
      (current) => ({
        ...current,
        params: { ...current.params, [key]: v },
      }),
      true,
    );
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">TRACEABILITY</span>
          <h1>Audit log</h1>
          <p>Who changed what, and when. Scoped to your access.</p>
        </div>
      </div>
      <div className="toolbar">
        <Field label="Team">
          <Select
            value={team}
            onChange={(e) => filter("teamId", setTeam, e.target.value)}
          >
            <option value="">All accessible teams</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </Field>
        {flagsets.length > 0 && (
          <Field label="Flagset">
            <Select
              value={flagsetId}
              onChange={(e) =>
                filter("flagsetId", setFlagsetId, e.target.value)
              }
            >
              <option value="">All flagsets</option>
              {flagsets.map((fs) => (
                <option key={fs.id} value={fs.id}>
                  {fs.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Action">
          <Select
            value={action}
            onChange={(e) => filter("action", setAction, e.target.value)}
          >
            <option value="">All actions</option>
            {["create", "update", "delete", "rollback"].map((a) => (
              <option key={a}>{a}</option>
            ))}
          </Select>
        </Field>
        <Field label="From">
          <input
            type="datetime-local"
            value={from}
            onChange={(e) => filter("from", setFrom, e.target.value)}
          />
        </Field>
        <Field label="To">
          <input
            type="datetime-local"
            value={to}
            onChange={(e) => filter("to", setTo, e.target.value)}
          />
        </Field>
        <Field label="Flag ID">
          <input
            value={flagId}
            onChange={(e) => filter("flagId", setFlagId, e.target.value)}
            placeholder="Optional UUID"
          />
        </Field>
        <Field label="Actor ID">
          <input
            value={actorId}
            onChange={(e) => filter("actorId", setActorId, e.target.value)}
            placeholder="Optional UUID"
          />
        </Field>
      </div>
      <ErrorBox error={resource.error} />
      {resource.loading ? (
        <Loading />
      ) : !resource.data?.data.length ? (
        <Empty title="No audit entries" />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Resource</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {resource.data.data.map((a) => (
                <tr key={a.id}>
                  <td>{date(a.occurredAt)}</td>
                  <td>{a.actorEmail ?? "Deleted user"}</td>
                  <td>
                    <span className="tag">{a.action}</span>
                  </td>
                  <td>
                    {a.targetType}
                    <small className="code">{a.targetId}</small>
                  </td>
                  <td>
                    <button onClick={() => setSelected(a)}>
                      Inspect change
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {resource.data && (
        <Pager
          page={page}
          pages={resource.data.totalPages}
          total={resource.data.total}
          change={setPage}
        />
      )}
      {selected && (
        <Modal
          title={`${selected.action} ${selected.targetType}`}
          close={() => setSelected(undefined)}
        >
          <p>
            {selected.actorEmail} · {date(selected.occurredAt)}
          </p>
          <DiffView
            before={selected.before ?? null}
            after={selected.after ?? null}
            beforeLabel="Before"
            afterLabel="After"
          />
        </Modal>
      )}
    </>
  );
}
