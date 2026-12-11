import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Play } from 'lucide-react';
import { uploadVideo, type VideoJob } from '@/adapters/api/videoJobs';
import { Button, Card, PageHeader, PageShell } from '@/presentation/components';
import { ModelPicker } from '@/presentation/features/live/ModelPicker';
import { AnalysisWindows, useAnalysisWindows } from './AnalysisWindows';

const MAX_VIDEO_BYTES = 500 * 1024 * 1024;

export function VideoAnalysisPage() {
  const [file, setFile] = useState<File | null>(null);
  const [modelId, setModelId] = useState('');
  const [url, setUrl] = useState('');
  const [job, setJob] = useState<VideoJob>();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const upload = useRef<AbortController>();
  const sessionId = !uploading && job?.status !== 'UPLOADING' ? job?.session_id : undefined;
  const { results, error: resultsError } = useAnalysisWindows(sessionId, true);
  const uploadingPercent = file && job ? Math.floor(100 * job.uploaded_bytes / file.size) : 0;

  useEffect(() => {
    if (!file) return;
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

  async function start() {
    if (!file || !modelId || uploading) return;
    const controller = new AbortController();
    upload.current = controller;
    setUploading(true);
    setError('');
    setJob(undefined);
    try {
      setJob(await uploadVideo(file, modelId, controller.signal, setJob));
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Không thể tải video.');
    } finally {
      if (!controller.signal.aborted) setUploading(false);
    }
  }

  return <PageShell>
    <PageHeader
      eyebrow="Phân tích video"
      title={<>Phân tích <span>video</span></>}
      description="Xem trước video trên thiết bị và gửi tệp để Backend phân tích."
    />
    <div className="video-main-grid">
      <Card className="video-preview-card">
        <label>Chọn tệp video
          <input type="file" accept=".mp4,.webm,.mov" disabled={uploading} onChange={(event) => {
            const selected = event.currentTarget.files?.[0];
            if (!selected) return;
            if (!selected.size || selected.size > MAX_VIDEO_BYTES) {
              setError('Chọn tệp video có dung lượng từ 1 byte đến 500 MiB.');
              return;
            }
            setFile(selected);
            setJob(undefined);
            setError('');
          }} />
        </label>
        <small>MP4, WebM hoặc MOV · Tối đa 500 MiB và 30 phút</small>
        <ModelPicker value={modelId} onChange={setModelId} disabled={uploading} />
        {url ? <div className="video-preview-stage">
          <video ref={video} src={url} controls playsInline />
        </div> : null}
        <div className="control-row">
          <Button icon={Play} onClick={() => void start()} disabled={!file || !modelId || uploading}>
            {uploading ? `Đang tải lên · ${uploadingPercent}%` : 'Bắt đầu phân tích'}
          </Button>
        </div>
        {uploading ? <p role="status">Giữ trang mở đến khi tệp tải xong.</p> : null}
        {sessionId ? <p>Phiên đã được lưu. Bạn có thể rời trang và xem kết quả trong <Link to="/history">Lịch sử</Link>.</p> : null}
      </Card>
      <Card>
        {error || resultsError ? <p role="alert">{error || resultsError}</p> : null}
        {sessionId && results ? <AnalysisWindows key={sessionId} sessionId={sessionId} results={results} onRetry={setJob} onSeek={(ms) => {
          if (video.current) video.current.currentTime = ms / 1000;
        }} /> : null}
      </Card>
    </div>
  </PageShell>;
}
