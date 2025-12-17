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

  // Debounce helper
  private timeoutId: any;

  constructor(private imageService: ImageService) {
    // React to changes in controls to re-process image
    effect(() => {
      const src = this.originalImage();
      const res = this.resolution();
      const colors = this.colorCount();

      if (src) {
        this.debouncedPixelate(src, res, colors);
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

  debouncedPixelate(src: string, res: number, colors: number) {
    if (this.timeoutId) clearTimeout(this.timeoutId);
    this.isProcessing.set(true);

    this.timeoutId = setTimeout(async () => {
      try {
        const result = await this.imageService.pixelate(src, res, colors);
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
