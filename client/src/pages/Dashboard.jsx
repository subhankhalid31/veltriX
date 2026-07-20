import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { apiErrorMessage } from "../api/client";
import StatusPill from "../components/StatusPill";
import usePageTitle from "../hooks/usePageTitle";

export default function Dashboard() {
  usePageTitle("Dashboard");
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/dashboard").then((r) => setStats(r.data)).catch((e) => setError(apiErrorMessage(e)));
  }, []);

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!stats) return <div className="spinner-wrap">Loading dashboard…</div>;

  const maxCrime = Math.max(1, ...stats.crimeBreakdown.map((c) => c.count));

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="eyebrow">Situation Room</p>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-desc">A live overview of department activity.</p>
        </div>
      </div>

      <div className="stat-row">
        <div className="stat-card">
          <div className="stat-value">{stats.totals.reports}</div>
          <div className="stat-label">Total Cases Filed</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.reportStatus.pending}</div>
          <div className="stat-label">Pending Review</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.reportStatus.investigating}</div>
          <div className="stat-label">Under Investigation</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.totals.criminals}</div>
          <div className="stat-label">Criminal Records</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.totals.atLarge}</div>
          <div className="stat-label">Suspects At Large</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.totals.officers}</div>
          <div className="stat-label">Active Officers</div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.1fr 1fr", gap: 18 }}>
        <div className="card">
          <div className="section-label" style={{ marginTop: 0 }}>Case Docket — Most Recent</div>
          {stats.recentReports.length === 0 ? (
            <p className="hint">No cases filed yet.</p>
          ) : (
            <div className="table-wrap" style={{ border: "none" }}>
              <table className="ledger">
                <thead>
                  <tr><th>Case</th><th>Applicant</th><th>Crime</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {stats.recentReports.map((r) => (
                    <tr key={r.case_id}>
                      <td data-label="Case"><span className="mono-tag">{r.case_id}</span></td>
                      <td data-label="Applicant">{r.applicant_name}</td>
                      <td data-label="Crime">{r.crime}</td>
                      <td data-label="Status"><StatusPill status={r.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div style={{ marginTop: 14 }}>
            <Link to="/cases" className="btn btn-ghost btn-sm">View all cases →</Link>
          </div>
        </div>

        <div className="card">
          <div className="section-label" style={{ marginTop: 0 }}>Reported Crime Types</div>
          {stats.crimeBreakdown.length === 0 ? (
            <p className="hint">No data yet.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {stats.crimeBreakdown.map((c) => (
                <div key={c.crime}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, marginBottom: 4 }}>
                    <span>{c.crime}</span>
                    <span className="mono-tag">{c.count}</span>
                  </div>
                  <div style={{ height: 6, background: "var(--parchment-dim)", borderRadius: 3 }}>
                    <div style={{ height: 6, width: `${(c.count / maxCrime) * 100}%`, background: "var(--brass)", borderRadius: 3 }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      {stats.aging.count > 0 && (
        <div className="card" style={{ marginTop: 18, borderLeft: "3px solid var(--red-stamp)" }}>
          <div className="section-label" style={{ marginTop: 0 }}>
            Needs Attention — {stats.aging.count} case{stats.aging.count === 1 ? "" : "s"} open more than 3 days
          </div>
          <div className="table-wrap" style={{ border: "none" }}>
            <table className="ledger">
              <thead>
                <tr><th>Case</th><th>Applicant</th><th>Crime</th><th>Officer</th><th>Days Open</th><th>Status</th></tr>
              </thead>
              <tbody>
                {stats.aging.cases.map((c) => (
                  <tr key={c.case_id}>
                    <td data-label="Case"><Link to={`/cases/${c.id}`} className="mono-tag" style={{ textDecoration: "none" }}>{c.case_id}</Link></td>
                    <td data-label="Applicant">{c.applicant_name}</td>
                    <td data-label="Crime">{c.crime}</td>
                    <td data-label="Officer">{c.officer_name || <span className="hint">Unassigned</span>}</td>
                    <td data-label="Days Open"><span style={{ color: "var(--red-stamp)", fontFamily: "var(--font-mono)", fontWeight: 600 }}>{c.days_open}d</span></td>
                    <td data-label="Status"><StatusPill status={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
