import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AnalysisResults } from '@/adapters/api/videoJobs';
import { AnalysisWindows } from './AnalysisWindows';

const baseResults: AnalysisResults = {
  job: null,
  items: [
    {
      id: 'w1',
      start_ms: 0,
      end_ms: 15_000,
      status: 'CLOSED',
      action_ids: ['a1', 'a2'],
      summary_text: 'Tóm tắt live đoạn 1',
      review_status: 'REVIEWED',
      review_text: 'Tóm tắt chính thức đoạn 1',
      review_changed: 1,
    },
    {
      id: 'w2',
      start_ms: 15_000,
      end_ms: 30_000,
      status: 'CLOSED',
      action_ids: ['a3'],
      summary_text: 'Tóm tắt live đoạn 2',
      review_status: null,
      review_text: null,
      review_changed: null,
    },
    {
      id: 'w3',
      start_ms: 30_000,
      end_ms: 45_000,
      status: 'CLOSED',
      action_ids: [],
      summary_text: 'Tóm tắt live đoạn 3',
      review_status: 'FAILED',
      review_text: null,
      review_changed: null,
    },
  ],
  actions: {
    a1: {
      id: 'a1',
      caption: 'Người E1 đang ngồi',
      start_ms: 1_000,
      end_ms: 5_000,
      track_id: 'E1',
      action_label: 'sitting',
      live_action_label: 'unknown',
      images: [],
    },
    a2: {
      id: 'a2',
      caption: 'Người E10 đang đi bộ',
      start_ms: 6_000,
      end_ms: 10_000,
      track_id: 'E10',
      action_label: 'walking',
      live_action_label: 'walking',
      images: [],
    },
    a3: {
      id: 'a3',
      caption: 'Người E2 đang cầm túi',
      start_ms: 16_000,
      end_ms: 20_000,
      track_id: 'E2',
      action_label: 'carrying',
      live_action_label: null,
      images: [],
    },
  },
};

describe('AnalysisWindows review lane and trackId filter', () => {
  it('renders review disclaimer, official-first text, reference summary, status pills, and action diffs on live sessions', () => {
    const html = renderToStaticMarkup(
      <AnalysisWindows sessionId="s-live" results={baseResults} reviewLane />,
    );

    expect(html).toContain(
      'Live chỉ mang tính tham khảo. Hệ thống phân tích lại từng đoạn khoảng 1–2 phút trước rồi trả kết quả chính thức.',
    );
    expect(html).toContain('Kết quả chính thức');
    expect(html).toContain('Chờ phân tích lại');
    expect(html).toContain('Chưa phân tích lại được, chỉ có bản tham khảo');
    expect(html).toContain('Đã sửa 1 hành động so với live');
    expect(html).toContain('Bản tham khảo lúc live');
    expect(html).toContain('Live ghi: chưa rõ → Kết quả chính thức: sitting');
    expect(html).not.toContain('Live ghi: walking →');
    expect(html).not.toContain('100%');

    const officialIndex = html.indexOf('Tóm tắt chính thức đoạn 1');
    const referenceIndex = html.indexOf('Tóm tắt live đoạn 1');
    expect(officialIndex).toBeGreaterThan(-1);
    expect(referenceIndex).toBeGreaterThan(officialIndex);
  });

  it('filters actions and windows by exact track_id when trackId is provided', () => {
    const html = renderToStaticMarkup(
      <AnalysisWindows sessionId="s-live" results={baseResults} reviewLane trackId="E1" />,
    );

    expect(html).toContain('Người E1 đang ngồi');
    expect(html).not.toContain('Người E10 đang đi bộ');
    expect(html).not.toContain('Người E2 đang cầm túi');
    expect(html).not.toContain('Tóm tắt live đoạn 2');
    expect(html).not.toContain('Tóm tắt live đoạn 3');
  });

  it('keeps uploaded video and old sessions unchanged when reviewLane is false and no review fields exist', () => {
    const plainResults: AnalysisResults = {
      job: null,
      items: [{
        id: 'w1',
        start_ms: 0,
        end_ms: 15_000,
        status: 'CLOSED',
        action_ids: ['a1'],
        summary_text: 'Cảnh văn phòng',
      }],
      actions: {
        a1: {
          id: 'a1',
          caption: 'Người E1 đang đi bộ',
          start_ms: 0,
          end_ms: 5_000,
          track_id: 'E1',
          action_label: 'walking',
          images: [],
        },
      },
    };

    const html = renderToStaticMarkup(
      <AnalysisWindows sessionId="s-video" results={plainResults} />,
    );

    expect(html).not.toContain('Live chỉ mang tính tham khảo');
    expect(html).not.toContain('Kết quả chính thức');
    expect(html).not.toContain('Chờ phân tích lại');
    expect(html).not.toContain('Bản tham khảo lúc live');
    expect(html).toContain('Người E1 đang đi bộ');
  });

  it('surfaces live-vs-official action diffs in History when review fields are present without reviewLane', () => {
    const html = renderToStaticMarkup(
      <AnalysisWindows sessionId="s-history" results={baseResults} />,
    );

    expect(html).not.toContain('Live chỉ mang tính tham khảo');
    expect(html).toContain('Live ghi: chưa rõ → Kết quả chính thức: sitting');
  });
});
