import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api, { apiErrorMessage } from "../api/client";
import StatusPill from "../components/StatusPill";
import { useAuth } from "../context/AuthContext";
import usePageTitle from "../hooks/usePageTitle";

const STATUSES = ["Pending", "Under Investigation", "Resolved", "Closed"];

function formatBytes(n) {
  if (!n && n !== 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export default function CaseDetail() {
  const { id } = useParams();
  usePageTitle("Case Detail");
  const { user } = useAuth();
  const [report, setReport] = useState(null);
  const [officers, setOfficers] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [officerId, setOfficerId] = useState("");
  const [newStatus, setNewStatus] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);

  const canManage = user?.role === "executive" || (user?.role === "officer" && report?.officer_id === user?.id);

  async function load() {
    setError("");
    try {
      const { data } = await api.get(`/reports/${id}`);
      setReport(data);
      setNewStatus(data.status);
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);

  useEffect(() => {
    if (user?.role === "executive") {
      api.get("/officers", { params: { status: "active", pageSize: 100 } }).then((r) => setOfficers(r.data.data)).catch(() => {});
    }
  }, [user]);

  async function handleAssign(e) {
    e.preventDefault();
    if (!officerId) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.patch(`/reports/${id}/assign`, { officerId: Number(officerId) });
      setNotice("Officer assigned to this case.");
      setOfficerId("");
      load();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusUpdate(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.patch(`/reports/${id}/status`, { status: newStatus, note });
      setNotice("Case status updated.");
      setNote("");
      load();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleEvidenceUpload(file) {
    if (!file) return;
    setUploadingEvidence(true);
    setError("");
    setNotice("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      await api.post(`/reports/${id}/evidence`, formData, { headers: { "Content-Type": "multipart/form-data" } });
      setNotice("Evidence attached to case.");
      load();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setUploadingEvidence(false);
    }
  }

  async function handleEvidenceDelete(attachmentId) {
    if (!window.confirm("Remove this evidence file?")) return;
    try {
      await api.delete(`/reports/${id}/evidence/${attachmentId}`);
      load();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  if (error && !report) return <div className="alert alert-error">{error}</div>;
  if (!report) return <div className="spinner-wrap">Loading case…</div>;

  return (
    <div>
      <Link to="/cases" className="btn btn-ghost btn-sm" style={{ marginBottom: 14 }}>← Back to cases</Link>

      <div className="page-head">
        <div>
          <p className="eyebrow">Case File</p>
          <h1 className="page-title">Case <span className="mono-tag" style={{ fontSize: 18 }}>{report.case_id}</span></h1>
          <p className="page-desc">Filed {report.created_at} · Last updated {report.updated_at}</p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <a className="btn btn-ghost btn-sm" href={`/api/reports/${id}/pdf`} target="_blank" rel="noreferrer">⬇ Download FIR (PDF)</a>
          <StatusPill status={report.status} />
        </div>
      </div>

      {notice && <div className="alert alert-success">{notice}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 18 }}>
        <div className="card">
          <div className="section-label" style={{ marginTop: 0 }}>Complainant &amp; Incident</div>
          <div className="result-grid">
            <div className="result-item"><div className="k">Applicant</div><div className="v">{report.applicant_name}</div></div>
            <div className="result-item"><div className="k">Age</div><div className="v">{report.applicant_age}</div></div>
            <div className="result-item"><div className="k">CNIC</div><div className="v">{report.applicant_cnic}</div></div>
            <div className="result-item"><div className="k">Phone</div><div className="v">{report.applicant_phone || "—"}</div></div>
            <div className="result-item"><div className="k">Residence</div><div className="v">{report.applicant_residence}</div></div>
            <div className="result-item"><div className="k">Location of incident</div><div className="v">{report.location || "—"}</div></div>
            <div className="result-item"><div className="k">Crime</div><div className="v">{report.crime} ({report.severity})</div></div>
            <div className="result-item"><div className="k">Assigned Officer</div><div className="v">{report.officer_name ? `${report.officer_name} (${report.officer_badge})` : "Unassigned"}</div></div>
          </div>
          {report.description && (
            <div style={{ marginTop: 14 }}>
              <div className="result-item"><div className="k">Description</div><div className="v">{report.description}</div></div>
            </div>
          )}

          <div className="section-label">Evidence &amp; Attachments</div>
          {report.attachments && report.attachments.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
              {report.attachments.map((a) => (
                <div key={a.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 10px", background: "var(--parchment-dim)", borderRadius: 4, fontSize: 12.5 }}>
                  <a href={`/uploads/evidence/${a.filename}`} target="_blank" rel="noreferrer" style={{ color: "var(--navy)", fontWeight: 600 }}>
                    {a.original_name}
                  </a>
                  <span style={{ color: "var(--muted)", display: "flex", gap: 10, alignItems: "center" }}>
                    {formatBytes(a.size_bytes)}
                    {canManage && (
                      <button className="btn btn-ghost btn-sm" style={{ padding: "2px 6px" }} onClick={() => handleEvidenceDelete(a.id)}>✕</button>
                    )}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="hint" style={{ marginBottom: 10 }}>No evidence attached yet.</p>
          )}
          {canManage && (
            <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer" }}>
              {uploadingEvidence ? "Uploading…" : "+ Attach evidence file"}
              <input
                type="file"
                accept="image/*,application/pdf"
                style={{ display: "none" }}
                disabled={uploadingEvidence}
                onChange={(e) => handleEvidenceUpload(e.target.files?.[0])}
              />
            </label>
          )}

          <div className="section-label">Case Timeline</div>
          {report.updates.length === 0 ? (
            <p className="hint">No updates recorded yet.</p>
          ) : (
            <ul className="timeline">
              {report.updates.map((u) => (
                <li key={u.id}>
                  <div className="note">{u.note}</div>
                  <div className="meta">{u.author_name ? `${u.author_name} · ` : ""}{u.created_at}</div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {user?.role === "executive" && (
            <div className="card">
              <div className="section-label" style={{ marginTop: 0 }}>Assign Officer</div>
              <form onSubmit={handleAssign}>
                <div className="field">
                  <select className="input" value={officerId} onChange={(e) => setOfficerId(e.target.value)}>
                    <option value="">Select an officer…</option>
                    {officers.map((o) => (
                      <option key={o.id} value={o.id}>{o.name} ({o.badge_id}) — {o.activeCases} active</option>
                    ))}
                  </select>
                </div>
                <button className="btn btn-primary btn-block" disabled={busy || !officerId} type="submit">
                  {report.officer_id ? "Reassign case" : "Assign case"}
                </button>
              </form>
            </div>
          )}

          {canManage ? (
            <div className="card">
              <div className="section-label" style={{ marginTop: 0 }}>Update Status</div>
              <form onSubmit={handleStatusUpdate}>
                <div className="field">
                  <label>Status</label>
                  <select className="input" value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Note (optional)</label>
                  <textarea className="input" rows="3" placeholder="What changed and why…" value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
                <button className="btn btn-primary btn-block" disabled={busy} type="submit">
                  {busy ? "Saving…" : "Update case"}
                </button>
              </form>
            </div>
          ) : (
            <div className="card">
              <p className="hint">Only the assigned officer or an executive can update this case's status.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
