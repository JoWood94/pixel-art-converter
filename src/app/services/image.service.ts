import { Injectable } from '@angular/core';
// @ts-ignore
import * as libheif from 'libheif-js/wasm-bundle';

@Injectable({
  providedIn: 'root'
})
export class ImageService {

  constructor() { }

  /**
   * Processes the input file. If it's HEIC, converts manually using libheif-wasm.
   * Returns a Data URL string.
   */
  async processFile(file: File): Promise<string> {
    const isHeic = file.name.toLowerCase().endsWith('.heic') ||
      file.type === 'image/heic' ||
      file.type === 'image/heif';

    if (isHeic) {
      try {
        const arrayBuffer = await file.arrayBuffer();

        // Initialize decoder
        const decoder = new libheif.HeifDecoder();
        const data = decoder.decode(arrayBuffer);

        if (!data || data.length === 0) {
          throw new Error('No image data found in HEIC file');
        }

        const image = data[0];
        const width = image.get_width();
        const height = image.get_height();

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas context unavailable');

        const imageData = ctx.createImageData(width, height);

        await new Promise<void>((resolve, reject) => {
          image.display(imageData, (displayData: any) => {
            if (!displayData) {
              reject(new Error('HEIF decoding processing error'));
            } else {
              resolve();
            }
          });
        });

        ctx.putImageData(imageData, 0, 0);
        return canvas.toDataURL('image/png');

      } catch (error: any) {
        console.error('HEIC conversion failed:', error);
        throw new Error(`HEIC conversion failed: ${error.message || error}`);
      }
    } else {
      return this.blobToDataURL(file);
    }
  }

