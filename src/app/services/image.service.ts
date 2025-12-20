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
   * @param fisheyeStrength Strength of fisheye effect (0-100)
   * @param anaglyphStrength Strength of 3D anaglyph effect (0-100)
   * @param glitchStrength Strength of glitch effect (0-100)
   * @param pixelationEnabled Whether to apply pixelation/downscaling
   */
  async pixelate(imageUrl: string, targetWidth: number, colorCount: number, palette?: number[][], fisheyeStrength: number = 0, anaglyphStrength: number = 0, glitchStrength: number = 0, pixelationEnabled: boolean = true): Promise<string> {
    const img = await this.loadImage(imageUrl);
    const originalWidth = img.width;
    const originalHeight = img.height;

    // Create off-screen canvas for High-Res Processing (Filters)
    const canvas = document.createElement('canvas');
    canvas.width = originalWidth;
    canvas.height = originalHeight;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas context not available');

    // 1. Apply High-Res Filters on the original size
    let sourceImage: HTMLImageElement | HTMLCanvasElement = img;

    // Glitch (Higher priority or first?)
    if (glitchStrength > 0) {
      const gCanvas = document.createElement('canvas');
      gCanvas.width = originalWidth;
      gCanvas.height = originalHeight;
      const gCtx = gCanvas.getContext('2d', { willReadFrequently: true });
      if (gCtx) {
        gCtx.drawImage(sourceImage, 0, 0);
        const imgData = gCtx.getImageData(0, 0, originalWidth, originalHeight);
        this.applyGlitch(imgData, glitchStrength);
        gCtx.putImageData(imgData, 0, 0);
        sourceImage = gCanvas;
      }
    }

    // Anaglyph 3D ...
    if (anaglyphStrength > 0) {
      const aCanvas = document.createElement('canvas');
      aCanvas.width = originalWidth;
      aCanvas.height = originalHeight;
      const aCtx = aCanvas.getContext('2d', { willReadFrequently: true });
      if (aCtx) {
        aCtx.drawImage(sourceImage, 0, 0);
        const imgData = aCtx.getImageData(0, 0, originalWidth, originalHeight);
        this.applyAnaglyph(imgData, anaglyphStrength);
        aCtx.putImageData(imgData, 0, 0);
        sourceImage = aCanvas;
      }
    }

    // Fisheye ...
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
        sourceImage = fCanvas;
      }
    }

    // IF PIXELATION IS DISABLED:
    if (!pixelationEnabled) {
      if (palette) {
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

    const aspectRatio = originalHeight / originalWidth;
    const smallWidth = targetWidth;
    const smallHeight = Math.round(smallWidth * aspectRatio);

    ctx.imageSmoothingEnabled = false;

    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = smallWidth;
    smallCanvas.height = smallHeight;
    const smallCtx = smallCanvas.getContext('2d', { willReadFrequently: true });
    if (!smallCtx) throw new Error('Small Canvas context not available');

    smallCtx.drawImage(sourceImage, 0, 0, smallWidth, smallHeight);

    const imageData = smallCtx.getImageData(0, 0, smallWidth, smallHeight);
    const data = imageData.data;
    if (palette) {
      this.applyPalette(data, palette);
    } else {
      this.quantizeColors(data, colorCount);
    }
    smallCtx.putImageData(imageData, 0, 0);

    ctx.drawImage(smallCanvas, 0, 0, smallWidth, smallHeight, 0, 0, originalWidth, originalHeight);

    return canvas.toDataURL('image/png');
  }

  private applyGlitch(imageData: ImageData, strength: number) {
    if (strength <= 0) return;

    const width = imageData.width;
    const height = imageData.height;
    const data = imageData.data;
    const backup = new Uint8ClampedArray(data);

    // 1. Horizontal Segment Displacement (Jumps)
    // Create random jumps for certain Y-ranges
    const numJumps = Math.floor((strength / 100) * 10) + 2;
    for (let i = 0; i < numJumps; i++) {
      if (Math.random() < 0.5) continue;

      const startY = Math.floor(Math.random() * height);
      const jumpHeight = Math.floor(Math.random() * (height * 0.1 * (strength / 100))) + 1;
      const displacement = Math.floor((Math.random() - 0.5) * (width * 0.1 * (strength / 100)));

      for (let y = startY; y < Math.min(height, startY + jumpHeight); y++) {
        for (let x = 0; x < width; x++) {
          const destIdx = (y * width + x) * 4;
          const srcX = (x + displacement + width) % width;
          const srcIdx = (y * width + srcX) * 4;

          data[destIdx] = backup[srcIdx];
          data[destIdx + 1] = backup[srcIdx + 1];
          data[destIdx + 2] = backup[srcIdx + 2];
        }
      }
    }

    // 2. Scanline Overlay & RGB Shift
    // We apply this row by row. Higher strength = more distortion
    const rgbShift = (strength / 100) * (width * 0.02);
    const scanlineFrequency = 2; // Every 2 pixels
    const scanlineDarkness = 0.85 - (strength / 200); // Darker with more strength

    for (let y = 0; y < height; y++) {
      const isScanline = y % scanlineFrequency === 0;

      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;

        // RGB Shift samples
        const rx = Math.max(0, Math.min(width - 1, Math.floor(x - rgbShift * Math.random())));
        const gx = x;
        const bx = Math.max(0, Math.min(width - 1, Math.floor(x + rgbShift * Math.random())));

        data[idx] = backup[(y * width + rx) * 4];
        data[idx + 1] = backup[(y * width + gx) * 4 + 1];
        data[idx + 2] = backup[(y * width + bx) * 4 + 2];

        // Apply Scanline darkening
        if (isScanline) {
          data[idx] *= scanlineDarkness;
          data[idx + 1] *= scanlineDarkness;
          data[idx + 2] *= scanlineDarkness;
        }
      }
    }

    // 3. Interrupted Scanlines (Local noise/offset)
    const numInterruptions = Math.floor((strength / 100) * 15);
    for (let i = 0; i < numInterruptions; i++) {
      const iy = Math.floor(Math.random() * height);
      const ix = Math.floor(Math.random() * width);
      const iw = Math.floor(Math.random() * (width * 0.4));

      const segmentShift = Math.floor((Math.random() - 0.5) * (width * 0.05));

      for (let x = ix; x < Math.min(width, ix + iw); x++) {
        const idx = (iy * width + x) * 4;
        const srcX = Math.max(0, Math.min(width - 1, x + segmentShift));
        const srcIdx = (iy * width + srcX) * 4;

        // Mix some noise or just shift
        data[idx] = backup[srcIdx];
        data[idx + 1] = backup[srcIdx + 1];
        data[idx + 2] = backup[srcIdx + 2];
      }
    }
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

    // Map strength (0-100) to distortion k (0 to 0.5)
    const k = (strength / 100) * 0.5;

    // To prevent "ruining corners" (black spots), we need a scale factor
    // that ensures the source radius covers the entire destination rectangle.
    // The furthest point in the destination is the corner: r_max = sqrt(1.0^2 + (H/W)^2 or similar).
    // Let's use a simpler approach: scale so that r=1 maps to r_src=1.
    const scale = 1 / (1 + k);

    for (let y = 0; y < height; y++) {
      const ny = (y - cy) / cy;
      for (let x = 0; x < width; x++) {
        const nx = (x - cx) / cx;
        const r = Math.sqrt(nx * nx + ny * ny);

        if (r > 0) {
          // Barrel distortion with zoom
          const r_src = (r * (1 + k * r * r)) * scale;
          const factor = r_src / r;

          const srcX = (nx * factor * cx) + cx;
          const srcY = (ny * factor * cy) + cy;

          if (srcX >= 0 && srcX < width && srcY >= 0 && srcY < height) {
            const x0 = Math.floor(srcX);
            const x1 = Math.min(x0 + 1, width - 1);
            const y0 = Math.floor(srcY);
            const y1 = Math.min(y0 + 1, height - 1);

            const wx = srcX - x0;
            const wy = srcY - y0;

            const i00 = (y0 * width + x0) * 4;
            const i10 = (y0 * width + x1) * 4;
            const i01 = (y1 * width + x0) * 4;
            const i11 = (y1 * width + x1) * 4;

            const destIdx = (y * width + x) * 4;

            for (let c = 0; c < 3; c++) {
              data[destIdx + c] =
                (sourceData[i00 + c] * (1 - wx) * (1 - wy)) +
                (sourceData[i10 + c] * wx * (1 - wy)) +
                (sourceData[i01 + c] * (1 - wx) * wy) +
                (sourceData[i11 + c] * wx * wy);
            }
          } else {
            // Fallback for extreme corners: Clamp
            const sx = Math.max(0, Math.min(width - 1, srcX));
            const sy = Math.max(0, Math.min(height - 1, srcY));
            const nearIdx = (Math.round(sy) * width + Math.round(sx)) * 4;
            const destIdx = (y * width + x) * 4;
            data[destIdx] = sourceData[nearIdx];
            data[destIdx + 1] = sourceData[nearIdx + 1];
            data[destIdx + 2] = sourceData[nearIdx + 2];
          }
          data[(y * width + x) * 4 + 3] = 255;
        }
      }
    }
  }

  /**
   * Applies Anaglyph 3D effect (Red/Cyan shift)
   */
  private applyAnaglyph(imageData: ImageData, strength: number) {
    if (strength <= 0) return;

    const width = imageData.width;
    const height = imageData.height;
    const data = imageData.data;
    const sourceData = new Uint8ClampedArray(data);

    // Map strength to pixel shift (max 2% of width)
    const shift = Math.round((strength / 100) * (width * 0.02));

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;

        // Red Channel: Sample from X - shift
        const rx = Math.max(0, x - shift);
        const rIdx = (y * width + rx) * 4;
        data[idx] = sourceData[rIdx]; // Red

        // Green/Blue Channel: Sample from X + shift
        const bx = Math.min(width - 1, x + shift);
        const bIdx = (y * width + bx) * 4;

        // We also want some "greyscale" or "desaturated" base for the cyan
        // to make it look more like cinema 3D.
        // Actually, pure Red/Cyan shift is standard:
        data[idx + 1] = sourceData[bIdx + 1]; // Green
        data[idx + 2] = sourceData[bIdx + 2]; // Blue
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
