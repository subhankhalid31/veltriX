import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { apiErrorMessage } from "../api/client";
import StatusPill from "../components/StatusPill";
import Pagination from "../components/Pagination";
import { useAuth } from "../context/AuthContext";
import usePageTitle from "../hooks/usePageTitle";

const STATUSES = ["Pending", "Under Investigation", "Resolved", "Closed"];

export default function Cases() {
  usePageTitle("Cases");
  const { user } = useAuth();
  const [cases, setCases] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [mine, setMine] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load(targetPage = page) {
    setLoading(true);
    setError("");
    try {
      const params = { page: targetPage, pageSize: 20 };
      if (q) params.q = q;
      if (status) params.status = status;
      if (mine) params.mine = "true";
      const { data } = await api.get("/reports", { params });
      setCases(data.data);
      setMeta(data.meta);
      setPage(data.meta.page);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(1); /* eslint-disable-next-line */ }, [status, mine]);

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="eyebrow">Case Docket</p>
          <h1 className="page-title">Cases</h1>
          <p className="page-desc">FIRs filed by the public, assigned to officers, and tracked to resolution.</p>
        </div>
        {user?.role === "executive" && (
          <a className="btn btn-ghost" href="/api/reports/export/csv" target="_blank" rel="noreferrer">⬇ Export CSV</a>
        )}
      </div>

      <div className="toolbar">
        <input className="input" placeholder="Search by applicant, CNIC, or Case ID…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load(1)} />
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        {user?.role === "officer" && (
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> My cases only
          </label>
        )}
        <button className="btn btn-sm" onClick={() => load(1)}>Search</button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="spinner-wrap">Loading cases…</div>
      ) : cases.length === 0 ? (
        <div className="empty-state"><h3>No cases found</h3><p>Adjust your filters, or wait for new reports to arrive.</p></div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="ledger">
              <thead>
                <tr>
                  <th>Case ID</th><th>Applicant</th><th>Crime</th><th>Filed</th><th>Assigned Officer</th><th>Status</th><th></th>
                </tr>
              </thead>
              <tbody>
                {cases.map((c) => (
                  <tr key={c.id}>
                    <td data-label="Case ID"><span className="mono-tag">{c.case_id}</span></td>
                    <td data-label="Applicant">{c.applicant_name}</td>
                    <td data-label="Crime">{c.crime}</td>
                    <td data-label="Filed">{c.created_at}</td>
                    <td data-label="Officer">{c.officer_name ? `${c.officer_name} (${c.officer_badge})` : <span className="hint">Unassigned</span>}</td>
                    <td data-label="Status"><StatusPill status={c.status} /></td>
                    <td data-label=""><Link to={`/cases/${c.id}`} className="btn btn-ghost btn-sm">Open →</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onChange={load} />
        </>
      )}
    </div>
  );
}
