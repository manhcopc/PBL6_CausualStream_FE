export type Decision = 'WAIT' | 'SPEAK' | 'UPDATE';
export type SessionStatus = 'idle' | 'running' | 'paused' | 'stopped';
export type CaptionDecision = 'WAIT' | 'EMIT' | 'REVISE' | 'WITHDRAW';
export type BackendSessionStatus = 'CREATED' | 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'FAILED';

export type SegmentStatus = 'event' | 'no_event' | 'insufficient_evidence';

export const segmentLabels: Record<SegmentStatus, string> = {
  event: 'Có sự kiện',
  no_event: 'Chưa thấy hành động rõ',
  insufficient_evidence: 'Thiếu ảnh để phân tích',
};

export type PredictionEvent = {
  id: string;
  sessionId: string;
  timestamp: string;
  seconds: number;
  startMs?: number | null;
  endMs?: number | null;
  segmentStatus?: SegmentStatus | null;
  action: string;
  actionEn: string;
  confidence: number | null;
  inferenceMs?: number | null;
  processingDelayMs?: number | null;
  modelId?: string | null;
  decision: Decision;
  captionDecision?: CaptionDecision;
  message: string;
  source: string;
  description: string;
  subjectTrackId?: string | null;
  subjectGeneration?: number | null;
  eventType?: string | null;
  analysisPayload?: Record<string, unknown> | null;
};

export type AnalysisSession = {
  id: string;
  source: 'CAMERA' | 'VIDEO' | 'DEMO';
  mode: 'DEMO' | 'LIVE';
  status: BackendSessionStatus;
  modelVersion: string;
  modelId: string | null;
  frameIntervalMs: number;
  isDemo: boolean;
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
  cursor: number;
  lastFrameIndex: number | null;
  finalizationPending: boolean;
};

export type SessionPage = {
  items: AnalysisSession[];
  total: number;
  limit: number;
  offset: number;
};

export type SessionQuery = {
  modelId?: string;
  mode?: 'DEMO' | 'LIVE';
  limit?: number;
  offset?: number;
};

export type ModelInfo = {
  provider: string;
  providerType: string;
  modelName: string;
  modelVersion: string;
  realModelReady: boolean;
  supportedModes: Array<'DEMO' | 'LIVE'>;
};

export type ModelLatencyBenchmark = {
  cpu_median_ms: number;
  mps_median_ms: number;
  observations: number;
  measured_at: string;
  hardware: string;
  input_description: string;
  mps_experimental: boolean;
  source: string;
};

export type ModelCatalogItem = {
  model_id: string;
  name: string;
  available: boolean;
  loaded: boolean;
  streaming_ready: boolean;
  sample_frames: number;
  frame_interval_ms: number;
  window_ms: number;
  inference_interval_ms: number;
  output_types: string[];
  latency_benchmark?: ModelLatencyBenchmark | null;
  training_evaluation?: Array<{ dataset: string; epoch: number | null; metrics: Record<string, number>; source: string }>;
};

export type SystemStatus = {
  backend: { status: string };
  aiService: Record<string, unknown> & { status?: string };
  activeSessions: number;
};

export type ModelMetric = {
  name: string;
  version: string;
  architecture: string;
  experimentId: string;
  dataset: string;
  accuracy: number;
  macroF1: number;
  early25: number;
  early50: number;
  early75: number;
  early100: number;
  ece: number;
  latency: number;
  memory: number;
  status: string;
};
