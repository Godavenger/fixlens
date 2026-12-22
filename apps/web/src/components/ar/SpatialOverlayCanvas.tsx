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

