import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  ManualCitation,
  ManualSummary,
  ProviderMode,
  RepairStep,
  SafetyAlert,
  ServerToClientEvent,
  SpatialAnnotation,
  Surface,
} from "@fixlens/shared";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  Flashlight,
  Layers,
  Mic,
  MicOff,
  Monitor,
  Moon,
  QrCode,
  ScanEye,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Sun,
  Upload,
  Volume2,
  VolumeX,
  Wrench,
} from "lucide-react";
import {
  exportSessionPdf,
  fetchManuals,
  getApiUrl,
  getWsUrl,
  quickDraftTicket,
  quickLookupPart,
  searchManuals,
  uploadManualPdf,
  type SessionRecordDto,
} from "../../lib/api";
import {
  setLocalTorch,
  speakAloud,
  triggerLocalHaptic,
} from "../../platform/bridge";
import { SimulatedBenchView } from "../ar/SimulatedBenchView";
import { SpatialOverlayCanvas } from "../ar/SpatialOverlayCanvas";
import { QrHandoffModal } from "./QrHandoffModal";

interface TranscriptItem {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  citation?: ManualCitation;
  timestampMs: number;
}

interface ProposedToolItem {
  toolCallId: string;
  name: "lookup_part" | "draft_support_ticket" | "export_pdf_report";
  summary: string;
  args: Record<string, unknown>;
}

interface CompletedToolItem {
  toolCallId: string;
  name: string;
  result: Record<string, unknown>;
}

interface LiveWorkbenchProps {
  session: SessionRecordDto;
  surface: Surface;
  role: "viewer" | "camera_source";
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onExit: () => void;
}

type VideoSourceMode = "simulator" | "webcam" | "screen" | "remote";
type RightTab = "guide" | "manuals" | "actions";

