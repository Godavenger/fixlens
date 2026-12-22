import { useEffect, useState } from "react";
import type { ProviderHealth } from "@fixlens/shared";
import {
  createSession,
  fetchProviderHealth,
  joinSessionByCode,
  type SessionRecordDto,
} from "./lib/api";
import { detectSurface } from "./platform/bridge";
import { LandingPage } from "./components/landing/LandingPage";
import { LiveWorkbench } from "./components/session/LiveWorkbench";
import { HudOverlayPage } from "./components/session/HudOverlayPage";

export function App() {
  const [hash, setHash] = useState<string>(() => window.location.hash);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [providerHealth, setProviderHealth] = useState<ProviderHealth | null>(null);
  const [activeSession, setActiveSession] = useState<SessionRecordDto | null>(null);
  const [sessionRole, setSessionRole] = useState<"viewer" | "camera_source">("viewer");
  const [launching, setLaunching] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const surface = detectSurface();

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    const onHash = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    fetchProviderHealth()
      .then(setProviderHealth)
      .catch(() => setProviderHealth(null));
  }, []);

  // Auto-join when opened via QR handoff link (#/join/CODE)
  useEffect(() => {
    const match = hash.match(/^#\/join\/([A-Za-z0-9-]+)$/);
    if (!match || activeSession) return;
    const code = match[1];
    setLaunching(true);
    joinSessionByCode(code, surface, "camera_source")
      .then((sess) => {
        setSessionRole("camera_source");
        setActiveSession(sess);
        setErrorBanner(null);
      })
      .catch((err: unknown) => {
        setErrorBanner(err instanceof Error ? err.message : "Could not join paired session.");
      })
      .finally(() => setLaunching(false));
  }, [hash, surface, activeSession]);

  // Dedicated Electron Transparent HUD Window route
  if (hash.startsWith("#/hud-overlay")) {
    return <HudOverlayPage />;
  }

  const handleLaunchDemo = async (scenario: "router_hardware" | "desktop_hud") => {
    setLaunching(true);
    setErrorBanner(null);
    try {
      const provider = providerHealth?.recommendedDefault ?? "demo_replay";
      const sess = await createSession({
        title:
          scenario === "desktop_hud"
            ? "OBS Studio & Windows Network HUD Fix"
            : "NetCore AX6000 Hardware Repair",
        surface,
        provider,
        scenario,
        manualId: scenario === "desktop_hud" ? "desktop-net-obs" : "router-ax6000",
      });
      setSessionRole("viewer");
      setActiveSession(sess);
    } catch {
      setErrorBanner(
        "Unable to reach FixLens FastAPI backend at /api/sessions. Start the backend (`uvicorn app.main:app --port 8000`) and retry."
      );
    } finally {
      setLaunching(false);
    }
  };

  const handleJoinByCode = async (code: string) => {
    setLaunching(true);
    setErrorBanner(null);
    try {
      const sess = await joinSessionByCode(code, surface, "camera_source");
      setSessionRole("camera_source");
      setActiveSession(sess);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : "Invalid pairing code.");
    } finally {
      setLaunching(false);
    }
  };

  if (activeSession) {
    return (
      <LiveWorkbench
        session={activeSession}
        surface={surface}
        role={sessionRole}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        onExit={() => {
          setActiveSession(null);
          if (window.location.hash.startsWith("#/join/")) {
            window.location.hash = "";
          }
        }}
      />
    );
  }

  return (
    <>
      {errorBanner && (
        <div className="bg-rose-600 px-4 py-2 text-center text-xs font-semibold text-white">
          {errorBanner}
        </div>
      )}
      <LandingPage
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        providerHealth={providerHealth}
        onLaunchDemo={handleLaunchDemo}
        onJoinCode={handleJoinByCode}
        launching={launching}
      />
    </>
  );
}
export default App;
