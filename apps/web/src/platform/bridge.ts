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

