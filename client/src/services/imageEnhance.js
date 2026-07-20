/**
 * Basic image enhancement utilities, implemented with plain 2D canvas
 * operations — a contrast stretch and an unsharp-mask sharpen, plus an
 * optional smooth upscale.
 *
 * IMPORTANT — what this is NOT: this is not a machine-learning deblurring
 * model (e.g. GFPGAN / CodeFormer). Those can meaningfully reconstruct
 * detail from genuinely blurry or low-resolution CCTV stills, but require
 * a GPU-backed model service we don't have wired up here (see the roadmap
 * in the README). What's implemented here is classic, deterministic image
 * processing: it can make a slightly soft or low-contrast image easier for
 * a face detector (and a human) to work with, but it cannot invent detail
 * that isn't in the source pixels. We label it "Basic Enhancement" in the
 * UI for exactly this reason — never oversell it as AI restoration.
 */

function loadImageToCanvas(source, maxDim = 1024) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas);
    };
    img.onerror = () => reject(new Error("Could not load the image file."));
    img.src = typeof source === "string" ? source : URL.createObjectURL(source);
  });
}

function upscaleCanvas(canvas, factor) {
  const out = document.createElement("canvas");
  out.width = Math.round(canvas.width * factor);
  out.height = Math.round(canvas.height * factor);
  const ctx = out.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, 0, 0, out.width, out.height);
  return out;
}

function contrastStretch(imageData) {
  const { data } = imageData;
  let min = 255, max = 0;
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (lum < min) min = lum;
    if (lum > max) max = lum;
  }
  const range = Math.max(1, max - min);
  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      data[i + c] = Math.max(0, Math.min(255, ((data[i + c] - min) / range) * 255));
    }
  }
  return imageData;
}

function unsharpMask(ctx, width, height, amount = 0.6) {
  const original = ctx.getImageData(0, 0, width, height);
  // cheap 3x3 box blur as the "low frequency" baseline
  const blurred = ctx.getImageData(0, 0, width, height);
  const src = original.data;
  const dst = blurred.data;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            sum += src[((y + dy) * width + (x + dx)) * 4 + c];
          }
        }
        dst[(y * width + x) * 4 + c] = sum / 9;
      }
    }
  }
  const out = ctx.createImageData(width, height);
  for (let i = 0; i < src.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const highPass = src[i + c] - dst[i + c];
      out.data[i + c] = Math.max(0, Math.min(255, src[i + c] + amount * highPass));
    }
    out.data[i + 3] = src[i + 3];
  }
  return out;
}

/**
 * Runs the enhancement pipeline on an image file/blob/URL and returns a
 * new canvas element. `upscale` (1–2) smoothly enlarges small stills,
 * which genuinely helps the face detector find small/distant faces.
 */
export async function enhanceImage(source, { upscale = 1.5, sharpen = true, stretchContrast = true } = {}) {
  let canvas = await loadImageToCanvas(source);
  if (upscale > 1) canvas = upscaleCanvas(canvas, upscale);

  const ctx = canvas.getContext("2d");
  if (stretchContrast) {
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    ctx.putImageData(contrastStretch(imageData), 0, 0);
  }
  if (sharpen) {
    const sharpened = unsharpMask(ctx, canvas.width, canvas.height, 0.6);
    ctx.putImageData(sharpened, 0, 0);
  }
  return canvas;
}

export async function fileToRawCanvas(source, maxDim = 1024) {
  return loadImageToCanvas(source, maxDim);
}
