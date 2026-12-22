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

export async function createSession(opts: {
  title: string;
  surface: Surface;
  provider: ProviderMode;
  manualId?: string;
  scenario?: string;
}): Promise<SessionRecordDto> {
  const res = await fetch(getApiUrl("/api/sessions"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...opts, isGuest: true }),
  });
  if (!res.ok) throw new Error("Could not create session");
  return res.json();
}

export async function joinSessionByCode(
  pairingCode: string,
  surface: Surface,
  role: "viewer" | "camera_source" = "camera_source"
): Promise<SessionRecordDto> {
  const res = await fetch(getApiUrl("/api/sessions/join"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pairingCode, surface, role }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Invalid pairing code");
  }
  return res.json();
}

export async function exportSessionPdf(sessionId: string): Promise<{ pdfUrl: string }> {
  const res = await fetch(getApiUrl(`/api/sessions/${sessionId}/report`), {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to export PDF report");
  return res.json();
}

export async function quickDraftTicket(sessionId: string, summary: string): Promise<Record<string, unknown>> {
  const params = new URLSearchParams({ issue_summary: summary });
  const res = await fetch(getApiUrl(`/api/sessions/${sessionId}/tools/draft-ticket?${params}`), {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to draft ticket");
  return res.json();
}

export async function quickLookupPart(sessionId: string, partQuery: string): Promise<Record<string, unknown>> {
  const params = new URLSearchParams({ part_query: partQuery });
  const res = await fetch(getApiUrl(`/api/sessions/${sessionId}/tools/lookup-part?${params}`), {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to look up part");
  return res.json();
}
