import { Link } from "react-router-dom";
import PublicHeader from "../components/PublicHeader";
import usePageTitle from "../hooks/usePageTitle";

export default function Landing() {
  usePageTitle("Home");
  return (
    <div className="public-shell">
      <PublicHeader />
      <div className="hero">
        <div className="hero-eyebrow">First Information Report Desk</div>
        <h1 className="hero-title">File a report. Track a case.<br />No login required.</h1>
        <p className="hero-sub">
          The Case Registry connects citizens directly to the department's case files.
          Submit a report from anywhere, or check the status of a case you've already filed.
        </p>
      </div>
      <div className="action-grid">
        <Link to="/file-report" className="action-card">
          <span className="action-card-icon">01 — Intake</span>
          <h3>File a Report</h3>
          <p>Report a crime and receive a Case ID (FIR number) you can use to follow its progress.</p>
          <span className="go">File a report →</span>
        </Link>
        <Link to="/track-case" className="action-card">
          <span className="action-card-icon">02 — Status Lookup</span>
          <h3>Track My Case</h3>
          <p>Enter your Case ID and CNIC to see the current status and investigation notes.</p>
          <span className="go">Track a case →</span>
        </Link>
        <Link to="/login" className="action-card">
          <span className="action-card-icon">03 — Personnel</span>
          <h3>Staff Login</h3>
          <p>Executives and officers sign in here to manage cases, officers, and criminal records.</p>
          <span className="go">Sign in →</span>
        </Link>
      </div>
      <div className="public-footer">CASE REGISTRY · LAW ENFORCEMENT SYSTEM</div>
    </div>
  );
}
