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
   */
  async pixelate(imageUrl: string, targetWidth: number, colorCount: number): Promise<string> {
    const img = await this.loadImage(imageUrl);
    const originalWidth = img.width;
    const originalHeight = img.height;
    const aspectRatio = originalHeight / originalWidth;

    // 1. Calculate dimensions for downscaled version (the "pixel" grid)
    const smallWidth = targetWidth; // This effectively sets the "DPI" or pixel block size
    const smallHeight = Math.round(smallWidth * aspectRatio);

    // Create off-screen canvas for processing
    const canvas = document.createElement('canvas');
    // Set canvas to ORIGINAL size because we want output to be full resolution
    canvas.width = originalWidth;
    canvas.height = originalHeight;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas context not available');

    // Disable smoothing to get sharp edges when scaling up
    ctx.imageSmoothingEnabled = false;

    // 2. Creates a temporary small canvas for processing
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = smallWidth;
    smallCanvas.height = smallHeight;
    const smallCtx = smallCanvas.getContext('2d', { willReadFrequently: true });
    if (!smallCtx) throw new Error('Small Canvas context not available');

    // Draw image downscaled to the small canvas
    smallCtx.drawImage(img, 0, 0, smallWidth, smallHeight);

    // 3. Color Quantization on the small image (faster)
    const imageData = smallCtx.getImageData(0, 0, smallWidth, smallHeight);
    const data = imageData.data;
    this.quantizeColors(data, colorCount);
    smallCtx.putImageData(imageData, 0, 0);

    // 4. Draw the small processed image back onto the large canvas, scaling it up
    // Because imageSmoothingEnabled is false, this creates the pixel art effect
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
