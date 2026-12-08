# ORBCut Studio

Free, cross-platform, offline-capable AI-assisted desktop video editor built with **React**, **TypeScript**, **Tailwind CSS**, **Tauri 2 (Rust)**, **FFmpeg / FFprobe**, **SQLite**, and optional **Google Gemini** integration.

## Key Principles

- **Free & Unwatermarked**: No subscriptions, feature paywalls, or export watermarks.
- **Offline-First Core**: Importing, probing, timeline editing, preview compositing, SQLite persistence, and FFmpeg video rendering work without an internet connection.
- **Optional Structured AI**: Google Gemini integration uses strict JSON schemas, validates every generated command against the active timeline, and requires explicit user confirmation before modifying clips.

## Architecture

- **Frontend (`src/`)**:
  - `src/types/`: Strict TypeScript models for projects, tracks, clips, effects, transitions, keyframes, AI plans, and export configs.
  - `src/engine/`: Pure functional multitrack timeline engine (`timelineEngine.ts`), timecode utilities (`timecode.ts`), and FFmpeg command/filter_complex builder (`ffmpegCommandBuilder.ts`).
  - `src/ai/`: Schema validator (`commandSchema.ts`) and deterministic executor (`commandExecutor.ts`).
  - `src/services/platformBridge.ts`: Runtime bridge routing transparently between Tauri 2 IPC (`window.__TAURI_INTERNALS__`) and the local Express multimedia server (`/api/*`).
  - `src/components/`: Modular UI panels (`TopBar`, `LeftSidebarRail`, 9 tool drawers, `VideoPreviewStage`, `PropertiesInspector`, `MultitrackTimeline`, and `Export`/`Projects`/`Settings` modals).
- **Local Multimedia Server (`server.ts`, `server/`)**:
  - Runs Express + Vite middleware on port 3000 for browser-based development and preview.
  - Uses `node:sqlite` (`DatabaseSync`) for SQLite project/media persistence, `ffmpeg`/`ffprobe` child processes (`shell: false`) for probing, thumbnails, waveform peaks, keyframe extraction, and MP4/MOV/WebM rendering, plus `@google/genai` server-side routes.
- **Native Desktop Layer (`src-tauri/`)**:
  - Tauri 2 + Rust backend with `rusqlite` SQLite persistence, `keyring` OS keychain credential storage (Windows Credential Manager, macOS Keychain, Linux Secret Service), and native `tokio::process::Command` FFprobe/FFmpeg execution.

## Native Dependencies

1. **Node.js 22+** and **npm**
2. **FFmpeg & FFprobe** on `PATH` (required for media probing, waveform extraction, AI keyframe extraction, and video rendering)
3. **Rust toolchain (`rustup`, `cargo`)** and Tauri 2 OS prerequisites:
   - **Windows 10/11**: Microsoft C++ Build Tools, WebView2
   - **Linux**: `libwebkit2gtk-4.1-dev`, `build-essential`, `libssl-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, `patchelf`
   - **macOS**: Xcode Command Line Tools

## Development

```bash
npm install
npm run dev
```

Run unit tests and TypeScript checks:

```bash
npm run lint
npm test
```

## Desktop Build (Tauri 2)

```bash
npx @tauri-apps/cli dev
npx @tauri-apps/cli build
```

## CI/CD & Cross-Platform Status

- `.github/workflows/ci.yml` runs TypeScript linting, Node unit tests, Vite build, and Rust `cargo check` across Ubuntu, Windows, and macOS runners.
- `.github/workflows/release.yml` triggers on version tags (e.g. `git tag v1.0.0 && git push origin v1.0.0`) to build `.exe`/`.msi`, `.AppImage`/`.deb`, and `.dmg` artifacts into a draft release, publishing only if every OS job succeeds.
- **Verification Scope**: The TypeScript engine, unit tests, Vite production bundle, Express + FFmpeg + SQLite server, and interactive UI have been verified in the Linux runtime environment. The Rust/Tauri native desktop binaries (`.exe`, `.msi`, `.AppImage`, `.deb`, `.dmg`) require running in a full Rust/Tauri desktop environment or GitHub Actions runner and have not been compiled in this container.
