# FixLens — Live Multimodal Visual Repair & Setup Copilot

**FixLens** is a cross-platform real-time multimodal visual troubleshooting copilot targeting **Website + Electron Desktop App (Always-On-Top AR HUD) + Native Android APK** from one shared React + TypeScript core, backed by Python FastAPI, **Google Gemini Multimodal Live/Vision**, and **100% Local Offline Ollama**.

## Key Features
- **Live AR Spatial Overlays (`[ymin, xmin, ymax, xmax]`):** Pulsing corner-bracket reticles, guide arrows, and coordinate callouts projected accurately onto any camera or screen aspect ratio.
- **Visual Step Verification:** Numbered repair checklist that verifies each step visually and captures annotated evidence snapshots before advancing.
- **Real-Time Safety Guardrails:** Crimson safety halt overlay + Android haptics when exposed live wires, swollen batteries, or thermal hazards are detected.
- **Dual AI Provider Architecture:** Hot-swap live between **Gemini Live (Cloud)**, **Local Ollama (Offline / Zero-Egress Privacy Mode)**, and **Deterministic Demo Replay** (zero-failure hackathon failover via `Shift+D`).
- **Cross-Device QR Handoff:** Scan a QR code from Desktop/Web to stream an Android phone's rear camera and remotely control its flashlight torch.
- **Page-Cited PDF Manual RAG & Agentic Actions:** Upload PDF schematics for exact page citations, look up replacement parts, draft annotated warranty/IT support tickets, and export Daylight PDF Repair Reports.

