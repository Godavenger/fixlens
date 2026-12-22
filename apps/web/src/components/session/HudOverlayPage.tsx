import { useEffect, useState } from "react";
import type { SafetyAlert, SpatialAnnotation } from "@fixlens/shared";
import { ShieldAlert } from "lucide-react";
import { SpatialOverlayCanvas } from "../ar/SpatialOverlayCanvas";

/**
 * Transparent, always-on-top click-through HUD route (#/hud-overlay)
 * hosted inside Electron's dedicated overlay BrowserWindow.
 */
export function HudOverlayPage() {
  const [annotations, setAnnotations] = useState<SpatialAnnotation[]>([]);
  const [safetyAlert, setSafetyAlert] = useState<SafetyAlert | null>(null);
  const [activeStepLabel, setActiveStepLabel] = useState<string>("FixLens HUD Active · Ctrl+Shift+H to toggle");

  useEffect(() => {
    document.body.classList.add("hud-transparent");
    const unsubscribe = window.fixlensDesktop?.onHudStateUpdate((payload) => {
      setAnnotations(payload.annotations ?? []);
      setSafetyAlert(payload.safetyAlert ?? null);
      if (payload.activeStepLabel) setActiveStepLabel(payload.activeStepLabel);
    });
    return () => {
      document.body.classList.remove("hud-transparent");
      unsubscribe?.();
    };
  }, []);

  return (
    <div className="pointer-events-none relative h-screen w-screen bg-transparent">
      <SpatialOverlayCanvas
        annotations={annotations}
        mediaDimensions={{ width: window.innerWidth || 1920, height: window.innerHeight || 1080 }}
        fit="cover"
      />

      {/* Compact Top Floating Pill */}
      <div className="fixed left-1/2 top-4 -translate-x-1/2 rounded-full border border-cyan-400/40 bg-[#080B10]/85 px-4 py-1.5 font-mono-tech text-xs text-cyan-200 shadow-2xl backdrop-blur-md">
        <span className="mr-2 inline-block h-2 w-2 rounded-full bg-cyan-400" />
        {activeStepLabel}
      </div>

      {safetyAlert?.active && (
        <div className="fixed bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-rose-400 bg-rose-950/90 px-5 py-3 text-sm font-semibold text-white shadow-2xl">
          <ShieldAlert className="h-5 w-5 text-rose-300" />
          <span>SAFETY HALT: {safetyAlert.hazard}</span>
        </div>
      )}
    </div>
  );
}
