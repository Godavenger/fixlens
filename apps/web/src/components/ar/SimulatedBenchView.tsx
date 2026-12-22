interface SimulatedBenchViewProps {
  scenario: string;
  torchOn: boolean;
  stepZeroVerified: boolean;
  safetyHazardActive: boolean;
}

/**
 * Interactive 16:9 hardware & desktop software stage so judges and developers can test
 * live AR bounding boxes, torch lighting, safety halts, and step verification even
 * without a physical webcam or router on their desk.
 */
export function SimulatedBenchView({
  scenario,
  torchOn,
  stepZeroVerified,
  safetyHazardActive,
}: SimulatedBenchViewProps) {
  if (scenario === "desktop_hud") {
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#0b0e16] select-none">
        {/* Exact 16:9 SVG desktop capture stage so AR normalized 0..1000 coordinates align 1:1 */}
        <svg viewBox="0 0 1000 562" className="h-full w-full">
          {/* Outer Desktop Frame (padded cleanly below top-left HUD pills) */}
          <rect x="28" y="48" width="944" height="492" rx="14" fill="#1B202D" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
          {/* Window Title Bar */}
          <path d="M 28 62 Q 28 48 42 48 L 958 48 Q 972 48 972 62 L 972 90 L 28 90 Z" fill="#131722" />
          <line x1="28" y1="90" x2="972" y2="90" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
          <circle cx="52" cy="69" r="5" fill="#F43F5E" opacity="0.85" />
          <circle cx="70" cy="69" r="5" fill="#FBBF24" opacity="0.85" />
          <circle cx="88" cy="69" r="5" fill="#34D399" opacity="0.85" />
          <text x="110" y="73" fill="#94A3B8" fontSize="12" fontFamily="JetBrains Mono, monospace">
            OBS Studio 31.0 — Settings (Simulated Desktop Capture)
          </text>
          <text x="768" y="73" fill="#22D3EE" fontSize="11" fontFamily="JetBrains Mono, monospace">
            ELECTRON CAPTURE · 1920×1080
          </text>

          {/* Left Navigation Sidebar */}
          <rect x="29" y="91" width="212" height="448" fill="#151924" />
          <line x1="241" y1="90" x2="241" y2="540" stroke="rgba(255,255,255,0.09)" strokeWidth="1" />
          {["General", "Stream", "Output", "Audio", "Video", "Advanced"].map((item, idx) => {
            const y = 112 + idx * 44;
            const active = item === "Output";
            return (
              <g key={item}>
                {active && (
                  <rect x="44" y={y - 22} width="182" height="34" rx="7" fill="rgba(34,211,238,0.16)" stroke="rgba(34,211,238,0.45)" strokeWidth="1" />
                )}
                <text
                  x="60"
                  y={y}
                  fill={active ? "#A5F3FC" : "#94A3B8"}
                  fontSize="13"
                  fontWeight={active ? "600" : "500"}
                  fontFamily="Inter, sans-serif"
                >
                  {item}
                </text>
              </g>
            );
          })}

          {/* Output Panel Header */}
          <text x="272" y="132" fill="#F8FAFC" fontSize="16" fontWeight="700" fontFamily="Inter, sans-serif">
            Output → Streaming Settings
          </text>
          <rect x="742" y="114" width="194" height="24" rx="6" fill="rgba(245,158,11,0.18)" />
          <text x="754" y="130" fill="#FCD34D" fontSize="11" fontFamily="JetBrains Mono, monospace">
            CPU Overload Detected: 94%
          </text>
          <line x1="272" y1="150" x2="936" y2="150" stroke="rgba(255,255,255,0.09)" strokeWidth="1" />

          {/* Row 1: Output Mode */}
          <text x="272" y="196" fill="#94A3B8" fontSize="13" fontFamily="Inter, sans-serif">Output Mode</text>
          <rect x="456" y="172" width="460" height="38" rx="7" fill="#10141E" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
          <text x="472" y="196" fill="#E2E8F0" fontSize="13" fontFamily="Inter, sans-serif">Advanced</text>

          {/* Row 2: Video Encoder (exact target box: y=222..264 -> normalized 395..470, x=456..916 -> 456..916) */}
          <text x="272" y="248" fill="#94A3B8" fontSize="13" fontFamily="Inter, sans-serif">Video Encoder</text>
          <rect
            x="456"
            y="222"
            width="460"
            height="42"
            rx="7"
            fill="#10141E"
            stroke={stepZeroVerified ? "#34D399" : "#22D3EE"}
            strokeWidth="1.5"
          />
          <text
            x="472"
            y="248"
            fill={stepZeroVerified ? "#6EE7B7" : "#FCD34D"}
            fontSize="13"
            fontFamily="JetBrains Mono, monospace"
          >
            {stepZeroVerified ? "NVIDIA NVENC H.264 (Hardware)" : "x264 (Software — High CPU)"}
          </text>
          <text x="894" y="248" fill="#94A3B8" fontSize="13">▾</text>

          {/* Row 3: Rate Control */}
          <text x="272" y="304" fill="#94A3B8" fontSize="13" fontFamily="Inter, sans-serif">Rate Control</text>
          <rect x="456" y="280" width="460" height="38" rx="7" fill="#10141E" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
          <text x="472" y="304" fill="#CBD5E1" fontSize="13" fontFamily="Inter, sans-serif">CBR · 6000 Kbps · Keyframe Interval: 2s</text>

          {/* Row 4: Audio Monitoring */}
          <text x="272" y="360" fill="#94A3B8" fontSize="13" fontFamily="Inter, sans-serif">Audio Monitoring</text>
          <rect x="456" y="336" width="460" height="38" rx="7" fill="#10141E" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
          <text x="472" y="360" fill="#CBD5E1" fontSize="13" fontFamily="Inter, sans-serif">Monitor and Output (Echo Warning)</text>
        </svg>
      </div>
    );
  }

  // Default: NetCore AX6000 Rear Hardware Bench
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#0a0f18] select-none">
      {/* Torch lighting beam overlay */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: torchOn ? 1 : 0.3,
          background: torchOn
            ? "radial-gradient(circle at 46% 48%, rgba(254, 249, 195, 0.24) 0%, rgba(14, 23, 38, 0.45) 56%, rgba(8, 11, 16, 0.92) 100%)"
            : "radial-gradient(circle at 50% 50%, rgba(30, 41, 59, 0.25) 0%, rgba(5, 7, 11, 0.95) 85%)",
        }}
      />

      <svg viewBox="0 0 1000 562" className="h-full w-full">
        {/* Subtle workbench mat grid */}
        <defs>
          <pattern id="bench-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(148,163,184,0.08)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="1000" height="562" fill="url(#bench-grid)" />

        {/* Status LED indicator strip on top bevel */}
        <rect x="355" y="102" width="290" height="46" rx="10" fill="#111827" stroke="#334155" strokeWidth="1.5" />
        <circle
          cx="435"
          cy="125"
          r="9"
          fill={stepZeroVerified ? "#34D399" : "#F59E0B"}
          className={stepZeroVerified ? "" : "ar-reticle-pulse"}
        />
        <text x="456" y="129" fill="#CBD5E1" fontSize="13" fontFamily="JetBrains Mono, monospace">
          {stepZeroVerified ? "LINK: SOLID WHITE (OK)" : "STATUS LED: BLINK AMBER"}
        </text>

        {/* Router Rear Chassis */}
        <rect
          x="120"
          y="168"
          width="760"
          height="248"
          rx="18"
          fill="#151C28"
          stroke="#475569"
          strokeWidth="2.5"
        />
        <text x="152" y="200" fill="#94A3B8" fontSize="13" fontWeight="600" fontFamily="JetBrains Mono, monospace">
          NETCORE AX6000 · REAR I/O PANEL {torchOn ? "· [ANDROID TORCH ON]" : "· [LOW LIGHT]"}
        </text>

        {/* Blue 2.5G WAN Port (matches normalized [370, 200, 595, 360]) */}
        <rect x="208" y="218" width="142" height="118" rx="10" fill="#0B2D3E" stroke="#38BDF8" strokeWidth="2.5" />
        <rect x="242" y="246" width="74" height="58" rx="4" fill="#041520" stroke="#0EA5E9" strokeWidth="2" />
        <text x="234" y="324" fill="#7DD3FC" fontSize="12" fontWeight="700" fontFamily="JetBrains Mono, monospace">
          2.5G WAN
        </text>

        {/* LAN 1-4 Yellow Ports */}
        {[0, 1, 2, 3].map((idx) => (
          <g key={idx} transform={`translate(${384 + idx * 64}, 238)`}>
            <rect width="52" height="82" rx="6" fill="#2A2414" stroke="#EAB308" strokeWidth="1.5" />
            <rect x="10" y="16" width="32" height="36" rx="2" fill="#0F1117" stroke="#CA8A04" strokeWidth="1" />
            <text x="11" y="70" fill="#FDE047" fontSize="10" fontFamily="JetBrains Mono, monospace">
              LAN{idx + 1}
            </text>
          </g>
        ))}

        {/* 12V 1.5A DC Barrel Jack (matches normalized [420, 660, 565, 770]) */}
        <rect x="662" y="236" width="102" height="88" rx="10" fill="#221922" stroke="#F59E0B" strokeWidth="2" />
        <circle cx="713" cy="272" r="19" fill="#090D12" stroke="#FBBF24" strokeWidth="2.5" />
        <circle cx="713" cy="272" r="5" fill="#FDE68A" />
        <text x="676" y="312" fill="#FCD34D" fontSize="11" fontWeight="600" fontFamily="JetBrains Mono, monospace">
          12V 1.5A DC
        </text>

        {/* Recessed Reset Pinhole */}
        <circle cx="818" cy="278" r="11" fill="#090D12" stroke="#64748B" strokeWidth="2" />
        <circle cx="818" cy="278" r="3" fill="#94A3B8" />
        <text x="794" y="310" fill="#94A3B8" fontSize="11" fontFamily="JetBrains Mono, monospace">
          RESET
        </text>

        {/* Exposed Copper Wire Prop when Safety Hazard is triggered */}
        {safetyHazardActive && (
          <g>
            <path
              d="M 695 360 Q 735 315 775 340 Q 815 362 848 318"
              fill="none"
              stroke="#FB7185"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M 712 372 Q 748 332 786 350"
              fill="none"
              stroke="#F59E0B"
              strokeWidth="3"
              strokeDasharray="4 3"
            />
            <circle cx="775" cy="340" r="9" fill="#F43F5E" className="ar-reticle-pulse" />
          </g>
        )}

        <text x="152" y="394" fill="#64748B" fontSize="11" fontFamily="JetBrains Mono, monospace">
          SIMULATED HARDWARE STAGE · SWITCH TO WEBCAM / SCREEN / ANDROID QR STREAM BELOW
        </text>
      </svg>
    </div>
  );
}
