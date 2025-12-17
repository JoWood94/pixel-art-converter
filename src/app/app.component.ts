import { Component } from '@angular/core';
import { PixelEditorComponent } from './pixel-editor/pixel-editor.component';

@Component({
  selector: 'app-root',
  imports: [PixelEditorComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  title = 'pixel-art-converter';
}
