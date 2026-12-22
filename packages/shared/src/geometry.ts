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
export function projectBox2D(
  box: Box2D,
  container: Dimensions,
  media: Dimensions,
  fit: "contain" | "cover" = "contain"
): ProjectedRect {
  const [rawYMin, rawXMin, rawYMax, rawXMax] = box;
  const ymin = Math.max(0, Math.min(1000, Math.min(rawYMin, rawYMax)));
  const ymax = Math.max(0, Math.min(1000, Math.max(rawYMin, rawYMax)));
  const xmin = Math.max(0, Math.min(1000, Math.min(rawXMin, rawXMax)));
  const xmax = Math.max(0, Math.min(1000, Math.max(rawXMin, rawXMax)));

  const viewport = computeMediaViewport(container, media, fit);

  const x = viewport.offsetX + (xmin / 1000) * viewport.renderedWidth;
  const y = viewport.offsetY + (ymin / 1000) * viewport.renderedHeight;
  const width = ((xmax - xmin) / 1000) * viewport.renderedWidth;
  const height = ((ymax - ymin) / 1000) * viewport.renderedHeight;

  return {
    x,
    y,
    width,
    height,
    centerX: x + width / 2,
    centerY: y + height / 2,
  };
}
