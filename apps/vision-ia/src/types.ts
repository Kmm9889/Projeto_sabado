export type {
  AnalysisConfidence,
  AnalyzeRequest,
  AnalyzeMeta,
  ObjectAnalysis,
  SceneAnalysis,
  SceneObject,
  HealthResponse,
  ApiErrorResponse,
  ProcessingState,
  PlatformCapabilities,
  SourceReference,
  PriceOffer,
  PriceComparison,
  PriceSearchStatus,
  PriceSearchResult,
  ChatMessage,
  ObjectChatRequest,
  ObjectChatResponse,
  StoredAnalysisRecord,
} from "../shared/analysis";

export interface BoundingBox {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

export interface RawDetection {
  label: string;
  score: number;
  box: BoundingBox;
}

export interface Detection {
  id: number;
  label: string;
  displayName: string;
  category: string;
  score: number;
  box: BoundingBox;
  firstSeen: number;
}

export interface UploadedImage {
  src: string;
  width: number;
  height: number;
  fileName: string;
}

export interface CapturedSubject {
  key: string;
  id: number;
  label: string;
  displayName: string;
  category: string;
  score: number;
  image: string;
  /** Quadro completo para contexto/validação independente. */
  contextImage?: string;
  capturedAt: number;
  source: "camera" | "image";
}

export type AiRequestState<T> =
  | { status: "idle" }
  | { status: "loading" }
  | {
      status: "success";
      result: T;
      model: string;
      elapsedMs: number;
    }
  | { status: "error"; message: string; code?: string };

export interface SceneView {
  image: string;
  createdAt: number;
  state: AiRequestState<import("../shared/analysis").SceneAnalysis>;
}

export interface HistoryRecordBase {
  /** UUID remoto (Supabase) ou identificador local convertido em texto. */
  id: string;
  title: string;
  category: string;
  image: string | null;
  summary: string;
  createdAt: number;
  confidence: number | null;
  model: string;
  /** true quando o registro está persistido no Supabase. */
  remote?: boolean;
}

export interface ObjectHistoryRecord extends HistoryRecordBase {
  kind: "object";
  analysis: import("../shared/analysis").ObjectAnalysis;
}

export interface SceneHistoryRecord extends HistoryRecordBase {
  kind: "scene";
  analysis: import("../shared/analysis").SceneAnalysis;
}

export type HistoryRecord = ObjectHistoryRecord | SceneHistoryRecord;
export type HistoryRecordInput =
  | Omit<ObjectHistoryRecord, "id">
  | Omit<SceneHistoryRecord, "id">;

export interface Settings {
  autoAnalyze: boolean;
  saveHistory: boolean;
  confidenceThreshold: number;
  showBoxes: boolean;
}

export type CameraStatus = "idle" | "requesting" | "active" | "error";

export interface CameraDeviceInfo {
  deviceId: string;
  label: string;
}

export interface CameraErrorInfo {
  code: string;
  message: string;
  hint: string;
}

export interface CameraDimensions {
  width: number;
  height: number;
}

export type AiHealthState =
  | { status: "checking"; model: string | null; checkedAt: number | null }
  | { status: "configured"; model: string; checkedAt: number }
  | { status: "not_configured"; model: string | null; checkedAt: number }
  | {
      status: "offline";
      model: string | null;
      checkedAt: number | null;
      message: string;
    };

export interface ToastMessage {
  id: number;
  type: "success" | "error" | "info";
  title: string;
  description?: string;
}

export type DetectorStatus = "loading" | "ready" | "error";
