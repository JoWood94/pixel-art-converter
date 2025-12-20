import { Component, ElementRef, ViewChild, computed, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatSliderModule } from '@angular/material/slider';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { FormsModule } from '@angular/forms';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { ImageService } from '../services/image.service';
import { CropperDialogComponent } from './cropper-dialog/cropper-dialog.component';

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
    FormsModule,
    MatSlideToggleModule,
    MatDialogModule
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

  // Tiny Planet Mode
  tinyPlanetEnabled = signal<boolean>(false);
  tinyPlanetStrength = signal<number>(50);

  // Pixelation Toggle
  pixelationEnabled = signal<boolean>(true);

  // Debounce helper
  private timeoutId: any;

  constructor(private imageService: ImageService, private dialog: MatDialog) {
    // React to changes in controls to re-process image
    effect(() => {
      const src = this.originalImage();
      const res = this.resolution();
      const colors = this.colorCount();
      const gbMode = this.gameboyMode();
      const tpEnabled = this.tinyPlanetEnabled();
      const tpStrength = this.tinyPlanetStrength();
      const pixEnabled = this.pixelationEnabled();

      const fisheye = this.fisheyeEnabled();
      const strength = this.fisheyeStrength();

      if (src) {
        // Debounce handles the frequency
        this.debouncedPixelate(
          src,
          res,
          colors,
          gbMode,
          fisheye ? strength : 0,
          tpEnabled ? tpStrength : 0,
          pixEnabled
        );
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

  toggleTinyPlanet() {
    this.tinyPlanetEnabled.update(v => !v);
  }

  togglePixelation() {
    this.pixelationEnabled.update(v => !v);
  }

  openCropper() {
    const currentImage = this.originalImage();
    if (!currentImage) return;

    const dialogRef = this.dialog.open(CropperDialogComponent, {
      data: { image: currentImage },
      width: '90%',
      maxWidth: '600px',
      panelClass: 'cropper-dialog-panel' // specific style if needed or global
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        // Update original image with cropped version
        this.originalImage.set(result);
      }
    });
  }

  resetSettings() {
    this.resolution.set(64);
    this.colorCount.set(16);
    this.gameboyMode.set(false);
    this.fisheyeEnabled.set(false);
    this.fisheyeStrength.set(50);
    this.tinyPlanetEnabled.set(false);
    this.tinyPlanetStrength.set(50);
    this.pixelationEnabled.set(true);
  }

  debouncedPixelate(src: string, res: number, colors: number, gbMode: boolean, fisheyeStrength: number, tpStrength: number, pixEnabled: boolean) {
    if (this.timeoutId) clearTimeout(this.timeoutId);
    this.isProcessing.set(true);

    this.timeoutId = setTimeout(async () => {
      try {
        const palette = gbMode ? this.GAMEBOY_PALETTE : undefined;
        // If in Gameboy mode, we might want to force 4 colors, but the palette argument handles the colors.
        // colorCount argument is ignored by service if palette is present.
        const result = await this.imageService.pixelate(src, res, colors, palette, fisheyeStrength, tpStrength, pixEnabled);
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
