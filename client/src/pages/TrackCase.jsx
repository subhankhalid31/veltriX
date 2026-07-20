import { useState } from "react";
import PublicHeader from "../components/PublicHeader";
import StatusPill from "../components/StatusPill";
import api, { apiErrorMessage } from "../api/client";
import usePageTitle from "../hooks/usePageTitle";

export default function TrackCase() {
  usePageTitle("Track My Case");
  const [caseId, setCaseId] = useState("");
  const [cnic, setCnic] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setResult(null);
    setLoading(true);
    try {
      const { data } = await api.get("/reports/track", { params: { caseId: caseId.trim(), cnic: cnic.trim() } });
      setResult(data);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="public-shell">
      <PublicHeader />
      <div className="content" style={{ background: "transparent", padding: "36px 16px 60px" }}>
        <div className="form-page">
          <p className="eyebrow">Status Lookup</p>
          <h1 className="page-title" style={{ marginBottom: 6 }}>Track My Case</h1>
          <p className="page-desc" style={{ marginBottom: 22 }}>
            Enter the Case ID you received when filing, along with your CNIC, to see its current status.
          </p>

          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="form-grid">
              <div className="field">
                <label>Case ID</label>
                <input className="input" placeholder="FIR-001" required value={caseId} onChange={(e) => setCaseId(e.target.value)} />
              </div>
              <div className="field">
                <label>CNIC</label>
                <input className="input" placeholder="12345-1234567-1" required value={cnic} onChange={(e) => setCnic(e.target.value)} />
              </div>
            </div>
            <button className="btn btn-primary" disabled={loading} type="submit">
              {loading ? "Looking up…" : "Track case"}
            </button>
          </form>

          {result && (
            <div className="result-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ fontFamily: "var(--font-display)", margin: 0 }}>
                  Case <span className="mono-tag">{result.case_id}</span>
                </h3>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <a
                    className="btn btn-ghost btn-sm"
                    href={`/api/reports/track/pdf?caseId=${encodeURIComponent(caseId.trim())}&cnic=${encodeURIComponent(cnic.trim())}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    ⬇ PDF
                  </a>
                  <StatusPill status={result.status} />
                </div>
              </div>
              <div className="result-grid">
                <div className="result-item"><div className="k">Applicant</div><div className="v">{result.applicant_name}</div></div>
                <div className="result-item"><div className="k">Crime</div><div className="v">{result.crime}</div></div>
                <div className="result-item"><div className="k">Filed</div><div className="v">{result.created_at}</div></div>
                <div className="result-item"><div className="k">Assigned Officer</div><div className="v">{result.officer_name ? `${result.officer_name} (${result.officer_badge})` : "Not yet assigned"}</div></div>
              </div>
              {result.description && (
                <div style={{ marginTop: 14 }}>
                  <div className="result-item"><div className="k">Description</div><div className="v">{result.description}</div></div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
