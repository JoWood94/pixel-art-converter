# Pixel Art Converter

A retro-styled web application built with Angular 19 for converting classic images into pixel art. Features powerful editing tools, filters, and a nostalgic visual theme.

🔗 **Live Demo**: [https://JoWood94.github.io/pixel-art-converter/](https://JoWood94.github.io/pixel-art-converter/)

![Pixel Art Converter Preview](doc/preview.png) *Preview image to be added*

## Features

### 🎨 Image Conversion
*   **High-Performance Processing**: Uses Canvas API for fast client-side image manipulation.
*   **Format Support**: Supports PNG, JPG, and **HEIC** (using `libheif-js` for iPhone photos).
*   **Custom Resolution**: Adjustable target width / pixel density.
*   **Palette Control**: K-Means clustering to reduce color count (2-64 colors).

### 🕹️ Gameboy Mode
*   **Classic Palette**: One-click toggle to apply the legendary 4-shade green palette.
*   **Default Resolution**: Automatically optimizes resolution (160px width) for authentic look.
*   **Toggle**: Switch back to full color instantly.

### 👁️ Fisheye Mode
*   **Wide-Angle Distortion**: Simulates a 0.5x wide-angle / fisheye lens.
*   **Adjustable Intensity**: Slider to control the curvature (1-100).
*   **Smart Rendering**: Applied *before* pixelation for a unique "lo-fi photo" aesthetic.
*   **Bilinear Interpolation**: Ensures smooth distortion free of jagged artifacts.

### 🌈 Retro Neon Theme
*   **Visual Style**: Full **Black & Neon Green** aesthetic inspired by retro terminals and cyberpunk.
*   **Typography**: Uses "Press Start 2P" pixel font throughout the UI.
*   **Acid Accents**: 
    *   **Electric Lime** highlights.
    *   **Acid Pink** warnings/downloads.
    *   **Neon Yellow** actions.

## Installation & Development

This project was generated with [Angular CLI](https://github.com/angular/angular-cli) version 19.

1.  **Clone the repository**
    ```bash
    git clone https://github.com/JoWood94/pixel-art-converter.git
    cd pixel-art-converter
    ```

2.  **Install dependencies**
    ```bash
    npm install
    ```

3.  **Start development server**
    ```bash
    ng serve
    ```
    Navigate to `http://localhost:4200/`.

4.  **Build for production**
    ```bash
    ng build
    ```

## Deployment

This project is configured for **GitHub Pages**.

To deploy manually (if needed):
```bash
ng build --base-href /pixel-art-converter/
npx angular-cli-ghpages --dir=dist/pixel-art-converter/browser
```

*Note: Automated deployment is set up via GitHub Actions.*

## Technologies

*   **Angular 19** - Core Framework
*   **Angular Material** - UI Components (heavily customized)
*   **libheif-js** - HEIC image decoding
*   **Canvas API** - Image Processing (Pixelation, Fisheye, Dithering)

---
Created by **JoWood94**
