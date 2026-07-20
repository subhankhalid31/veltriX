import * as faceapi from "@vladmandic/face-api";

const MODEL_URL = "/models";
let modelsLoaded = false;
let loadingPromise = null;

export function areModelsLoaded() {
  return modelsLoaded;
}

export async function loadFaceModels(onProgress) {
  if (modelsLoaded) return;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    onProgress?.("Loading face detector…");
    await faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL);
    onProgress?.("Loading face landmark model…");
    await faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL);
    onProgress?.("Loading face recognition model…");
    await faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL);
    modelsLoaded = true;
  })();

  return loadingPromise;
}

/**
 * Detects all faces in an image/canvas/video element and returns their
 * 128-dimension descriptors plus bounding boxes. Returns [] if no face
 * is found — callers should handle that explicitly rather than assume
 * a face is always present (common with blurry/low-quality CCTV stills).
 */
export async function detectAllFaces(input) {
  await loadFaceModels();
  const results = await faceapi
    .detectAllFaces(input)
    .withFaceLandmarks()
    .withFaceDescriptors();

  return results.map((r) => ({
    descriptor: Array.from(r.descriptor),
    box: r.detection.box,
    score: r.detection.score,
  }));
}

/**
 * Convenience helper for the common "one clear face" case (e.g. a mugshot
 * upload). Returns the single highest-confidence face, or null.
 */
export async function detectSingleFace(input) {
  const faces = await detectAllFaces(input);
  if (faces.length === 0) return null;
  return faces.reduce((best, f) => (f.score > best.score ? f : best), faces[0]);
}
