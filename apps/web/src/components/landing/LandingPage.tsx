import { useState } from "react";
import {
  ArrowRight,
  Cpu,
  Download,
  FileText,
  Layers,
  Lock,
  Monitor,
  ScanEye,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Sun,
  Moon,
  Wifi,
} from "lucide-react";
import type { ProviderHealth } from "@fixlens/shared";

interface LandingPageProps {
  theme: "dark" | "light";
  onToggleTheme: () => void;
  providerHealth: ProviderHealth | null;
  onLaunchDemo: (scenario: "router_hardware" | "desktop_hud") => void;
  onJoinCode: (code: string) => void;
  launching: boolean;
}

const RELEASES_URL =
  (import.meta.env.VITE_GITHUB_RELEASES_URL as string | undefined) ||
  "https://github.com/your-org/fixlens/releases/latest";

export function LandingPage({
  theme,
  onToggleTheme,
  providerHealth,
  onLaunchDemo,
  onJoinCode,
  launching,
}: LandingPageProps) {
  const [joinInput, setJoinInput] = useState("");

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = joinInput.trim().toUpperCase();
    if (trimmed.length >= 4) onJoinCode(trimmed);
  };

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 ring-1 ring-cyan-400/35">
              <ScanEye className="h-5 w-5 text-[var(--accent-cyan)]" />
            </div>
            <div>
              <span className="font-display text-base font-extrabold tracking-tight">FixLens</span>
              <span className="ml-2 rounded-md border border-[var(--border-hairline)] px-1.5 py-0.5 font-mono-tech text-[10px] text-[var(--text-secondary)]">
                v1.0 MULTIMODAL
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {providerHealth && (
              <div className="hidden items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1 font-mono-tech text-[11px] sm:flex">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <span>
                  {providerHealth.geminiConfigured
                    ? "Gemini Live Ready"
                    : providerHealth.ollamaReachable
                      ? "Ollama Local Ready"
                      : "Demo Failover Ready"}
                </span>
              </div>
            )}
            <button
              onClick={onToggleTheme}
              className="btn-tactile flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              title="Switch between Precision Dark HUD and Clean Daylight theme"
            >
              {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{theme === "dark" ? "Daylight" : "HUD Dark"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 pb-20 pt-12">
        {/* Asymmetric Hero Workbench Layout */}
        <section className="grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-1 font-mono-tech text-xs text-[var(--accent-cyan)]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>WEB · ELECTRON DESKTOP HUD · ANDROID APK</span>
            </div>

            <h1 className="font-display text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Point, speak, and fix anything with{" "}
              <span className="text-[var(--accent-cyan)]">live spatial AI</span>.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
              FixLens draws live AR targeting reticles over your phone camera or desktop screen,
              cites exact pages from PDF manuals, halts electrical hazards in real time, and
              switches seamlessly between <strong>Gemini Live</strong> and{" "}
              <strong>Local Offline Ollama</strong>.
            </p>

            {/* Primary 1-Click Guest Demo CTAs */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                disabled={launching}
                onClick={() => onLaunchDemo("router_hardware")}
                className="btn-tactile inline-flex items-center gap-2.5 rounded-xl bg-cyan-400 px-5 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/20 hover:bg-cyan-300 disabled:opacity-60"
              >
                <Smartphone className="h-4 w-4" />
                {launching ? "Starting Session..." : "Launch Hardware Repair Demo"}
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                disabled={launching}
                onClick={() => onLaunchDemo("desktop_hud")}
                className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-3.5 text-sm font-semibold hover:bg-[var(--bg-elevated)] disabled:opacity-60"
              >
                <Monitor className="h-4 w-4 text-[var(--accent-cyan)]" />
                Launch Desktop HUD Demo
              </button>
            </div>

            {/* Quick Pair with Pairing Code */}
            <form
              onSubmit={handleJoinSubmit}
              className="flex max-w-md items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5"
            >
              <input
                value={joinInput}
                onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
                placeholder="Have a 6-digit QR pairing code?"
                maxLength={8}
                className="w-full bg-transparent px-3 py-2 font-mono-tech text-xs tracking-widest outline-none placeholder:tracking-normal placeholder:text-[var(--text-muted)]"
              />
              <button
                type="submit"
                className="btn-tactile shrink-0 rounded-lg bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold hover:border-cyan-400"
              >
                Join as Camera
              </button>
            </form>
          </div>

          {/* Right Live Schematic Preview Card */}
          <div className="lg:col-span-5">
            <div className="surface-card workbench-grid relative overflow-hidden rounded-2xl p-5 shadow-2xl">
              <div className="flex items-center justify-between pb-3 font-mono-tech text-[11px] text-[var(--text-secondary)]">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-cyan-400" />
                  LIVE SPATIAL RETICLE ENGINE
                </span>
                <span>2D BBOX [0..1000]</span>
              </div>

              <div className="relative overflow-hidden rounded-xl border border-white/10 bg-[#0A0F18] p-4">
                <div className="grid grid-cols-3 gap-3 py-5">
                  <div className="relative rounded-lg border-2 border-cyan-400 bg-cyan-500/15 p-3 text-center">
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-cyan-400 px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-slate-950">
                      [S1] WAN 2.5G
                    </span>
                    <Wifi className="mx-auto mt-1 h-6 w-6 text-cyan-300" />
                    <div className="mt-1 font-mono-tech text-[10px] text-cyan-200">SEAT LATCH</div>
                  </div>
                  <div className="rounded-lg border border-white/15 bg-slate-900/70 p-3 text-center">
                    <Layers className="mx-auto mt-1 h-6 w-6 text-slate-400" />
                    <div className="mt-1 font-mono-tech text-[10px] text-slate-400">LAN 1–4</div>
                  </div>
                  <div className="relative rounded-lg border-2 border-dashed border-rose-500 bg-rose-500/15 p-3 text-center">
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-rose-500 px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-white">
                      HAZARD GUARD
                    </span>
                    <ShieldAlert className="mx-auto mt-1 h-6 w-6 text-rose-400" />
                    <div className="mt-1 font-mono-tech text-[10px] text-rose-200">12V RAIL</div>
                  </div>
                </div>

                <div className="mt-2 flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 font-mono-tech text-[11px] text-slate-300">
                  <span>Citation: NetCore AX6000 p. 11</span>
                  <span className="text-emerald-400">41ms · Verified</span>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 text-center font-mono-tech text-[11px]">
                <div className="rounded-lg bg-[var(--bg-elevated)] p-2.5">
                  <div className="text-sm font-bold text-[var(--accent-cyan)]">95%</div>
                  <div className="text-[10px] text-[var(--text-muted)]">Shared Core</div>
                </div>
                <div className="rounded-lg bg-[var(--bg-elevated)] p-2.5">
                  <div className="text-sm font-bold text-[var(--accent-emerald)]">2x AI</div>
                  <div className="text-[10px] text-[var(--text-muted)]">Cloud + Local</div>
                </div>
                <div className="rounded-lg bg-[var(--bg-elevated)] p-2.5">
                  <div className="text-sm font-bold text-[var(--accent-amber)]">PDF</div>
                  <div className="text-[10px] text-[var(--text-muted)]">RAG + Export</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core Architecture Highlights */}
        <section className="mt-16 grid gap-4 md:grid-cols-4">
          {[
            {
              icon: ScanEye,
              title: "Visual Step Verification",
              desc: "AI checks each physical or UI step via camera before advancing and captures annotated proof.",
              color: "text-cyan-400",
            },
            {
              icon: ShieldAlert,
              title: "Real-Time Safety Halt",
              desc: "Detects exposed live leads, swollen cells, or hot surfaces with crimson HUD halts & haptics.",
              color: "text-rose-400",
            },
            {
              icon: Lock,
              title: "Local Ollama Privacy Mode",
              desc: "One-click switch from Gemini Live to 100% local Ollama + Whisper so zero screenshots leave.",
              color: "text-emerald-400",
            },
            {
              icon: FileText,
              title: "RAG Manuals & Action Tools",
              desc: "Upload PDF schematics for page-cited answers, auto-lookup parts, draft tickets, and export PDFs.",
              color: "text-amber-400",
            },
          ].map((feat) => (
            <div key={feat.title} className="surface-card rounded-2xl p-5">
              <feat.icon className={`h-5 w-5 ${feat.color}`} />
              <h3 className="font-display mt-3 text-sm font-bold">{feat.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                {feat.desc}
              </p>
            </div>
          ))}
        </section>

        {/* Multi-Surface Distribution Hub */}
        <section className="mt-16">
          <div className="flex flex-wrap items-end justify-between gap-4 pb-5">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight">
                Run FixLens on every surface
              </h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                One React + TypeScript core deployed as a Web App, Electron Desktop HUD, and native Android APK.
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="surface-card flex flex-col justify-between rounded-2xl p-5">
              <div>
                <div className="flex items-center justify-between">
                  <Cpu className="h-5 w-5 text-[var(--accent-cyan)]" />
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono-tech text-[10px] font-semibold text-emerald-400">
                    LIVE NOW
                  </span>
                </div>
                <h3 className="font-display mt-3 text-base font-bold">Instant Web App</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Zero-install browser workbench with webcam, screen capture, PDF manual vault, and QR pairing.
                </p>
              </div>
              <button
                onClick={() => onLaunchDemo("router_hardware")}
                className="btn-tactile mt-5 w-full rounded-xl border border-cyan-500/40 bg-cyan-500/10 py-2.5 text-xs font-bold text-[var(--accent-cyan)]"
              >
                Open Web Workbench
              </button>
            </div>

            <div className="surface-card flex flex-col justify-between rounded-2xl p-5">
              <div>
                <div className="flex items-center justify-between">
                  <Monitor className="h-5 w-5 text-[var(--accent-cyan)]" />
                  <span className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono-tech text-[10px] text-[var(--text-secondary)]">
                    .EXE / .DMG
                  </span>
                </div>
                <h3 className="font-display mt-3 text-base font-bold">Electron Desktop App</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  OS-wide window capture (`desktopCapturer`) plus a click-through always-on-top AR overlay HUD (`Ctrl+Shift+H`).
                </p>
              </div>
              <a
                href={RELEASES_URL}
                target="_blank"
                rel="noreferrer"
                className="btn-tactile mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] py-2.5 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5" />
                Download Desktop Build
              </a>
            </div>

            <div className="surface-card flex flex-col justify-between rounded-2xl p-5">
              <div>
                <div className="flex items-center justify-between">
                  <Smartphone className="h-5 w-5 text-[var(--accent-cyan)]" />
                  <span className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono-tech text-[10px] text-[var(--text-secondary)]">
                    ANDROID .APK
                  </span>
                </div>
                <h3 className="font-display mt-3 text-base font-bold">Native Android APK</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Capacitor native build with rear-camera streaming, remote flashlight torch control, haptic alerts, and QR pairing.
                </p>
              </div>
              <a
                href={RELEASES_URL}
                target="_blank"
                rel="noreferrer"
                className="btn-tactile mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] py-2.5 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5" />
                Download Android APK
              </a>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
