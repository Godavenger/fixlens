import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Flashlight, Smartphone, Vibrate, X } from "lucide-react";

interface QrHandoffModalProps {
  open: boolean;
  pairingCode: string;
  sessionId: string;
  connectedDevices: Array<{ clientId: string; surface: string; role: string }>;
  torchOn: boolean;
  onClose: () => void;
  onRemoteTorch: (next: boolean) => void;
  onRemoteVibrate: () => void;
}

export function QrHandoffModal({
  open,
  pairingCode,
  connectedDevices,
  torchOn,
  onClose,
  onRemoteTorch,
  onRemoteVibrate,
}: QrHandoffModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const joinUrl = `${window.location.origin}${window.location.pathname}#/join/${pairingCode}`;

  useEffect(() => {
    if (!open || !pairingCode) return;
    QRCode.toDataURL(joinUrl, {
      width: 240,
      margin: 2,
      color: { dark: "#0F172A", light: "#FFFFFF" },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [open, joinUrl, pairingCode]);

  if (!open) return null;

  const hasAndroid = connectedDevices.some((d) => d.surface === "android" || d.role === "camera_source");

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(pairingCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="modal-enter surface-card relative w-full max-w-md rounded-2xl p-6 shadow-2xl">
        <button
          onClick={onClose}
          className="btn-tactile absolute right-4 top-4 rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
          aria-label="Close QR handoff modal"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold">Cross-Device Android QR Handoff</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Stream your phone&apos;s rear camera & flashlight directly into this session
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col items-center rounded-xl bg-white p-4">
          {qrDataUrl ? (
            <img src={qrDataUrl} alt={`Pair code ${pairingCode}`} className="h-48 w-48" />
          ) : (
            <div className="flex h-48 w-48 items-center justify-center text-xs text-slate-500">
              Generating QR...
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 py-3">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              6-Digit Pairing Code
            </div>
            <div className="font-mono-tech text-xl font-bold tracking-[0.22em] text-[var(--accent-cyan)]">
              {pairingCode}
            </div>
          </div>
          <button
            onClick={copyCode}
            className="btn-tactile flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>

        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--text-secondary)]">Paired Devices ({connectedDevices.length})</span>
            <span className={hasAndroid ? "font-mono-tech text-emerald-400" : "font-mono-tech text-amber-400"}>
              {hasAndroid ? "● Camera Source Linked" : "○ Waiting for Android / 2nd Tab"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              onClick={() => onRemoteTorch(!torchOn)}
              className={`btn-tactile flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                torchOn
                  ? "border-amber-400/60 bg-amber-400/15 text-amber-300"
                  : "border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
              }`}
            >
              <Flashlight className="h-4 w-4" />
              {torchOn ? "Torch: ON" : "Remote Torch"}
            </button>
            <button
              onClick={onRemoteVibrate}
              className="btn-tactile flex items-center justify-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2.5 text-xs font-semibold"
            >
              <Vibrate className="h-4 w-4 text-cyan-400" />
              Test Haptic Ping
            </button>
          </div>
        </div>

        <p className="mt-4 text-[11px] leading-relaxed text-[var(--text-muted)]">
          Tip: You can also test multi-device sync right on this machine by opening{" "}
          <a
            href={joinUrl}
            target="_blank"
            rel="noreferrer"
            className="text-[var(--accent-cyan)] underline"
          >
            the pairing link in a second browser tab
          </a>
          .
        </p>
      </div>
    </div>
  );
}
