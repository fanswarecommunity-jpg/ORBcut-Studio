# ORBCut Studio

Free, cross-platform desktop video editor built with React, TypeScript, Tauri 2, Rust, FFmpeg, SQLite and optional Google Gemini integration.

## Current architecture

- `src/`: React UI, timeline engine, AI command validation and platform bridge.
- `server.ts` and `server/`: local Express development/browser backend, media handling, SQLite and Gemini API routes.
- `src-tauri/`: native Tauri shell, Rust commands, SQLite persistence, OS credential storage and FFmpeg process management.

## Development

Requirements:
- Node.js 22+
- npm
- FFmpeg and FFprobe on `PATH` for media operations
- Rust toolchain and the platform prerequisites documented by Tauri 2

Install and run:

```bash
npm install
npm run dev
```

Checks:

```bash
npm run lint
npm test
npm run build
```

## CI and releases

- `.github/workflows/ci.yml` validates TypeScript, unit tests, Vite build and Rust compilation.
- `.github/workflows/release.yml` is started manually from **GitHub → Actions → Release ORBCut Studio → Run workflow**.
- The release workflow reads the version from `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`. All three must match.
- It creates the `vX.Y.Z` tag and a draft GitHub Release automatically, builds Windows/Linux/macOS installers, attaches them, generates `SHA256SUMS.txt`, verifies the expected formats and publishes only when every required build succeeds.
- A version tag can only be used once. For the next release, increment all three version fields and commit the change before running the workflow again.

## Desktop runtime notes

The native desktop path now uses Tauri commands for importing/copying media into the application data directory, scanning and deleting imported media, SQLite project persistence, and FFmpeg export. Media previews use Tauri's scoped asset protocol; exports ask for a destination with the native save dialog and report FFmpeg progress/cancellation.

The editor includes a multi-track timeline, clip splitting/trimming/duplication, undo/redo, transform controls (position, scale, rotation and opacity), playback speed, per-clip volume and fades, color grading, blur/vignette/monochrome/sepia, text and sticker overlays, captions, transitions, presets and MP4/MOV/WebM export.

The optional Gemini assistant still uses the Express `/api/ai/*` service and is not available in the packaged native-only runtime. Native editing, project storage, media import and export do not require an AI key. Browser/server development mode can use the Gemini service configured through environment variables.

## Validation scope

A local FFmpeg smoke export was run against the overlay, alpha-fade, slide-in and caption filter graph. Full TypeScript/Vite and Rust builds must still be run on a machine with the project dependencies and Rust toolchain installed; those toolchains were not available in the editing environment.

## FFmpeg

The application currently expects `ffmpeg` and `ffprobe` to be installed and available on `PATH`; the installers do not bundle those executables. Install a build that includes the codecs you need (for example H.264/AAC for MP4 and VP9/Opus for WebM). The app reports when FFmpeg is missing, but a self-contained FFmpeg bundle still needs to be added after reviewing licensing and codec configuration.
