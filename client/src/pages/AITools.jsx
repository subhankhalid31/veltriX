import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import api, { apiErrorMessage } from "../api/client";
import { loadFaceModels, detectAllFaces } from "../services/faceApi";
import { enhanceImage, fileToRawCanvas } from "../services/imageEnhance";
import usePageTitle from "../hooks/usePageTitle";

function CanvasPreview({ canvas, label }) {
  const ref = useRef(null);
  if (canvas && ref.current) {
    const ctx = ref.current.getContext("2d");
    ref.current.width = canvas.width;
    ref.current.height = canvas.height;
    ctx.drawImage(canvas, 0, 0);
  }
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div className="hint" style={{ marginBottom: 6 }}>{label}</div>
      <canvas ref={ref} style={{ width: "100%", borderRadius: 4, border: "1px solid var(--rule)", background: "#111" }} />
    </div>
  );
}

export default function AITools() {
  usePageTitle("AI Tools");
  const [tab, setTab] = useState("search");

  // --- Face search state ---
  const [rawCanvas, setRawCanvas] = useState(null);
  const [enhancedCanvas, setEnhancedCanvas] = useState(null);
  const [useEnhanced, setUseEnhanced] = useState(true);
  const [modelStatus, setModelStatus] = useState("");
  const [detectedFaces, setDetectedFaces] = useState([]);
  const [selectedFaceIdx, setSelectedFaceIdx] = useState(0);
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sourceLabel, setSourceLabel] = useState("");

  // video capture
  const videoRef = useRef(null);
  const [videoUrl, setVideoUrl] = useState(null);

  async function handleImageFile(file) {
    if (!file) return;
    resetSearch();
    setSourceLabel(file.name);
    try {
      const raw = await fileToRawCanvas(file);
      setRawCanvas(raw);
      const enhanced = await enhanceImage(file);
      setEnhancedCanvas(enhanced);
    } catch (err) {
      setError(err.message);
    }
  }

  function handleVideoFile(file) {
    if (!file) return;
    resetSearch();
    setSourceLabel(file.name);
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
  }

  async function captureVideoFrame() {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    setRawCanvas(canvas);
    setError("");
    try {
      const enhanced = await enhanceImage(canvas.toDataURL("image/png"));
      setEnhancedCanvas(enhanced);
    } catch (err) {
      setError(err.message);
    }
  }

  function resetSearch() {
    setRawCanvas(null);
    setEnhancedCanvas(null);
    setDetectedFaces([]);
    setSelectedFaceIdx(0);
    setResults(null);
    setError("");
  }

  async function handleDetect() {
    const canvas = useEnhanced && enhancedCanvas ? enhancedCanvas : rawCanvas;
    if (!canvas) {
      setError("Upload an image or capture a video frame first.");
      return;
    }
    setBusy(true);
    setError("");
    setResults(null);
    try {
      if (typeof window.faceModelsLoadedOnce === "undefined") {
        await loadFaceModels((msg) => setModelStatus(msg));
        window.faceModelsLoadedOnce = true;
        setModelStatus("");
      }
      const faces = await detectAllFaces(canvas);
      setDetectedFaces(faces);
      setSelectedFaceIdx(0);
      if (faces.length === 0) {
        setError("No face was detected in this image. Try the other enhancement setting, a clearer frame, or a closer crop.");
      }
    } catch (err) {
      setError(err.message || "Face detection failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSearch() {
    if (detectedFaces.length === 0) return;
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post("/face/search", {
        descriptor: detectedFaces[selectedFaceIdx].descriptor,
        sourceLabel,
      });
      setResults(data);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  // --- Identity verify state ---
  const [cnic, setCnic] = useState("");
  const [idResult, setIdResult] = useState(null);
  const [idError, setIdError] = useState("");
  const [idBusy, setIdBusy] = useState(false);

  async function handleVerify(e) {
    e.preventDefault();
    setIdBusy(true);
    setIdError("");
    setIdResult(null);
    try {
      const { data } = await api.post("/identity/verify", { cnic: cnic.trim() });
      setIdResult(data);
    } catch (err) {
      setIdError(apiErrorMessage(err));
    } finally {
      setIdBusy(false);
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="eyebrow">Investigative Tools</p>
          <h1 className="page-title">AI Tools</h1>
          <p className="page-desc">Face-matching against the criminal registry, and CNIC identity lookups.</p>
        </div>
      </div>

      <div className="tabs" style={{ background: "transparent", padding: 0, marginBottom: 18 }}>
        <button className={`tab${tab === "search" ? " active" : ""}`} style={{ background: tab === "search" ? "var(--paper)" : "transparent", border: tab === "search" ? "1px solid var(--rule)" : "1px solid transparent" }} onClick={() => setTab("search")}>Face Search</button>
        <button className={`tab${tab === "identity" ? " active" : ""}`} style={{ background: tab === "identity" ? "var(--paper)" : "transparent", border: tab === "identity" ? "1px solid var(--rule)" : "1px solid transparent" }} onClick={() => setTab("identity")}>Identity Verification</button>
      </div>

      {tab === "search" && (
        <div>
          <div className="alert" style={{ background: "rgba(176,141,79,0.08)", borderColor: "rgba(176,141,79,0.4)", color: "var(--ink)" }}>
            <strong>Candidate matching only.</strong> This tool returns ranked possible matches from your own
            criminal registry for human review — it never claims a positive identification. Facial recognition
            accuracy drops significantly on blurry, low-resolution, or poorly lit source images; always verify
            a candidate through additional evidence before taking any action.
          </div>

          <div className="card" style={{ marginBottom: 18 }}>
            <div className="section-label" style={{ marginTop: 0 }}>1. Provide a source image</div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
              <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer" }}>
                Upload photo / CCTV still
                <input type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => handleImageFile(e.target.files?.[0])} />
              </label>
              <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer" }}>
                Upload video (capture a frame)
                <input type="file" accept="video/*" style={{ display: "none" }} onChange={(e) => handleVideoFile(e.target.files?.[0])} />
              </label>
            </div>

            {videoUrl && (
              <div style={{ marginBottom: 14 }}>
                <video ref={videoRef} src={videoUrl} controls style={{ width: "100%", maxWidth: 480, borderRadius: 4, border: "1px solid var(--rule)" }} />
                <div style={{ marginTop: 8 }}>
                  <button className="btn btn-brass btn-sm" onClick={captureVideoFrame}>📷 Capture this frame</button>
                  <span className="hint" style={{ marginLeft: 10 }}>Scrub to the clearest frame showing the face, then capture.</span>
                </div>
              </div>
            )}

            {rawCanvas && (
              <>
                <div style={{ display: "flex", gap: 14, marginBottom: 12, flexWrap: "wrap" }}>
                  <CanvasPreview canvas={rawCanvas} label="Original" />
                  <CanvasPreview canvas={enhancedCanvas} label="Basic Enhancement (sharpen + contrast)" />
                </div>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, marginBottom: 14 }}>
                  <input type="checkbox" checked={useEnhanced} onChange={(e) => setUseEnhanced(e.target.checked)} />
                  Use enhanced version for detection
                </label>

                <button className="btn btn-primary" onClick={handleDetect} disabled={busy}>
                  {busy ? (modelStatus || "Working…") : "2. Detect Face(s)"}
                </button>
              </>
            )}
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          {detectedFaces.length > 0 && (
            <div className="card" style={{ marginBottom: 18 }}>
              <div className="section-label" style={{ marginTop: 0 }}>
                3. {detectedFaces.length} face{detectedFaces.length > 1 ? "s" : ""} detected
                {detectedFaces.length > 1 ? " — choose which one to search" : ""}
              </div>
              {detectedFaces.length > 1 && (
                <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
                  {detectedFaces.map((f, i) => (
                    <button
                      key={i}
                      className="btn btn-sm"
                      style={{ background: i === selectedFaceIdx ? "var(--navy)" : "var(--paper)", color: i === selectedFaceIdx ? "var(--parchment)" : "var(--ink)" }}
                      onClick={() => setSelectedFaceIdx(i)}
                    >
                      Face {i + 1} ({Math.round(f.score * 100)}% detection confidence)
                    </button>
                  ))}
                </div>
              )}
              <button className="btn btn-primary" onClick={handleSearch} disabled={busy}>
                {busy ? "Searching…" : "Search Criminal Registry"}
              </button>
            </div>
          )}

          {results && (
            <div className="card">
              <div className="section-label" style={{ marginTop: 0 }}>
                Results — {results.candidates.length} candidate{results.candidates.length !== 1 ? "s" : ""}
                <span className="hint" style={{ marginLeft: 10, textTransform: "none", letterSpacing: 0 }}>
                  ({results.totalRegisteredFaces} face{results.totalRegisteredFaces !== 1 ? "s" : ""} registered in the system)
                </span>
              </div>
              {results.candidates.length === 0 ? (
                <p className="hint">No candidates matched within the confidence threshold. This does not rule the person out — it means no close match exists in your registry.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {results.candidates.map((c) => (
                    <Link key={c.id} to={`/criminals`} style={{ textDecoration: "none", color: "inherit" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 14px", background: "var(--parchment-dim)", borderRadius: 4 }}>
                        <img
                          src={c.photo_path || undefined}
                          alt=""
                          style={{ width: 48, height: 48, borderRadius: "50%", objectFit: "cover", background: "#ccc", flexShrink: 0 }}
                          onError={(e) => { e.target.style.visibility = "hidden"; }}
                        />
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 600 }}>{c.name} <span className="mono-tag">{c.criminal_code}</span></div>
                          <div className="hint">{c.crime} · {c.residence} · {c.status}</div>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <div style={{ fontFamily: "var(--font-mono)", fontWeight: 700, fontSize: 16 }}>{c.confidenceScore}%</div>
                          <div className="hint">{c.confidence}</div>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === "identity" && (
        <div className="card" style={{ maxWidth: 480 }}>
          <div className="alert" style={{ background: "rgba(176,141,79,0.08)", borderColor: "rgba(176,141,79,0.4)", color: "var(--ink)" }}>
            This deployment is running in <strong>local demo mode</strong> — it checks this system's own
            database only. A real national identity check requires connecting a provider such as NADRA;
            see the README for the integration point.
          </div>
          <form onSubmit={handleVerify}>
            <div className="field">
              <label>CNIC</label>
              <input className="input" placeholder="12345-1234567-1" required value={cnic} onChange={(e) => setCnic(e.target.value)} />
            </div>
            <button className="btn btn-primary" type="submit" disabled={idBusy}>{idBusy ? "Checking…" : "Verify"}</button>
          </form>

          {idError && <div className="alert alert-error" style={{ marginTop: 14 }}>{idError}</div>}

          {idResult && (
            <div className="result-card" style={{ margin: "16px 0 0" }}>
              <div className="result-item">
                <div className="k">Mode</div>
                <div className="v">{idResult.mode}</div>
              </div>
              <div className="result-item" style={{ marginTop: 10 }}>
                <div className="k">Result</div>
                <div className="v">{idResult.message}</div>
              </div>
              {idResult.matchedRecord && (
                <div className="result-item" style={{ marginTop: 10 }}>
                  <div className="k">Matched Record</div>
                  <div className="v">{idResult.matchedRecord.name} ({idResult.matchedRecord.source})</div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
