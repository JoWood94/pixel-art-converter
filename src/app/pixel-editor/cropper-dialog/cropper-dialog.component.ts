import { Component, Inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { ImageCropperComponent, ImageCroppedEvent, ImageTransform } from 'ngx-image-cropper';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-cropper-dialog',
  standalone: true,
  imports: [CommonModule, MatDialogModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule, ImageCropperComponent],
  templateUrl: './cropper-dialog.component.html',
  styleUrls: ['./cropper-dialog.component.scss']
})
export class CropperDialogComponent {

  loading = signal<boolean>(true);
  croppedImage: string | null | undefined = '';
  maintainAspectRatio = true;
  aspectRatio = 1;
  currentRatio = '1:1';

  transform: ImageTransform = {
    translateUnit: 'px'
  };

  constructor(
    public dialogRef: MatDialogRef<CropperDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: { image: string }
  ) { }

  imageLoaded() {
    this.loading.set(false);
  }

  cropperReady() {
    this.loading.set(false);
  }

  loadImageFailed() {
    console.error('Image failed to load in cropper');
    this.loading.set(false);
  }

  imageCropped(event: ImageCroppedEvent) {
    // Current version of ngx-image-cropper returns blob or base64?
    // Checking docs or simply using ignore for safety if types mismatch slightly
    // but usually event.base64 or event.objectUrl is available.
    this.croppedImage = event.base64 || event.objectUrl;
  }

  setAspectRatio(w: number, h: number) {
    this.maintainAspectRatio = true;
    this.aspectRatio = w / h;
    this.currentRatio = `${w}:${h}`;
  }

  setFreeAspect() {
    this.maintainAspectRatio = false;
    this.currentRatio = 'Free';
  }

  rotateLeft() {
    this.transform = {
      ...this.transform,
      rotate: (this.transform.rotate || 0) - 90
    };
  }

  rotateRight() {
    this.transform = {
      ...this.transform,
      rotate: (this.transform.rotate || 0) + 90
    };
  }

  flipH() {
    this.transform = {
      ...this.transform,
      flipH: !this.transform.flipH
    };
  }

  flipV() {
    this.transform = {
      ...this.transform,
      flipV: !this.transform.flipV
    };
  }

  reset() {
    this.transform = { translateUnit: 'px' };
    this.setAspectRatio(1, 1);
  }

  apply() {
    this.dialogRef.close(this.croppedImage);
  }

  cancel() {
    this.dialogRef.close();
  }
}
