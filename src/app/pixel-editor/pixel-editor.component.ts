import { Component, ElementRef, ViewChild, computed, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatSliderModule } from '@angular/material/slider';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { FormsModule } from '@angular/forms';
import { ImageService } from '../services/image.service';

@Component({
  selector: 'app-pixel-editor',
  standalone: true,
  imports: [
    CommonModule,
    MatSliderModule,
    MatButtonModule,
    MatIconModule,
    MatToolbarModule,
    MatCardModule,
    MatProgressSpinnerModule,
    FormsModule
  ],
  templateUrl: './pixel-editor.component.html',
  styleUrl: './pixel-editor.component.scss'
})
export class PixelEditorComponent {

  // Signals for reactive state
  originalImage = signal<string | null>(null);
  processedImage = signal<string | null>(null);

  // Controls
  resolution = signal<number>(64); // DPI / Target Width
  colorCount = signal<number>(16); // Palette size

  isProcessing = signal<boolean>(false);

  // Gameboy Mode
  gameboyMode = signal<boolean>(false);
  readonly GAMEBOY_PALETTE = [
    [15, 56, 15],   // Darkest Green
    [48, 98, 48],   // Dark Green
    [139, 172, 15], // Light Green
    [155, 188, 15]  // Lightest Green
  ];

  // Fisheye Mode
  fisheyeEnabled = signal<boolean>(false);
  fisheyeStrength = signal<number>(50);

  // Debounce helper
  private timeoutId: any;

  constructor(private imageService: ImageService) {
    // React to changes in controls to re-process image
    effect(() => {
      const src = this.originalImage();
      const res = this.resolution();
      const colors = this.colorCount();
      const gbMode = this.gameboyMode();
      const fisheye = this.fisheyeEnabled();
      const strength = this.fisheyeStrength();

      if (src) {
        // Debounce handles the frequency
        this.debouncedPixelate(src, res, colors, gbMode, fisheye ? strength : 0);
      }
    });
  }

  async onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      this.isProcessing.set(true);
      try {
        const url = await this.imageService.processFile(input.files[0]);
        this.originalImage.set(url);
        // Initial process will rely on effect or manual trigger? 
        // Effect triggers automatically because originalImage changed.
      } catch (err: any) {
        console.error(err);
        alert(`Error processing file: ${err.message}`);
      } finally {
        this.isProcessing.set(false);
      }
    }
  }

  toggleGameboyMode() {
    this.gameboyMode.update(v => {
      const newValue = !v;
      if (newValue) {
        this.resolution.set(160);
      }
      return newValue;
    });
  }

  toggleFisheye() {
    this.fisheyeEnabled.update(v => !v);
  }

  debouncedPixelate(src: string, res: number, colors: number, gbMode: boolean, fisheyeStrength: number) {
    if (this.timeoutId) clearTimeout(this.timeoutId);
    this.isProcessing.set(true);

    this.timeoutId = setTimeout(async () => {
      try {
        const palette = gbMode ? this.GAMEBOY_PALETTE : undefined;
        // If in Gameboy mode, we might want to force 4 colors, but the palette argument handles the colors.
        // colorCount argument is ignored by service if palette is present.
        const result = await this.imageService.pixelate(src, res, colors, palette, fisheyeStrength);
        this.processedImage.set(result);
      } catch (e) {
        console.error(e);
      } finally {
        this.isProcessing.set(false);
      }
    }, 300); // 300ms debounce
  }

  downloadImage() {
    const data = this.processedImage();
    if (data) {
      const link = document.createElement('a');
      link.href = data;
      link.download = 'pixel-art.png';
      link.click();
    }
  }

  formatLabel(value: number): string {
    return `${value}`;
  }
}
