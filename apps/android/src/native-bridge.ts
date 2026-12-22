import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";

/**
 * Registers the native Android bridge (`window.fixlensAndroid`) when running inside
 * the Capacitor Android APK shell for native haptics and hardware torch access.
 */
export function registerAndroidNativeBridge(activeStream?: MediaStream | null): void {
  if (typeof window === "undefined") return;

  (window as unknown as Record<string, unknown>).fixlensAndroid = {
    isAndroidNative: true,
    async setTorch(enabled: boolean): Promise<boolean> {
      const track = activeStream?.getVideoTracks?.()[0];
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
    },
    async vibrate(pattern: "confirm" | "hazard"): Promise<void> {
      if (pattern === "hazard") {
        await Haptics.notification({ type: NotificationType.Error });
        return;
      }
      await Haptics.impact({ style: ImpactStyle.Medium });
    },
  };
}
