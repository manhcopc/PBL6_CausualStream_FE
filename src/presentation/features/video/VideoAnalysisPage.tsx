import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, CloudUpload, Film, FolderOpen, Play, X } from 'lucide-react';
import { getVideoJob, queueVideoJob, uploadVideo, type VideoJob } from '@/adapters/api/videoJobs';
import { Button, Card, CardTitle, PageHeader, PageShell, Pill } from '@/presentation/components';
import { useIdentity } from '@/presentation/features/auth/AuthIdentity';
import { ModelPicker } from '@/presentation/features/live/ModelPicker';
import { AnalysisWindows, useAnalysisWindows } from './AnalysisWindows';

const MAX_VIDEO_BYTES = 500 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 30 * 60;
type SavedVideo = { jobId: string; modelId: string; fileName: string; fileSize: number };
const draftKey = (email: string) => `causalstream:video-draft:${email}`;

// A File can survive route changes in the same tab. Only the job ID survives a full reload.
let retainedFile: { email: string; jobId: string; file: File } | null = null;

function savedVideo(email: string): SavedVideo | null {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(draftKey(email)) ?? 'null') as SavedVideo | null;
    return value && typeof value.jobId === 'string' && typeof value.fileName === 'string'
      && typeof value.fileSize === 'number' && typeof value.modelId === 'string' ? value : null;
  } catch { return null; }
}

const formatFileSize = (bytes: number): string => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

const formatDuration = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 0) return 'Chưa xác định';
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
};