  private blobToDataURL(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target?.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  /**
   * Pixelates the image and reduces colors.
   * @param imageUrl The source image data URL
   * @param targetWidth The desired width in pixels (resolution)
   * @param colorCount Number of colors to keep (approximate for K-means or palette reduction)
   * @param palette Optional fixed palette to use (array of [r,g,b] arrays)
   * @param tinyPlanetStrength Strength of tiny planet effect (0-100)
   * @param pixelationEnabled Whether to apply pixelation/downscaling
   */
  async pixelate(imageUrl: string, targetWidth: number, colorCount: number, palette?: number[][], fisheyeStrength: number = 0, tinyPlanetStrength: number = 0, pixelationEnabled: boolean = true): Promise<string> {
    const img = await this.loadImage(imageUrl);
    const originalWidth = img.width;
    const originalHeight = img.height;

    // Create off-screen canvas for High-Res Processing (Filters)
    const canvas = document.createElement('canvas');
    canvas.width = originalWidth;
    canvas.height = originalHeight;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas context not available');

    // 1. Apply High-Res Filters (Tiny Planet, Fisheye) on the original size
    let sourceImage: HTMLImageElement | HTMLCanvasElement = img;

    // Tiny Planet
    if (tinyPlanetStrength > 0) {
      const tpCanvas = document.createElement('canvas');
      tpCanvas.width = originalWidth;
      tpCanvas.height = originalHeight;
      const tpCtx = tpCanvas.getContext('2d', { willReadFrequently: true });
      if (tpCtx) {
        tpCtx.drawImage(sourceImage, 0, 0);
        const imgData = tpCtx.getImageData(0, 0, originalWidth, originalHeight);
        this.applyTinyPlanet(imgData, tinyPlanetStrength);
        tpCtx.putImageData(imgData, 0, 0);
        sourceImage = tpCanvas; // Chain the output
      }
    }

    // Fisheye
    if (fisheyeStrength > 0) {
      const fCanvas = document.createElement('canvas');
      fCanvas.width = originalWidth;
      fCanvas.height = originalHeight;
      const fCtx = fCanvas.getContext('2d', { willReadFrequently: true });
      if (fCtx) {
        fCtx.drawImage(sourceImage, 0, 0);
        const imgData = fCtx.getImageData(0, 0, originalWidth, originalHeight);
        this.applyFisheye(imgData, fisheyeStrength);
        fCtx.putImageData(imgData, 0, 0);
        sourceImage = fCanvas; // Chain the output
      }
    }

    // IF PIXELATION IS DISABLED:
    if (!pixelationEnabled) {
      if (palette) {
        // We still want to apply the palette even in HD
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = originalWidth;
        tempCanvas.height = originalHeight;
        const tempCtx = tempCanvas.getContext('2d', { willReadFrequently: true });
        if (tempCtx) {
          tempCtx.drawImage(sourceImage, 0, 0);
          const imgData = tempCtx.getImageData(0, 0, originalWidth, originalHeight);
          this.applyPalette(imgData.data, palette);
          tempCtx.putImageData(imgData, 0, 0);
          return tempCanvas.toDataURL('image/png');
        }
      }
      ctx.drawImage(sourceImage, 0, 0);
      return canvas.toDataURL('image/png');
    }

    // 2. PIXELATION LOGIC (Downscale -> Quantize -> Upscale)
    const aspectRatio = originalHeight / originalWidth;
    const smallWidth = targetWidth;
    const smallHeight = Math.round(smallWidth * aspectRatio);

    ctx.imageSmoothingEnabled = false;

    // Small Canvas
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = smallWidth;
    smallCanvas.height = smallHeight;
    const smallCtx = smallCanvas.getContext('2d', { willReadFrequently: true });
    if (!smallCtx) throw new Error('Small Canvas context not available');

    // Draw filtered source to small canvas
    smallCtx.drawImage(sourceImage, 0, 0, smallWidth, smallHeight);

    // Color Quantization
    const imageData = smallCtx.getImageData(0, 0, smallWidth, smallHeight);
    const data = imageData.data;
    if (palette) {
      this.applyPalette(data, palette);
    } else {
      this.quantizeColors(data, colorCount);
    }
    smallCtx.putImageData(imageData, 0, 0);

    // Draw back to large canvas
    ctx.drawImage(smallCanvas, 0, 0, smallWidth, smallHeight, 0, 0, originalWidth, originalHeight);

    return canvas.toDataURL('image/png');
  }

  private loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  /**
   * Applies Fisheye distortion to the ImageData using a polynomial barrel distortion model.
   * Includes Bilinear Interpolation for quality.
   */
  private applyFisheye(imageData: ImageData, strength: number) {
    if (strength <= 0) return;

    const width = imageData.width;
    const height = imageData.height;
    const data = imageData.data;
    const sourceData = new Uint8ClampedArray(data);

    const cx = width / 2;
    const cy = height / 2;

    // strength 0-100.
    // k should be around 0.5 to 1.0 for strong but reasonable distortion.
    // iPhone 0.5x style is wide but not crazy sphere.
    // Let's map 100 -> k=0.6. 50 -> k=0.3.
    const k = (strength / 100) * 0.8;

    // Pre-calculate scaling factor to keep corners or edges within bounds or just fill frame?
    // If we want to fill the frame (Zoom IN to cover black borders), we map Dest(Edge) to Src(Edge).
    // dest_r = 1.0 -> src_r = 1.0.
    // formula: r_src = r_dest * correction.
    // correction = (1 + k * r_dest^2)
    // To fix corner: scale = 1 / (1 + k * 1^2)? No r is max 1.414.
    // Let's fix the shorter side (1.0) to match?
    // Or just simple Barrel without zoom (shows black borders) -> User might like "0.5x" field of view look?
    // Usually "iPhone 0.5x" fills the screen.
    // So we should scale so that the image fills the frame.
    // We map NormRadius=1 (Edge) to NormRadius=1 (Edge).
    // src_r(1) = 1 * (1 + k).
    // We want this to be 1. So we divide by (1 + k).

    const scale = 1 / (1 + k);

    for (let y = 0; y < height; y++) {
      // Normalize to -1..1 respecting aspect ratio? 
      // Usually circular fisheye operates on normalized radius.
      const ny = (y - cy) / cy;

      for (let x = 0; x < width; x++) {
        const nx = (x - cx) / cx; // Aspect ratio stretch?
        // To be simpler, let's treat coordinates relative to diagonal or just independent?
        // Standard geometric: r = sqrt(nx^2 + ny^2).
        // Since we divide by aspect ratio dimensions separately, this forms an oval if we aren't careful.
        // But (x-cx)/cx scales x to -1..1. (y-cy)/cy scales y to -1..1.
        // This fills the rectangle.

        const r = Math.sqrt(nx * nx + ny * ny);

        if (r === 0) continue;

        // Barrel Distortion Formula
        // r_src = r * (1 + k * r^2)
        // And apply the scaling to fit frame
        const r_src = (r * (1 + k * r * r)) * scale;

        // Map back to ny/nx proportionality
        // new_ny = ny * (r_src / r)
        const factor = r_src / r;

        const srcNy = ny * factor;
        const srcNx = nx * factor;

        // Map to pixel coords
        const srcX = (srcNx * cx) + cx;
        const srcY = (srcNy * cy) + cy;

        // Bilinear Interpolation
        const x0 = Math.floor(srcX);
        const x1 = x0 + 1;
        const y0 = Math.floor(srcY);
        const y1 = y0 + 1;

        // Check bounds
        if (x0 >= 0 && x1 < width && y0 >= 0 && y1 < height) {
          const wx = srcX - x0;
          const wy = srcY - y0;

          const i00 = (y0 * width + x0) * 4;
          const i10 = (y0 * width + x1) * 4;
          const i01 = (y1 * width + x0) * 4;
          const i11 = (y1 * width + x1) * 4;

          const destIdx = (y * width + x) * 4;

          for (let c = 0; c < 3; c++) {
            const val =
              (sourceData[i00 + c] * (1 - wx) * (1 - wy)) +
              (sourceData[i10 + c] * wx * (1 - wy)) +
              (sourceData[i01 + c] * (1 - wx) * wy) +
              (sourceData[i11 + c] * wx * wy);

            data[destIdx + c] = val;
          }
          data[destIdx + 3] = 255; // Alpha
        } else {
          // Out of bounds - transparency or clamp?
          // Transparency is safer for logic, though "filling frame" should prevent most.
          // Due to aspect ratio differences in 'r', corners might still clip.
          // Let's just clamp to edge?
          // Clamping repeats edge pixels - good for "filling".
          // Or Mirror?
          // Let's use transparency for now, or Clamp.
          // Clamp is better than black/transparent for "0.5x" feel usually.

          const clampX = Math.max(0, Math.min(width - 1, srcX));
          const clampY = Math.max(0, Math.min(height - 1, srcY));
          const idx = (Math.round(clampY) * width + Math.round(clampX)) * 4;
          const destIdx = (y * width + x) * 4;

          data[destIdx] = sourceData[idx];
          data[destIdx + 1] = sourceData[idx + 1];
          data[destIdx + 2] = sourceData[idx + 2];
          data[destIdx + 3] = 255;
        }
      }
    }
  }

  /**
   * Applies Tiny Planet (Stereographic Projection) distortion.
   */
  private applyTinyPlanet(imageData: ImageData, strength: number) {
    if (strength <= 0) return;

    const width = imageData.width;
    const height = imageData.height;
    const data = imageData.data;
    const sourceData = new Uint8ClampedArray(data);

    const cx = width / 2;
    const cy = height / 2;
    const R = Math.min(cx, cy);

    const zoom = 0.5 + (strength / 100);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {

        // Destination Polar Coords relative to center
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const angle = Math.atan2(dy, dx); // -PI to PI

        // Map Angle to Source X (0..Width)
        let srcX = ((angle + Math.PI) / (2 * Math.PI)) * width;

        // Map Radius to Source Y (Height..0)
        const normDist = dist / R;

        let srcY = height - (normDist * height / zoom);

        // Wrap X, Clamp Y
        srcX = (srcX % width + width) % width;

        if (srcY < 0) srcY = 0;
        if (srcY >= height - 1) srcY = height - 1;

        const destIdx = (y * width + x) * 4;

        // Bilinear Interpolation
        const x0 = Math.floor(srcX);
        const x1 = (x0 + 1) % width;
        const y0 = Math.floor(srcY);
        const y1 = Math.min(height - 1, y0 + 1);

        const wx = srcX - x0;
        const wy = srcY - y0;

        const i00 = (y0 * width + x0) * 4;
        const i10 = (y0 * width + x1) * 4;
        const i01 = (y1 * width + x0) * 4;
        const i11 = (y1 * width + x1) * 4;

        for (let c = 0; c < 3; c++) {
          const val =
            (sourceData[i00 + c] * (1 - wx) * (1 - wy)) +
            (sourceData[i10 + c] * wx * (1 - wy)) +
            (sourceData[i01 + c] * (1 - wx) * wy) +
            (sourceData[i11 + c] * wx * wy);
          data[destIdx + c] = val;
        }
        data[destIdx + 3] = 255;
      }
    }
  }

