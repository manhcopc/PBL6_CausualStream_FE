import { describe, expect, it } from 'vitest';
import type { RosterEntryDto } from '@/adapters/api/contracts';
import type { AnalysisResults } from '@/adapters/api/videoJobs';
import type { PredictionEvent } from '@/domain/entities/analysis';
import {
  collectTrackOptions,
  filterLiveFeedEvents,
  formatActionDiff,
  formatActionLabel,
  formatMinuteSecond,
  formatReviewChanged,
  hasReviewData,
  isReviewedActionEvent,
  isWindowReviewCaption,
  latestLiveCaptionsByPerson,
  latestLivePrediction,
  partitionRoster,
  rosterStatusBadge,
  sessionHasReviewLane,
  windowReviewBadge,
} from './reviewLabels';

const makeEvent = (overrides: Partial<PredictionEvent> = {}): PredictionEvent => ({
  id: 'ev-1',
  sessionId: 's-1',
  timestamp: '00:10',
  seconds: 10,
  action: 'Sự kiện hành động',
  actionEn: 'action_event',
  confidence: 0.8,
  decision: 'SPEAK',
  message: 'Người E1 đang đi bộ.',
  source: 'AI Service',
  description: 'action_event',
  subjectTrackId: 'E1',
  subjectGeneration: 0,
  eventType: 'action_event',
  analysisPayload: { track_id: 'E1', action: 'walking' },
  ...overrides,
});

