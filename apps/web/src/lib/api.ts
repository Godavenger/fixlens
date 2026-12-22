import type {
  ManualCitation,
  ManualSummary,
  ProviderHealth,
  ProviderMode,
  RepairStep,
  Surface,
} from "@fixlens/shared";

const envApiBase = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") || "";

export function getApiUrl(path: string): string {
  if (!envApiBase) return path;
  return `${envApiBase}${path}`;
}

export function getWsUrl(sessionId: string, surface: Surface, role: "viewer" | "camera_source"): string {
  const envWs = (import.meta.env.VITE_WS_URL as string | undefined)?.replace(/\/$/, "");
  if (envWs) {
    return `${envWs}/ws/sessions/${sessionId}?surface=${surface}&role=${role}`;
  }
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/ws/sessions/${sessionId}?surface=${surface}&role=${role}`;
}

export interface SessionRecordDto {
  sessionId: string;
  title: string;
  pairingCode: string;
  provider: ProviderMode;
  isGuest: boolean;
  activeManualId?: string;
  scenario: string;
  steps: RepairStep[];
  createdAtMs: number;
}

export async function fetchProviderHealth(): Promise<ProviderHealth> {
  const res = await fetch(getApiUrl("/api/providers/health"));
  if (!res.ok) throw new Error("Failed to check provider health");
  return res.json();
}

export async function fetchManuals(): Promise<ManualSummary[]> {
  const res = await fetch(getApiUrl("/api/manuals"));
  if (!res.ok) throw new Error("Failed to load manuals");
  return res.json();
}

export async function searchManuals(query: string, manualId?: string): Promise<ManualCitation[]> {
  const params = new URLSearchParams({ q: query });
  if (manualId) params.set("manual_id", manualId);
  const res = await fetch(getApiUrl(`/api/manuals/search?${params.toString()}`));
  if (!res.ok) throw new Error("Manual search failed");
  return res.json();
}

export async function uploadManualPdf(
  file: File,
  title: string,
  category = "Uploaded Manual"
): Promise<ManualSummary> {
  const form = new FormData();
  form.append("file", file);
  form.append("title", title);
  form.append("category", category);
  const res = await fetch(getApiUrl("/api/manuals/upload"), {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Upload failed");
  }
  return res.json();
}