  /**
   * Applies a fixed palette to the image data
   */
  private applyPalette(data: Uint8ClampedArray, palette: number[][]) {
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue; // Transparency check

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      let minDist = Infinity;
      let bestColor = palette[0];

      for (const color of palette) {
        const dist = (r - color[0]) ** 2 + (g - color[1]) ** 2 + (b - color[2]) ** 2;
        if (dist < minDist) {
          minDist = dist;
          bestColor = color;
        }
      }

      data[i] = bestColor[0];
      data[i + 1] = bestColor[1];
      data[i + 2] = bestColor[2];
    }
  }

  /**
   * Simple K-Means quantization
   */
  private quantizeColors(data: Uint8ClampedArray, k: number) {
    if (k < 2) return; // No reduction needed or invalid
    if (k > 256) return; // Too many colors, skip implementation for speed or logic

    // Convert data to arrays of [r,g,b]
    const pixels: number[][] = [];
    for (let i = 0; i < data.length; i += 4) {
      // Ignore transparent pixels for centroids?
      // For now just treat them. If alpha < 128 maybe ignore.
      if (data[i + 3] < 128) continue;
      pixels.push([data[i], data[i + 1], data[i + 2]]);
    }

    if (pixels.length === 0) return;

    // Initialize centroids randomly
    let centroids: number[][] = [];
    for (let i = 0; i < k; i++) {
      centroids.push(pixels[Math.floor(Math.random() * pixels.length)]);
    }

    // Run K-Means - limiting iterations for performance (e.g. 5 or 10)
    // For real-time slider, speed is crucial. 5 is usually grainy but okay.
    const iterations = 5;

    for (let iter = 0; iter < iterations; iter++) {
      const assignments: number[] = new Array(pixels.length);
      const sums = new Array(k).fill(0).map(() => [0, 0, 0]);
      const counts = new Array(k).fill(0);

      // Assign pixels to nearest centroid
      for (let p = 0; p < pixels.length; p++) {
        const [r, g, b] = pixels[p];
        let minDist = Infinity;
        let centerIdx = 0;
        for (let c = 0; c < k; c++) {
          const [cr, cg, cb] = centroids[c];
          // Euclidean distance squared
          const dist = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;
          if (dist < minDist) {
            minDist = dist;
            centerIdx = c;
          }
        }
        assignments[p] = centerIdx;
        sums[centerIdx][0] += r;
        sums[centerIdx][1] += g;
        sums[centerIdx][2] += b;
        counts[centerIdx]++;
      }

      // Recompute centroids
      let changed = false;
      for (let c = 0; c < k; c++) {
        if (counts[c] > 0) {
          const newR = Math.round(sums[c][0] / counts[c]);
          const newG = Math.round(sums[c][1] / counts[c]);
          const newB = Math.round(sums[c][2] / counts[c]);

          // Check if centroid moved significantly (optimization, maybe skip for fixed iter)
          centroids[c] = [newR, newG, newB];
        }
      }
    }

    // Apply quantized colors to image data
    let pIdx = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      let minDist = Infinity;
      let bestColor = centroids[0];

      // Find nearest final centroid
      for (const c of centroids) {
        const dist = (r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2;
        if (dist < minDist) {
          minDist = dist;
          bestColor = c;
        }
      }

      data[i] = bestColor[0];
      data[i + 1] = bestColor[1];
      data[i + 2] = bestColor[2];
      pIdx++;
    }
  }

}
