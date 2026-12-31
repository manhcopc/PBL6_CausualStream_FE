import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PredictionEvent } from '@/domain/entities/analysis';
import { LiveEventFeed } from './LiveEventFeed';

describe('LiveEventFeed', () => {
  it('labels live events as Tham khảo (live), reviewed actions as Kết quả chính thức, and lists roster IDs', () => {
    const events: PredictionEvent[] = [
      {
        id: 'live-1',
        sessionId: 's1',
        timestamp: '00:05–00:08',
        seconds: 8,
        action: 'Sự kiện hành động',
        actionEn: 'action_event',
        confidence: 0.7,
        decision: 'SPEAK',
        message: 'Người E1 đang đứng',
        source: 'AI Service',
        description: 'action_event',
        subjectTrackId: 'E1',
        eventType: 'action_event',
        analysisPayload: { track_id: 'E1', action: 'standing' },
      },
      {
        id: 'rev-1',
        sessionId: 's1',
        timestamp: '00:05–00:08',
        seconds: 8,
        action: 'Sự kiện hành động',
        actionEn: 'action_event',
        confidence: 0.9,
        decision: 'SPEAK',
        message: 'Người E1 đang ngồi',
        source: 'AI Service',
        description: 'action_event',
        subjectTrackId: 'E1',
        eventType: 'action_event',
        analysisPayload: {
          track_id: 'E1',
          action: 'sitting',
          stage: 'reviewed',
          live_action: 'standing',
          changed: true,
        },
      },
    ];

    const html = renderToStaticMarkup(
      <LiveEventFeed
        events={events}
        latestEventId="live-1"
        feedQuery=""
        onFeedQueryChange={vi.fn()}
        trackFilter="ALL"
        onTrackFilterChange={vi.fn()}
        trackOptions={['E1', 'E3']}
        hasRoster
        reviewLane
        feedPage={1}
        onFeedPageChange={vi.fn()}
      />,
    );

    expect(html).toContain('Tham khảo (live)');
    expect(html).toContain('Kết quả chính thức');
    expect(html).toContain('Live ghi: standing → Kết quả chính thức: sitting');
    expect(html).toContain('Người E3');
  });

  it('omits the Tham khảo (live) badge by default when reviewLane is false', () => {
    const events: PredictionEvent[] = [
      {
        id: 'live-1',
        sessionId: 's2',
        timestamp: '00:05–00:08',
        seconds: 8,
        action: 'Phát mô tả mới',
        actionEn: 'Streaming caption',
        confidence: null,
        decision: 'SPEAK',
        message: 'Một người đang đi ngang qua.',
        source: 'AI Service',
        description: 'caption',
      },
    ];

    const html = renderToStaticMarkup(
      <LiveEventFeed
        events={events}
        latestEventId="live-1"
        feedQuery=""
        onFeedQueryChange={vi.fn()}
        trackFilter="ALL"
        onTrackFilterChange={vi.fn()}
        trackOptions={[]}
        hasRoster={false}
        feedPage={1}
        onFeedPageChange={vi.fn()}
      />,
    );

    expect(html).toContain('Một người đang đi ngang qua.');
    expect(html).not.toContain('Tham khảo (live)');
  });
});
