import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock3, Image as ImageIcon, Play, RefreshCw, RotateCcw, Search, X, ZoomIn, ZoomOut } from 'lucide-react';
import { analysisResults, evidenceImage, retryVideo, type AnalysisResults, type VideoJob } from '@/adapters/api/videoJobs';
import { Button, Pill } from '@/presentation/components';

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
  const [resultsSessionId, setResultsSessionId] = useState<string>();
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
      setResultsSessionId(undefined);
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
        setResultsSessionId(sessionId);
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

  return { results: resultsSessionId === sessionId ? results : null, error, isLoading, reload };
}

function timestamp(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

interface PreviewImage {
  url: string;
  alt: string;
  timeLabel: string;
}

function EvidenceLightbox({ image, onClose }: { image: PreviewImage; onClose: () => void }) {
  const [zoom, setZoom] = useState(1);
  const zoomIn = () => setZoom((value) => Math.min(3, Number((value + 0.25).toFixed(2))));
  const zoomOut = () => setZoom((value) => Math.max(0.5, Number((value - 0.25).toFixed(2))));
  const resetZoom = () => setZoom(1);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      else if (event.key === '+' || event.key === '=') zoomIn();
      else if (event.key === '-') zoomOut();
      else if (event.key === '0') resetZoom();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={image.alt}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="lightbox-dialog">
        <div className="lightbox-header">
          <div className="lightbox-title">
            <Clock3 size={16} aria-hidden="true" />
            <strong>{image.alt}</strong>
          </div>
          <div className="lightbox-controls">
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
          <img
            src={image.url}
            alt={image.alt}
            className="lightbox-image"
            style={{ width: `${zoom * 100}%` }}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Evidence({ sessionId, id, at, onPreview }: {
  sessionId: string;
  id: string;
  at: number;
  onPreview: (image: PreviewImage) => void;
}) {
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  const timeLabel = timestamp(at);
  const alt = `Minh chứng tại ${timeLabel}`;

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    setFailed(false);
    evidenceImage(sessionId, id, controller.signal).then((blob) => {
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [sessionId, id]);

  return (
    <figure className="evidence-card">
      {url ? (
        <button
          type="button"
          className="evidence-thumb-btn"
          aria-label={`Xem phóng to ${alt}`}
          title="Bấm để xem ảnh phóng to"
          onClick={() => onPreview({ url, alt, timeLabel })}
        >
          <img src={url} alt={alt} loading="lazy" />
        </button>
      ) : (
        <div className="evidence-placeholder">
          <small>{failed ? 'Không tải được ảnh minh chứng' : 'Đang tải ảnh…'}</small>
        </div>
      )}
      <figcaption><Clock3 size={12} aria-hidden="true" /> {timeLabel}</figcaption>
    </figure>
  );
}

export function AnalysisWindows({ sessionId, results, onSeek, onRetry }: {
  sessionId: string;
  results: AnalysisResults;
  onSeek?: (ms: number) => void;
  onRetry?: (job: VideoJob) => void;
}) {
  const { items, actions, job } = results;
  const [filter, setFilter] = useState('');
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState('');
  const [openImages, setOpenImages] = useState<Record<string, boolean>>({});
  const [previewImage, setPreviewImage] = useState<PreviewImage | null>(null);
  const query = filter.trim().toLocaleLowerCase('vi');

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

  const progress = job?.duration_ms
    ? Math.min(100, Math.floor(100 * job.progress_ms / job.duration_ms))
    : null;

  const visibleItems = items.flatMap((item) => {
    const validIds = item.action_ids.filter((id) => Boolean(actions[id]));
    const matches = query
      ? validIds.filter((id) => {
          const action = actions[id];
          return [action.caption, action.track_id ?? ''].some((text) => text.toLocaleLowerCase('vi').includes(query));
        })
      : validIds;
    if (query && !matches.length) return [];
    return [{ item, matches }];
  });

  return (
    <section className="aw-panel" aria-label="Kết quả phân tích theo cửa sổ thời gian">
      {job ? (
        <div className="aw-status-card" role="status">
          <div className="aw-status-header">
            <Pill tone={statusTone[job.status]}>{statuses[job.status]}</Pill>
            <span className="aw-status-meta">
              {timestamp(job.progress_ms)}
              {job.duration_ms ? ` / ${timestamp(job.duration_ms)}` : ''} đã phân tích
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

      {items.length > 0 ? (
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
          {query ? (
            <Button icon={RotateCcw} variant="ghost" onClick={() => setFilter('')}>Xóa từ khóa</Button>
          ) : null}
        </div>
      ) : null}

      {items.length === 0 ? (
        <div className="notice">
          {job && (job.status === 'QUEUED' || job.status === 'PROCESSING' || job.status === 'UPLOADING')
            ? 'Hệ thống đang xử lý video. Các đoạn hành động và ảnh minh chứng sẽ xuất hiện dần tại đây.'
            : 'Chưa có cửa sổ phân tích nào được ghi nhận cho phiên này.'}
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="table-empty">
          <p>Không tìm thấy hành động nào khớp với từ khóa “{filter.trim()}”.</p>
          <Button icon={RotateCcw} variant="secondary" onClick={() => setFilter('')}>Xóa từ khóa</Button>
        </div>
      ) : (
        <div className="aw-window-list">
          {visibleItems.map(({ item, matches }) => (
            <details key={item.id} className="aw-window" open={Boolean(query) || matches.length > 0}>
              <summary className="aw-window-summary">
                <strong>{timestamp(item.start_ms)} – {timestamp(item.end_ms)}</strong>
                <Pill tone={item.status === 'NO_MATCH' || matches.length === 0 ? 'gray' : 'blue'}>
                  {item.status === 'NO_MATCH' ? 'Không có hành động' : `${matches.length} hành động`}
                </Pill>
              </summary>
              <div className="aw-action-list">
                {matches.length === 0 ? (
                  <p className="muted aw-empty-window">Không phát hiện hành động nổi bật trong khoảng thời gian này.</p>
                ) : matches.map((id) => {
                  const action = actions[id];
                  if (!action) return null;
                  const imageKey = `${item.id}:${id}`;
                  return (
                    <article key={id} className="aw-action-card">
                      <p className="aw-action-caption">{action.caption}</p>
                      <div className="aw-action-meta">
                        <span>{timestamp(action.start_ms)} – {timestamp(action.end_ms)}</span>
                        {action.track_id ? <Pill tone="gray">Người {action.track_id}</Pill> : null}
                        {onSeek ? (
                          <button type="button" className="inline-retry-btn" onClick={() => onSeek(action.start_ms)}>
                            <Play size={13} aria-hidden="true" /> Đến đoạn này
                          </button>
                        ) : null}
                      </div>
                      {action.images.length > 0 ? (
                        <details
                          className="aw-evidence-toggle"
                          onToggle={(event) => {
                            const open = event.currentTarget.open;
                            setOpenImages((state) => ({ ...state, [imageKey]: open }));
                          }}
                        >
                          <summary>
                            <ImageIcon size={15} aria-hidden="true" /> Ảnh minh chứng ({action.images.length})
                          </summary>
                          {openImages[imageKey] ? (
                            <EvidenceList sessionId={sessionId} images={action.images} onPreview={setPreviewImage} />
                          ) : null}
                        </details>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            </details>
          ))}
        </div>
      )}
      {previewImage ? <EvidenceLightbox image={previewImage} onClose={() => setPreviewImage(null)} /> : null}
    </section>
  );
}

function EvidenceList({ sessionId, images, onPreview }: {
  sessionId: string;
  images: Array<{ id: string; timestamp_ms: number }>;
  onPreview: (image: PreviewImage) => void;
}) {
  return (
    <div className="evidence-grid">
      {images.map((image) => (
        <Evidence key={image.id} sessionId={sessionId} id={image.id} at={image.timestamp_ms} onPreview={onPreview} />
      ))}
    </div>
  );
}
