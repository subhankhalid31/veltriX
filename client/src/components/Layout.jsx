import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/login");
  }

  const tabs = [
    { to: "/dashboard", label: "Dashboard" },
    { to: "/cases", label: "Cases" },
    { to: "/criminals", label: "Suspects & Criminals" },
    { to: "/officers", label: "Officers" },
    ...(user?.role === "executive" ? [{ to: "/ai-tools", label: "AI Tools" }] : []),
    ...(user?.role === "executive" ? [{ to: "/executives", label: "Executives" }] : []),
    ...(user?.role === "executive" ? [{ to: "/audit-log", label: "Activity Log" }] : []),
  ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <NavLink to="/dashboard" className="brand">
          <span className="brand-seal">LE</span>
          <span className="brand-text">
            <span className="brand-title">Case Registry</span>
            <span className="brand-sub">Law Enforcement System</span>
          </span>
        </NavLink>
        <div className="topbar-right">
          <div className="who-badge">
            <span className="who-name">{user?.name}</span>
            <span className="who-id">{user?.badgeId} · {user?.role === "executive" ? (user?.rank || "Executive") : "Officer"}</span>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={handleLogout}>Log out</button>
        </div>
      </header>
      <nav className="tabs">
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to} className={({ isActive }) => `tab${isActive ? " active" : ""}`}>
            {t.label}
          </NavLink>
        ))}
      </nav>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