describe('reviewLabels helpers', () => {
  it('formats mm:ss timestamps cleanly', () => {
    expect(formatMinuteSecond(0)).toBe('00:00');
    expect(formatMinuteSecond(5_400)).toBe('00:05');
    expect(formatMinuteSecond(125_000)).toBe('02:05');
    expect(formatMinuteSecond(-500)).toBe('00:00');
  });

  it('maps roster status pills and partitions active vs left people', () => {
    expect(rosterStatusBadge('visible')).toEqual({ label: 'Đang thấy', tone: 'green' });
    expect(rosterStatusBadge('occluded')).toEqual({ label: 'Tạm khuất', tone: 'amber' });
    expect(rosterStatusBadge('left')).toEqual({ label: 'Đã rời khung', tone: 'gray' });

    const roster: RosterEntryDto[] = [
      { track_id: 'E1', status: 'visible', first_seen_ms: 1000, last_seen_ms: 5000 },
      { track_id: 'E2', status: 'left', first_seen_ms: 2000, last_seen_ms: 4000 },
      { track_id: 'E3', status: 'occluded', first_seen_ms: 3000, last_seen_ms: 4500 },
    ];
    const parts = partitionRoster(roster);
    expect(parts.active.map((entry) => entry.track_id)).toEqual(['E1', 'E3']);
    expect(parts.left.map((entry) => entry.track_id)).toEqual(['E2']);
  });

  it('hides window_review_v1 scene captions and keeps review events out of current live prediction', () => {
    const livePerson = makeEvent({ id: 'live-1', seconds: 10, message: 'Live E1 đi bộ' });
    const reviewAction = makeEvent({
      id: 'rev-act-1',
      seconds: 12,
      message: 'Reviewed E1 ngồi',
      analysisPayload: { track_id: 'E1', action: 'sitting', stage: 'reviewed', live_action: 'walking', changed: true },
    });
    const reviewWindow = makeEvent({
      id: 'rev-win-1',
      seconds: 15,
      subjectTrackId: null,
      eventType: 'scene_caption',
      message: 'Tóm tắt chính thức 00:00-00:15',
      analysisPayload: { source: 'window_review_v1', status: 'REVIEWED', n_people: 1, n_changed: 1, n_unclear: 0 },
    });
    const ordinaryScene = makeEvent({
      id: 'scene-1',
      seconds: 11,
      subjectTrackId: null,
      eventType: 'scene_caption',
      message: 'Mô tả cảnh live',
      analysisPayload: { source: 'live_scene' },
    });

    const events = [livePerson, ordinaryScene, reviewAction, reviewWindow];
    expect(isWindowReviewCaption(reviewWindow)).toBe(true);
    expect(isWindowReviewCaption(ordinaryScene)).toBe(false);
    expect(isReviewedActionEvent(reviewAction)).toBe(true);
    expect(isReviewedActionEvent(livePerson)).toBe(false);

    expect(filterLiveFeedEvents(events).map((e) => e.id)).toEqual(['live-1', 'scene-1', 'rev-act-1']);
    expect(latestLivePrediction(events)?.id).toBe('scene-1');
    expect(latestLiveCaptionsByPerson(events).get('E1:0')?.id).toBe('live-1');
  });

  it('collects deduplicated track IDs from both roster and live events', () => {
    const roster: RosterEntryDto[] = [
      { track_id: 'E3', status: 'visible', first_seen_ms: 0, last_seen_ms: 1000 },
      { track_id: 'E1', status: 'left', first_seen_ms: 0, last_seen_ms: 500 },
    ];
    const events = [
      makeEvent({ id: 'a', subjectTrackId: 'E1' }),
      makeEvent({ id: 'b', subjectTrackId: 'E2' }),
      makeEvent({
        id: 'c',
        subjectTrackId: 'E9',
        eventType: 'scene_caption',
        analysisPayload: { source: 'window_review_v1' },
      }),
    ];
    expect(collectTrackOptions(events, roster)).toEqual(['E3', 'E1', 'E2']);
  });

  it('enables the review lane only for causal_edge_live sessions', () => {
    expect(sessionHasReviewLane(null)).toBe(false);
    expect(sessionHasReviewLane(undefined)).toBe(false);
    expect(sessionHasReviewLane({ modelId: 'causal_edge_live', modelVersion: 'causal_edge_live:cuda' })).toBe(true);
    expect(sessionHasReviewLane({ modelId: null, modelVersion: 'causal_edge_live' })).toBe(true);
    expect(sessionHasReviewLane({ modelId: null, modelVersion: 'causal_edge_live:cpu' })).toBe(true);
    expect(sessionHasReviewLane({ modelId: 'scratch110k', modelVersion: 'scratch110k:cpu' })).toBe(false);
    expect(sessionHasReviewLane({ modelId: 'openai', modelVersion: 'openai:gpt-4o-mini' })).toBe(false);
    expect(sessionHasReviewLane({ modelId: null, modelVersion: 'causal_edge_live_v2' })).toBe(false);
    expect(sessionHasReviewLane({ modelId: 'scratch110k', modelVersion: 'causal_edge_live' })).toBe(false);
  });

  it('formats action labels readably and diffs using raw labels with unknown mapped to chưa rõ', () => {
    expect(formatActionLabel('unknown')).toBe('chưa rõ');
    expect(formatActionLabel('UNKNOWN')).toBe('chưa rõ');
    expect(formatActionLabel('person_unknown')).toBe('chưa rõ');
    expect(formatActionLabel('   ')).toBe('chưa rõ');
    expect(formatActionLabel(null)).toBe('chưa rõ');
    expect(formatActionLabel('walking')).toBe('walking');
    expect(formatActionLabel('person_picks_up_object')).toBe('picks up object');
    expect(formatActionLabel('PERSON_sits_down')).toBe('sits down');
    expect(formatActionLabel('picks_up_object')).toBe('picks up object');

    expect(formatActionDiff('unknown', 'person_picks_up_object')).toBe(
      'Live ghi: chưa rõ → Kết quả chính thức: picks up object',
    );
    expect(formatActionDiff('person_picks_up_object', 'unknown')).toBe(
      'Live ghi: picks up object → Kết quả chính thức: chưa rõ',
    );
    expect(formatActionDiff('person_picks_up_object', 'person_puts_down_object')).toBe(
      'Live ghi: picks up object → Kết quả chính thức: puts down object',
    );
    expect(formatActionDiff('person_picks_up_object', 'person_picks_up_object')).toBeNull();
    expect(formatActionDiff('person_picks_up_object', 'picks_up_object')).toBe(
      'Live ghi: picks up object → Kết quả chính thức: picks up object',
    );
    expect(formatActionDiff('unknown', 'unknown')).toBeNull();
    expect(formatActionDiff('unknown', null)).toBeNull();
    expect(formatActionDiff(null, 'walking')).toBeNull();
    expect(formatActionDiff(undefined, 'walking')).toBeNull();
  });

  it('maps window review status badges, changed counts, and detects presence of review data', () => {
    expect(windowReviewBadge('REVIEWED')).toEqual({ label: 'Kết quả chính thức', tone: 'green' });
    expect(windowReviewBadge(null)).toEqual({ label: 'Chờ phân tích lại', tone: 'amber' });
    expect(windowReviewBadge(undefined)).toEqual({ label: 'Chờ phân tích lại', tone: 'amber' });
    expect(windowReviewBadge('FAILED')).toEqual({
      label: 'Chưa phân tích lại được, chỉ có bản tham khảo',
      tone: 'red',
    });

    expect(formatReviewChanged(2)).toBe('Đã sửa 2 hành động so với live');
    expect(formatReviewChanged(0)).toBeNull();
    expect(formatReviewChanged(null)).toBeNull();

    const plainResults: AnalysisResults = {
      job: null,
      items: [{
        id: 'w1', start_ms: 0, end_ms: 15000, status: 'CLOSED', action_ids: ['a1'],
        summary_text: 'Live summary', review_status: null, review_text: null, review_changed: null,
      }],
      actions: {
        a1: {
          id: 'a1', caption: 'Đi bộ', start_ms: 0, end_ms: 5000, track_id: 'E1',
          action_label: 'walking', live_action_label: null, images: [],
        },
      },
    };
    expect(hasReviewData(plainResults)).toBe(false);
    expect(hasReviewData({
      ...plainResults,
      items: [{ ...plainResults.items[0], review_status: 'REVIEWED' }],
    })).toBe(true);
    expect(hasReviewData({
      ...plainResults,
      actions: { a1: { ...plainResults.actions.a1, live_action_label: 'unknown' } },
    })).toBe(true);
  });
});
