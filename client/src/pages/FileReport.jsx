import { useState } from "react";
import { Link } from "react-router-dom";
import PublicHeader from "../components/PublicHeader";
import CrimeField from "../components/CrimeField";
import api, { apiErrorMessage } from "../api/client";
import usePageTitle from "../hooks/usePageTitle";

const initialForm = {
  applicantName: "",
  applicantAge: "",
  applicantResidence: "",
  applicantCnic: "",
  applicantPhone: "",
  crimeName: "",
  location: "",
  description: "",
};

export default function FileReport() {
  usePageTitle("File a Report");
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { data } = await api.post("/reports", {
        ...form,
        applicantAge: Number(form.applicantAge),
      });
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
          <p className="eyebrow">Intake Form</p>
          <h1 className="page-title" style={{ marginBottom: 6 }}>File a Report</h1>
          <p className="page-desc" style={{ marginBottom: 22 }}>
            Provide your details and a description of the incident. You'll receive a Case ID to track progress.
          </p>

          {error && <div className="alert alert-error">{error}</div>}

          {result ? (
            <div className="result-card">
              <p className="eyebrow" style={{ margin: 0 }}>Report Filed</p>
              <h3 style={{ fontFamily: "var(--font-display)", margin: "4px 0 0" }}>
                Case <span className="mono-tag">{result.case_id}</span>
              </h3>
              <div className="result-grid">
                <div className="result-item"><div className="k">Applicant</div><div className="v">{result.applicant_name}</div></div>
                <div className="result-item"><div className="k">Crime</div><div className="v">{result.crime}</div></div>
                <div className="result-item"><div className="k">Filed</div><div className="v">{result.created_at}</div></div>
                <div className="result-item"><div className="k">Status</div><div className="v">{result.status}</div></div>
              </div>
              <p className="hint" style={{ marginTop: 16 }}>
                Save this Case ID along with your CNIC — you'll need both to track the report's progress.
              </p>
              <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
                <Link to="/track-case" className="btn btn-primary btn-sm">Track this case</Link>
                <a
                  className="btn btn-ghost btn-sm"
                  href={`/api/reports/track/pdf?caseId=${encodeURIComponent(result.case_id)}&cnic=${encodeURIComponent(result.applicant_cnic)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  ⬇ Download FIR (PDF)
                </a>
                <button className="btn btn-ghost btn-sm" onClick={() => { setResult(null); setForm(initialForm); }}>
                  File another report
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <div className="section-label">Applicant details</div>
              <div className="form-grid">
                <div className="field">
                  <label>Full name</label>
                  <input className="input" required value={form.applicantName} onChange={(e) => update("applicantName", e.target.value)} />
                </div>
                <div className="field">
                  <label>Age</label>
                  <input className="input" type="number" min="0" max="130" required value={form.applicantAge} onChange={(e) => update("applicantAge", e.target.value)} />
                </div>
                <div className="field">
                  <label>CNIC</label>
                  <input className="input" placeholder="12345-1234567-1" required value={form.applicantCnic} onChange={(e) => update("applicantCnic", e.target.value)} />
                </div>
                <div className="field">
                  <label>Phone (optional)</label>
                  <input className="input" value={form.applicantPhone} onChange={(e) => update("applicantPhone", e.target.value)} />
                </div>
                <div className="field span-2">
                  <label>Residence / Address</label>
                  <input className="input" required value={form.applicantResidence} onChange={(e) => update("applicantResidence", e.target.value)} />
                </div>
              </div>

              <div className="section-label">Incident details</div>
              <div className="form-grid">
                <CrimeField value={form.crimeName} onChange={(v) => update("crimeName", v)} id="file-report-crime" />
                <div className="field">
                  <label>Location of incident</label>
                  <input className="input" value={form.location} onChange={(e) => update("location", e.target.value)} />
                </div>
                <div className="field span-2">
                  <label>Description</label>
                  <textarea className="input" rows="4" value={form.description} onChange={(e) => update("description", e.target.value)} />
                </div>
              </div>

              <button className="btn btn-primary" disabled={loading} type="submit">
                {loading ? "Submitting…" : "Submit report"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
