import { Component, ElementRef, ViewChild, computed, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatSliderModule } from '@angular/material/slider';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSidenavModule } from '@angular/material/sidenav';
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
    MatDialogModule,
    MatSidenavModule
  ],
  templateUrl: './pixel-editor.component.html',
  styleUrl: './pixel-editor.component.scss'
})
export class PixelEditorComponent {

  // Signals for reactive state
  originalImage = signal<string | null>(null);
  rawOriginalImage = signal<string | null>(null); // To always start from original in cropper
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

  // 3D Anaglyph Mode
  anaglyphEnabled = signal<boolean>(false);
  anaglyphStrength = signal<number>(50);

  glitchEnabled = signal<boolean>(false);
  glitchIntensity = signal<number>(30);

  // Pixelation Toggle
  pixelationEnabled = signal<boolean>(false);

  // Drag and Drop state
  isDragging = signal<boolean>(false);

  // Debounce helper
  private timeoutId: any;

  // Computed signall for all pixelation parameters
  pixelationParams = computed<[string | null, number, number, boolean, number, number, number, boolean]>(() => [
    this.originalImage(),
    this.resolution(),
    this.colorCount(),
    this.gameboyMode(),
    this.fisheyeEnabled() ? this.fisheyeStrength() : 0,
    this.anaglyphEnabled() ? this.anaglyphStrength() : 0,
    this.glitchEnabled() ? this.glitchIntensity() : 0,
    this.pixelationEnabled()
  ]);

  constructor(private imageService: ImageService, private dialog: MatDialog) {
    // React to changes in controls to re-process image
    effect(() => {
      const [src, res, colors, gbMode, fisheyeStrength, anStrength, glitchStrength, pixEnabled] = this.pixelationParams();

      if (src) {
        // Debounce handles the frequency
        this.debouncedPixelate(
          src,
          res,
          colors,
          gbMode,
          fisheyeStrength,
          anStrength,
          glitchStrength,
          pixEnabled
        );
      }
    });
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(true);
  }

  onDragLeave(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(false);
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(false);

    if (event.dataTransfer?.files && event.dataTransfer.files[0]) {
      this.handleFile(event.dataTransfer.files[0]);
    }
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      this.handleFile(input.files[0]);
    }
  }

  private async handleFile(file: File) {
    this.isProcessing.set(true);
    // Clear old image state to ensure "overwrite" perception
    this.processedImage.set(null);

    try {
      const url = await this.imageService.processFile(file);
      this.rawOriginalImage.set(url);
      this.originalImage.set(url);
    } catch (err: any) {
      console.error(err);
      alert(`Error processing file: ${err.message} `);
    } finally {
      this.isProcessing.set(false);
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

  toggleAnaglyph() {
    this.anaglyphEnabled.update(v => !v);
  }

  toggleGlitch() {
    this.glitchEnabled.update(v => !v);
  }

  togglePixelation() {
    this.pixelationEnabled.update(v => !v);
  }

  openCropper() {
    const currentImage = this.rawOriginalImage();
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

  randomizeFilters() {
    this.pixelationEnabled.set(true);
    this.gameboyMode.set(Math.random() > 0.5);
    this.fisheyeEnabled.set(Math.random() > 0.3);
    this.anaglyphEnabled.set(Math.random() > 0.3);
    this.glitchEnabled.set(Math.random() > 0.3);

    // Randomize sliders
    this.resolution.set(Math.floor(Math.random() * (256 - 16 + 1)) + 16);
    this.colorCount.set(Math.floor(Math.random() * (64 - 2 + 1)) + 2);
    this.fisheyeStrength.set(Math.floor(Math.random() * 101));
    this.anaglyphStrength.set(Math.floor(Math.random() * 101));
    this.glitchIntensity.set(Math.floor(Math.random() * 101));
  }

  resetSettings() {
    this.resolution.set(64);
    this.colorCount.set(16);
    this.gameboyMode.set(false);
    this.fisheyeEnabled.set(false);
    this.fisheyeStrength.set(50);
    this.anaglyphEnabled.set(false);
    this.anaglyphStrength.set(50);
    this.glitchEnabled.set(false);
    this.glitchIntensity.set(30);
    this.pixelationEnabled.set(false);
  }

  debouncedPixelate(src: string, res: number, colors: number, gbMode: boolean, fisheyeStrength: number, anStrength: number, glitchStrength: number, pixEnabled: boolean) {
    if (this.timeoutId) clearTimeout(this.timeoutId);
    this.isProcessing.set(true);

    this.timeoutId = setTimeout(async () => {
      try {
        const palette = gbMode ? this.GAMEBOY_PALETTE : undefined;
        // If in Gameboy mode, we might want to force 4 colors, but the palette argument handles the colors.
        // colorCount argument is ignored by service if palette is present.
        const result = await this.imageService.pixelate(
          src,
          res,
          colors,
          palette,
          fisheyeStrength,
          anStrength,
          this.glitchEnabled() ? glitchStrength : 0,
          pixEnabled
        );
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
    return `${value} `;
  }
}
