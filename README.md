# ORBCut Studio

Free, cross-platform desktop video editor built with React, TypeScript, Tauri 2, Rust, FFmpeg and SQLite. The browser development mode uses a local Express service; the desktop build uses native Tauri commands for its media library, project database and export process.

## Editing features

- Multi-track timeline for video, images, audio, text and sticker overlays.
- Clip trimming, splitting, duplication, positioning, scaling, rotation and opacity.
- Playback speed, clip volume, mute, audio fade-in and fade-out.
- Color controls: brightness, contrast, saturation, grayscale and sepia.
- Blur and vignette effects plus cinematic, monochrome, warm, daylight, vivid, vintage film, soft pastel, high contrast, cool night and sunset presets.
- Text overlays with font size, color, alignment and background.
- Sticker overlays with color and label.
- Fade and slide-left transitions.
- MP4, MOV and WebM export presets with resolution, frame-rate and bitrate settings.
- Project persistence through SQLite and a persistent local media library.

## Requirements

- Node.js 22+ and npm.
- FFmpeg and FFprobe installed and available on `PATH`.
- Rust toolchain and the platform prerequisites documented by Tauri 2 to build the desktop app.

FFmpeg and FFprobe are currently external requirements; they are not bundled inside the installers. Install a build that includes the codecs you need (H.264/AAC for the default MP4 profile).

## Run in browser development mode

```bash
npm install
npm run dev
```

Open the local URL printed in the terminal (default: `http://localhost:3000`). The browser mode uses the Express backend for media, projects, export and Gemini endpoints.

## Run the desktop app in development

```bash
npm install
npm run tauri dev
```

The desktop media picker copies selected files into the application's data directory. The native media library stores metadata sidecars beside the copied files. The native export flow asks for an output destination and reads FFmpeg progress from its progress pipe.

## Checks

```bash
npm run lint
npm test
npm run build
```

## Cross-platform builds and releases

Tauri is configured for Windows, Linux and macOS. The release workflow targets:
- Windows: NSIS `.exe` and MSI `.msi`.
- Linux: AppImage and `.deb`.
- macOS: Intel and Apple Silicon `.dmg` builds.

To create a release, open **GitHub → Actions → Release ORBCut Studio → Run workflow**. The workflow reads the version from `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`; all three must match. It creates the version tag and GitHub Release, builds installers, attaches them, generates checksums and publishes only after verification. A version tag can only be used once, so increment all three version fields before the next release.

## Current limitations

- Gemini AI routes still use the local Express `/api/ai/*` service. They work in browser development mode when `GEMINI_API_KEY` is configured, but native desktop Gemini integration is not complete yet.
- FFmpeg/FFprobe are not bundled; users must install them and make them available on `PATH`.
- The media import command uses the native file picker for normal desktop imports. Drag-and-drop still transfers file bytes through the frontend bridge, so the picker is recommended for very large source files.
- The native render path has smoke-tested filter graphs for transformed video, text, sticker overlays, slide transitions and variable-speed audio. Full end-to-end builds and packaging still need to be run on Windows, Linux and macOS.

## Project layout

- `src/`: React UI, timeline engine, editor panels and platform bridge.
- `server.ts` and `server/`: browser/development Express backend, media handling, SQLite and Gemini API routes.
- `src-tauri/`: native Tauri shell, Rust commands, SQLite persistence, OS credential storage and FFmpeg process management.
