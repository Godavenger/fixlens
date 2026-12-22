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

