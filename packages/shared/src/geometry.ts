import type { Box2D } from "./protocol.js";

export interface Dimensions {
  width: number;
  height: number;
}

export interface ProjectedRect {
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

export interface ContentViewport {
  offsetX: number;
  offsetY: number;
  renderedWidth: number;
  renderedHeight: number;
}

/**
 * Computes the actual rendered rectangle of a media element inside its container,
 * handling both letterbox/pillarbox (`contain`) and crop (`cover`) modes cleanly.
 */
export function computeMediaViewport(
  container: Dimensions,
  media: Dimensions,
  fit: "contain" | "cover" = "contain"
): ContentViewport {
  if (
    container.width <= 0 ||
    container.height <= 0 ||
    media.width <= 0 ||
    media.height <= 0
  ) {
    return {
      offsetX: 0,
      offsetY: 0,
      renderedWidth: Math.max(0, container.width),
      renderedHeight: Math.max(0, container.height),
    };
  }

  const containerAspect = container.width / container.height;
  const mediaAspect = media.width / media.height;

  const scaleByWidth =
    fit === "contain"
      ? mediaAspect > containerAspect
      : mediaAspect < containerAspect;

  const renderedWidth = scaleByWidth
    ? container.width
    : container.height * mediaAspect;
  const renderedHeight = scaleByWidth
    ? container.width / mediaAspect
    : container.height;

  return {
    offsetX: (container.width - renderedWidth) / 2,
    offsetY: (container.height - renderedHeight) / 2,
    renderedWidth,
    renderedHeight,
  };
}

/**
 * Projects Gemini 2D normalized coordinates [ymin, xmin, ymax, xmax] (0..1000)
 * onto exact pixel coordinates within a rendered media viewport.
 */
