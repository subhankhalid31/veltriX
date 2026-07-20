import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Suspense, lazy } from "react";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Layout from "./components/Layout";

import Landing from "./pages/Landing";
import Login from "./pages/Login";
import FileReport from "./pages/FileReport";
import TrackCase from "./pages/TrackCase";
import Dashboard from "./pages/Dashboard";
import Officers from "./pages/Officers";
import Criminals from "./pages/Criminals";
import Cases from "./pages/Cases";
import CaseDetail from "./pages/CaseDetail";
import Executives from "./pages/Executives";
import AuditLog from "./pages/AuditLog";
import NotFound from "./pages/NotFound";

// Lazy-loaded: pulls in face-api.js + tensorflow.js (~1.3MB), so it should
// only be fetched when someone actually opens the AI Tools page.
const AITools = lazy(() => import("./pages/AITools"));

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/file-report" element={<FileReport />} />
          <Route path="/track-case" element={<TrackCase />} />

          <Route
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/officers" element={<Officers />} />
            <Route path="/criminals" element={<Criminals />} />
            <Route path="/cases" element={<Cases />} />
            <Route path="/cases/:id" element={<CaseDetail />} />
            <Route
              path="/executives"
              element={
                <ProtectedRoute roles={["executive"]}>
                  <Executives />
                </ProtectedRoute>
              }
            />
            <Route
              path="/audit-log"
              element={
                <ProtectedRoute roles={["executive"]}>
                  <AuditLog />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ai-tools"
              element={
                <ProtectedRoute roles={["executive"]}>
                  <Suspense fallback={<div className="spinner-wrap">Loading AI Tools…</div>}>
                    <AITools />
                  </Suspense>
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
