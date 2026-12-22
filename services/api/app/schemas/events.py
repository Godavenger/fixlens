from typing import Any, Literal
from pydantic import BaseModel, Field

ProviderMode = Literal["gemini_live", "local_ollama", "demo_replay"]
Surface = Literal["web", "desktop", "android"]
AnnotationKind = Literal["bbox", "arrow", "point", "hazard"]
Severity = Literal["info", "caution", "critical"]
StepStatus = Literal["pending", "active", "verifying", "verified", "blocked"]
DeviceAction = Literal["toggle_torch", "vibrate", "toggle_hud"]
ToolName = Literal["lookup_part", "draft_support_ticket", "export_pdf_report"]


class SpatialAnnotation(BaseModel):
    id: str
    box_2d: tuple[int, int, int, int] = Field(
        description="Normalized [ymin, xmin, ymax, xmax] coordinates in 0..1000"
    )
    label: str
    kind: AnnotationKind = "bbox"
    severity: Severity = "info"
    stepIndex: int | None = None
    ttlMs: int | None = None


class ManualCitation(BaseModel):
    manualId: str | None = None
    manualTitle: str
    page: int
    excerpt: str


class RepairStep(BaseModel):
    id: str
    index: int
    instruction: str
    verificationCriteria: str
    status: StepStatus = "pending"
    manualCitation: ManualCitation | None = None
    verifiedSnapshotUrl: str | None = None


class SafetyAlert(BaseModel):
    active: bool
    hazard: str
    actionRequired: str
    box_2d: tuple[int, int, int, int] | None = None


class ConnectedDevice(BaseModel):
    clientId: str
    surface: Surface
    role: Literal["viewer", "camera_source"] = "viewer"


class ManualSummary(BaseModel):
    id: str
    title: str
    category: str
    manufacturer: str
    pageCount: int
    chunkCount: int
    isPreseeded: bool = False


class ProviderHealth(BaseModel):
    geminiConfigured: bool
    ollamaReachable: bool
    ollamaModels: list[str]
    whisperAvailable: bool
    demoReplayReady: bool = True
    recommendedDefault: ProviderMode


class CreateSessionRequest(BaseModel):
    title: str = "Live Diagnostic Session"
    surface: Surface = "web"
    provider: ProviderMode = "demo_replay"
    manualId: str | None = None
    scenario: str | None = None
    isGuest: bool = True


class JoinSessionRequest(BaseModel):
    pairingCode: str
    surface: Surface = "android"
    role: Literal["viewer", "camera_source"] = "camera_source"


class SessionRecord(BaseModel):
    sessionId: str
    title: str
    pairingCode: str
    provider: ProviderMode
    isGuest: bool = True
    activeManualId: str | None = None
    scenario: str = "router_hardware"
    steps: list[RepairStep] = Field(default_factory=list)
    annotations: list[SpatialAnnotation] = Field(default_factory=list)
    safetyAlert: SafetyAlert | None = None
    tickets: list[dict[str, Any]] = Field(default_factory=list)
    createdAtMs: int
