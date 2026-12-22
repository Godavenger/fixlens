# FixLens — Live Multimodal Visual Repair & Setup Copilot

**FixLens** is a cross-platform real-time multimodal visual troubleshooting copilot targeting **Website + Electron Desktop App (Always-On-Top AR HUD) + Native Android APK** from one shared React + TypeScript core, backed by Python FastAPI, **Google Gemini Multimodal Live/Vision**, and **100% Local Offline Ollama**.

## Key Features
- **Live AR Spatial Overlays (`[ymin, xmin, ymax, xmax]`):** Pulsing corner-bracket reticles, guide arrows, and coordinate callouts projected accurately onto any camera or screen aspect ratio.
- **Visual Step Verification:** Numbered repair checklist that verifies each step visually and captures annotated evidence snapshots before advancing.
- **Real-Time Safety Guardrails:** Crimson safety halt overlay + Android haptics when exposed live wires, swollen batteries, or thermal hazards are detected.
- **Dual AI Provider Architecture:** Hot-swap live between **Gemini Live (Cloud)**, **Local Ollama (Offline / Zero-Egress Privacy Mode)**, and **Deterministic Demo Replay** (zero-failure hackathon failover via `Shift+D`).
- **Cross-Device QR Handoff:** Scan a QR code from Desktop/Web to stream an Android phone's rear camera and remotely control its flashlight torch.
- **Page-Cited PDF Manual RAG & Agentic Actions:** Upload PDF schematics for exact page citations, look up replacement parts, draft annotated warranty/IT support tickets, and export Daylight PDF Repair Reports.

## Quick Start (Local Development)

### 1. Start the Python FastAPI Backend
```powershell
cd services/api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 2. Install & Run the Shared Web App
```powershell
npm install
npm run build:shared
npm run dev:web
```
Open `http://localhost:5173` — click **Launch Hardware Repair Demo** or **Launch Desktop HUD Demo** (zero API keys required for instant testing; add `GEMINI_API_KEY` to `services/api/.env` or start Ollama locally for live inference).

### 3. Run the Electron Desktop App (with Always-On-Top AR HUD)
```powershell
$env:VITE_DEV_SERVER_URL="http://localhost:5173"
npm run dev:desktop
```
Press `Ctrl+Shift+H` to toggle the click-through transparent AR overlay HUD over external OS applications.

### 4. Assemble the Android APK
See [apps/android/ANDROID_BUILD.md](apps/android/ANDROID_BUILD.md) for the one-command Capacitor sync and Gradle `.apk` build instructions.

## Monorepo Layout (4-Developer Parallel Tracks)
- `packages/shared` — Contract-first Zod WebSocket event protocol & AR coordinate projection math.
- `apps/web` — Track 1: Shared React + Vite + Tailwind UI, AR Overlay Canvas, Manual Vault, Actions & PDF drawer.
- `apps/desktop` & `apps/android` — Track 2: Electron Desktop HUD + Capacitor Android APK bridge.
- `services/api/app/providers` — Track 3: Unified `MultimodalProvider` (`gemini_live`, `local_ollama`, `demo_replay`).
- `services/api/app/services`, `services/api/app/ws`, `supabase/` — Track 4: Multi-device WS Hub, PDF RAG, Agentic Tools, Postgres + `pgvector` schema, and Docker/Vercel deployment.
