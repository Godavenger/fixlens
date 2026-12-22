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

