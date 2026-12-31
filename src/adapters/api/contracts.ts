import type { SegmentStatus } from '@/domain/entities/analysis';
import type { BackendSessionStatus, CaptionDecision } from '@/domain/entities/analysis';

export interface SessionDto {
  session_id: string;
  source: 'CAMERA' | 'VIDEO' | 'DEMO';
  mode: 'DEMO' | 'LIVE';
  status: BackendSessionStatus;
  model_version: string;
  model_id?: string | null;
  frame_interval_ms?: number;
  is_demo: boolean;
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
  demo_cursor: number;
  last_frame_index: number | null;
  finalization_pending?: boolean;
}

export interface SessionListDto { items: SessionDto[]; total: number; limit: number; offset: number }

export interface CaptionEventDto {
  event_id: string;
  session_id: string;
  event_index: number;
  timestamp_ms: number;
  start_ms?: number | null;
  end_ms?: number | null;
  segment_status?: SegmentStatus | null;
  decision: CaptionDecision;
  text: string | null;
  model_version: string;
  model_id?: string | null;
  is_demo: boolean;
  inference_ms?: number | null;
  processing_delay_ms?: number | null;
  is_mock?: boolean;
  subject_track_id?: string | null;
  subject_generation?: number | null;
  created_at: string | null;
  event_type?: string | null;
  event_payload?: Record<string, unknown> | null;
}

export interface CaptionEventListDto { items: CaptionEventDto[]; total: number; limit: number; offset: number }

export interface PredictionDto {
  prediction_id: string;
  session_id: string;
  frame_index: number;
  timestamp_ms: number;
  action_id: string;
  action_label: string;
  confidence: number | null;
  decision: 'WAIT' | 'SPEAK' | 'UPDATE';
  message: string | null;
  model_version: string;
  is_demo: boolean;
}

export interface PredictionListDto { items: PredictionDto[]; total: number; limit: number; offset: number }

export interface ModelInfoDto {
  provider: string;
  provider_type: string;
  model_name: string;
  model_version: string;
  real_model_ready: boolean;
  supported_modes: Array<'DEMO' | 'LIVE'>;
}

export interface SystemStatusDto {
  backend: { status: string };
  ai_service: Record<string, unknown> & { status?: string };
  active_sessions: number;
}

interface StreamInputBaseDto {
  stream_id: string;
  frame_index: number;
  timestamp_ms: number;
}

export interface StreamFrameDto extends StreamInputBaseDto {
  type: 'frame';
  image_b64: string;
}

export interface StreamFlushDto extends StreamInputBaseDto {
  type: 'flush';
}

export type StreamInputDto = StreamFrameDto | StreamFlushDto;

export interface StreamCaptionDto {
  type: 'caption';
  stream_id: string;
  event_id: string;
  start_ms: number;
  end_ms: number;
  caption: string | null;
  segment_status?: SegmentStatus | null;
  model_id: string;
  inference_ms: number | null;
  processing_delay_ms: number | null;
  is_mock: boolean;
  subject_track_id?: string | null;
  subject_generation?: number | null;
}

export interface StreamSegmentBatchDto {
  type: 'segment_batch';
  stream_id: string;
  frame_index: number;
  timestamp_ms: number;
  segments: StreamCaptionDto[];
}

export interface StreamNoEventDto {
  type: 'no_event';
  stream_id: string;
  frame_index: number;
  timestamp_ms: number;
  inference_ms?: number | null;
  subject_track_id?: string | null;
  subject_generation?: number | null;
  caption_status?: 'unknown' | null;
}

export type RosterStatus = 'visible' | 'occluded' | 'left';

export interface RosterEntryDto {
  track_id: string;
  status: RosterStatus;
  first_seen_ms: number;
  last_seen_ms: number;
}

export interface DetectedPersonDto {
  track_id: string;
  generation: number;
  bbox: [number, number, number, number];
  bbox_timestamp_ms: number;
  action?: string | null;
  action_conf?: number | null;
  role?: string | null;
  carry?: string[];
  caption?: string | null;
  clarity?: string | null;
  first_seen_ms?: number | null;
  reacquired?: boolean;
}

export interface StreamObservationDto {
  type: 'observation';
  stream_id: string;
  frame_index: number;
  timestamp_ms: number;
  persons: DetectedPersonDto[];
  number_of_persons_detected: number;
  caption: StreamCaptionDto | null;
  roster?: RosterEntryDto[];
}

export interface StreamAnalysisEventDto {
  type: 'analysis_event';
  stream_id: string;
  frame_index: number;
  timestamp_ms: number;
  event_id: string;
  event_type: 'micro_step' | 'scene_popup' | 'chapter_summary' | 'person_caption' | 'scene_caption' | 'action_event';
  model_id: string;
  start_ms: number;
  end_ms: number;
  caption: string | null;
  payload: Record<string, unknown>;
}

export interface StreamErrorDto {
  type: 'error';
  code: string;
  message: string;
  details: Record<string, unknown> | null;
}

export type StreamResponseDto = StreamCaptionDto | StreamSegmentBatchDto | StreamNoEventDto | StreamObservationDto | StreamErrorDto;
