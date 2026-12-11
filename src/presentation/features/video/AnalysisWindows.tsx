import { useEffect, useState } from 'react';
import { analysisResults, evidenceImage, retryVideo, type AnalysisResults, type VideoJob } from '@/adapters/api/videoJobs';

const statuses: Record<VideoJob['status'], string> = {
  UPLOADING: 'Đang tải video',
  QUEUED: 'Đang chờ AI',
  PROCESSING: 'Đang phân tích',
  COMPLETED: 'Hoàn tất',
  FAILED: 'Phiên gặp lỗi',
};

export function useAnalysisWindows(sessionId: string | undefined, watch = false) {
  const [results, setResults] = useState<AnalysisResults | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setResults(null);
    setError('');
    if (!sessionId) return;
    const controller = new AbortController();
    let timer: number | undefined;
    const load = async () => {
      let again = watch;
      try {
        const snapshot = await analysisResults(sessionId, controller.signal);
        if (controller.signal.aborted) return;
        setResults(snapshot);
        setError('');
        if (snapshot.job?.status === 'COMPLETED' || snapshot.job?.status === 'FAILED') again = false;
      } catch (failure) {
        if (!controller.signal.aborted) {
          setError(failure instanceof Error ? failure.message : 'Không tải được kết quả.');
        }
      }
      if (again && !controller.signal.aborted) timer = window.setTimeout(load, 2500);
    };
    void load();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [sessionId, watch]);
  return { results, error };
}

function timestamp(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function Evidence({ sessionId, id, at }: { sessionId: string; id: string; at: number }) {
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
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
  return url
    ? <img src={url} alt={`Minh chứng tại ${timestamp(at)}`} width={240} style={{ maxWidth: '100%' }} />
    : <small>{failed ? 'Không tải được ảnh minh chứng' : 'Đang tải ảnh…'}</small>;
}

export function AnalysisWindows({ sessionId, results, onSeek, onRetry }: {
  sessionId: string; results: AnalysisResults; onSeek?: (ms: number) => void;
  onRetry?: (job: VideoJob) => void;
}) {
  const { items, actions, job } = results;
  const [filter, setFilter] = useState('');
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState('');
  const [openImages, setOpenImages] = useState<Record<string, boolean>>({});
  const query = filter.trim().toLocaleLowerCase('vi');

  const retry = async () => {
    if (!job || retrying) return;
    setRetrying(true);
    setRetryError('');
    try {
      onRetry?.(await retryVideo(job.id));
    } catch (failure) {
      setRetryError(failure instanceof Error ? failure.message : 'Không thể thử lại.');
    } finally {
      setRetrying(false);
    }
  };
  const progress = job?.duration_ms
    ? Math.min(100, Math.floor(100 * job.progress_ms / job.duration_ms))
    : null;
  return <section aria-label="Kết quả phân tích">
    {job ? <div role="status">
      <strong>{statuses[job.status]}</strong>
      {' · '}{timestamp(job.progress_ms)} đã phân tích
      {progress !== null && job.status === 'PROCESSING' ? <> · {progress}%</> : null}
      {job.error ? <p role="alert">{job.error}</p> : null}
      {onRetry && job.can_retry ? <button type="button" disabled={retrying} onClick={() => void retry()}>Thử lại</button> : null}
      {retryError ? <p role="alert">{retryError}</p> : null}
    </div> : null}
    {items.length ? <label>Tìm hành động <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} /></label> : null}
    {items.map((item) => {
      const matches = query ? item.action_ids.filter((id) =>
        [actions[id].caption, actions[id].track_id ?? ''].some((text) => text.toLocaleLowerCase('vi').includes(query)),
      ) : item.action_ids;
      if (query && !matches.length) return null;
      return <details key={item.id}>
      <summary>{timestamp(item.start_ms)}–{timestamp(item.end_ms)} · {
        item.status === 'NO_MATCH' ? 'Không có hành động' : `${matches.length} kết quả`
      }</summary>
      {matches.map((id) => {
        const action = actions[id];
        const imageKey = `${item.id}:${id}`;
        return <article key={id}>
          <p>{action.caption}</p>
          <p>{timestamp(action.start_ms)}–{timestamp(action.end_ms)}
            {action.track_id ? ` · Người ${action.track_id}` : ''}
            {onSeek ? <> · <button type="button" onClick={() => onSeek(action.start_ms)}>Đến đoạn này</button></> : null}
          </p>
          {action.images.length ? <details onToggle={(e) => {
            const open = e.currentTarget.open;
            setOpenImages((state) => ({ ...state, [imageKey]: open }));
          }}>
            <summary>Ảnh minh chứng ({action.images.length})</summary>
            {openImages[imageKey] ? <EvidenceList sessionId={sessionId} images={action.images} /> : null}
          </details> : null}
        </article>;
      })}
    </details>; })}
  </section>;
}

function EvidenceList({ sessionId, images }: { sessionId: string; images: Array<{ id: string; timestamp_ms: number }> }) {
  return <div>{images.map((image) => <Evidence key={image.id} sessionId={sessionId} id={image.id} at={image.timestamp_ms} />)}</div>;
}
