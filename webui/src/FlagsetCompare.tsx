import { useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { Select } from "./Select";
import { api, errorText, request } from "./api";
import {
  Empty,
  ErrorBox,
  Field,
  Form,
  Loading,
  Modal,
  useResource,
} from "./ui";
import { DiffView } from "./DiffView";
import {
  compareFlagLists,
  type CompareEntry,
  type CompareStatus,
} from "./compare";
import type { RouteState } from "./route";
import type { Flag, FlagRow, Flagset, Page, Team } from "./types";

const STATUS_LABELS: Record<CompareStatus, string> = {
  only_source: "Missing in target",
  only_target: "Target only",
  drift: "Differs",
  match: "Summary aligned",
};

export function FlagsetCompare({
  team,
  flagsets,
  editable,
  route,
  onRoute,
}: {
  team: Team;
  flagsets: Flagset[];
  editable: boolean;
  route?: RouteState;
  onRoute?: (
    patch: Partial<RouteState> | ((current: RouteState) => RouteState),
    replace?: boolean,
  ) => void;
}) {
  const [sourceId, setSourceId] = useState(
    route?.params.source && flagsets.some((f) => f.id === route.params.source)
      ? route.params.source
      : (flagsets[0]?.id ?? ""),
  );
  const [targetId, setTargetId] = useState(
    route?.params.target && flagsets.some((f) => f.id === route.params.target)
      ? route.params.target
      : (flagsets[1]?.id ?? flagsets[0]?.id ?? ""),
  );
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [promoting, setPromoting] = useState<{
    entry: CompareEntry;
    sourceFlag: Flag;
    targetFlag?: Flag;
  }>();
  const [loadErr, setLoadErr] = useState("");

  const comparison = useResource(async () => {
    if (!sourceId || !targetId || sourceId === targetId) {
      return [] as CompareEntry[];
    }
    const [srcPage, dstPage] = await Promise.all([
      request<Page<FlagRow>>(
        `/teams/${team.id}/flags?flagsetId=${encodeURIComponent(sourceId)}&page=1&pageSize=200`,
      ),
      request<Page<FlagRow>>(
        `/teams/${team.id}/flags?flagsetId=${encodeURIComponent(targetId)}&page=1&pageSize=200`,
      ),
    ]);
    return compareFlagLists(srcPage.data, dstPage.data);
  }, [team.id, sourceId, targetId]);

  const sourceSet = flagsets.find((f) => f.id === sourceId);
  const targetSet = flagsets.find((f) => f.id === targetId);

  const sync = (patch: Record<string, string>) => {
    onRoute?.(
      (current) => ({ ...current, params: { ...current.params, ...patch } }),
      true,
    );
  };

  if (flagsets.length < 2) {
    return (
      <>
        <div className="page-heading">
          <div>
            <span className="eyebrow">ENVIRONMENTS / {team.name}</span>
            <h1>Compare &amp; promote</h1>
            <p>
              Compare flag configurations between flagsets and promote changes
              safely.
            </p>
          </div>
        </div>
        <Empty title="At least two flagsets are required">
          <p>
            Create a second flagset (for example staging and production) to
            compare and promote flags between them.
          </p>
        </Empty>
      </>
    );
  }

  const visible = (comparison.data ?? []).filter((e) => {
    if (statusFilter && e.status !== statusFilter) return false;
    if (search && !e.name.toLowerCase().includes(search.toLowerCase()))
      return false;
    return true;
  });

  async function openPromote(entry: CompareEntry) {
    if (!entry.source) return;
    setLoadErr("");
    try {
      const [sourceFlag, targetFlag] = await Promise.all([
        api<Flag>(`/flags/${entry.source.id}`),
        entry.target
          ? api<Flag>(`/flags/${entry.target.id}`)
          : Promise.resolve(undefined),
      ]);
      setPromoting({ entry, sourceFlag, targetFlag });
    } catch (e) {
      setLoadErr(errorText(e));
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">ENVIRONMENTS / {team.name}</span>
          <h1>Compare &amp; promote</h1>
          <p>
            Inspect drift across flagsets and promote verified payloads from{" "}
            <strong>{sourceSet?.name}</strong> to{" "}
            <strong>{targetSet?.name}</strong>.
          </p>
        </div>
      </div>
      <div className="toolbar">
        <Field label="Source flagset">
          <Select
            aria-label="Source flagset"
            value={sourceId}
            onChange={(e) => {
              setSourceId(e.target.value);
              sync({ source: e.target.value });
            }}
          >
            {flagsets.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Target flagset">
          <Select
            aria-label="Target flagset"
            value={targetId}
            onChange={(e) => {
              setTargetId(e.target.value);
              sync({ target: e.target.value });
            }}
          >
            {flagsets.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status">
          <Select
            aria-label="Filter comparison status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All flags</option>
            <option value="only_source">Missing in target</option>
            <option value="drift">Differs</option>
            <option value="match">Aligned</option>
            <option value="only_target">Target only</option>
          </Select>
        </Field>
        <label className="search">
          <Search size={17} />
          <input
            aria-label="Search compared flags"
            placeholder="Filter by flag key…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      <ErrorBox error={loadErr || comparison.error} />
      {sourceId === targetId ? (
        <Empty title="Select two different flagsets">
          <p>Choose a different source and target flagset above.</p>
        </Empty>
      ) : comparison.loading ? (
        <Loading />
      ) : !visible.length ? (
        <Empty title="No flags match this comparison filter" />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Flag key</th>
                <th>Status</th>
                <th>{sourceSet?.name}</th>
                <th>{targetSet?.name}</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((entry) => (
                <tr key={entry.name}>
                  <td>
                    <code>{entry.name}</code>
                  </td>
                  <td>
                    <span className={`tag compare-status-${entry.status}`}>
                      {STATUS_LABELS[entry.status]}
                    </span>
                  </td>
                  <td>
                    {entry.source ? (
                      <>
                        {entry.source.disabled ? "Disabled" : "Enabled"} · v
                        {entry.source.currentVersion}
                        <small>{entry.source.targetingRuleCount} rules</small>
                      </>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td>
                    {entry.target ? (
                      <>
                        {entry.target.disabled ? "Disabled" : "Enabled"} · v
                        {entry.target.currentVersion}
                        <small>{entry.target.targetingRuleCount} rules</small>
                      </>
                    ) : (
                      <span className="muted">Not present</span>
                    )}
                  </td>
                  <td>
                    {entry.source && (
                      <button
                        type="button"
                        disabled={!editable}
                        onClick={() => openPromote(entry)}
                      >
                        {entry.target ? "Review & promote" : "Copy to target"}{" "}
                        <ArrowRight size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {promoting && targetSet && sourceSet && (
        <PromoteModal
          sourceName={sourceSet.name}
          targetSet={targetSet}
          sourceFlag={promoting.sourceFlag}
          targetFlag={promoting.targetFlag}
          close={() => setPromoting(undefined)}
          done={() => {
            setPromoting(undefined);
            comparison.reload();
          }}
        />
      )}
    </>
  );
}

function PromoteModal({
  sourceName,
  targetSet,
  sourceFlag,
  targetFlag,
  close,
  done,
}: {
  sourceName: string;
  targetSet: Flagset;
  sourceFlag: Flag;
  targetFlag?: Flag;
  close: () => void;
  done: () => void;
}) {
  const [comment, setComment] = useState(
    `Promoted from ${sourceName} (v${sourceFlag.currentVersion})`,
  );
  const [syncDisabled, setSyncDisabled] = useState(
    targetFlag ? targetFlag.disabled !== sourceFlag.disabled : false,
  );
  return (
    <Modal
      title={`Promote ${sourceFlag.name} → ${targetSet.name}`}
      close={close}
    >
      <Form
        label={targetFlag ? "Promote payload" : "Create in target flagset"}
        cancel={close}
        submit={async () => {
          if (targetFlag) {
            await api(`/flags/${targetFlag.id}`, "PUT", {
              payload: sourceFlag.payload,
              comment,
            });
            if (syncDisabled && targetFlag.disabled !== sourceFlag.disabled) {
              await api(`/flags/${targetFlag.id}/disable`, "POST", {
                disabled: sourceFlag.disabled,
              });
            }
          } else {
            const created = await api<Flag>(
              `/flagsets/${targetSet.id}/flags`,
              "POST",
              {
                name: sourceFlag.name,
                payload: sourceFlag.payload,
                comment,
              },
            );
            if (syncDisabled && sourceFlag.disabled) {
              await api(`/flags/${created.id}/disable`, "POST", {
                disabled: true,
              });
            }
          }
          done();
        }}
      >
        <p className="warning">
          Promoting writes a new live version to{" "}
          <strong>{targetSet.name}</strong>
          {syncDisabled ? " and updates its enabled/disabled serving state" : ""}
          . Connected relay proxies will pick up this change on their next poll.
        </p>
        <DiffView
          before={targetFlag?.payload ?? null}
          after={sourceFlag.payload}
          beforeLabel={
            targetFlag
              ? `${targetSet.name} (v${targetFlag.currentVersion})`
              : `${targetSet.name} (new)`
          }
          afterLabel={`${sourceName} (v${sourceFlag.currentVersion})`}
        />
        <label className="check">
          <input
            type="checkbox"
            checked={syncDisabled}
            onChange={(e) => setSyncDisabled(e.target.checked)}
          />{" "}
          Also set target flag status to{" "}
          <strong>{sourceFlag.disabled ? "Disabled" : "Enabled"}</strong>
        </label>
        <Field label="Change comment">
          <input
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        </Field>
      </Form>
    </Modal>
  );
}
