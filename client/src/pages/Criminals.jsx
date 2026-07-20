import { useEffect, useState } from "react";
import api, { apiErrorMessage } from "../api/client";
import Modal from "../components/Modal";
import StatusPill from "../components/StatusPill";
import CrimeField from "../components/CrimeField";
import PhotoThumb from "../components/PhotoThumb";
import Pagination from "../components/Pagination";
import { useAuth } from "../context/AuthContext";
import usePageTitle from "../hooks/usePageTitle";

const emptyForm = { name: "", age: "", residence: "", cnic: "", crimeName: "", notes: "" };
const STATUSES = ["At Large", "Arrested", "In Custody", "Released"];

export default function Criminals() {
  usePageTitle("Suspects & Criminals");
  const { user } = useAuth();
  const isExecutive = user?.role === "executive";

  const [criminals, setCriminals] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [crimeFilter, setCrimeFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [photoBusyId, setPhotoBusyId] = useState(null);

  async function load(targetPage = page) {
    setLoading(true);
    setError("");
    try {
      const params = { page: targetPage, pageSize: 20 };
      if (q) params.q = q;
      if (crimeFilter) params.crime = crimeFilter;
      const { data } = await api.get("/criminals", { params });
      setCriminals(data.data);
      setMeta(data.meta);
      setPage(data.meta.page);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(1); /* eslint-disable-next-line */ }, []);

  function openAdd() {
    setEditing(null);
    setForm(emptyForm);
    setFormError("");
    setModalOpen(true);
  }

  function openEdit(c) {
    setEditing(c);
    setForm({ name: c.name, age: c.age, residence: c.residence, cnic: c.cnic, crimeName: c.crime, notes: c.notes || "" });
    setFormError("");
    setModalOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError("");
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/criminals/${editing.id}`, { ...form, crimeId: editing.crime_id });
      } else {
        await api.post("/criminals", form);
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setFormError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(c, status) {
    try {
      await api.put(`/criminals/${c.id}`, { name: c.name, age: c.age, residence: c.residence, cnic: c.cnic, status });
      load();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  async function handleDelete(c) {
    if (!window.confirm(`Delete criminal record for ${c.name} (${c.criminal_code})?`)) return;
    try {
      await api.delete(`/criminals/${c.id}`);
      load();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  async function handlePhotoChange(c, file) {
    if (!file) return;
    setPhotoBusyId(c.id);
    setError("");
    setNotice("");
    try {
      const formData = new FormData();
      formData.append("photo", file);
      await api.post(`/criminals/${c.id}/photo`, formData, { headers: { "Content-Type": "multipart/form-data" } });

      // Best-effort: also register a face descriptor for AI search, using the same photo.
      try {
        const { detectSingleFace } = await import("../services/faceApi");
        const face = await detectSingleFace(file);
        if (face) {
          await api.post(`/face/criminals/${c.id}/descriptor`, { descriptor: face.descriptor });
          setNotice(`Photo uploaded and face registered for AI search.`);
        } else {
          setNotice(`Photo uploaded, but no clear face was detected — this record won't appear in AI face search results.`);
        }
      } catch {
        setNotice(`Photo uploaded. Face registration for AI search could not be completed.`);
      }

      load();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setPhotoBusyId(null);
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="eyebrow">Criminal Records</p>
          <h1 className="page-title">Suspects &amp; Criminals</h1>
          <p className="page-desc">Search suspects by crime, or maintain the department's criminal registry.</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {isExecutive && (
            <a className="btn btn-ghost" href="/api/criminals/export/csv" target="_blank" rel="noreferrer">⬇ Export CSV</a>
          )}
          {isExecutive && <button className="btn btn-primary" onClick={openAdd}>+ Add Criminal Record</button>}
        </div>
      </div>

      <div className="toolbar">
        <input className="input" placeholder="Search by name, CNIC, or ID…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load(1)} />
        <input className="input" placeholder="Filter by crime (e.g. Theft)…" value={crimeFilter} onChange={(e) => setCrimeFilter(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load(1)} />
        <button className="btn btn-sm" onClick={() => load(1)}>Find suspects</button>
        {(q || crimeFilter) && <button className="btn btn-ghost btn-sm" onClick={() => { setQ(""); setCrimeFilter(""); setTimeout(() => load(1), 0); }}>Clear</button>}
      </div>

      {notice && <div className="alert alert-success">{notice}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="spinner-wrap">Loading records…</div>
      ) : criminals.length === 0 ? (
        <div className="empty-state"><h3>No matching records</h3><p>Try a different search or crime filter.</p></div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="ledger">
              <thead>
                <tr>
                  <th></th><th>ID</th><th>Name</th><th>CNIC</th><th>Age</th><th>Residence</th>
                  <th>Crime</th><th>Status</th>{isExecutive && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {criminals.map((c) => (
                  <tr key={c.id}>
                    <td data-label="Photo">
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <label style={{ cursor: isExecutive ? "pointer" : "default", display: "inline-block" }} title={isExecutive ? "Click to change photo" : undefined}>
                          <PhotoThumb src={c.photo_path} name={c.name} />
                          {isExecutive && (
                            <input
                              type="file"
                              accept="image/*"
                              style={{ display: "none" }}
                              disabled={photoBusyId === c.id}
                              onChange={(e) => handlePhotoChange(c, e.target.files?.[0])}
                            />
                          )}
                        </label>
                        {!!c.has_face && (
                          <span className="mono-tag" title="Registered for AI face search" style={{ fontSize: 9.5, color: "var(--green-stamp)", borderColor: "var(--green-stamp)" }}>AI ✓</span>
                        )}
                      </div>
                    </td>
                    <td data-label="ID"><span className="mono-tag">{c.criminal_code}</span></td>
                    <td data-label="Name">{c.name}</td>
                    <td data-label="CNIC"><span className="mono-tag">{c.cnic}</span></td>
                    <td data-label="Age">{c.age}</td>
                    <td data-label="Residence">{c.residence}</td>
                    <td data-label="Crime">{c.crime}</td>
                    <td data-label="Status">
                      {isExecutive ? (
                        <select className="input" style={{ padding: "4px 8px", fontSize: 12 }} value={c.status} onChange={(e) => updateStatus(c, e.target.value)}>
                          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      ) : (
                        <StatusPill status={c.status} />
                      )}
                    </td>
                    {isExecutive && (
                      <td data-label="Actions">
                        <div style={{ display: "flex", gap: 6 }}>
                          <button className="btn btn-ghost btn-sm" onClick={() => openEdit(c)}>Edit</button>
                          <button className="btn btn-danger btn-sm" onClick={() => handleDelete(c)}>Delete</button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onChange={load} />
        </>
      )}

      {modalOpen && (
        <Modal title={editing ? `Edit Record — ${editing.criminal_code}` : "Add Criminal Record"} onClose={() => setModalOpen(false)}>
          {formError && <div className="alert alert-error">{formError}</div>}
          <form onSubmit={handleSubmit}>
            <div className="form-grid">
              <div className="field">
                <label>Full name</label>
                <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="field">
                <label>Age</label>
                <input className="input" type="number" min="0" max="130" required value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} />
              </div>
              <div className="field span-2">
                <label>Residence</label>
                <input className="input" required value={form.residence} onChange={(e) => setForm({ ...form, residence: e.target.value })} />
              </div>
              <div className="field">
                <label>CNIC</label>
                <input className="input" placeholder="12345-1234567-1" required value={form.cnic} onChange={(e) => setForm({ ...form, cnic: e.target.value })} />
              </div>
              <CrimeField value={form.crimeName} onChange={(v) => setForm({ ...form, crimeName: v })} id="criminal-crime" />
              <div className="field span-2">
                <label>Notes (optional)</label>
                <textarea className="input" rows="3" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
            </div>
            <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
              <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Add record"}</button>
              <button className="btn btn-ghost" type="button" onClick={() => setModalOpen(false)}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
