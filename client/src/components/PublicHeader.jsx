import { Link } from "react-router-dom";

export default function PublicHeader() {
  return (
    <header className="topbar">
      <Link to="/" className="brand">
        <span className="brand-seal">LE</span>
        <span className="brand-text">
          <span className="brand-title">Case Registry</span>
          <span className="brand-sub">Law Enforcement System</span>
        </span>
      </Link>
      <div className="topbar-right">
        <Link to="/login" className="btn btn-brass btn-sm">Staff Login</Link>
      </div>
    </header>
  );
}
