import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, CloudUpload, Film, FolderOpen, Play, X } from 'lucide-react';
import { uploadVideo, type VideoJob } from '@/adapters/api/videoJobs';
import { Button, Card, CardTitle, PageHeader, PageShell, Pill } from '@/presentation/components';
import { ModelPicker } from '@/presentation/features/live/ModelPicker';
import { AnalysisWindows, useAnalysisWindows } from './AnalysisWindows';

const MAX_VIDEO_BYTES = 500 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 30 * 60;

const formatFileSize = (bytes: number): string => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

const formatDuration = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 0) return 'Chưa xác định';
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
};

export function VideoAnalysisPage() {
  const [file, setFile] = useState<File | null>(null);
  const [modelId, setModelId] = useState('');
  const [url, setUrl] = useState('');
  const [durationSec, setDurationSec] = useState<number | null>(null);
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [job, setJob] = useState<VideoJob>();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const upload = useRef<AbortController>();
  const sessionId = !uploading && job?.status !== 'UPLOADING' ? job?.session_id : undefined;
  const { results, error: resultsError, isLoading: resultsLoading, reload: reloadResults } = useAnalysisWindows(sessionId, true);
  const uploadingPercent = file && job ? Math.min(100, Math.floor(100 * job.uploaded_bytes / file.size)) : 0;
  const durationExceeded = durationSec !== null && durationSec > MAX_VIDEO_SECONDS;

  useEffect(() => {
    if (!file) {
      setUrl('');
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  useEffect(() => () => upload.current?.abort(), []);
  useEffect(() => {
    if (!uploading) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [uploading]);

  const selectFile = (selected?: File) => {
    if (!selected || uploading) return;
    if (!selected.size || selected.size > MAX_VIDEO_BYTES) {
      setError('Tệp video trống hoặc vượt quá giới hạn 500 MB.');
      return;
    }
    if (selected.type && !selected.type.startsWith('video/')) {
      setError('Vui lòng chọn tệp video hợp lệ (MP4, WebM hoặc MOV).');
      return;
    }
    setFile(selected);
    setDurationSec(null);
    setCurrentTimeMs(0);
    setJob(undefined);
    setError('');
  };

  async function start() {
    if (!file || !modelId || uploading || durationExceeded) return;
    const controller = new AbortController();
    upload.current = controller;
    setUploading(true);
    setError('');
    setJob(undefined);
    try {
      setJob(await uploadVideo(file, modelId, controller.signal, setJob));
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Không thể tải video lên máy chủ.');
    } finally {
      if (upload.current === controller) upload.current = undefined;
      setUploading(false);
    }
  }

  function cancelUpload() {
    upload.current?.abort();
    upload.current = undefined;
    setUploading(false);
    setJob(undefined);
    setError('Đã hủy tải video lên.');
  }

  return (
    <PageShell>
      <PageHeader
        eyebrow="Phân tích video"
        title={<>Phân tích <span>video</span></>}
        description="Tải tệp video lên để hệ thống phân tích chạy nền, theo dõi kết quả theo từng đoạn thời gian và xem ảnh minh chứng."
        action={
          <Pill tone={sessionId ? 'green' : uploading ? 'amber' : 'blue'}>
            {uploading ? `Đang tải lên · ${uploadingPercent}%` : sessionId ? `Phiên #${sessionId.slice(0, 8)}` : 'Sẵn sàng tải lên'}
          </Pill>
        }
      />
      <p className="video-live-hint">
        Muốn phân tích camera, chia sẻ tab hoặc livestream YouTube?{' '}
        <Link to="/live" className="text-link">Mở Phân tích trực tiếp</Link>.
      </p>
      <input
        ref={fileInputRef}
        type="file"
        className="sr-only-input"
        accept=".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime"
        disabled={uploading}
        onChange={(event) => {
          selectFile(event.currentTarget.files?.[0]);
          event.currentTarget.value = '';
        }}
      />
      <div className="video-main-grid video-studio-grid">
        <Card className="video-preview-card">
          {!file ? (
            <div
              className="drop-zone"
              role="button"
              tabIndex={0}
              aria-label="Chọn hoặc kéo thả tệp video để phân tích"
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                selectFile(event.dataTransfer.files[0]);
              }}
            >
              <CloudUpload size={56} aria-hidden="true" />
              <div className="drop-zone-copy">
                <strong>Chọn hoặc kéo thả video để phân tích</strong>
                <span>Hỗ trợ MP4, WebM hoặc MOV · Tối đa 500 MB và 30 phút</span>
              </div>
            </div>
          ) : (
            <div className="video-file-summary">
              <strong title={file.name}>{file.name}</strong>
              <small>{formatFileSize(file.size)}{durationSec !== null ? ` · ${formatDuration(durationSec)}` : ''}</small>
            </div>
          )}
          {url ? (
            <div className="video-preview-stage">
              <video
                ref={video}
                src={url}
                controls
                playsInline
                onLoadedMetadata={(event) => setDurationSec(event.currentTarget.duration)}
                onTimeUpdate={(event) => setCurrentTimeMs(Math.floor(event.currentTarget.currentTime * 1000))}
              />
            </div>
          ) : null}
          <ModelPicker value={modelId} onChange={setModelId} disabled={uploading} />
          {durationExceeded ? (
            <div className="notice warning" role="alert">
              Video dài {formatDuration(durationSec)} — vượt quá giới hạn tối đa 30 phút.
            </div>
          ) : null}
          {uploading ? (
            <div className="aw-upload-progress" role="status">
              <div className="aw-status-header">
                <strong>Đang tải video lên máy chủ · {uploadingPercent}%</strong>
                <small>Giữ trang mở cho đến khi tải xong.</small>
              </div>
              <div
                className="aw-progress-track"
                role="progressbar"
                aria-label="Tiến độ tải video lên"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={uploadingPercent}
              >
                <span style={{ width: `${uploadingPercent}%` }} />
              </div>
            </div>
          ) : null}
          <div className="control-row">
            <Button icon={Play} onClick={() => void start()} disabled={!file || !modelId || uploading || durationExceeded}>
              {uploading ? `Đang tải lên · ${uploadingPercent}%` : 'Bắt đầu phân tích'}
            </Button>
            {file && !uploading ? (
              <Button icon={FolderOpen} variant="secondary" onClick={() => fileInputRef.current?.click()}>
                Tải video khác
              </Button>
            ) : null}
            {uploading ? (
              <Button icon={X} variant="danger" onClick={cancelUpload}>Hủy tải lên</Button>
            ) : null}
          </div>
          {sessionId ? (
            <div className="notice success" role="status">
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>Phiên đã lưu chạy nền. Bạn có thể rời trang và xem lại trong <Link to="/history" className="text-link">Lịch sử</Link>.</span>
            </div>
          ) : null}
        </Card>
        <Card className="video-results-card">
          <CardTitle icon={Film} title="Kết quả phân tích & ảnh minh chứng" />
          {error || resultsError ? <div className="notice warning" role="alert">{error || resultsError}</div> : null}
          {sessionId && results ? (
            <AnalysisWindows
              key={sessionId}
              sessionId={sessionId}
              results={results}
              currentTimeMs={currentTimeMs}
              onRetry={(nextJob) => {
                setJob(nextJob);
                reloadResults(true);
              }}
              onSeek={(ms) => {
                setCurrentTimeMs(ms);
                if (video.current) {
                  video.current.currentTime = ms / 1000;
                  void video.current.play().catch(() => undefined);
                }
              }}
            />
          ) : sessionId && resultsLoading ? (
            <div className="notice" role="status">Đang kết nối để nhận tiến độ phân tích từ máy chủ...</div>
          ) : (
            <div className="empty-cta-box compact-empty">
              <Film size={36} aria-hidden="true" />
              <strong>Chưa có kết quả phân tích</strong>
              <p>Chọn tệp video, chọn mô hình phù hợp rồi bấm “Bắt đầu phân tích”. Các mốc hành động và ảnh minh chứng sẽ hiển thị tại đây.</p>
            </div>
          )}
        </Card>
      </div>
    </PageShell>
  );
}
