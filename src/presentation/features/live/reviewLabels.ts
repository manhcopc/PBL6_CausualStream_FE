import type { RosterEntryDto, RosterStatus } from '@/adapters/api/contracts';
import type { AnalysisResults, ReviewStatus } from '@/adapters/api/videoJobs';
import type { PredictionEvent } from '@/domain/entities/analysis';

export const REVIEW_LANE_MODEL_ID = 'causal_edge_live';
export const LIVE_REFERENCE_LABEL = 'Tham khảo (live)';
export const OFFICIAL_RESULT_LABEL = 'Kết quả chính thức';
export const LIVE_REFERENCE_SUMMARY_LABEL = 'Bản tham khảo lúc live';
export const REVIEW_LANE_DISCLAIMER =
  'Live chỉ mang tính tham khảo. Hệ thống phân tích lại từng đoạn khoảng 1–2 phút trước rồi trả kết quả chính thức.';

export function sessionHasReviewLane(
  session?: { modelId?: string | null; modelVersion?: string | null } | null,
): boolean {
  if (!session) return false;
  const id = session.modelId?.trim();
  if (id) return id === REVIEW_LANE_MODEL_ID;
  const version = session.modelVersion?.trim() ?? '';
  return version === REVIEW_LANE_MODEL_ID || version.startsWith(`${REVIEW_LANE_MODEL_ID}:`);
}

export function formatMinuteSecond(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
}

export function rosterStatusBadge(status: RosterStatus): { label: string; tone: 'green' | 'amber' | 'gray' } {
  if (status === 'visible') return { label: 'Đang thấy', tone: 'green' };
  if (status === 'occluded') return { label: 'Tạm khuất', tone: 'amber' };
  return { label: 'Đã rời khung', tone: 'gray' };
}

export function partitionRoster(roster?: readonly RosterEntryDto[] | null): {
  active: RosterEntryDto[];
  left: RosterEntryDto[];
} {
  const active: RosterEntryDto[] = [];
  const left: RosterEntryDto[] = [];
  if (!roster) return { active, left };
  for (const entry of roster) {
    if (entry.status === 'left') left.push(entry);
    else active.push(entry);
  }
  return { active, left };
}

export function isWindowReviewCaption(event: PredictionEvent): boolean {
  return event.eventType === 'scene_caption' && event.analysisPayload?.source === 'window_review_v1';
}

export function isReviewedActionEvent(event: PredictionEvent): boolean {
  return event.eventType === 'action_event' && event.analysisPayload?.stage === 'reviewed';
}

export function isReviewLaneEvent(event: PredictionEvent): boolean {
  return isWindowReviewCaption(event) || isReviewedActionEvent(event);
}

export function filterLiveFeedEvents(events: readonly PredictionEvent[]): PredictionEvent[] {
  return events.filter((event) => !isWindowReviewCaption(event));
}

export function latestLivePrediction(events: readonly PredictionEvent[]): PredictionEvent | undefined {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    if (!isReviewLaneEvent(events[index])) return events[index];
  }
  return undefined;
}

export function latestLiveCaptionsByPerson(events: readonly PredictionEvent[]): Map<string, PredictionEvent> {
  const map = new Map<string, PredictionEvent>();
  for (const event of events) {
    if (isReviewLaneEvent(event)) continue;
    if (event.subjectTrackId != null) {
      map.set(`${event.subjectTrackId}:${event.subjectGeneration ?? 0}`, event);
    }
  }
  return map;
}

export function collectTrackOptions(
  events: readonly PredictionEvent[],
  roster?: readonly RosterEntryDto[] | null,
): string[] {
  const ids = new Set<string>();
  if (roster) {
    for (const entry of roster) {
      if (entry.track_id) ids.add(entry.track_id);
    }
  }
  for (const event of events) {
    if (isWindowReviewCaption(event)) continue;
    if (event.subjectTrackId) ids.add(event.subjectTrackId);
  }
  return [...ids];
}

export function formatActionLabel(label: string | null | undefined): string {
  const trimmed = label?.trim() ?? '';
  if (!trimmed || trimmed.toLowerCase() === 'unknown') return 'chưa rõ';
  const readable = trimmed.replace(/^person_/i, '').replace(/_+/g, ' ').trim();
  return !readable || readable.toLowerCase() === 'unknown' ? 'chưa rõ' : readable;
}

export function formatActionDiff(
  liveLabel: string | null | undefined,
  officialLabel: string | null | undefined,
): string | null {
  const trimmedLive = liveLabel?.trim() ?? '';
  if (!trimmedLive) return null;
  const normalizedLive = trimmedLive.toLowerCase();
  const normalizedOfficial = (officialLabel?.trim() ?? '').toLowerCase() || 'unknown';
  if (normalizedLive === normalizedOfficial) return null;
  return `Live ghi: ${formatActionLabel(trimmedLive)} → ${OFFICIAL_RESULT_LABEL}: ${formatActionLabel(officialLabel)}`;
}

export function windowReviewBadge(
  status: ReviewStatus | null | undefined,
): { label: string; tone: 'green' | 'amber' | 'red' } {
  if (status === 'REVIEWED') return { label: OFFICIAL_RESULT_LABEL, tone: 'green' };
  if (status === 'FAILED') return { label: 'Chưa phân tích lại được, chỉ có bản tham khảo', tone: 'red' };
  return { label: 'Chờ phân tích lại', tone: 'amber' };
}

export function formatReviewChanged(count: number | null | undefined): string | null {
  if (typeof count !== 'number' || !Number.isFinite(count) || count <= 0) return null;
  return `Đã sửa ${count} hành động so với live`;
}

export function hasReviewData(results: AnalysisResults): boolean {
  return results.items.some((item) => (
    item.review_status === 'REVIEWED'
    || item.review_status === 'FAILED'
    || Boolean(item.review_text)
    || (typeof item.review_changed === 'number' && item.review_changed > 0)
  )) || Object.values(results.actions).some((action) => Boolean(action.live_action_label?.trim()));
}
