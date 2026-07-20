import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import usePageTitle from "../hooks/usePageTitle";

export default function NotFound() {
  usePageTitle("Not Found");
  const { user } = useAuth();
  return (
    <div className="public-shell">
      <div className="auth-wrap">
        <div className="auth-card" style={{ textAlign: "center" }}>
          <div className="auth-seal">?</div>
          <h1 className="auth-title">Case Not Found</h1>
          <p className="auth-sub">The page you're looking for doesn't exist, or has been moved.</p>
          <Link to={user ? "/dashboard" : "/"} className="btn btn-primary btn-block">
            {user ? "Back to Dashboard" : "Back to Case Registry"}
          </Link>
        </div>
      </div>
    </div>
  );
}
