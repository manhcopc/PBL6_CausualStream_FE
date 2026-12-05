import type { AnalysisSession, Decision, ModelInfo, PredictionEvent, SystemStatus } from '@/domain/entities/analysis';
import { segmentLabels } from '@/domain/entities/analysis';
import type { CaptionEventDto, ModelInfoDto, PredictionDto, SessionDto, SystemStatusDto } from '@/adapters/api/contracts';

const captionLabels = {
  WAIT: ['Đang quan sát', 'Observing'],
  EMIT: ['Phát mô tả mới', 'Emit caption'],
  REVISE: ['Điều chỉnh mô tả', 'Revise caption'],
  WITHDRAW: ['Thu hồi mô tả', 'Withdraw caption'],
} as const;

const captionDecisionToUi = (decision: CaptionEventDto['decision']): Decision => {
  if (decision === 'EMIT') return 'SPEAK';
  if (decision === 'REVISE' || decision === 'WITHDRAW') return 'UPDATE';
  return 'WAIT';
};

const formatTimestamp = (timestampMs: number): string => {
  const totalSeconds = Math.floor(timestampMs / 1000);
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
};

const formatRangeEndpoint = (ms: number): string => {
  const fraction = ms % 1_000;
  return formatTimestamp(ms) + (fraction ? '.' + String(fraction).padStart(3, '0').replace(/0+$/, '') : '');
};

export const formatEventTimestamp = (
  timestampMs: number, startMs?: number | null, endMs?: number | null,
): string => startMs == null || endMs == null
  ? formatTimestamp(timestampMs)
  : `${formatRangeEndpoint(startMs)}–${formatRangeEndpoint(endMs)}`;

export const causalStreamMapper = {
  session(dto: SessionDto): AnalysisSession {
    return {
      id: dto.session_id,
      source: dto.source,
      mode: dto.mode,
      status: dto.status,
      modelVersion: dto.model_version,
      modelId: dto.model_id ?? null,
      frameIntervalMs: dto.frame_interval_ms ?? 500,
      isDemo: dto.is_demo,
      createdAt: dto.created_at,
      startedAt: dto.started_at,
      endedAt: dto.ended_at,
      cursor: dto.demo_cursor,
      lastFrameIndex: dto.last_frame_index,
      finalizationPending: dto.finalization_pending ?? false,
    };
  },

  captionEvent(dto: CaptionEventDto): PredictionEvent {
    const [action, actionEn] = captionLabels[dto.decision];
    return {
      id: dto.event_id,
      sessionId: dto.session_id,
      timestamp: formatEventTimestamp(dto.timestamp_ms, dto.start_ms, dto.end_ms),
      seconds: dto.timestamp_ms / 1000,
      startMs: dto.start_ms,
      endMs: dto.end_ms,
      segmentStatus: dto.segment_status,
      action: dto.event_type ? ({ micro_step: 'Bước phân tích', scene_popup: 'Cảnh mới', chapter_summary: 'Tóm tắt chương', person_caption: 'Mô tả người', scene_caption: 'Mô tả cảnh', action_event: 'Sự kiện hành động' }[dto.event_type] ?? dto.event_type) : dto.segment_status ? segmentLabels[dto.segment_status] : action,
      actionEn,
      confidence: typeof dto.event_payload?.confidence === 'number' ? dto.event_payload.confidence : null,
      inferenceMs: dto.inference_ms ?? (typeof dto.event_payload?.model_latency_ms === 'number' ? dto.event_payload.model_latency_ms : null),
      processingDelayMs: dto.processing_delay_ms ?? (typeof dto.event_payload?.latency_ms === 'number' ? dto.event_payload.latency_ms : null),
      modelId: dto.model_id ?? null,
      decision: captionDecisionToUi(dto.decision),
      captionDecision: dto.decision,
      message: dto.text ?? (dto.segment_status ? segmentLabels[dto.segment_status]
        : dto.decision === 'WITHDRAW' ? 'Mô tả trước đó đã được thu hồi.' : '-'),
      source: dto.is_demo ? 'Backend Demo' : 'Backend',
      description: `Sự kiện ${dto.event_type ?? dto.decision} từ ${dto.model_version}.`,
      subjectTrackId: dto.subject_track_id ?? (typeof dto.event_payload?.track_id === 'string' ? dto.event_payload.track_id : null),
      subjectGeneration: dto.subject_generation ?? (typeof dto.event_payload?.track_id === 'string' ? 0 : null),
      eventType: dto.event_type ?? null,
      analysisPayload: dto.event_payload ?? null,
    };
  },

  prediction(dto: PredictionDto): PredictionEvent {
    return {
      id: dto.prediction_id,
      sessionId: dto.session_id,
      timestamp: formatTimestamp(dto.timestamp_ms),
      seconds: dto.timestamp_ms / 1000,
      action: dto.action_label,
      actionEn: dto.action_id,
      confidence: dto.confidence,
      decision: dto.decision,
      message: dto.message ?? '-',
      source: dto.is_demo ? 'Backend Demo' : 'AI Service',
      description: `Prediction từ ${dto.model_version}.`,
    };
  },

  modelInfo(dto: ModelInfoDto): ModelInfo {
    return {
      provider: dto.provider,
      providerType: dto.provider_type,
      modelName: dto.model_name,
      modelVersion: dto.model_version,
      realModelReady: dto.real_model_ready,
      supportedModes: dto.supported_modes,
    };
  },

  systemStatus(dto: SystemStatusDto): SystemStatus {
    return { backend: dto.backend, aiService: dto.ai_service, activeSessions: dto.active_sessions };
  },
};
