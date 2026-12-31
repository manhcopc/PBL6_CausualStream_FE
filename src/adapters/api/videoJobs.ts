import { appConfig } from '@/infrastructure/config/appConfig';
import { ApiError, HttpClient } from '@/infrastructure/http/HttpClient';

const http = new HttpClient(appConfig.apiBaseUrl, appConfig.requestTimeoutMs);
const CHUNK_SIZE = 8 * 1024 * 1024;

export interface VideoJob {
  id: string;
  session_id: string;
  status: 'UPLOADING' | 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  total_bytes: number;
  uploaded_bytes: number;
  duration_ms: number | null;
  target_actions?: string[] | null;
  progress_ms: number;
  error: string | null;
  can_retry: boolean;
  file_deleted_at: string | null;
}

export type ReviewStatus = 'REVIEWED' | 'FAILED';

export interface AnalysisAction {
  id: string;
  caption: string;
  start_ms: number;
  end_ms: number;
  track_id: string | null;
  action_label?: string | null;
  live_action_label?: string | null;
  action_conf?: number | null;
  images: Array<{ id: string; timestamp_ms: number }>;
}

export interface AnalysisResults {
  job: VideoJob | null;
  items: Array<{
    id: string;
    start_ms: number;
    end_ms: number;
    status: string;
    action_ids: string[];
    summary_text?: string | null;
    summary_people?: Array<{
      track_id: number;
      actions: Array<{ action: string; t_sec: number }>;
    }> | null;
    review_status?: ReviewStatus | null;
    review_text?: string | null;
    review_changed?: number | null;
  }>;
  actions: Record<string, AnalysisAction>;
  provisional?: Array<{ id: string; at_ms: number; caption: string; track_id: string | null }>;
}

export const analysisResults = (sessionId: string, signal?: AbortSignal) =>
  http.request<AnalysisResults>(`/api/v1/sessions/${encodeURIComponent(sessionId)}/analysis-windows`, { signal });

export const evidenceImage = (sessionId: string, imageId: string, signal: AbortSignal) =>
  http.requestBlob(`/api/v1/sessions/${encodeURIComponent(sessionId)}/evidence/${encodeURIComponent(imageId)}`, { signal });

export const listVideoActions = (signal?: AbortSignal) =>
  http.request<{ items: Array<{ id: string; name: string }> }>('/api/v1/video-actions', { signal });

export async function uploadVideo(
  file: File, modelId: string, signal: AbortSignal, onProgress: (job: VideoJob) => void,
  existingJob?: VideoJob, targetActions?: string[],
) {
  let job = existingJob ?? await http.request<VideoJob>('/api/v1/video-jobs', {
    method: 'POST', signal, body: JSON.stringify({ model_id: modelId, total_bytes: file.size,
      ...(modelId === 'causal_edge_live' ? { target_actions: targetActions ?? [] } : {}) }),
  });
  if (job.status !== 'UPLOADING' || job.total_bytes !== file.size) {
    throw new Error('Tệp đã chọn không khớp với phiên tải lên.');
  }
  onProgress(job);
  const path = `/api/v1/video-jobs/${encodeURIComponent(job.id)}`;
  while (job.uploaded_bytes < file.size) {
    const offset = job.uploaded_bytes;
    const chunk = file.slice(offset, offset + CHUNK_SIZE);
    for (let attempt = 0; ; attempt++) {
      try {
        job = await http.request<VideoJob>(`${path}/chunk?offset=${offset}`, {
          method: 'PUT', signal, body: chunk, headers: { 'Content-Type': 'application/octet-stream' },
        }, 120_000);
        break;
      } catch (error) {
        if (signal.aborted || attempt >= 2 || !(error instanceof ApiError) ||
            (error.status !== 0 && error.status < 500)) throw error;
      }
    }
    if (job.uploaded_bytes <= offset) throw new Error('Backend chưa ghi nhận phần video vừa gửi.');
    onProgress(job);
  }
  return job;
}

export const getVideoJob = (id: string, signal?: AbortSignal) =>
  http.request<VideoJob>(`/api/v1/video-jobs/${encodeURIComponent(id)}`, { signal });

export const queueVideoJob = (id: string) =>
  http.request<VideoJob>(`/api/v1/video-jobs/${encodeURIComponent(id)}/queue`, { method: 'POST' });

export const retryVideo = (id: string) =>
  http.request<VideoJob>(`/api/v1/video-jobs/${encodeURIComponent(id)}/retry`, { method: 'POST' });
