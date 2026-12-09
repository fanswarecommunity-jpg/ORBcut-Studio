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

## Important known limitation — packaged desktop backend

The current native Tauri command registry does **not** yet implement every operation used by `src/services/platformBridge.ts`. In particular, media listing/import, Gemini AI requests and parts of export are still routed through the Express `/api/*` server, while the packaged Tauri application does not start that Express server. Therefore a successful CI build or installer generation does not prove that every feature works in the installed desktop application.

Before describing the desktop app as production-ready, complete and test the native equivalents (or deliberately bundle/start a secured local backend) for media import/streaming, AI requests, export argument mapping and persistent project/media storage. The current Rust export command also accepts `ffmpeg_args`, `output_path` and `total_duration_sec`, while the frontend bridge currently sends `{ project, config }`; this contract must be reconciled.

## FFmpeg

The application currently expects `ffmpeg` and `ffprobe` to be installed and available on `PATH`. The installers do not yet bundle those executables. Add first-run diagnostics and a documented installation path, or bundle legally distributable builds after reviewing FFmpeg licensing and codec configuration.
