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

