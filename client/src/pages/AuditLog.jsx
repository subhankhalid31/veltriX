import { useEffect, useState } from "react";
import api, { apiErrorMessage } from "../api/client";
import Pagination from "../components/Pagination";
import usePageTitle from "../hooks/usePageTitle";

const ACTION_LABELS = {
  create: "Created",
  update: "Updated",
  delete: "Deleted",
  assign: "Assigned",
  "status-change": "Status Changed",
  suspend: "Suspended",
  reinstate: "Reinstated",
  "upload-evidence": "Evidence Uploaded",
  "delete-evidence": "Evidence Removed",
};

const ACTION_COLORS = {
  create: "var(--green-stamp)",
  delete: "var(--red-stamp)",
  suspend: "var(--red-stamp)",
  reinstate: "var(--green-stamp)",
  assign: "var(--blue-stamp)",
  "status-change": "var(--amber-stamp)",
  update: "var(--muted)",
  "upload-evidence": "var(--blue-stamp)",
  "delete-evidence": "var(--red-stamp)",
};

export default function AuditLog() {
  usePageTitle("Activity Log");
  const [entries, setEntries] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [action, setAction] = useState("");
  const [entityType, setEntityType] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load(targetPage = page) {
    setLoading(true);
    setError("");
    try {
      const params = { page: targetPage, pageSize: 30 };
      if (action) params.action = action;
      if (entityType) params.entityType = entityType;
      const { data } = await api.get("/audit", { params });
      setEntries(data.data);
      setMeta(data.meta);
      setPage(data.meta.page);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(1); /* eslint-disable-next-line */ }, [action, entityType]);

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="eyebrow">Compliance</p>
          <h1 className="page-title">Activity Log</h1>
          <p className="page-desc">A complete, tamper-evident trail of every create, update, and deletion across the system.</p>
        </div>
      </div>

      <div className="toolbar">
        <select className="input" value={entityType} onChange={(e) => setEntityType(e.target.value)}>
          <option value="">All record types</option>
          <option value="officer">Officers</option>
          <option value="criminal">Criminals</option>
          <option value="report">Cases</option>
          <option value="executive">Executives</option>
        </select>
        <select className="input" value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">All actions</option>
          {Object.entries(ACTION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="spinner-wrap">Loading activity…</div>
      ) : entries.length === 0 ? (
        <div className="empty-state"><h3>No activity recorded</h3><p>Actions taken across the system will appear here.</p></div>
      ) : (
        <>
          <ul className="timeline" style={{ marginLeft: 2 }}>
            {entries.map((e) => (
              <li key={e.id}>
                <div className="note">
                  <span style={{ color: ACTION_COLORS[e.action] || "var(--ink)", fontWeight: 700, fontFamily: "var(--font-mono)", fontSize: 11, textTransform: "uppercase", marginRight: 8 }}>
                    {ACTION_LABELS[e.action] || e.action}
                  </span>
                  <span className="mono-tag" style={{ marginRight: 8 }}>{e.entity_type}</span>
                  {e.entity_label}
                  {e.details && <span style={{ color: "var(--muted)" }}> — {e.details}</span>}
                </div>
                <div className="meta">
                  {e.actor_name ? `${e.actor_name}${e.actor_badge ? ` (${e.actor_badge})` : ""}` : "System"} · {e.created_at}
                </div>
              </li>
            ))}
          </ul>
          <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onChange={load} />
        </>
      )}
    </div>
  );
}
