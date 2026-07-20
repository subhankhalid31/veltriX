import { Component } from "react";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error("Unhandled UI error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="public-shell">
          <div className="auth-wrap">
            <div className="auth-card" style={{ textAlign: "center" }}>
              <div className="auth-seal">!</div>
              <h1 className="auth-title">Something went wrong</h1>
              <p className="auth-sub">
                An unexpected error occurred. Reloading the page usually resolves this.
              </p>
              <button className="btn btn-primary btn-block" onClick={() => window.location.reload()}>
                Reload page
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
