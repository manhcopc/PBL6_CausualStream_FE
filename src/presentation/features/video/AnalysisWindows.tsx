import { contains, nearestImage, overlaps, windowAt, type Interval } from './evidenceTime';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft, ChevronRight, Clock3, Image as ImageIcon, Layers, ListFilter,
  Play, RefreshCw, RotateCcw, Search, X, ZoomIn, ZoomOut,
} from 'lucide-react';
import { analysisResults, evidenceImage, retryVideo, type AnalysisResults, type VideoJob } from '@/adapters/api/videoJobs';
import { Button, Pill } from '@/presentation/components';
import {
  formatActionDiff,
  formatActionLabel,
  formatReviewChanged,
  hasReviewData,
  LIVE_REFERENCE_LABEL,
  LIVE_REFERENCE_SUMMARY_LABEL,
  OFFICIAL_RESULT_LABEL,
  REVIEW_LANE_DISCLAIMER,
  windowReviewBadge,
} from '@/presentation/features/live/reviewLabels';

const PAGE_SIZE = 20;
const HOUR_MS = 60 * 60 * 1000;
const QUARTER_HOUR_MS = 15 * 60 * 1000;

const statuses: Record<VideoJob['status'], string> = {
  UPLOADING: 'Đang tải video lên',
  QUEUED: 'Đang chờ AI xử lý',
  PROCESSING: 'Đang phân tích video',
  COMPLETED: 'Hoàn tất phân tích',
  FAILED: 'Phiên gặp lỗi',
};

const statusTone: Record<VideoJob['status'], 'blue' | 'amber' | 'green' | 'red'> = {
  UPLOADING: 'blue',
  QUEUED: 'amber',
  PROCESSING: 'blue',
  COMPLETED: 'green',
  FAILED: 'red',
};

export function useAnalysisWindows(sessionId: string | undefined, watch = false) {
  const [results, setResults] = useState<AnalysisResults | null>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);
  const [forceWatch, setForceWatch] = useState(false);

  const reload = useCallback((shouldWatch = false) => {
    if (shouldWatch) setForceWatch(true);
    setReloadCount((count) => count + 1);
  }, []);

  useEffect(() => {
    setForceWatch(false);
  }, [sessionId]);

  useEffect(() => {
    setError('');
    if (!sessionId) {
      setResults(null);
      setIsLoading(false);
      return;
    }
    const controller = new AbortController();
    let timer: number | undefined;
    let firstLoad = true;
    setIsLoading(true);
    const load = async () => {
      let again = watch || forceWatch;
      try {
        const snapshot = await analysisResults(sessionId, controller.signal);
        if (controller.signal.aborted) return;
        setResults(snapshot);
        setError('');
        if (snapshot.job?.status === 'COMPLETED' || snapshot.job?.status === 'FAILED') {
          again = false;
          setForceWatch(false);
        }
      } catch (failure) {
        if (!controller.signal.aborted) {
          setError(failure instanceof Error ? failure.message : 'Không tải được kết quả phân tích.');
        }
      } finally {
        if (firstLoad && !controller.signal.aborted) {
          firstLoad = false;
          setIsLoading(false);
        }
      }
      if (again && !controller.signal.aborted) timer = window.setTimeout(load, 2500);
    };
    void load();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [sessionId, watch, forceWatch, reloadCount]);

  return { results, error, isLoading, reload };
}

function timestamp(ms: number, forceHours = false) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0 || forceHours) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function parseTimeInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^(?:[0-9]+:)?[0-9]+:[0-5]?[0-9]$/.test(trimmed)) return null;
  const parts = trimmed.split(':').map((part) => Number(part));
  if (parts.some((value) => !Number.isFinite(value) || value < 0)) return null;
  if (parts.length === 2) return (parts[0] * 60 + parts[1]) * 1000;
  if (parts.length === 3 && parts[1] < 60) return (parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000;
  return null;
}

interface EvidenceSlide {
  actionId: string;
  imageId: string;
  timestampMs: number;
  actionStartMs: number;
  actionEndMs: number;
  caption: string;
  trackId: string | null;
}