export function LiveWorkbench({
  session,
  surface,
  role,
  theme,
  onToggleTheme,
  onExit,
}: LiveWorkbenchProps) {
  const wsRef = useRef<WebSocket | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const [wsConnected, setWsConnected] = useState(false);
  const [sessionTitle, setSessionTitle] = useState<string>(session.title);
  const [provider, setProvider] = useState<ProviderMode>(session.provider);
  const [latencyMs, setLatencyMs] = useState<number>(38);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [scenario, setScenario] = useState<string>(session.scenario || "router_hardware");
  const [steps, setSteps] = useState<RepairStep[]>(session.steps);
  const [annotations, setAnnotations] = useState<SpatialAnnotation[]>([]);
  const [safetyAlert, setSafetyAlert] = useState<SafetyAlert | null>(null);
  const [connectedDevices, setConnectedDevices] = useState<
    Array<{ clientId: string; surface: string; role: string }>
  >([]);

  const [transcript, setTranscript] = useState<TranscriptItem[]>([
    {
      id: "welcome-1",
      role: "assistant",
      text:
        role === "camera_source"
          ? "Android / Mobile Camera paired! Point your rear camera at the hardware — Desktop and AI are receiving your live feed."
          : "FixLens visual copilot online. Point your camera, share your desktop screen, or tap a quick diagnostic trigger below to see live spatial AR guidance.",
      timestampMs: Date.now(),
    },
  ]);

  const [inputText, setInputText] = useState("");
  const [sourceMode, setSourceMode] = useState<VideoSourceMode>(
    role === "camera_source" ? "webcam" : "simulator"
  );
  const [remotePreviewFrame, setRemotePreviewFrame] = useState<{
    dataUrl: string;
    width: number;
    height: number;
    fromSurface: string;
  } | null>(null);
  const [mediaDims, setMediaDims] = useState({ width: 1000, height: 562 });

  const [torchOn, setTorchOn] = useState(false);
  const [hudEnabled, setHudEnabled] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [listening, setListening] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [rightTab, setRightTab] = useState<RightTab>("guide");

  // Manual Vault state
  const [manuals, setManuals] = useState<ManualSummary[]>([]);
  const [activeManualId, setActiveManualId] = useState<string | undefined>(session.activeManualId);
  const [ragQuery, setRagQuery] = useState("");
  const [ragResults, setRagResults] = useState<ManualCitation[]>([]);
  const [uploadingPdf, setUploadingPdf] = useState(false);

  // Actions & Export state
  const [pendingTools, setPendingTools] = useState<ProposedToolItem[]>([]);
  const [completedTools, setCompletedTools] = useState<CompletedToolItem[]>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  // Load manuals on mount
  useEffect(() => {
    fetchManuals().then(setManuals).catch(() => {});
  }, []);

  // Keep latest AI transcript message visible
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcript]);

  // Push live annotations to Electron transparent overlay HUD if running on Desktop
  useEffect(() => {
    if (!window.fixlensDesktop || !hudEnabled) return;
    const activeStep = steps.find((s) => s.status === "active");
    window.fixlensDesktop.pushHudState({
      annotations,
      safetyAlert,
      activeStepLabel: activeStep
        ? `Step ${activeStep.index + 1}: ${activeStep.instruction.slice(0, 62)}...`
        : "FixLens Desktop AR HUD Active",
    });
  }, [annotations, safetyAlert, steps, hudEnabled]);

  // Connect WebSocket session
  useEffect(() => {
    const url = getWsUrl(session.sessionId, surface, role);
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsConnected(true);
    };
    ws.onclose = () => {
      setWsConnected(false);
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data) as ServerToClientEvent;
        switch (msg.type) {
          case "session.state":
            setSessionTitle(msg.title);
            setProvider(msg.provider);
            setConnectedDevices(msg.connectedDevices);
            setSteps(msg.steps);
            if (msg.activeManualId) setActiveManualId(msg.activeManualId);
            break;

          case "media.preview_frame":
            setRemotePreviewFrame({
              dataUrl: `data:image/jpeg;base64,${msg.dataBase64}`,
              width: msg.width,
              height: msg.height,
              fromSurface: msg.fromSurface,
            });
            setMediaDims({ width: msg.width, height: msg.height });
            setSourceMode("remote");
            break;

          case "ar.annotations":
            setAnnotations(msg.annotations);
            break;

          case "safety.alert":
            setSafetyAlert(msg.active ? msg : null);
            if (msg.active) {
              triggerLocalHaptic("hazard");
              speakAloud(`Safety halt! ${msg.hazard}. ${msg.actionRequired}`, ttsEnabled);
            }
            break;

          case "step.updated":
            setSteps((prev) =>
              prev.map((s) => (s.index === msg.step.index ? msg.step : s))
            );
            if (msg.step.status === "verified") {
              triggerLocalHaptic("confirm");
            }
            break;

          case "ai.transcript":
            setTranscript((prev) => [
              ...prev,
              {
                id: msg.id,
                role: msg.role,
                text: msg.text,
                citation: msg.citation,
                timestampMs: msg.timestampMs,
              },
            ]);
            if (msg.role === "assistant") {
              speakAloud(msg.text, ttsEnabled);
            }
            break;

          case "tool.proposed":
            setPendingTools((prev) => [
              {
                toolCallId: msg.toolCallId,
                name: msg.name,
                summary: msg.summary,
                args: msg.args,
              },
              ...prev,
            ]);
            setRightTab("actions");
            break;

          case "tool.result":
            setPendingTools((prev) => prev.filter((t) => t.toolCallId !== msg.toolCallId));
            setCompletedTools((prev) => [
              { toolCallId: msg.toolCallId, name: msg.name, result: msg.result },
              ...prev,
            ]);
            break;

          case "device.command_relay":
            if (msg.action === "toggle_torch") {
              const nextVal = Boolean(msg.value);
              setTorchOn(nextVal);
              setLocalTorch(nextVal, streamRef.current);
            } else if (msg.action === "vibrate") {
              triggerLocalHaptic("confirm");
            }
            break;

          case "provider.status":
            setLatencyMs(Math.round(msg.latencyMs));
            setFallbackNotice(msg.fallbackReason ?? null);
            break;
        }
      } catch {
        // Ignore malformed messages
      }
    };

    return () => {
      ws.close();
    };
  }, [session.sessionId, surface, role, ttsEnabled]);

  // Stop local media stream cleanly
  const stopLocalMedia = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  // Activate Webcam or Screen Share
  const startMediaSource = useCallback(
    async (mode: "webcam" | "screen") => {
      stopLocalMedia();
      try {
        const stream =
          mode === "webcam"
            ? await navigator.mediaDevices.getUserMedia({
                video: { facingMode: surface === "android" ? { ideal: "environment" } : "user", width: { ideal: 1280 } },
                audio: false,
              })
            : await navigator.mediaDevices.getDisplayMedia({
                video: { frameRate: 10 },
                audio: false,
              });
        streamRef.current = stream;
        setSourceMode(mode);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch {
        setSourceMode("simulator");
        setTranscript((prev) => [
          ...prev,
          {
            id: `sys-media-${Date.now()}`,
            role: "system",
            text: `Could not open ${mode} (permission declined or unavailable). Staying on interactive Hardware Bench Stage.`,
            timestampMs: Date.now(),
          },
        ]);
      }
    },
    [stopLocalMedia, surface]
  );

  // Auto-open camera if joined as camera_source
  useEffect(() => {
    if (role === "camera_source") {
      startMediaSource("webcam");
    }
    return () => stopLocalMedia();
  }, [role, startMediaSource, stopLocalMedia]);

  // Stream 1 fps JPEG frames over WebSocket whenever local webcam/screen is active
  useEffect(() => {
    if (sourceMode !== "webcam" && sourceMode !== "screen") return;
    const interval = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

      const targetW = 640;
      const targetH = Math.round((video.videoHeight / video.videoWidth) * targetW);
      if (!captureCanvasRef.current) {
        captureCanvasRef.current = document.createElement("canvas");
      }
      const canvas = captureCanvasRef.current;
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, targetW, targetH);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
      const base64 = dataUrl.split(",")[1];
      setMediaDims({ width: video.videoWidth, height: video.videoHeight });

      sendWs({
        type: "media.frame",
        timestampMs: Date.now(),
        mimeType: "image/jpeg",
        dataBase64: base64,
        width: targetW,
        height: targetH,
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [sourceMode, sendWs]);

  // Global Shift+D demo failover trigger
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.shiftKey && e.key.toLowerCase() === "d" && document.activeElement?.tagName !== "INPUT") {
        sendWs({ type: "demo.trigger", scenario: "router_hardware" });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sendWs]);

  const handleSendText = (textOverride?: string) => {
    const text = (textOverride ?? inputText).trim();
    if (!text) return;
    sendWs({ type: "user.text_turn", text });
    if (!textOverride) setInputText("");
  };

  const handleProviderChange = (next: ProviderMode) => {
    setProvider(next);
    setFallbackNotice(null);
    sendWs({
      type: "session.config",
      provider: next,
      manualId: activeManualId,
      surface,
    });
  };

  const handleToggleVoice = () => {
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (!SpeechRec) {
      handleSendText("My router has a blinking amber light and won't connect");
      return;
    }
    const recognition = new (SpeechRec as new () => {
      lang: string;
      interimResults: boolean;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onend: () => void;
      start: () => void;
    })();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    setListening(true);
    recognition.onresult = (event) => {
      const spoken = event.results[0]?.[0]?.transcript;
      if (spoken) handleSendText(spoken);
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const handleToggleTorch = async (next: boolean) => {
    setTorchOn(next);
    await setLocalTorch(next, streamRef.current);
    sendWs({
      type: "device.command",
      target: "all",
      action: "toggle_torch",
      value: next,
    });
  };

  const handleToggleElectronHud = async () => {
    const next = !hudEnabled;
    if (window.fixlensDesktop) {
      const applied = await window.fixlensDesktop.toggleHudOverlay(next);
      setHudEnabled(applied);
    } else {
      setHudEnabled(next);
      setTranscript((prev) => [
        ...prev,
        {
          id: `sys-hud-${Date.now()}`,
          role: "system",
          text: next
            ? "Desktop AR HUD preview active. Run inside the Electron Desktop App (`npm run dev:desktop`) to float this overlay click-through above external OS windows."
            : "Desktop AR HUD paused.",
          timestampMs: Date.now(),
        },
      ]);
    }
  };

  const handleManualSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ragQuery.trim()) return;
    const hits = await searchManuals(ragQuery.trim(), activeManualId);
    setRagResults(hits);
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPdf(true);
    try {
      const uploaded = await uploadManualPdf(file, file.name.replace(/\.pdf$/i, ""));
      setManuals((prev) => [uploaded, ...prev]);
      setActiveManualId(uploaded.id);
      sendWs({
        type: "session.config",
        provider,
        manualId: uploaded.id,
        surface,
      });
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleQuickExportPdf = async () => {
    setBusyAction("pdf");
    try {
      const res = await exportSessionPdf(session.sessionId);
      setCompletedTools((prev) => [
        { toolCallId: `pdf-${Date.now()}`, name: "export_pdf_report", result: res },
        ...prev,
      ]);
      setRightTab("actions");
    } finally {
      setBusyAction(null);
    }
  };

  const handleQuickTicket = async () => {
    setBusyAction("ticket");
    try {
      const res = await quickDraftTicket(
        session.sessionId,
        `${session.title} — Annotated Escalation`
      );
      setCompletedTools((prev) => [
        { toolCallId: `tkt-${Date.now()}`, name: "draft_support_ticket", result: res },
        ...prev,
      ]);
      setRightTab("actions");
    } finally {
      setBusyAction(null);
    }
  };

  const handleQuickPart = async () => {
    setBusyAction("part");
    try {
      const res = await quickLookupPart(
        session.sessionId,
        "12V 1.5A DC Barrel Power Adapter 5.5x2.1mm"
      );
      setCompletedTools((prev) => [
        { toolCallId: `prt-${Date.now()}`, name: "lookup_part", result: res },
        ...prev,
      ]);
      setRightTab("actions");
    } finally {
      setBusyAction(null);
    }
  };

  const stepZeroVerified = useMemo(
    () => steps.some((s) => s.index === 0 && s.status === "verified"),
    [steps]
  );

  const verifiedCount = useMemo(
    () => steps.filter((s) => s.status === "verified").length,
    [steps]
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Precision Top Telemetry Header */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5">
        <div className="flex items-center gap-3">
          <button
            onClick={onExit}
            className="btn-tactile rounded-lg border border-[var(--border-hairline)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            title="Back to Home"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2">
            <ScanEye className="h-5 w-5 text-[var(--accent-cyan)]" />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-bold">{sessionTitle}</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono-tech text-[10px] font-semibold ${
                    wsConnected
                      ? "bg-emerald-500/15 text-emerald-400"
                      : "bg-amber-500/15 text-amber-400"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      wsConnected ? "bg-emerald-400" : "bg-amber-400"
                    }`}
                  />
                  {wsConnected ? `SYNC · ${latencyMs}ms` : "CONNECTING"}
                </span>
              </div>
              <div className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                ID: {session.sessionId} · CODE: {session.pairingCode} · {connectedDevices.length || 1} DEVICE(S)
              </div>
            </div>
          </div>
        </div>

        {/* Provider Switcher + Theme + QR Pair */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5 font-mono-tech text-[11px]">
            {(
              [
                { id: "gemini_live", label: "Gemini Live" },
                { id: "local_ollama", label: "Local Ollama" },
                { id: "demo_replay", label: "Demo Replay" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => handleProviderChange(opt.id)}
                className={`btn-tactile rounded-lg px-2.5 py-1 transition-colors ${
                  provider === opt.id
                    ? opt.id === "local_ollama"
                      ? "bg-emerald-500/20 font-semibold text-emerald-400"
                      : "bg-cyan-500/20 font-semibold text-[var(--accent-cyan)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => setQrOpen(true)}
            className="btn-tactile flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-[var(--accent-cyan)]"
          >
            <QrCode className="h-3.5 w-3.5" />
            <span>Pair Android</span>
          </button>

          <button
            onClick={onToggleTheme}
            className="btn-tactile rounded-lg border border-[var(--border-hairline)] p-1.5 text-[var(--text-secondary)]"
            title="Toggle Daylight / Precision Dark HUD theme"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Graceful Provider Failover Notice */}
      {fallbackNotice && (
        <div className="flex shrink-0 items-center justify-between border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 font-mono-tech text-[11px] text-amber-300">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            {fallbackNotice}
          </span>
          <button
            onClick={() => setFallbackNotice(null)}
            className="text-amber-200 underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Split Workbench */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        {/* Left/Main Stage: Live Video + Spatial AR Overlay */}
        <section className="flex min-h-0 flex-col border-b border-[var(--border-hairline)] lg:col-span-7 lg:border-b-0 lg:border-r xl:col-span-8">
          <div className="relative flex-1 overflow-hidden bg-[#06080C]">
            {/* Active Video Feed Layer */}
            {sourceMode === "simulator" && (
              <SimulatedBenchView
                scenario={scenario}
                torchOn={torchOn}
                stepZeroVerified={stepZeroVerified}
                safetyHazardActive={Boolean(safetyAlert?.active)}
              />
            )}

            {(sourceMode === "webcam" || sourceMode === "screen") && (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-contain"
              />
            )}

            {sourceMode === "remote" && remotePreviewFrame && (
              <img
                src={remotePreviewFrame.dataUrl}
                alt="Paired Android camera feed"
                className="h-full w-full object-contain"
              />
            )}

            {/* Spatial AR Reticle & Arrow Overlay */}
            <SpatialOverlayCanvas
              annotations={annotations}
              mediaDimensions={mediaDims}
              fit="contain"
            />

            {/* Top-Left Live Source Telemetry Pill */}
            <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-white/15 bg-black/70 px-2.5 py-1 font-mono-tech text-[10px] uppercase tracking-wider text-slate-200 backdrop-blur-sm">
                SOURCE: {sourceMode === "remote" ? `ANDROID STREAM (${remotePreviewFrame?.fromSurface})` : sourceMode}
              </span>
              {provider === "local_ollama" && (
                <span className="rounded-md border border-emerald-400/40 bg-emerald-950/80 px-2.5 py-1 font-mono-tech text-[10px] font-semibold text-emerald-300 backdrop-blur-sm">
                  OFFLINE PRIVACY · ZERO CLOUD EGRESS
                </span>
              )}
              {torchOn && (
                <span className="rounded-md border border-amber-400/40 bg-amber-950/80 px-2.5 py-1 font-mono-tech text-[10px] font-semibold text-amber-300">
                  TORCH ON
                </span>
              )}
            </div>

            {/* Real-Time Safety Halt Banner */}
            {safetyAlert?.active && (
              <div className="modal-enter absolute inset-x-4 bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-rose-500 bg-rose-950/95 p-4 text-white shadow-2xl">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-rose-300" />
                  <div>
                    <div className="font-mono-tech text-xs font-bold uppercase tracking-wider text-rose-300">
                      SAFETY GUARDRAIL — OPERATION PAUSED
                    </div>
                    <div className="text-sm font-bold">{safetyAlert.hazard}</div>
                    <div className="mt-0.5 text-xs text-rose-100/90">
                      {safetyAlert.actionRequired}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => sendWs({ type: "safety.acknowledge" })}
                  className="btn-tactile shrink-0 rounded-lg bg-white px-3.5 py-2 text-xs font-bold text-rose-950 hover:bg-rose-100"
                >
                  Confirm Safe State
                </button>
              </div>
            )}
          </div>

          {/* Bottom Precision Control Deck */}
          <div className="shrink-0 space-y-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Source Switcher */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => {
                    stopLocalMedia();
                    setSourceMode("simulator");
                    setMediaDims({ width: 1000, height: 562 });
                  }}
                  className={`btn-tactile flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                    sourceMode === "simulator"
                      ? "border-cyan-400/50 bg-cyan-500/15 text-[var(--accent-cyan)]"
                      : "border-[var(--border-hairline)] text-[var(--text-secondary)]"
                  }`}
                >
                  <Cpu className="h-3.5 w-3.5" />
                  Bench Stage
                </button>
                <button
                  onClick={() => startMediaSource("webcam")}
                  className={`btn-tactile flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                    sourceMode === "webcam"
                      ? "border-cyan-400/50 bg-cyan-500/15 text-[var(--accent-cyan)]"
                      : "border-[var(--border-hairline)] text-[var(--text-secondary)]"
                  }`}
                >
                  <Camera className="h-3.5 w-3.5" />
                  Camera
                </button>
                <button
                  onClick={() => startMediaSource("screen")}
                  className={`btn-tactile flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                    sourceMode === "screen"
                      ? "border-cyan-400/50 bg-cyan-500/15 text-[var(--accent-cyan)]"
                      : "border-[var(--border-hairline)] text-[var(--text-secondary)]"
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" />
                  Screen Share
                </button>
              </div>

              {/* Hardware & Voice Controls */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={handleToggleVoice}
                  className={`btn-tactile flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    listening
                      ? "border-rose-400 bg-rose-500/20 text-rose-300"
                      : "border-[var(--border-hairline)] bg-[var(--bg-elevated)]"
                  }`}
                >
                  {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5 text-cyan-400" />}
                  {listening ? "Listening..." : "Speak"}
                </button>

                <button
                  onClick={() => setTtsEnabled((v) => !v)}
                  className="btn-tactile rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-1.5 text-[var(--text-secondary)]"
                  title="Toggle spoken voice replies"
                >
                  {ttsEnabled ? <Volume2 className="h-4 w-4 text-cyan-400" /> : <VolumeX className="h-4 w-4" />}
                </button>

                <button
                  onClick={() => handleToggleTorch(!torchOn)}
                  className={`btn-tactile flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                    torchOn
                      ? "border-amber-400/60 bg-amber-400/15 text-amber-300"
                      : "border-[var(--border-hairline)] bg-[var(--bg-elevated)]"
                  }`}
                  title="Toggle local or paired Android flashlight"
                >
                  <Flashlight className="h-3.5 w-3.5" />
                  Torch
                </button>

                <button
                  onClick={handleToggleElectronHud}
                  className={`btn-tactile flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                    hudEnabled
                      ? "border-cyan-400 bg-cyan-500/20 text-[var(--accent-cyan)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-elevated)]"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  Desktop HUD
                </button>
              </div>
            </div>

            {/* 1-Click Live Showcase Triggers for Judges */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Quick Triggers:
              </span>
              {[
                {
                  label: "1. Router Blinking Amber",
                  action: () => {
                    setScenario("router_hardware");
                    sendWs({ type: "demo.trigger", scenario: "router_hardware" });
                  },
                },
                {
                  label: "2. Dark Case (Auto-Torch)",
                  action: () => handleSendText("It's too dark inside to see the rear port — turn on flashlight"),
                },
                {
                  label: "3. Exposed Wire Safety Halt",
                  action: () => sendWs({ type: "demo.trigger", scenario: "safety_halt" }),
                },
                {
                  label: "4. OBS Desktop HUD Fix",
                  action: () => {
                    setScenario("desktop_hud");
                    sendWs({ type: "demo.trigger", scenario: "desktop_hud" });
                  },
                },
                {
                  label: "5. Faulty 12V Adapter Lookup",
                  action: () => handleSendText("My 12V power adapter looks broken, can we find a replacement part?"),
                },
              ].map((chip) => (
                <button
                  key={chip.label}
                  onClick={chip.action}
                  className="btn-tactile rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono-tech text-[10px] text-[var(--text-secondary)] hover:border-cyan-400/50 hover:text-[var(--text-primary)]"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Right Side Workbench Drawer */}
        <aside className="flex min-h-0 flex-col bg-[var(--bg-surface)] lg:col-span-5 xl:col-span-4">
          {/* Tab Bar */}
          <div className="grid shrink-0 grid-cols-3 border-b border-[var(--border-hairline)] p-1.5 text-xs font-semibold">
            <button
              onClick={() => setRightTab("guide")}
              className={`btn-tactile flex items-center justify-center gap-1.5 rounded-lg py-2 ${
                rightTab === "guide"
                  ? "bg-[var(--bg-elevated)] text-[var(--accent-cyan)]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Guide ({verifiedCount}/{steps.length})
            </button>
            <button
              onClick={() => setRightTab("manuals")}
              className={`btn-tactile flex items-center justify-center gap-1.5 rounded-lg py-2 ${
                rightTab === "manuals"
                  ? "bg-[var(--bg-elevated)] text-[var(--accent-cyan)]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Manuals ({manuals.length})
            </button>
            <button
              onClick={() => setRightTab("actions")}
              className={`btn-tactile relative flex items-center justify-center gap-1.5 rounded-lg py-2 ${
                rightTab === "actions"
                  ? "bg-[var(--bg-elevated)] text-[var(--accent-cyan)]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <Wrench className="h-3.5 w-3.5" />
              Actions
              {pendingTools.length > 0 && (
                <span className="ml-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 font-mono-tech text-[10px] font-bold text-slate-950">
                  {pendingTools.length}
                </span>
              )}
            </button>
          </div>

          {/* TAB 1: Guided Visual Verification + Live Transcript */}
          {rightTab === "guide" && (
            <div className="flex min-h-0 flex-1 flex-col">
              {/* Step Verification Checklist */}
              <div className="max-h-[50%] shrink-0 space-y-2 overflow-y-auto border-b border-[var(--border-hairline)] p-3 pb-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Visual Step Verification
                  </span>
                  <span className="font-mono-tech text-[10px] text-emerald-400">
                    {verifiedCount} OF {steps.length} VERIFIED
                  </span>
                </div>

                {steps.map((step) => {
                  const isVerified = step.status === "verified";
                  const isActive = step.status === "active" || step.status === "verifying";
                  return (
                    <div
                      key={step.id}
                      className={`rounded-xl border p-3 transition-colors ${
                        isVerified
                          ? "border-emerald-500/35 bg-emerald-500/8"
                          : isActive
                            ? "border-cyan-500/45 bg-cyan-500/8"
                            : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 opacity-80"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2">
                          <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono-tech text-[10px] font-bold ${
                              isVerified
                                ? "bg-emerald-400 text-slate-950"
                                : isActive
                                  ? "bg-cyan-400 text-slate-950"
                                  : "bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                            }`}
                          >
                            {isVerified ? "✓" : step.index + 1}
                          </span>
                          <div>
                            <p className="text-xs font-semibold leading-snug">{step.instruction}</p>
                            {step.manualCitation && (
                              <span className="mt-1 inline-block rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono-tech text-[10px] text-[var(--accent-cyan)]">
                                Manual p. {step.manualCitation.page}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        {step.verifiedSnapshotUrl ? (
                          <a
                            href={getApiUrl(step.verifiedSnapshotUrl)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono-tech text-[10px] text-emerald-400 underline"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            View Verified Snapshot
                          </a>
                        ) : (
                          <span className="text-[10px] text-[var(--text-muted)]">
                            {step.verificationCriteria.slice(0, 52)}...
                          </span>
                        )}

                        {!isVerified && (
                          <button
                            onClick={() =>
                              sendWs({ type: "step.confirm_request", stepIndex: step.index })
                            }
                            className="btn-tactile shrink-0 rounded-lg bg-cyan-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-cyan-300"
                          >
                            {step.status === "verifying" ? "Checking..." : "Verify Visually"}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Live Multimodal Transcript */}
              <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3.5">
                {transcript.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-xl px-3 py-2.5 text-xs leading-relaxed ${
                      item.role === "user"
                        ? "ml-6 bg-cyan-500/15 text-[var(--text-primary)]"
                        : item.role === "system"
                          ? "border border-[var(--border-hairline)] bg-[var(--bg-canvas)] font-mono-tech text-[11px] text-[var(--text-secondary)]"
                          : "mr-4 border border-[var(--border-hairline)] bg-[var(--bg-elevated)]"
                    }`}
                  >
                    <div className="mb-1 font-mono-tech text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                      {item.role === "assistant" ? "FixLens AI" : item.role}
                    </div>
                    <p>{item.text}</p>
                    {item.citation && (
                      <div className="mt-2 rounded-lg border border-cyan-500/25 bg-[var(--bg-canvas)] p-2 font-mono-tech text-[10px]">
                        <span className="font-semibold text-[var(--accent-cyan)]">
                          {item.citation.manualTitle} · p. {item.citation.page}
                        </span>
                        <p className="mt-0.5 text-[var(--text-secondary)]">
                          &ldquo;{item.citation.excerpt}&rdquo;
                        </p>
                      </div>
                    )}
                  </div>
                ))}
                <div ref={transcriptEndRef} />
              </div>

              {/* Text / Command Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendText();
                }}
                className="flex shrink-0 items-center gap-2 border-t border-[var(--border-hairline)] p-3"
              >
                <input
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Ask FixLens about what's on screen..."
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  className="btn-tactile flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-400 text-slate-950"
                  aria-label="Send message"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          )}

          {/* TAB 2: Manual & Docs RAG Vault */}
          {rightTab === "manuals" && (
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3.5">
              <label className="btn-tactile flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-cyan-500/50 bg-cyan-500/8 px-4 py-3 text-xs font-semibold text-[var(--accent-cyan)]">
                <Upload className="h-4 w-4" />
                {uploadingPdf ? "Indexing PDF Pages..." : "Upload Hardware / Software PDF Manual"}
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={handlePdfUpload}
                  className="hidden"
                />
              </label>

              <form onSubmit={handleManualSearch} className="flex gap-1.5">
                <input
                  value={ragQuery}
                  onChange={(e) => setRagQuery(e.target.value)}
                  placeholder="Search manuals (e.g., blinking amber, NVENC)..."
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  className="btn-tactile rounded-lg bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold"
                >
                  <Search className="h-3.5 w-3.5" />
                </button>
              </form>

              {ragResults.length > 0 && (
                <div className="space-y-2">
                  <div className="font-mono-tech text-[10px] uppercase text-[var(--accent-cyan)]">
                    Page-Cited RAG Hits
                  </div>
                  {ragResults.map((hit, i) => (
                    <div
                      key={`${hit.manualTitle}-${hit.page}-${i}`}
                      className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-2.5 text-xs"
                    >
                      <div className="font-mono-tech text-[10px] font-bold text-[var(--accent-cyan)]">
                        {hit.manualTitle} — Page {hit.page}
                      </div>
                      <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{hit.excerpt}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                <div className="font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
                  Indexed Manuals (Click to Ground AI)
                </div>
                {manuals.map((m) => {
                  const selected = m.id === activeManualId;
                  return (
                    <button
                      key={m.id}
                      onClick={() => {
                        setActiveManualId(m.id);
                        sendWs({
                          type: "session.config",
                          provider,
                          manualId: m.id,
                          surface,
                        });
                      }}
                      className={`btn-tactile w-full rounded-xl border p-3 text-left ${
                        selected
                          ? "border-cyan-400/60 bg-cyan-500/10"
                          : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">{m.title}</span>
                        {selected && (
                          <span className="rounded bg-cyan-400 px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-slate-950">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <div className="mt-1 font-mono-tech text-[10px] text-[var(--text-muted)]">
                        {m.category} · {m.pageCount} pages · {m.chunkCount} indexed chunks
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: Agentic Post-Diagnosis Actions & PDF Export */}
          {rightTab === "actions" && (
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3.5">
              {/* 1-Click Direct Action Triggers */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  disabled={busyAction !== null}
                  onClick={handleQuickPart}
                  className="btn-tactile flex flex-col items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-[11px] font-semibold hover:border-cyan-400/50"
                >
                  <Wrench className="h-4 w-4 text-amber-400" />
                  <span>{busyAction === "part" ? "..." : "Part Lookup"}</span>
                </button>
                <button
                  disabled={busyAction !== null}
                  onClick={handleQuickTicket}
                  className="btn-tactile flex flex-col items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-[11px] font-semibold hover:border-cyan-400/50"
                >
                  <ClipboardCheck className="h-4 w-4 text-cyan-400" />
                  <span>{busyAction === "ticket" ? "..." : "Draft Ticket"}</span>
                </button>
                <button
                  disabled={busyAction !== null}
                  onClick={handleQuickExportPdf}
                  className="btn-tactile flex flex-col items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-[11px] font-semibold text-emerald-400"
                >
                  <FileText className="h-4 w-4" />
                  <span>{busyAction === "pdf" ? "..." : "PDF Report"}</span>
                </button>
              </div>

              {/* Pending AI Approvals */}
              {pendingTools.length > 0 && (
                <div className="space-y-2">
                  <div className="font-mono-tech text-[10px] uppercase text-amber-400">
                    Awaiting Your Approval
                  </div>
                  {pendingTools.map((tool) => (
                    <div
                      key={tool.toolCallId}
                      className="rounded-xl border border-amber-400/45 bg-amber-500/10 p-3 text-xs"
                    >
                      <div className="font-semibold">{tool.summary}</div>
                      <div className="mt-2.5 flex gap-2">
                        <button
                          onClick={() =>
                            sendWs({
                              type: "tool.approve",
                              toolCallId: tool.toolCallId,
                              approved: true,
                            })
                          }
                          className="btn-tactile rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-slate-950"
                        >
                          Approve & Execute
                        </button>
                        <button
                          onClick={() =>
                            sendWs({
                              type: "tool.approve",
                              toolCallId: tool.toolCallId,
                              approved: false,
                            })
                          }
                          className="btn-tactile rounded-lg border border-[var(--border-hairline)] px-3 py-1.5 text-[11px]"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Completed Tool Results */}
              <div className="space-y-3">
                {completedTools.length === 0 && pendingTools.length === 0 && (
                  <p className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 text-center text-xs text-[var(--text-muted)]">
                    Run a Part Lookup, Draft Warranty Ticket, or Export Daylight PDF Repair Report above (or ask FixLens AI during troubleshooting).
                  </p>
                )}

                {completedTools.map((item) => {
                  const res = item.result;
                  if (res.dismissed) return null;

                  if (item.name === "export_pdf_report" && typeof res.pdfUrl === "string") {
                    return (
                      <div
                        key={item.toolCallId}
                        className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs"
                      >
                        <div className="font-bold text-emerald-400">
                          Daylight Repair Report PDF Ready
                        </div>
                        <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                          Includes annotated diagnostic evidence frame, verified step checklist, and manual page citations.
                        </p>
                        <a
                          href={getApiUrl(res.pdfUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-tactile mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 px-3 py-1.5 text-[11px] font-bold text-slate-950"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download / Open PDF Report
                        </a>
                      </div>
                    );
                  }

                  if (item.name === "draft_support_ticket") {
                    const snapUrl = typeof res.snapshotUrl === "string" ? getApiUrl(res.snapshotUrl) : null;
                    return (
                      <div
                        key={item.toolCallId}
                        className="rounded-xl border border-cyan-500/35 bg-[var(--bg-canvas)] p-3.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono-tech text-[10px] font-bold text-[var(--accent-cyan)]">
                            {String(res.ticketId ?? "TICKET")}
                          </span>
                          <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono-tech text-[10px] text-cyan-300">
                            {String(res.priority ?? "Normal")}
                          </span>
                        </div>
                        <div className="mt-1 font-semibold">{String(res.title ?? "")}</div>
                        {snapUrl && (
                          <img
                            src={snapUrl}
                            alt="Annotated diagnostic evidence"
                            className="mt-2.5 w-full rounded-lg border border-[var(--border-hairline)]"
                          />
                        )}
                        <pre className="mt-2 max-h-32 overflow-auto rounded-lg bg-[var(--bg-elevated)] p-2 font-mono-tech text-[10px] whitespace-pre-wrap text-[var(--text-secondary)]">
                          {String(res.markdown ?? "")}
                        </pre>
                      </div>
                    );
                  }

                  if (item.name === "lookup_part") {
                    const retailers = Array.isArray(res.retailers)
                      ? (res.retailers as Array<{ name: string; url: string }>)
                      : [];
                    const specs = Array.isArray(res.specs) ? (res.specs as string[]) : [];
                    return (
                      <div
                        key={item.toolCallId}
                        className="rounded-xl border border-amber-400/35 bg-[var(--bg-canvas)] p-3.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono-tech text-[10px] font-bold text-amber-400">
                            SKU: {String(res.sku ?? "")}
                          </span>
                          <span className="font-mono-tech text-[11px] font-bold text-emerald-400">
                            {String(res.estimatedPrice ?? "")}
                          </span>
                        </div>
                        <div className="mt-1 font-semibold">{String(res.query ?? "")}</div>
                        <ul className="mt-2 space-y-1 text-[11px] text-[var(--text-secondary)]">
                          {specs.map((sp) => (
                            <li key={sp}>• {sp}</li>
                          ))}
                        </ul>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {retailers.map((r) => (
                            <a
                              key={r.name}
                              href={r.url}
                              target="_blank"
                              rel="noreferrer"
                              className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] px-2.5 py-1 text-[11px] font-semibold hover:border-cyan-400"
                            >
                              {r.name}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ))}
                        </div>
                      </div>
                    );
                  }

                  return null;
                })}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Cross-Device Android QR Handoff Modal */}
      <QrHandoffModal
        open={qrOpen}
        pairingCode={session.pairingCode}
        sessionId={session.sessionId}
        connectedDevices={connectedDevices}
        torchOn={torchOn}
        onClose={() => setQrOpen(false)}
        onRemoteTorch={handleToggleTorch}
        onRemoteVibrate={() =>
          sendWs({ type: "device.command", target: "all", action: "vibrate", value: true })
        }
      />
    </div>
  );
}
