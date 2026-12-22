import type { SafetyAlert, SpatialAnnotation, Surface } from "@fixlens/shared";

export interface DesktopCaptureSource {
  id: string;
  name: string;
  thumbnailDataUrl: string;
}

export interface FixLensDesktopBridge {
  isElectron: true;
  platform: string;
  listCaptureSources: () => Promise<DesktopCaptureSource[]>;
  toggleHudOverlay: (enabled: boolean) => Promise<boolean>;
  pushHudState: (payload: {
    annotations: SpatialAnnotation[];
    safetyAlert: SafetyAlert | null;
    activeStepLabel?: string;
  }) => void;
  onHudStateUpdate: (
    cb: (payload: {
      annotations: SpatialAnnotation[];
      safetyAlert: SafetyAlert | null;
      activeStepLabel?: string;
    }) => void
  ) => () => void;
}

export interface FixLensAndroidBridge {
  isAndroidNative: true;
  setTorch: (enabled: boolean) => Promise<boolean>;
  vibrate: (pattern: "confirm" | "hazard") => Promise<void>;
}

declare global {
  interface Window {
    fixlensDesktop?: FixLensDesktopBridge;
    fixlensAndroid?: FixLensAndroidBridge;
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
    };
  }
}

export function detectSurface(): Surface {
  if (typeof window !== "undefined") {
    if (window.fixlensDesktop?.isElectron) return "desktop";
    if (
      window.fixlensAndroid?.isAndroidNative ||
      window.Capacitor?.isNativePlatform?.()
    ) {
      return "android";
    }
  }
  return "web";
}

export async function triggerLocalHaptic(pattern: "confirm" | "hazard"): Promise<void> {
  if (window.fixlensAndroid) {
    await window.fixlensAndroid.vibrate(pattern);
    return;
  }
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate(pattern === "hazard" ? [140, 70, 140, 70, 220] : [60]);
  }
}

export async function setLocalTorch(
  enabled: boolean,
  mediaStream?: MediaStream | null
): Promise<boolean> {
  if (window.fixlensAndroid) {
    return window.fixlensAndroid.setTorch(enabled);
  }
  const track = mediaStream?.getVideoTracks?.()[0];
  if (track && "applyConstraints" in track) {
    try {
      await track.applyConstraints({
        advanced: [{ torch: enabled } as MediaTrackConstraintSet],
      });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function speakAloud(text: string, enabled: boolean): void {
  if (!enabled || typeof window === "undefined" || !("speechSynthesis" in window)) {
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.06;
    utter.pitch = 1.0;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore browser autoplay restrictions
  }
}
