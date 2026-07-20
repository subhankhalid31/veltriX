import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import PublicHeader from "../components/PublicHeader";
import usePageTitle from "../hooks/usePageTitle";

export default function Login() {
  usePageTitle("Staff Login");
  const { login } = useAuth();
  const navigate = useNavigate();
  const [cnic, setCnic] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const res = await login(cnic.trim(), password);
    setLoading(false);
    if (res.ok) {
      navigate("/dashboard");
    } else {
      setError(res.error);
    }
  }

  return (
    <div className="public-shell">
      <PublicHeader />
      <div className="auth-wrap">
        <div className="auth-card">
          <div className="auth-seal">LE</div>
          <h1 className="auth-title">Personnel Sign-In</h1>
          <p className="auth-sub">For executives and officers of the department</p>

          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="cnic">CNIC</label>
              <input
                id="cnic"
                className="input"
                placeholder="12345-1234567-1"
                value={cnic}
                onChange={(e) => setCnic(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                className="input"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <button className="btn btn-primary btn-block" disabled={loading} type="submit">
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="hint" style={{ marginTop: 18, textAlign: "center" }}>
            Default admin — CNIC <code>00000-0000000-0</code>, password <code>Admin@123</code>
          </p>
          <p style={{ textAlign: "center", marginTop: 10 }}>
            <Link to="/" style={{ fontSize: 12.5, color: "var(--muted)" }}>← Back to Case Registry</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
