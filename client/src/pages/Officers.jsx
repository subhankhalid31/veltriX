import { useEffect, useState } from "react";
import api, { apiErrorMessage } from "../api/client";
import Modal from "../components/Modal";
import StatusPill from "../components/StatusPill";
import PhotoThumb from "../components/PhotoThumb";
import Pagination from "../components/Pagination";
import { useAuth } from "../context/AuthContext";
import usePageTitle from "../hooks/usePageTitle";

const emptyForm = { name: "", age: "", residence: "", cnic: "", password: "" };

export default function Officers() {
  usePageTitle("Officers");
  const { user } = useAuth();
  const isExecutive = user?.role === "executive";

  const [officers, setOfficers] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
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
      if (status) params.status = status;
      const { data } = await api.get("/officers", { params });
      setOfficers(data.data);
      setMeta(data.meta);
      setPage(data.meta.page);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(1); /* eslint-disable-next-line */ }, [status]);

  function openAdd() {
    setEditing(null);
    setForm(emptyForm);
    setFormError("");
    setModalOpen(true);
  }

  function openEdit(o) {
    setEditing(o);
    setForm({ name: o.name, age: o.age, residence: o.residence, cnic: o.cnic, password: "" });
    setFormError("");
    setModalOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError("");
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/officers/${editing.id}`, form);
      } else {
        await api.post("/officers", form);
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setFormError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(o) {
    const nextStatus = o.status === "active" ? "suspended" : "active";
    try {
      await api.put(`/officers/${o.id}`, { name: o.name, age: o.age, residence: o.residence, cnic: o.cnic, status: nextStatus });
      load();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  async function handleDelete(o) {
    if (!window.confirm(`Remove officer ${o.name} (${o.badge_id})? This cannot be undone.`)) return;
    try {
      await api.delete(`/officers/${o.id}`);
      load();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  async function handlePhotoChange(o, file) {
    if (!file) return;
    setPhotoBusyId(o.id);
    setError("");
    try {
      const formData = new FormData();
      formData.append("photo", file);
      await api.post(`/officers/${o.id}/photo`, formData, { headers: { "Content-Type": "multipart/form-data" } });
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
          <p className="eyebrow">Personnel</p>
          <h1 className="page-title">Officers</h1>
          <p className="page-desc">Field officers and their currently assigned caseload.</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {isExecutive && (
            <a className="btn btn-ghost" href="/api/officers/export/csv" target="_blank" rel="noreferrer">⬇ Export CSV</a>
          )}
          {isExecutive && <button className="btn btn-primary" onClick={openAdd}>+ Add Officer</button>}
        </div>
      </div>

      <div className="toolbar">
        <input className="input" placeholder="Search by name, CNIC, or badge ID…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load(1)} />
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
        <button className="btn btn-sm" onClick={() => load(1)}>Search</button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="spinner-wrap">Loading officers…</div>
      ) : officers.length === 0 ? (
        <div className="empty-state"><h3>No officers found</h3><p>Try a different search, or add a new officer.</p></div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="ledger">
              <thead>
                <tr>
                  <th></th><th>Badge</th><th>Name</th><th>CNIC</th><th>Age</th><th>Residence</th>
                  <th>Active Cases</th><th>Status</th>{isExecutive && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {officers.map((o) => (
                  <tr key={o.id}>
                    <td data-label="Photo">
                      <label style={{ cursor: isExecutive ? "pointer" : "default", display: "inline-block" }} title={isExecutive ? "Click to change photo" : undefined}>
                        <PhotoThumb src={o.photo_path} name={o.name} />
                        {isExecutive && (
                          <input
                            type="file"
                            accept="image/*"
                            style={{ display: "none" }}
                            disabled={photoBusyId === o.id}
                            onChange={(e) => handlePhotoChange(o, e.target.files?.[0])}
                          />
                        )}
                      </label>
                    </td>
                    <td data-label="Badge"><span className="mono-tag">{o.badge_id}</span></td>
                    <td data-label="Name">{o.name}</td>
                    <td data-label="CNIC"><span className="mono-tag">{o.cnic}</span></td>
                    <td data-label="Age">{o.age}</td>
                    <td data-label="Residence">{o.residence}</td>
                    <td data-label="Active Cases">{o.activeCases}</td>
                    <td data-label="Status"><StatusPill status={o.status} /></td>
                    {isExecutive && (
                      <td data-label="Actions">
                        <div style={{ display: "flex", gap: 6 }}>
                          <button className="btn btn-ghost btn-sm" onClick={() => openEdit(o)}>Edit</button>
                          <button className="btn btn-ghost btn-sm" onClick={() => toggleStatus(o)}>
                            {o.status === "active" ? "Suspend" : "Reinstate"}
                          </button>
                          <button className="btn btn-danger btn-sm" onClick={() => handleDelete(o)}>Remove</button>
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
        <Modal title={editing ? `Edit Officer — ${editing.badge_id}` : "Add Officer"} onClose={() => setModalOpen(false)}>
          {formError && <div className="alert alert-error">{formError}</div>}
          <form onSubmit={handleSubmit}>
            <div className="form-grid">
              <div className="field">
                <label>Full name</label>
                <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="field">
                <label>Age</label>
                <input className="input" type="number" min="18" max="70" required value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} />
              </div>
              <div className="field span-2">
                <label>Residence</label>
                <input className="input" required value={form.residence} onChange={(e) => setForm({ ...form, residence: e.target.value })} />
              </div>
              <div className="field">
                <label>CNIC</label>
                <input className="input" placeholder="12345-1234567-1" required value={form.cnic} onChange={(e) => setForm({ ...form, cnic: e.target.value })} />
              </div>
              {!editing && (
                <div className="field">
                  <label>Password</label>
                  <input className="input" type="password" minLength={6} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                </div>
              )}
            </div>
            <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
              <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Add officer"}</button>
              <button className="btn btn-ghost" type="button" onClick={() => setModalOpen(false)}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
