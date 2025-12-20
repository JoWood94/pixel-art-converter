import { Component, Inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { ImageCropperComponent, ImageCroppedEvent } from 'ngx-image-cropper';
import { MatButtonModule } from '@angular/material/button';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-cropper-dialog',
  standalone: true,
  imports: [CommonModule, MatDialogModule, MatButtonModule, ImageCropperComponent],
  templateUrl: './cropper-dialog.component.html',
  styleUrls: ['./cropper-dialog.component.scss']
})
export class CropperDialogComponent {

  croppedImage: string | null | undefined = '';
  maintainAspectRatio = true;
  aspectRatio = 1;
  currentRatio = '1:1';

  constructor(
    public dialogRef: MatDialogRef<CropperDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: { image: string }
  ) { }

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

  apply() {
    this.dialogRef.close(this.croppedImage);
  }

  cancel() {
    this.dialogRef.close();
  }
}
