import { useMemo } from 'react';
import { Activity, Clock3, RotateCcw, Search } from 'lucide-react';
import type { PredictionEvent } from '@/domain/entities/analysis';
import { Button, Pill } from '@/presentation/components';
import { AnalysisEventDetails } from '@/presentation/components/AnalysisEventDetails';
import {
  formatActionDiff,
  isReviewedActionEvent,
  LIVE_REFERENCE_LABEL,
  OFFICIAL_RESULT_LABEL,
} from './reviewLabels';

const FEED_PAGE_SIZE = 20;

const decisionTone = (decision: 'WAIT' | 'SPEAK' | 'UPDATE'): 'green' | 'blue' | 'gray' => {
  if (decision === 'SPEAK') return 'green';
  if (decision === 'UPDATE') return 'blue';
  return 'gray';
};

const decisionText = (decision: 'WAIT' | 'SPEAK' | 'UPDATE'): string => {
  if (decision === 'SPEAK') return 'Phát mô tả';
  if (decision === 'UPDATE') return 'Cập nhật';
  return 'Đang quan sát';
};

export interface LiveEventFeedProps {
  events: readonly PredictionEvent[];
  latestEventId?: string;
  feedQuery: string;
  onFeedQueryChange: (query: string) => void;
  trackFilter: string;
  onTrackFilterChange: (track: string) => void;
  trackOptions: readonly string[];
  hasRoster: boolean;
  reviewLane?: boolean;
  feedPage: number;
  onFeedPageChange: (page: number) => void;
}

export function LiveEventFeed({
  events,
  latestEventId,
  feedQuery,
  onFeedQueryChange,
  trackFilter,
  onTrackFilterChange,
  trackOptions,
  hasRoster,
  reviewLane = false,
  feedPage,
  onFeedPageChange,
}: LiveEventFeedProps) {
  const normalizedQuery = feedQuery.trim().toLocaleLowerCase('vi');

  const filteredFeed = useMemo(() => {
    const newestFirst = [...events].reverse();
    return newestFirst.filter((event) => {
      if (trackFilter !== 'ALL' && event.subjectTrackId !== trackFilter) return false;
      if (!normalizedQuery) return true;
      return `${event.message} ${event.action} ${event.subjectTrackId ?? ''} ${event.timestamp}`
        .toLocaleLowerCase('vi')
        .includes(normalizedQuery);
    });
  }, [events, normalizedQuery, trackFilter]);

  const totalFeedPages = Math.max(1, Math.ceil(filteredFeed.length / FEED_PAGE_SIZE));
  const safeFeedPage = Math.min(feedPage, totalFeedPages);
  const pagedFeed = useMemo(
    () => filteredFeed.slice((safeFeedPage - 1) * FEED_PAGE_SIZE, safeFeedPage * FEED_PAGE_SIZE),
    [filteredFeed, safeFeedPage],
  );

  const selectOptions = useMemo(() => {
    if (trackFilter === 'ALL' || trackOptions.includes(trackFilter)) return trackOptions;
    return [...trackOptions, trackFilter];
  }, [trackFilter, trackOptions]);

  const showTrackSelect = selectOptions.length > 1 || (hasRoster && selectOptions.length > 0) || trackFilter !== 'ALL';
  const showToolbar = events.length > 0 || showTrackSelect;

  return (
    <>
      {showToolbar ? (
        <div className="live-feed-toolbar">
          <label className="search-box live-feed-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label="Tìm trong dòng sự kiện trực tiếp"
              placeholder="Tìm mô tả, hành động hoặc mã người..."
              value={feedQuery}
              onChange={(event) => onFeedQueryChange(event.target.value)}
            />
          </label>
          {showTrackSelect ? (
            <select
              aria-label="Lọc theo người"
              value={trackFilter}
              onChange={(event) => onTrackFilterChange(event.target.value)}
            >
              <option value="ALL">Tất cả người ({selectOptions.length})</option>
              {selectOptions.map((id) => (
                <option key={id} value={id}>Người {id}</option>
              ))}
            </select>
          ) : null}
        </div>
      ) : null}

      <div className="live-feed-scroll">
        {pagedFeed.length > 0 ? (
          <div className="live-feed-list">
            {pagedFeed.map((event) => {
              const reviewed = isReviewedActionEvent(event);
              const payload = event.analysisPayload;
              const actionDiff = reviewed
                ? formatActionDiff(
                    typeof payload?.live_action === 'string' ? payload.live_action : null,
                    typeof payload?.action === 'string' ? payload.action : null,
                  )
                : null;
              return (
                <article
                  key={event.id}
                  className={`live-feed-item ${event.id === latestEventId ? 'is-latest' : ''}`}
                >
                  <p className="live-feed-caption">{event.message}</p>
                  {actionDiff ? <p className="aw-action-diff">{actionDiff}</p> : null}
                  <div className="live-feed-meta">
                    <span><Clock3 size={13} aria-hidden="true" /> {event.timestamp}</span>
                    {reviewed ? (
                      <Pill tone="green">{OFFICIAL_RESULT_LABEL}</Pill>
                    ) : reviewLane ? (
                      <Pill tone="amber">{LIVE_REFERENCE_LABEL}</Pill>
                    ) : null}
                    <Pill tone={decisionTone(event.decision)}>{decisionText(event.decision)}</Pill>
                    {event.subjectTrackId ? <Pill tone="gray">Người {event.subjectTrackId}</Pill> : null}
                    {event.inferenceMs != null ? <small>{event.inferenceMs} ms</small> : null}
                  </div>
                  {event.eventType ? <AnalysisEventDetails event={event} compact /> : null}
                </article>
              );
            })}
          </div>
        ) : events.length > 0 || trackFilter !== 'ALL' || Boolean(normalizedQuery) ? (
          <div className="empty-cta-box compact-empty">
            <strong>Không có sự kiện khớp bộ lọc</strong>
            <p>Thử từ khóa khác hoặc xóa bộ lọc để xem toàn bộ dòng sự kiện.</p>
            <Button
              icon={RotateCcw}
              variant="secondary"
              onClick={() => { onFeedQueryChange(''); onTrackFilterChange('ALL'); }}
            >
              Xóa bộ lọc
            </Button>
          </div>
        ) : (
          <div className="empty-cta-box compact-empty">
            <Activity size={30} aria-hidden="true" />
            <strong>Chưa có sự kiện trực tiếp</strong>
            <p>Chọn mô hình, bật nguồn hình ảnh ở cột bên trái rồi bấm “Bắt đầu”. Mô tả mới nhất sẽ hiển thị liên tục tại đây.</p>
          </div>
        )}
      </div>

      {totalFeedPages > 1 ? (
        <div className="aw-pagination">
          <span>Trang {safeFeedPage} / {totalFeedPages} · {filteredFeed.length} sự kiện</span>
          <div className="aw-pagination-actions">
            <Button variant="secondary" disabled={safeFeedPage <= 1} onClick={() => onFeedPageChange(Math.max(1, safeFeedPage - 1))}>
              Trang trước
            </Button>
            <Button variant="secondary" disabled={safeFeedPage >= totalFeedPages} onClick={() => onFeedPageChange(Math.min(totalFeedPages, safeFeedPage + 1))}>
              Trang sau
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}
