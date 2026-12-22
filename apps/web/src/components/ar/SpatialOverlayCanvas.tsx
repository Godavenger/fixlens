import { useEffect, useRef, useState } from "react";
import { projectBox2D, type Dimensions, type SpatialAnnotation } from "@fixlens/shared";

interface SpatialOverlayCanvasProps {
  annotations: SpatialAnnotation[];
  mediaDimensions: Dimensions;
  fit?: "contain" | "cover";
  className?: string;
}

const SEVERITY_COLORS = {
  info: {
    stroke: "#22D3EE",
    fill: "rgba(34, 211, 238, 0.10)",
    badgeBg: "#22D3EE",
    badgeText: "#061018",
  },
  caution: {
    stroke: "#FBBF24",
    fill: "rgba(251, 191, 36, 0.12)",
    badgeBg: "#FBBF24",
    badgeText: "#181004",
  },
  critical: {
    stroke: "#F43F5E",
    fill: "rgba(244, 63, 94, 0.18)",
    badgeBg: "#F43F5E",
    badgeText: "#FFFFFF",
  },
} as const;

export function SpatialOverlayCanvas({
  annotations,
  mediaDimensions,
  fit = "contain",
  className = "",
}: SpatialOverlayCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerDims, setContainerDims] = useState<Dimensions>({ width: 960, height: 540 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setContainerDims({ width: rect.width, height: rect.height });
      }
    };
    update();

    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
      aria-label="Live AR spatial annotations"
    >
      <svg
        width={containerDims.width}
        height={containerDims.height}
        viewBox={`0 0 ${containerDims.width} ${containerDims.height}`}
        className="h-full w-full"
      >
        <defs>
          <marker
            id="fixlens-arrow-cyan"
            markerWidth="10"
            markerHeight="10"
            refX="7"
            refY="3.5"
            orient="auto"
          >
            <polygon points="0 0, 8 3.5, 0 7" fill="#22D3EE" />
          </marker>
          <marker
            id="fixlens-arrow-amber"
            markerWidth="10"
            markerHeight="10"
            refX="7"
            refY="3.5"
            orient="auto"
          >
            <polygon points="0 0, 8 3.5, 0 7" fill="#FBBF24" />
          </marker>
          <marker
            id="fixlens-arrow-crimson"
            markerWidth="10"
            markerHeight="10"
            refX="7"
            refY="3.5"
            orient="auto"
          >
            <polygon points="0 0, 8 3.5, 0 7" fill="#F43F5E" />
          </marker>
        </defs>

        {annotations.map((ann) => {
          const rect = projectBox2D(ann.box_2d, containerDims, mediaDimensions, fit);
          const palette = SEVERITY_COLORS[ann.severity] ?? SEVERITY_COLORS.info;
          const corner = Math.max(10, Math.min(22, rect.width * 0.22, rect.height * 0.22));
          const labelY = Math.max(8, rect.y - 26);
          const estBadgeWidth = Math.min(containerDims.width - 16, Math.max(108, ann.label.length * 7.4 + 26));
          const labelX = Math.max(8, Math.min(containerDims.width - estBadgeWidth - 8, rect.x));

          if (ann.kind === "arrow") {
            const markerId =
              ann.severity === "critical"
                ? "url(#fixlens-arrow-crimson)"
                : ann.severity === "caution"
                  ? "url(#fixlens-arrow-amber)"
                  : "url(#fixlens-arrow-cyan)";
            return (
              <g key={ann.id} className="ar-reticle-pulse">
                <line
                  x1={rect.x}
                  y1={rect.y}
                  x2={rect.x + rect.width}
                  y2={rect.y + rect.height}
                  stroke={palette.stroke}
                  strokeWidth={3}
                  strokeDasharray="6 4"
                  markerEnd={markerId}
                />
                <rect
                  x={labelX}
                  y={Math.max(8, rect.y - 24)}
                  width={estBadgeWidth}
                  height={22}
                  rx={5}
                  fill={palette.badgeBg}
                />
                <text
                  x={labelX + 9}
                  y={Math.max(8, rect.y - 24) + 15}
                  fill={palette.badgeText}
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {ann.label}
                </text>
              </g>
            );
          }

          return (
            <g key={ann.id} className="ar-reticle-pulse">
              {/* Soft translucent region fill */}
              <rect
                x={rect.x}
                y={rect.y}
                width={rect.width}
                height={rect.height}
                rx={6}
                fill={palette.fill}
                stroke={palette.stroke}
                strokeWidth={ann.kind === "hazard" ? 2.5 : 1.5}
                strokeDasharray={ann.kind === "hazard" ? "7 4" : undefined}
              />

              {/* Precision corner targeting brackets */}
              <path
                d={`
                  M ${rect.x} ${rect.y + corner} L ${rect.x} ${rect.y} L ${rect.x + corner} ${rect.y}
                  M ${rect.x + rect.width - corner} ${rect.y} L ${rect.x + rect.width} ${rect.y} L ${rect.x + rect.width} ${rect.y + corner}
                  M ${rect.x + rect.width} ${rect.y + rect.height - corner} L ${rect.x + rect.width} ${rect.y + rect.height} L ${rect.x + rect.width - corner} ${rect.y + rect.height}
                  M ${rect.x + corner} ${rect.y + rect.height} L ${rect.x} ${rect.y + rect.height} L ${rect.x} ${rect.y + rect.height - corner}
                `}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={2.5}
                strokeLinecap="round"
              />

              {/* Center crosshair dot */}
              <circle cx={rect.centerX} cy={rect.centerY} r={3} fill={palette.stroke} />

              {/* High-contrast callout pill */}
              <rect
                x={labelX}
                y={labelY}
                width={estBadgeWidth}
                height={22}
                rx={5}
                fill={palette.badgeBg}
              />
              <text
                x={labelX + 9}
                y={labelY + 15}
                fill={palette.badgeText}
                fontSize="11"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                {ann.stepIndex !== undefined ? `[S${ann.stepIndex + 1}] ${ann.label}` : ann.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