export function VideoAnalysisPage() {
  const { email } = useIdentity();
  const [file, setFile] = useState<File | null>(null);
  const [modelId, setModelId] = useState(() => savedVideo(email)?.modelId ?? '');
  const [url, setUrl] = useState('');
  const [durationSec, setDurationSec] = useState<number | null>(null);
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [job, setJob] = useState<VideoJob>();
  const [uploading, setUploading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [restoring, setRestoring] = useState(() => Boolean(savedVideo(email)));
  const [error, setError] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceModeRef = useRef(false);
  const upload = useRef<AbortController>();
  const sessionId = job?.status !== 'UPLOADING' ? job?.session_id : undefined;
  const { results, error: resultsError, isLoading: resultsLoading, reload: reloadResults } = useAnalysisWindows(sessionId, true);
  const uploadingPercent = job?.total_bytes ? Math.min(100, Math.floor(100 * job.uploaded_bytes / job.total_bytes)) : 0;
  const durationExceeded = durationSec !== null && durationSec > MAX_VIDEO_SECONDS;
  const uploadComplete = job?.status === 'UPLOADING' && job.uploaded_bytes === job.total_bytes;

  useEffect(() => {
    const saved = savedVideo(email);
    if (!saved) { setRestoring(false); return; }
    const controller = new AbortController();
    setRestoring(true);
    void getVideoJob(saved.jobId, controller.signal).then((restored) => {
      if (controller.signal.aborted) return;
      setJob(restored);
      setModelId(saved.modelId);
      if (retainedFile?.email === email && retainedFile.jobId === saved.jobId
        && retainedFile.file.name === saved.fileName && retainedFile.file.size === saved.fileSize) {
        setFile(retainedFile.file);
      }
    }).catch((failure) => {
      if (controller.signal.aborted) return;
      setError(failure instanceof Error ? failure.message : 'Không thể khôi phục phiên video.');
    }).finally(() => { if (!controller.signal.aborted) setRestoring(false); });
    return () => controller.abort();
  }, [email]);

  const rememberJob = (nextJob: VideoJob) => {
    setJob(nextJob);
    if (file) retainedFile = { email, jobId: nextJob.id, file };
    const previous = savedVideo(email);
    window.sessionStorage.setItem(draftKey(email), JSON.stringify({
      jobId: nextJob.id,
      modelId: modelId || previous?.modelId || '',
      fileName: file?.name ?? previous?.fileName ?? '',
      fileSize: file?.size ?? previous?.fileSize ?? nextJob.total_bytes,
    } satisfies SavedVideo));
  };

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

  const selectFile = (selected?: File, replaceExisting = false) => {
    if (!selected || uploading || restoring) return;
    if (!selected.size || selected.size > MAX_VIDEO_BYTES) {
      setError('Tệp video trống hoặc vượt quá giới hạn 500 MB.');
      return;
    }
    if (selected.type && !selected.type.startsWith('video/')) {
      setError('Vui lòng chọn tệp video hợp lệ (MP4, WebM hoặc MOV).');
      return;
    }
    if (replaceExisting) {
      window.sessionStorage.removeItem(draftKey(email));
      setJob(undefined);
      retainedFile = { email, jobId: '', file: selected };
    } else if (job) {
      const saved = savedVideo(email);
      if (selected.size !== job.total_bytes || (saved?.fileName && selected.name !== saved.fileName)) {
        setError('Hãy chọn lại đúng tệp gốc để xem hoặc tiếp tục tải lên; bấm “Tải video khác” nếu muốn tạo phiên mới.');
        return;
      }
      retainedFile = { email, jobId: job.id, file: selected };
    } else {
      retainedFile = { email, jobId: '', file: selected };
    }
    setFile(selected);
    setDurationSec(null);
    setCurrentTimeMs(0);
    setError('');
  };

  async function beginUpload() {
    if (!file || !modelId || uploading || restoring || durationExceeded || (job && job.status !== 'UPLOADING')) return;
    const controller = new AbortController();
    upload.current = controller;
    setUploading(true);
    setError('');
    try {
      rememberJob(await uploadVideo(file, modelId, controller.signal, rememberJob, job));
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Không thể tải video lên máy chủ.');
    } finally {
      if (upload.current === controller) upload.current = undefined;
      setUploading(false);
    }
  }

  async function start() {
    if (!job || !uploadComplete || starting) return;
    setStarting(true);
    setError('');
    try { rememberJob(await queueVideoJob(job.id)); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Không thể bắt đầu phân tích.'); }
    finally { setStarting(false); }
  }

  function cancelUpload() {
    upload.current?.abort();
    upload.current = undefined;
    setUploading(false);
    setError('Đã dừng tải lên. Bạn có thể tiếp tục bằng đúng tệp đã chọn.');
  }

  function pickAnotherVideo() {
    if (uploading || starting || restoring) return;
    replaceModeRef.current = true;
    fileInputRef.current?.click();
  }

  function openOriginalFile() {
    if (uploading || restoring) return;
    replaceModeRef.current = false;
    fileInputRef.current?.click();
  }

  return (
    <PageShell>
      <PageHeader
        eyebrow="Phân tích video"
        title={<>Phân tích <span>video</span></>}
        description="Chọn và tải video lên trước; chỉ khi bấm Bắt đầu phân tích, hệ thống mới đưa video vào hàng đợi AI."
        action={
          <Pill tone={sessionId ? 'green' : uploading || restoring ? 'amber' : 'blue'}>
            {restoring ? 'Đang khôi phục phiên' : uploading ? `Đang tải lên · ${uploadingPercent}%` : sessionId ? `Phiên #${sessionId.slice(0, 8)}` : uploadComplete ? 'Đã tải lên · Chờ bắt đầu' : 'Sẵn sàng tải lên'}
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
        disabled={uploading || restoring}
        onChange={(event) => {
          const isReplace = replaceModeRef.current;
          replaceModeRef.current = false;
          selectFile(event.currentTarget.files?.[0], isReplace);
          event.currentTarget.value = '';
        }}
      />
      <div className="video-main-grid video-studio-grid">
        <Card className="video-preview-card">
          {!file ? (
            <div
              className={`drop-zone ${job ? 'is-compact' : ''}`}
              role="button"
              tabIndex={0}
              aria-label={job ? 'Mở lại tệp gốc trên máy' : 'Chọn hoặc kéo thả video để phân tích'}
              onClick={openOriginalFile}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  openOriginalFile();
                }
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                selectFile(event.dataTransfer.files[0], false);
              }}
            >
              <CloudUpload size={job ? 32 : 56} aria-hidden="true" />
              <div className="drop-zone-copy">
                <strong>{(job ? savedVideo(email)?.fileName : null) ?? 'Chọn hoặc kéo thả video để phân tích'}</strong>
                <span>
                  {job
                    ? 'Bấm để mở lại tệp gốc trên máy nếu muốn xem trước hoặc tiếp tục tải lên'
                    : 'Hỗ trợ MP4, WebM hoặc MOV · Tối đa 500 MB và 30 phút'}
                </span>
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
          <ModelPicker value={modelId} onChange={setModelId} disabled={uploading || restoring || Boolean(job)} />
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
          {uploadComplete ? (
            <div className="notice success" role="status">
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>Video đã tải lên. Hãy bấm “Bắt đầu phân tích” khi bạn sẵn sàng.</span>
            </div>
          ) : null}
          <div className="control-row">
            <Button icon={CloudUpload} variant="secondary" onClick={() => void beginUpload()}
              disabled={!file || !modelId || uploading || restoring || durationExceeded || Boolean(job && (job.status !== 'UPLOADING' || uploadComplete))}>
              {uploading ? `Đang tải lên · ${uploadingPercent}%` : job?.status === 'UPLOADING' ? 'Tiếp tục tải lên' : 'Tải video lên'}
            </Button>
            <Button icon={Play} onClick={() => void start()} disabled={!uploadComplete || uploading || starting || restoring}>
              {starting ? 'Đang bắt đầu...' : 'Bắt đầu phân tích'}
            </Button>
            {(file || job) && !uploading && !starting ? (
              <Button icon={FolderOpen} variant="ghost" onClick={pickAnotherVideo}>Tải video khác</Button>
            ) : null}
            {uploading ? (
              <Button icon={X} variant="danger" onClick={cancelUpload}>Hủy tải lên</Button>
            ) : null}
          </div>
          {sessionId ? (
            <div className="notice success" role="status">
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>Phiên đang được hệ thống xử lý. Bạn có thể rời trang; khi quay lại, tiến độ sẽ được khôi phục từ Backend. Kết quả cũng có trong <Link to="/history" className="text-link">Lịch sử</Link>.</span>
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
                rememberJob(nextJob);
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
              <p>Chọn tệp và mô hình, bấm “Tải video lên”, sau đó bấm “Bắt đầu phân tích”. Các mốc hành động và ảnh minh chứng sẽ hiển thị tại đây.</p>
            </div>
          )}
        </Card>
      </div>
    </PageShell>
  );
}
