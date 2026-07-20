import { useEffect, useState } from "react";
import api, { apiErrorMessage } from "../api/client";
import Modal from "../components/Modal";
import StatusPill from "../components/StatusPill";
import { useAuth } from "../context/AuthContext";
import usePageTitle from "../hooks/usePageTitle";

const emptyForm = { name: "", age: "", residence: "", cnic: "", rank: "", password: "" };

export default function Executives() {
  usePageTitle("Executives");
  const { user } = useAuth();
  const [executives, setExecutives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/executives");
      setExecutives(data);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError("");
    setSaving(true);
    try {
      await api.post("/executives", form);
      setModalOpen(false);
      setForm(emptyForm);
      load();
    } catch (err) {
      setFormError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(e) {
    if (!window.confirm(`Remove executive ${e.name} (${e.badge_id})?`)) return;
    try {
      await api.delete(`/executives/${e.id}`);
      load();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="eyebrow">Command Staff</p>
          <h1 className="page-title">Executives</h1>
          <p className="page-desc">Accounts with full administrative access to the Case Registry.</p>
        </div>
        <button className="btn btn-primary" onClick={() => { setForm(emptyForm); setFormError(""); setModalOpen(true); }}>+ Add Executive</button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="spinner-wrap">Loading executives…</div>
      ) : (
        <div className="table-wrap">
          <table className="ledger">
            <thead>
              <tr><th>Badge</th><th>Name</th><th>Rank</th><th>CNIC</th><th>Residence</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {executives.map((ex) => (
                <tr key={ex.id}>
                  <td data-label="Badge"><span className="mono-tag">{ex.badge_id}</span></td>
                  <td data-label="Name">{ex.name}</td>
                  <td data-label="Rank">{ex.rank}</td>
                  <td data-label="CNIC"><span className="mono-tag">{ex.cnic}</span></td>
                  <td data-label="Residence">{ex.residence}</td>
                  <td data-label="Status"><StatusPill status={ex.status} /></td>
                  <td data-label="Actions">
                    {ex.id !== user?.id && (
                      <button className="btn btn-danger btn-sm" onClick={() => handleDelete(ex)}>Remove</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <Modal title="Add Executive" onClose={() => setModalOpen(false)}>
          {formError && <div className="alert alert-error">{formError}</div>}
          <form onSubmit={handleSubmit}>
            <div className="form-grid">
              <div className="field">
                <label>Full name</label>
                <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="field">
                <label>Age</label>
                <input className="input" type="number" min="21" max="70" required value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} />
              </div>
              <div className="field span-2">
                <label>Residence</label>
                <input className="input" required value={form.residence} onChange={(e) => setForm({ ...form, residence: e.target.value })} />
              </div>
              <div className="field">
                <label>CNIC</label>
                <input className="input" placeholder="12345-1234567-1" required value={form.cnic} onChange={(e) => setForm({ ...form, cnic: e.target.value })} />
              </div>
              <div className="field">
                <label>Rank</label>
                <input className="input" placeholder="e.g. Inspector" required value={form.rank} onChange={(e) => setForm({ ...form, rank: e.target.value })} />
              </div>
              <div className="field span-2">
                <label>Password</label>
                <input className="input" type="password" minLength={6} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </div>
            </div>
            <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
              <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Add executive"}</button>
              <button className="btn btn-ghost" type="button" onClick={() => setModalOpen(false)}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
