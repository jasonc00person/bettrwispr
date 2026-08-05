<p align="center">
  <img src="src/assets/logo.svg" alt="BettrWispr" width="120" />
</p>

<h1 align="center">BettrWispr</h1>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat" alt="License" /></a>
  <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey?style=flat" alt="Platform" />
  <img src="https://img.shields.io/badge/node-24-brightgreen?style=flat" alt="Node 24" />
</p>

<p align="center">
  Privacy-first voice-to-text dictation with AI agents, meeting transcription, and notes.<br/>
  Cross-platform for macOS, Windows, and Linux.
</p>

---

BettrWispr turns your voice into text, notes, and actions from your desktop. Press a hotkey, speak, and your words appear at your cursor. Transcription runs fully offline through local speech-to-text engines like Whisper and NVIDIA Parakeet, so your audio never leaves your device, or through cloud providers when you want the speed. No data collection, no telemetry.

## About this fork

BettrWispr is a fork of [OpenWhispr](https://github.com/OpenWhispr/openwhispr), MIT licensed and used with thanks. This fork is built to be run from source and customized, so it differs from upstream in a few ways that matter if you are building on top of it:

- **Cloud accounts are opt-in and off by default.** `VITE_AUTH_URL` is empty, so no auth client is constructed and no account network calls are made. Set it at build time to turn the account flow, cloud sync, and team spaces back on. Nothing was deleted.
- **The auto-updater is disabled.** Builds do not phone home or check a release feed.
- **Code signing is manual.** `electron-builder.json` publishes nowhere and sets no signing identity, so builds are unsigned unless you sign them yourself.

There are no prebuilt releases here. Build it yourself with the steps below.

## Build from source

Requires **Node.js 24** (see `.nvmrc`). Other major versions produce an incompatible `package-lock.json` and can break `better-sqlite3`.

```bash
git clone https://github.com/jasonc00person/bettrwispr.git
cd bettrwispr
nvm use
npm install
npm run dev
```

`npm run dev` starts the Vite renderer and Electron together with hot reload.

To produce a distributable app:

```bash
npm run build:mac
```

Use `build:win` or `build:linux` on those platforms. The matching `prebuild` hook runs first and downloads the sidecar binaries the app needs (whisper.cpp, llama.cpp server, sherpa-onnx, Qdrant, yt-dlp, and the diarization and embedding models). Those downloads are cached and skipped when the hashes already match, so repeat builds work offline.

For an unsigned local build that skips packaging, use `npm run pack`.

### macOS signing note

On macOS, features that need Accessibility or Input Monitoring (global hotkeys, auto-paste) are tied to the app's code signature. Ad-hoc signing with `codesign -s -` gives every rebuild a new hash, which silently invalidates the permission grant while System Settings still shows it enabled. Sign with a stable identity instead, then restart the app after any permission change: the event tap is created once at launch and is not retried.

## Verify your changes

```bash
npm run quality-check   # lint, formatting, and TypeScript
npm test                # node --test suite
npm run i18n:check      # locale key and placeholder consistency
```

## Features

- **Voice dictation** — global hotkey to dictate into any app with automatic pasting
- **Dictation translation** — dedicated hotkey to dictate in one language and paste the text in another
- **AI agent** — talk to GPT-5, Claude, Gemini, Groq, Tinfoil, OpenRouter, or local models with a named voice assistant
- **Voice agent hotkey** — dedicated hotkey that sends your dictation straight to your AI agent as a command, no wake word needed and no cleanup pass
- **Meeting transcription** — auto-detect Zoom, Teams, and FaceTime calls with live speaker diarization, voice fingerprinting, and Google Calendar integration
- **Local speaker diarization** — on-device speaker labelling with voice fingerprint recognition across meetings, no cloud required
- **Notes** — create, organize, and search notes with folders and local semantic search
- **Audio import** — transcribe existing audio and video: drag in files, batch-upload, or paste a YouTube/audio URL, with optional speaker detection
- **Local or cloud, your choice** — transcription, AI reasoning, speaker diarization, and semantic search all work with local models or cloud providers, including GPU-accelerated local Whisper on Metal, CUDA, and Vulkan (AMD/Intel)

Notes sync, team spaces, and web sharing are part of the cloud account layer and stay inactive until you set `VITE_AUTH_URL`. Everything else in the list runs with no account.

## Configuration

Copy `.env.example` to `.env` and fill in only what you need. API keys for the cloud AI providers can also be entered in the app's settings UI, where they are encrypted at rest with Electron `safeStorage` and written to your OS keychain rather than to disk in plaintext.

## Documentation

In this repo:

- [LOCAL_WHISPER_SETUP.md](LOCAL_WHISPER_SETUP.md) for local transcription setup
- [TROUBLESHOOTING.md](TROUBLESHOOTING.md) for common problems
- [DEBUG.md](DEBUG.md) for debug logging
- [docs/network-allowlist.md](docs/network-allowlist.md) for the outbound hosts the app contacts
- [CLAUDE.md](CLAUDE.md) for a full architecture reference
- [examples/custom-asr-shim/](examples/custom-asr-shim/) for wiring up a non-OpenAI-compatible ASR API

Upstream's hosted documentation at [docs.openwhispr.com](https://docs.openwhispr.com) still covers most shared behavior, with the fork differences noted above.

## Tech stack

React 19, TypeScript, Tailwind CSS v4, Electron 41, better-sqlite3, whisper.cpp, sherpa-onnx, Qdrant, shadcn/ui

## Contributing

Issues and pull requests are welcome. See the [contributing guide](.github/CONTRIBUTING.md) for development setup and guidelines.

## License

[MIT](LICENSE). Copyright (c) 2024 OpenWhispr Team, per the upstream project this fork is derived from.

## Acknowledgments

- **[OpenWhispr](https://github.com/OpenWhispr/openwhispr)** — the upstream project this fork is built on
- **[OpenAI Whisper](https://github.com/openai/whisper)** — speech recognition model powering local and cloud transcription
- **[whisper.cpp](https://github.com/ggerganov/whisper.cpp)** — high-performance C++ implementation for local processing
- **[NVIDIA Parakeet](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3)** — fast multilingual ASR model
- **[sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx)** — cross-platform ONNX runtime for Parakeet inference
- **[Hugging Face](https://huggingface.co/)** — model hub hosting Whisper, Parakeet, and embedding model weights
- **[llama.cpp](https://github.com/ggerganov/llama.cpp)** — local LLM inference for AI text processing
- **[Qdrant](https://qdrant.tech/)** — vector database powering local semantic search
- **[Electron](https://www.electronjs.org/)** — cross-platform desktop framework
- **[React](https://react.dev/)** — UI component library
- **[shadcn/ui](https://ui.shadcn.com/)** — accessible components built on Radix primitives
