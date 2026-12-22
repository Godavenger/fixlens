import { z } from "zod";

export const ProviderModeSchema = z.enum([
  "gemini_live",
  "local_ollama",
  "demo_replay",
]);
export type ProviderMode = z.infer<typeof ProviderModeSchema>;

export const SurfaceSchema = z.enum(["web", "desktop", "android"]);
export type Surface = z.infer<typeof SurfaceSchema>;

export const AnnotationKindSchema = z.enum(["bbox", "arrow", "point", "hazard"]);
export type AnnotationKind = z.infer<typeof AnnotationKindSchema>;

export const SeveritySchema = z.enum(["info", "caution", "critical"]);
export type Severity = z.infer<typeof SeveritySchema>;

/** Normalized 0-1000 coordinates matching Gemini 2D spatial format: [ymin, xmin, ymax, xmax] */
export const Box2DSchema = z.tuple([
  z.number().min(0).max(1000),
  z.number().min(0).max(1000),
  z.number().min(0).max(1000),
  z.number().min(0).max(1000),
]);
export type Box2D = z.infer<typeof Box2DSchema>;

export const SpatialAnnotationSchema = z.object({
  id: z.string(),
  box_2d: Box2DSchema,
  label: z.string(),
  kind: AnnotationKindSchema,
  severity: SeveritySchema,
  stepIndex: z.number().int().nonnegative().optional(),
  ttlMs: z.number().int().positive().optional(),
});
export type SpatialAnnotation = z.infer<typeof SpatialAnnotationSchema>;