function EvidenceLightbox({
  sessionId,
  slides,
  index,
  forceHours,
  onChangeIndex,
  onClose,
}: {
  sessionId: string;
  slides: EvidenceSlide[];
  index: number;
  forceHours: boolean;
  onChangeIndex: (nextIndex: number) => void;
  onClose: () => void;
}) {
  const slide = slides[index];
  const [zoom, setZoom] = useState(1);
  const [url, setUrl] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const hasPrev = index > 0;
  const hasNext = index < slides.length - 1;
  const goPrev = useCallback(() => {
    if (index > 0) onChangeIndex(index - 1);
  }, [index, onChangeIndex]);
  const goNext = useCallback(() => {
    if (index < slides.length - 1) onChangeIndex(index + 1);
  }, [index, onChangeIndex, slides.length]);
  const zoomIn = () => setZoom((value) => Math.min(3, Number((value + 0.25).toFixed(2))));
  const zoomOut = () => setZoom((value) => Math.max(0.5, Number((value - 0.25).toFixed(2))));
  const resetZoom = () => setZoom(1);

  useEffect(() => {
    if (!slide) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    setLoading(true);
    setFailed(false);
    setUrl(undefined);
    evidenceImage(sessionId, slide.imageId, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [sessionId, slide]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      else if (event.key === 'ArrowLeft') goPrev();
      else if (event.key === 'ArrowRight') goNext();
      else if (event.key === '+' || event.key === '=') zoomIn();
      else if (event.key === '-') zoomOut();
      else if (event.key === '0') resetZoom();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [goNext, goPrev, onClose]);

  if (!slide) return null;
  const timeLabel = timestamp(slide.timestampMs, forceHours);
  const rangeLabel = `${timestamp(slide.actionStartMs, forceHours)} – ${timestamp(slide.actionEndMs, forceHours)}`;

  return createPortal(
    <div
      className="lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Ảnh minh chứng ${timeLabel}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="lightbox-dialog">
        <div className="lightbox-header">
          <div className="lightbox-title">
            <Clock3 size={16} aria-hidden="true" />
            <strong>Ảnh chụp lúc {timeLabel}</strong>
            {slide.trackId ? <span className="lightbox-meta-pill">Người {slide.trackId}</span> : null}
            {slides.length > 1 ? (
              <span className="lightbox-counter" aria-live="polite">{index + 1} / {slides.length}</span>
            ) : null}
          </div>
          <div className="lightbox-controls">
            {slides.length > 1 ? (
              <div className="lightbox-nav-group">
                <button
                  type="button"
                  className="lightbox-btn"
                  onClick={goPrev}
                  disabled={!hasPrev}
                  aria-label="Minh chứng trước"
                  title="Ảnh trước (←)"
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                  <span>Trước</span>
                </button>
                <button
                  type="button"
                  className="lightbox-btn"
                  onClick={goNext}
                  disabled={!hasNext}
                  aria-label="Minh chứng tiếp theo"
                  title="Ảnh sau (→)"
                >
                  <span>Sau</span>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </div>
            ) : null}
            <button
              type="button"
              className="lightbox-btn"
              onClick={zoomOut}
              disabled={zoom <= 0.5}
              aria-label="Thu nhỏ ảnh"
              title="Thu nhỏ (-)"
            >
              <ZoomOut size={18} aria-hidden="true" />
              <span>Thu nhỏ</span>
            </button>
            <span className="lightbox-zoom-label" aria-live="polite">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              className="lightbox-btn"
              onClick={zoomIn}
              disabled={zoom >= 3}
              aria-label="Phóng to ảnh"
              title="Phóng to (+)"
            >
              <ZoomIn size={18} aria-hidden="true" />
              <span>Phóng to</span>
            </button>
            <button
              type="button"
              className="lightbox-btn"
              onClick={resetZoom}
              disabled={zoom === 1}
              aria-label="Đặt lại kích thước gốc"
              title="Đặt lại 100% (0)"
            >
              <RotateCcw size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="lightbox-btn lightbox-close"
              onClick={onClose}
              aria-label="Đóng cửa sổ xem ảnh"
              title="Đóng (Esc)"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="lightbox-stage">
          {url ? (
            <img
              src={url}
              alt={slide.caption}
              className="lightbox-image"
              style={{ width: `${zoom * 100}%` }}
            />
          ) : (
            <div className="lightbox-stage-message">
              {failed ? 'Không tải được ảnh minh chứng.' : loading ? 'Đang tải ảnh minh chứng…' : ''}
            </div>
          )}
        </div>
        <div className="lightbox-caption-bar">
          <p className="lightbox-caption-text">{slide.caption}</p>
          <span className="lightbox-caption-range">
            <Clock3 size={14} aria-hidden="true" /> {rangeLabel}
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function AnalysisWindows({
  sessionId,
  results,
  currentTimeMs,
  activeActionId,
  trackId,
  reviewLane = false,
  onSeek,
  onRetry,
}: {
  sessionId: string;
  results: AnalysisResults;
  currentTimeMs?: number;
  activeActionId?: string | null;
  trackId?: string | null;
  reviewLane?: boolean;
  onSeek?: (ms: number, actionId?: string) => void;
  onRetry?: (job: VideoJob) => void;
}) {
  const { items, actions, job } = results;
  const provisional = job?.status === 'COMPLETED' ? [] : (results.provisional ?? []);
  const showReviewLane = useMemo(() => Boolean(reviewLane || hasReviewData(results)), [reviewLane, results]);
  const [viewMode, setViewMode] = useState<'actions' | 'windows'>(
    reviewLane && (items.length > 0 || Object.keys(actions).length === 0) ? 'windows' : 'actions',
  );
  const [onlyMatches, setOnlyMatches] = useState(true);
  const [expandWindows, setExpandWindows] = useState(true);
  const [selectedBucket, setSelectedBucket] = useState<number | null>(null);
  const [filter, setFilter] = useState('');
  const [jumpInput, setJumpInput] = useState('');
  const [targetMs, setTargetMs] = useState<number | null>(null);
  const [previewWindow, setPreviewWindow] = useState<Interval | null>(null);
  const [jumpNotice, setJumpNotice] = useState('');
  const [page, setPage] = useState(1);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState('');
  const [previewId, setPreviewId] = useState<string | null>(null);
  const query = filter.trim().toLocaleLowerCase('vi');

  const maxMs = useMemo(() => {
    let max = job?.duration_ms ?? job?.progress_ms ?? 0;
    for (const item of items) {
      if (item.end_ms > max) max = item.end_ms;
    }
    for (const action of Object.values(actions)) {
      if (action.end_ms > max) max = action.end_ms;
    }
    return max;
  }, [actions, items, job]);

  const forceHours = maxMs >= HOUR_MS;
  const bucketSizeMs = maxMs >= HOUR_MS ? HOUR_MS : maxMs > QUARTER_HOUR_MS ? QUARTER_HOUR_MS : 0;

  const uniqueActions = useMemo(() => (
    Object.values(actions).sort((a, b) => a.start_ms - b.start_ms || a.end_ms - b.end_ms)
  ), [actions]);

  const buckets = useMemo(() => {
    if (!bucketSizeMs) return [];
    const bucketCount = Math.max(1, Math.ceil(maxMs / bucketSizeMs));
    const counts = new Array<number>(bucketCount).fill(0);
    for (const action of uniqueActions) {
      const idx = Math.min(bucketCount - 1, Math.max(0, Math.floor(action.start_ms / bucketSizeMs)));
      const last = Math.min(bucketCount - 1, Math.floor((action.end_ms - 1) / bucketSizeMs));
      for (let i = idx; i <= Math.max(idx, last); i++) counts[i] += 1;
    }
    return counts.map((count, index) => ({
      index,
      startMs: index * bucketSizeMs,
      endMs: Math.min(maxMs, (index + 1) * bucketSizeMs),
      actionCount: count,
    }));
  }, [bucketSizeMs, maxMs, uniqueActions]);

  const timeScope = useMemo(() => {
    if (targetMs !== null) return windowAt(targetMs);
    const bucket = selectedBucket === null ? undefined : buckets[selectedBucket];
    return bucket ? { start_ms: bucket.startMs, end_ms: bucket.endMs } : null;
  }, [targetMs, selectedBucket, buckets]);

  const filteredActions = useMemo(() => uniqueActions.filter((action) => {
    if (trackId && action.track_id !== trackId) return false;
    if (targetMs !== null && !contains(action, targetMs)) return false;
    if (timeScope && !overlaps(action, timeScope.start_ms, timeScope.end_ms)) return false;
    if (!query) return true;
    return [action.caption, action.track_id ?? ''].some((text) => text.toLocaleLowerCase('vi').includes(query));
  }), [timeScope, targetMs, trackId, query, uniqueActions]);

  const filteredWindows = useMemo(() => items.flatMap((item) => {
    if (targetMs !== null && !contains(item, targetMs)) return [];
    if (timeScope && !overlaps(item, timeScope.start_ms, timeScope.end_ms)) return [];
    const validIds = item.action_ids.filter((id) => {
      const action = actions[id];
      if (!action) return false;
      if (trackId && action.track_id !== trackId) return false;
      if (targetMs !== null && !contains(action, targetMs)) return false;
      return true;
    });
    const matches = query
      ? validIds.filter((id) => {
          const action = actions[id];
          return [action.caption, action.track_id ?? ''].some((text) => text.toLocaleLowerCase('vi').includes(query));
        })
      : validIds;
    if (trackId && matches.length === 0) return [];
    const summaryMatches = Boolean(
      item.summary_text?.toLocaleLowerCase('vi').includes(query)
      || item.review_text?.toLocaleLowerCase('vi').includes(query),
    );
    if (query && !matches.length && !summaryMatches) return [];
    if (onlyMatches && matches.length === 0 && !item.summary_text && !item.review_text) return [];
    return [{ item, matches }];
  }), [actions, timeScope, items, onlyMatches, query, targetMs, trackId]);

  const slideScope = previewWindow ?? timeScope;
  const evidenceSlides = useMemo<EvidenceSlide[]>(() => (
    filteredActions.flatMap((action) => action.images.filter((image) => !slideScope || contains(slideScope, image.timestamp_ms)).map((image) => ({
      actionId: action.id,
      imageId: image.id,
      timestampMs: image.timestamp_ms,
      actionStartMs: action.start_ms,
      actionEndMs: action.end_ms,
      caption: action.caption,
      trackId: action.track_id,
    })))
  ), [filteredActions, slideScope]);

  useEffect(() => {
    setPage(1);
    setPreviewId(null);
    setPreviewWindow(null);
  }, [viewMode, onlyMatches, selectedBucket, query, targetMs, trackId]);

  const activeSlideIndex = previewId ? evidenceSlides.findIndex((slide) => slide.imageId === previewId) : -1;
  const totalItems = viewMode === 'actions' ? filteredActions.length : filteredWindows.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pagedActions = filteredActions.slice(pageStart, pageStart + PAGE_SIZE);
  const pagedWindows = filteredWindows.slice(pageStart, pageStart + PAGE_SIZE);

  const retry = async () => {
    if (!job || retrying) return;
    setRetrying(true);
    setRetryError('');
    try {
      onRetry?.(await retryVideo(job.id));
    } catch (failure) {
      setRetryError(failure instanceof Error ? failure.message : 'Không thể thử lại phiên này.');
    } finally {
      setRetrying(false);
    }
  };

  const handleJump = () => {
    const targetMs = parseTimeInput(jumpInput);
    if (targetMs === null) {
      setJumpNotice('Nhập mốc thời gian dạng mm:ss hoặc hh:mm:ss (ví dụ 12:30 hoặc 01:45:00).');
      return;
    }
    if (targetMs >= maxMs) {
      setJumpNotice('Mốc này nằm ngoài thời gian đã phân tích.');
      return;
    }
    setJumpNotice('');
    setTargetMs(targetMs);
    setSelectedBucket(null);
    setPage(1);
    setExpandWindows(true);
    onSeek?.(targetMs);
  };

  const selectBucket = (index: number | null) => {
    setSelectedBucket(index);
    setTargetMs(null);
    setJumpInput('');
    setJumpNotice('');
  };

  const progress = job?.duration_ms
    ? Math.min(100, Math.floor(100 * job.progress_ms / job.duration_ms))
    : null;

  const hasFilters = Boolean(query) || selectedBucket !== null || targetMs !== null;

  const playingActionId = useMemo(() => {
    if (currentTimeMs === undefined) return null;
    if (activeActionId) {
      const focused = actions[activeActionId];
      if (focused && contains(focused, currentTimeMs)) {
        return activeActionId;
      }
    }
    const candidates = uniqueActions.filter(
      (action) => contains(action, currentTimeMs),
    );
    if (!candidates.length) return null;
    candidates.sort((a, b) => (
      (b.start_ms - a.start_ms)
      || ((a.end_ms - a.start_ms) - (b.end_ms - b.start_ms))
      || a.id.localeCompare(b.id)
    ));
    return candidates[0].id;
  }, [actions, activeActionId, currentTimeMs, uniqueActions]);

  const renderActionCard = (
    action: AnalysisResults['actions'][string],
    keyPrefix: string,
    allowHighlight = true,
    window?: Interval,
  ) => {
    const playing = currentTimeMs !== undefined && contains(action, currentTimeMs);
    const scope = window ?? timeScope ?? (playing ? windowAt(currentTimeMs) : null);
    const start = Math.max(action.start_ms, scope?.start_ms ?? 0);
    const end = Math.min(action.end_ms, scope?.end_ms ?? action.end_ms);
    const images = action.images.filter((image) => !scope || contains(scope, image.timestamp_ms));
    const focus = targetMs ?? (currentTimeMs !== undefined && currentTimeMs >= start && currentTimeMs < end
      ? currentTimeMs : start);
    const nearest = nearestImage(images, focus);
    const otherImage = !nearest && scope ? nearestImage(action.images, focus) : undefined;
    const openPreview = () => {
      if (!nearest) return;
      setPreviewWindow(scope);
      setPreviewId(nearest.id);
    };
    const imageCount = images.length;
    const hasImages = Boolean(nearest);
    const isPlaying = allowHighlight && playingActionId === action.id;
    const actionDiff = formatActionDiff(action.live_action_label, action.action_label);
    return (
      <article
        key={`${keyPrefix}:${action.id}`}
        className={`aw-action-card ${hasImages ? 'is-clickable' : ''} ${isPlaying ? 'is-playing' : ''}`}
        role={hasImages ? 'button' : undefined}
        tabIndex={hasImages ? 0 : undefined}
        aria-label={hasImages ? `Xem ảnh minh chứng: ${action.caption}` : undefined}
        onClick={hasImages ? () => openPreview() : undefined}
        onKeyDown={hasImages ? (event) => {
          if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            openPreview();
          }
        } : undefined}
      >
        <div className="aw-action-body">
          <p className="aw-action-caption">{action.caption}</p>
          {actionDiff ? <p className="aw-action-diff">{actionDiff}</p> : null}
          <div className="aw-action-meta">
            <span><Clock3 size={13} aria-hidden="true" /> {timestamp(start, forceHours)} – {timestamp(end, forceHours)}</span>
            {start > action.start_ms ? <Pill tone="gray">Tiếp diễn</Pill> : null}
            {isPlaying ? <Pill tone="green">Đang phát</Pill> : null}
            {action.track_id ? <Pill tone="gray">Người {action.track_id}</Pill> : null}
            {nearest ? (
              <span className="aw-click-hint">
                <ImageIcon size={13} aria-hidden="true" /> Ảnh lúc {timestamp(nearest.timestamp_ms, forceHours)}{imageCount > 1 ? ` · ${imageCount} ảnh` : ''}
              </span>
            ) : otherImage ? (
              <>
                <span>Không có ảnh trong khoảng này.</span>
                <button
                  type="button"
                  className="inline-retry-btn"
                  onClick={() => {
                    setTargetMs(otherImage.timestamp_ms);
                    setJumpInput(timestamp(otherImage.timestamp_ms, forceHours));
                    setJumpNotice('');
                    setSelectedBucket(null);
                    setExpandWindows(true);
                    onSeek?.(otherImage.timestamp_ms, action.id);
                  }}
                >
                  Đến ảnh lúc {timestamp(otherImage.timestamp_ms, forceHours)}
                </button>
              </>
            ) : job?.status === 'PROCESSING' ? (
              <span>Ảnh minh chứng sẽ được ghi khi hoàn tất phân tích.</span>
            ) : <span>Chưa có ảnh minh chứng cho hành động này.</span>}
            {onSeek ? (
              <button
                type="button"
                className="inline-retry-btn"
                onClick={(event) => {
                  event.stopPropagation();
                  onSeek(targetMs ?? start, action.id);
                }}
              >
                <Play size={13} aria-hidden="true" /> Đến đoạn này
              </button>
            ) : null}
          </div>
        </div>
      </article>
    );
  };

  return (
    <section className="aw-panel" aria-label="Kết quả phân tích theo cửa sổ thời gian">
      {reviewLane ? <p className="aw-review-note">{REVIEW_LANE_DISCLAIMER}</p> : null}
      {job ? (
        <div className="aw-status-card" role="status">
          <div className="aw-status-header">
            <Pill tone={statusTone[job.status]}>{statuses[job.status]}</Pill>
            <span className="aw-status-meta">
              {timestamp(job.progress_ms, forceHours)}
              {job.duration_ms ? ` / ${timestamp(job.duration_ms, forceHours)}` : ''} đã phân tích
              {progress !== null && job.status === 'PROCESSING' ? ` · ${progress}%` : ''}
            </span>
            {onRetry && job.can_retry ? (
              <Button icon={RefreshCw} variant="secondary" disabled={retrying} onClick={() => void retry()}>
                {retrying ? 'Đang gửi lại...' : 'Thử lại'}
              </Button>
            ) : null}
          </div>
          {progress !== null && (job.status === 'PROCESSING' || job.status === 'QUEUED') ? (
            <div
              className="aw-progress-track"
              role="progressbar"
              aria-label="Tiến độ phân tích video"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
            >
              <span style={{ width: `${progress}%` }} />
            </div>
          ) : null}
          {job.error ? <div className="notice warning" role="alert">{job.error}</div> : null}
          {retryError ? <div className="notice warning" role="alert">{retryError}</div> : null}
        </div>
      ) : null}

      {provisional.length > 0 ? (
        <section className="aw-provisional" aria-label="Mô tả tạm khi Edge đang xử lý">
          <div className="aw-provisional-heading">
            <strong>Mô tả tạm từ Edge ({provisional.length})</strong>
            <Pill tone="amber">Chưa xác nhận hành động</Pill>
          </div>
          <p>{job?.status === 'FAILED'
            ? 'Phiên đã dừng trước khi xác nhận hành động. Các mô tả này chỉ để tham khảo và không có ảnh minh chứng.'
            : 'Mô tả người tại thời điểm AI quan sát. Caption hành động cuối cùng sẽ thay thế phần này khi xử lý xong; chưa tạo ảnh minh chứng.'}</p>
          <div className="aw-provisional-list">
            {provisional.map((event) => (
              <article key={event.id} className="aw-provisional-item">
                <span className="aw-provisional-time"><Clock3 size={13} aria-hidden="true" /> {timestamp(event.at_ms, forceHours)}</span>
                <span>{event.caption}</span>
                {event.track_id ? <Pill tone="gray">Người {event.track_id}</Pill> : null}
                {onSeek ? (
                  <button type="button" className="inline-retry-btn" onClick={() => onSeek(event.at_ms)}>
                    <Play size={13} aria-hidden="true" /> Đến mốc này
                  </button>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {(items.length > 0 || uniqueActions.length > 0) ? (
        <>
          <div className="aw-sticky-navbar" role="region" aria-label="Điều hướng và tìm kiếm kết quả phân tích">
            <div className="aw-controls-bar">
              <div className="segmented aw-view-tabs" role="tablist" aria-label="Chế độ xem kết quả">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'actions'}
                  className={viewMode === 'actions' ? 'active' : ''}
                  onClick={() => setViewMode('actions')}
                >
                  <ListFilter size={15} aria-hidden="true" /> Hành động ({uniqueActions.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'windows'}
                  className={viewMode === 'windows' ? 'active' : ''}
                  onClick={() => setViewMode('windows')}
                >
                  <Layers size={15} aria-hidden="true" /> Cụm 15 giây ({items.length})
                </button>
              </div>
              {viewMode === 'windows' ? (
                <div className="aw-window-controls">
                  <label className="aw-toggle-check">
                    <input
                      type="checkbox"
                      checked={onlyMatches}
                      onChange={(event) => {
                        const next = event.target.checked;
                        setOnlyMatches(next);
                        setExpandWindows(next);
                      }}
                    />
                    <span>Ẩn cụm không có hành động</span>
                  </label>
                  <button
                    type="button"
                    className="inline-retry-btn"
                    onClick={() => setExpandWindows((value) => !value)}
                  >
                    {expandWindows ? 'Thu gọn tất cả' : 'Mở rộng tất cả'}
                  </button>
                </div>
              ) : null}
            </div>

            <div className="aw-toolbar">
              <label className="search-box aw-search">
                <Search size={18} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Tìm hành động trong kết quả phân tích"
                  placeholder="Tìm mô tả hành động hoặc mã người..."
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                />
              </label>
              <div className="aw-jump-box">
                <input
                  type="text"
                  aria-label="Nhảy tới mốc thời gian"
                  placeholder={forceHours ? 'Mốc hh:mm:ss' : 'Mốc mm:ss'}
                  value={jumpInput}
                  onChange={(event) => setJumpInput(event.target.value)}
                  onKeyDown={(event) => { if (event.key === 'Enter') handleJump(); }}
                />
                <Button variant="secondary" onClick={handleJump}>Đi tới mốc</Button>
              </div>
              {hasFilters ? (
                <Button
                  icon={RotateCcw}
                  variant="ghost"
                  onClick={() => { setFilter(''); selectBucket(null); }}
                >
                  Xóa lọc
                </Button>
              ) : null}
            </div>
          </div>
          {trackId ? <div className="notice" role="status">Đang lọc theo người {trackId}</div> : null}
          {targetMs !== null ? <div className="notice" role="status">Đang lọc tại {timestamp(targetMs, forceHours)}</div> : null}
          {jumpNotice ? <div className="notice warning" role="alert">{jumpNotice}</div> : null}

          {buckets.length > 1 ? (
            <div className="aw-bucket-bar" role="group" aria-label="Lọc theo khung thời gian">
              <button
                type="button"
                className={`aw-bucket-chip ${selectedBucket === null ? 'active' : ''}`}
                aria-pressed={selectedBucket === null}
                onClick={() => selectBucket(null)}
              >
                Tất cả ({uniqueActions.length})
              </button>
              {buckets.map((bucket) => (
                <button
                  key={bucket.index}
                  type="button"
                  className={`aw-bucket-chip ${selectedBucket === bucket.index ? 'active' : ''}`}
                  aria-pressed={selectedBucket === bucket.index}
                  onClick={() => selectBucket(bucket.index)}
                >
                  <span>{timestamp(bucket.startMs, forceHours)}–{timestamp(bucket.endMs, forceHours)}</span>
                  <b>{bucket.actionCount}</b>
                </button>
              ))}
            </div>
          ) : null}
        </>
      ) : null}

      {items.length === 0 && uniqueActions.length === 0 ? (
        <div className="notice">
          {job && (job.status === 'QUEUED' || job.status === 'PROCESSING' || job.status === 'UPLOADING')
            ? 'Hệ thống đang xử lý video. Ảnh minh chứng được lưu khi kết thúc phân tích.'
            : 'Chưa có cửa sổ phân tích nào được ghi nhận cho phiên này.'}
        </div>
      ) : totalItems === 0 ? (
        <div className="table-empty">
          <p>
            {trackId
              ? `Không có hành động nào của người ${trackId} khớp bộ lọc hiện tại.`
              : targetMs !== null
              ? 'Không có kết quả phù hợp tại mốc đã chọn.'
              : query
              ? `Không tìm thấy hành động nào khớp với từ khóa “${filter.trim()}”.`
              : selectedBucket !== null
                ? 'Không có hành động nào trong khung thời gian đang chọn.'
                : viewMode === 'windows' && onlyMatches
                  ? 'Không có cụm nào chứa hành động. Tắt “Ẩn cụm không có hành động” để xem toàn bộ các cụm 15 giây.'
                  : 'Chưa phát hiện hành động nào trong phiên này.'}
          </p>
          <div className="control-row">
            {hasFilters ? (
              <Button icon={RotateCcw} variant="secondary" onClick={() => { setFilter(''); selectBucket(null); }}>
                Xóa bộ lọc
              </Button>
            ) : null}
            {viewMode === 'windows' && onlyMatches && items.length > 0 ? (
              <Button variant="secondary" onClick={() => setOnlyMatches(false)}>Hiện tất cả cụm 15 giây</Button>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          <div className="aw-scroll-area">
            {viewMode === 'actions' ? (
              <div className="aw-action-list aw-action-feed">
                {pagedActions.map((action) => renderActionCard(action, 'feed'))}
              </div>
            ) : (
              <div className="aw-window-list">
                {pagedWindows.map(({ item, matches }) => {
                  const hasSummary = Boolean(item.summary_text || item.review_text);
                  const reviewBadge = showReviewLane ? windowReviewBadge(item.review_status) : null;
                  const reviewChangedText = showReviewLane ? formatReviewChanged(item.review_changed) : null;
                  return (
                    <details
                      key={`${item.id}:${expandWindows ? 'open' : 'closed'}`}
                      className="aw-window"
                      open={(matches.length > 0 || hasSummary) &&
                        (expandWindows || (Boolean(query) && pagedWindows.length <= 5))}
                    >
                      <summary className="aw-window-summary">
                        <strong>{timestamp(item.start_ms, forceHours)} – {timestamp(item.end_ms, forceHours)}</strong>
                        <div className="aw-window-badges">
                          {reviewBadge ? <Pill tone={reviewBadge.tone}>{reviewBadge.label}</Pill> : null}
                          <Pill tone={matches.length === 0 && !hasSummary ? 'gray' : 'blue'}>
                            {matches.length > 0 ? `${matches.length} hành động` : hasSummary ? 'Có tóm tắt' : 'Không có hành động'}
                          </Pill>
                        </div>
                      </summary>
                      {showReviewLane ? (
                        <>
                          {item.review_text || reviewChangedText ? (
                            <div className="aw-scene-summary aw-review-official">
                              <div className="aw-review-heading">
                                <strong>{OFFICIAL_RESULT_LABEL}</strong>
                                {reviewChangedText ? <Pill tone="blue">{reviewChangedText}</Pill> : null}
                              </div>
                              {item.review_text ? <p>{item.review_text}</p> : null}
                            </div>
                          ) : null}
                          {item.summary_text ? (
                            <div className="aw-scene-summary aw-review-reference">
                              <div className="aw-review-heading">
                                <strong>{LIVE_REFERENCE_SUMMARY_LABEL}</strong>
                                <Pill tone="amber">{LIVE_REFERENCE_LABEL}</Pill>
                              </div>
                              <p>{item.summary_text}</p>
                              {(item.summary_people ?? []).flatMap((person) => person.actions.map((action, index) => (
                                <span key={`${person.track_id}:${index}`}>
                                  Người E{person.track_id} · {formatActionLabel(action.action)} · {timestamp(action.t_sec * 1000, forceHours)}
                                </span>
                              )))}
                            </div>
                          ) : null}
                        </>
                      ) : item.summary_text ? (
                        <div className="aw-scene-summary">
                          <strong>Tóm tắt của Edge</strong>
                          <p>{item.summary_text}</p>
                          {(item.summary_people ?? []).flatMap((person) => person.actions.map((action, index) => (
                            <span key={`${person.track_id}:${index}`}>
                              Người E{person.track_id} · {action.action} · {timestamp(action.t_sec * 1000, forceHours)}
                            </span>
                          )))}
                        </div>
                      ) : null}
                      <div className="aw-action-list">
                        {matches.length === 0 ? (
                          <p className="muted aw-empty-window">Không phát hiện hành động nổi bật trong khoảng thời gian này.</p>
                        ) : matches.map((id) => {
                          const action = actions[id];
                          const inWindow = currentTimeMs !== undefined
                            && currentTimeMs >= item.start_ms
                            && currentTimeMs < item.end_ms;
                          return action ? renderActionCard(action, item.id, inWindow, item) : null;
                        })}
                      </div>
                    </details>
                  );
                })}
              </div>
            )}
          </div>

          {totalPages > 1 ? (
            <nav className="aw-pagination" aria-label="Phân trang kết quả phân tích">
              <span className="aw-pagination-info">
                Hiển thị {pageStart + 1}–{Math.min(pageStart + PAGE_SIZE, totalItems)} / {totalItems}{' '}
                {viewMode === 'actions' ? 'hành động' : 'cụm'} · Trang {safePage}/{totalPages}
              </span>
              <div className="aw-pagination-actions">
                <Button
                  icon={ChevronLeft}
                  variant="secondary"
                  disabled={safePage <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  Trang trước
                </Button>
                <Button
                  icon={ChevronRight}
                  variant="secondary"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                >
                  Trang sau
                </Button>
              </div>
            </nav>
          ) : null}
        </>
      )}
      {activeSlideIndex >= 0 ? (
        <EvidenceLightbox
          sessionId={sessionId}
          slides={evidenceSlides}
          index={activeSlideIndex}
          forceHours={forceHours}
          onChangeIndex={(index) => setPreviewId(evidenceSlides[index].imageId)}
          onClose={() => { setPreviewId(null); setPreviewWindow(null); }}
        />
      ) : null}
    </section>
  );
}
