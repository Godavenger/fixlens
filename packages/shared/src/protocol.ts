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

export const ManualCitationSchema = z.object({
  manualId: z.string().optional(),
  manualTitle: z.string(),
  page: z.number().int().positive(),
  excerpt: z.string(),
});
export type ManualCitation = z.infer<typeof ManualCitationSchema>;

export const RepairStepStatusSchema = z.enum([
  "pending",
  "active",
  "verifying",
  "verified",
  "blocked",
]);
export type RepairStepStatus = z.infer<typeof RepairStepStatusSchema>;

export const RepairStepSchema = z.object({
  id: z.string(),
  index: z.number().int().nonnegative(),
  instruction: z.string(),
  verificationCriteria: z.string(),
  status: RepairStepStatusSchema,
  manualCitation: ManualCitationSchema.optional(),
  verifiedSnapshotUrl: z.string().optional(),
});
export type RepairStep = z.infer<typeof RepairStepSchema>;

export const SafetyAlertSchema = z.object({
  active: z.boolean(),
  hazard: z.string(),
  actionRequired: z.string(),
  box_2d: Box2DSchema.optional(),
});
export type SafetyAlert = z.infer<typeof SafetyAlertSchema>;

export const DeviceCommandActionSchema = z.enum([
  "toggle_torch",
  "vibrate",
  "toggle_hud",
]);
export type DeviceCommandAction = z.infer<typeof DeviceCommandActionSchema>;

export const ToolNameSchema = z.enum([
  "lookup_part",
  "draft_support_ticket",
  "export_pdf_report",
]);
export type ToolName = z.infer<typeof ToolNameSchema>;

export const ClientToServerEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("session.config"),
    provider: ProviderModeSchema,
    manualId: z.string().optional(),
    surface: SurfaceSchema,
    scenario: z.string().optional(),
  }),
  z.object({
    type: z.literal("media.frame"),
    timestampMs: z.number(),
    mimeType: z.literal("image/jpeg"),
    dataBase64: z.string(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  z.object({
    type: z.literal("media.audio_chunk"),
    pcm16Base64: z.string(),
    sampleRate: z.literal(16000),
  }),
  z.object({
    type: z.literal("user.text_turn"),
    text: z.string().min(1),
  }),
  z.object({
    type: z.literal("step.confirm_request"),
    stepIndex: z.number().int().nonnegative(),
  }),
  z.object({
    type: z.literal("safety.acknowledge"),
  }),
  z.object({
    type: z.literal("device.command"),
    target: z.enum(["android", "desktop", "all"]),
    action: DeviceCommandActionSchema,
    value: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("tool.approve"),
    toolCallId: z.string(),
    approved: z.boolean(),
  }),
  z.object({
    type: z.literal("demo.trigger"),
    scenario: z.enum(["router_hardware", "desktop_hud", "safety_halt"]),
  }),
]);
export type ClientToServerEvent = z.infer<typeof ClientToServerEventSchema>;

export const ServerToClientEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("session.state"),
    sessionId: z.string(),
    title: z.string(),
    pairingCode: z.string(),
    provider: ProviderModeSchema,
    connectedDevices: z.array(
      z.object({
        clientId: z.string(),
        surface: SurfaceSchema,
        role: z.enum(["viewer", "camera_source"]),
      })
    ),
    steps: z.array(RepairStepSchema),
    activeManualId: z.string().optional(),
  }),
  z.object({
    type: z.literal("media.preview_frame"),
    fromSurface: SurfaceSchema,
    timestampMs: z.number(),
    dataBase64: z.string(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  z.object({
    type: z.literal("ar.annotations"),
    annotations: z.array(SpatialAnnotationSchema),
    frameRefMs: z.number().optional(),
  }),
  z.object({
    type: z.literal("safety.alert"),
    active: z.boolean(),
    hazard: z.string(),
    actionRequired: z.string(),
    box_2d: Box2DSchema.optional(),
  }),
  z.object({
    type: z.literal("step.updated"),
    step: RepairStepSchema,
  }),
  z.object({
    type: z.literal("ai.transcript"),
    id: z.string(),
    role: z.enum(["user", "assistant", "system"]),
    text: z.string(),
    final: z.boolean(),
    citation: ManualCitationSchema.optional(),
    timestampMs: z.number(),
  }),
  z.object({
    type: z.literal("ai.audio_chunk"),
    pcmBase64: z.string(),
    sampleRate: z.number().int().positive(),
  }),
  z.object({
    type: z.literal("tool.proposed"),
    toolCallId: z.string(),
    name: ToolNameSchema,
    summary: z.string(),
    args: z.record(z.unknown()),
  }),
  z.object({
    type: z.literal("tool.result"),
    toolCallId: z.string(),
    name: ToolNameSchema,
    result: z.record(z.unknown()),
  }),
  z.object({
    type: z.literal("device.command_relay"),
    action: DeviceCommandActionSchema,
    value: z.boolean().optional(),
    origin: SurfaceSchema.optional(),
  }),
  z.object({
    type: z.literal("provider.status"),
    provider: ProviderModeSchema,
    latencyMs: z.number(),
    offlineReady: z.boolean(),
    fallbackReason: z.string().optional(),
  }),
]);
export type ServerToClientEvent = z.infer<typeof ServerToClientEventSchema>;

export interface ManualSummary {
  id: string;
  title: string;
  category: string;
  manufacturer: string;
  pageCount: number;
  chunkCount: number;
  isPreseeded: boolean;
}

export interface ProviderHealth {
  geminiConfigured: boolean;
  ollamaReachable: boolean;
  ollamaModels: string[];
  whisperAvailable: boolean;
  demoReplayReady: boolean;
  recommendedDefault: ProviderMode;
}
