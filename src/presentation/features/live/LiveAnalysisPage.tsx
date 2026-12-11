import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Box, Camera, Monitor, Pause, Play, Sparkles, Square, Users, Zap } from 'lucide-react';
import {
  Button,
  CameraMock,
  Card,
  PageHeader,
  PageShell,
  Pill,
  PredictionPanel,
  PredictionTable,
  StatCard,
  Timeline,
} from '@/presentation/components';
import { AnalysisEventDetails } from '@/presentation/components/AnalysisEventDetails';
import { useLiveSession } from './hooks/useLiveSession';
import { LiveMetricsPanel } from './LiveMetricsPanel';
import { PersonOverlay } from './PersonOverlay';
import { ModelPicker } from './ModelPicker';
import { youtubeVideoId } from './youtube';

export function LiveAnalysisPage() {
  const {
    session, status, history, error, isConnecting, metrics, observation,
    unknownSubjects, reconnectAttempt, maxReconnectAttempts, start, pause, resume, stop,
  } = useLiveSession();
  const [mode, setMode] = useState<'camera' | 'tab' | 'youtube'>('camera');
  const [modelId, setModelId] = useState('');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [youtubeId, setYoutubeId] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const current = history[history.length - 1];
  const latestCaptionByPerson = new Map<string, (typeof history)[number]>();
  for (const event of history) {
    if (event.subjectTrackId != null) {
      latestCaptionByPerson.set(`${event.subjectTrackId}:${event.subjectGeneration ?? 0}`, event);
    }
  }
  const locked = isConnecting || status === 'running' || status === 'paused';

  useEffect(() => () => stream?.getTracks().forEach((track) => track.stop()), [stream]);
  useEffect(() => {
    if (!locked) return;
    const warnOnUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnOnUnload);
    return () => window.removeEventListener('beforeunload', warnOnUnload);
  }, [locked]);
  useEffect(() => {
    if ((mode !== 'youtube' && mode !== 'tab') || !stream || !videoRef.current) return;
    videoRef.current.srcObject = stream;
    void videoRef.current.play().catch(() => undefined);
  }, [mode, stream]);
  useEffect(() => {
    if ((mode !== 'youtube' && mode !== 'tab') || !stream) return;
    const track = stream.getVideoTracks()[0];
    if (!track) return;
    const onEnded = () => {
      setStream(null);
      setCameraError('Chia sẻ tab đã dừng. Phiên phân tích trực tiếp đã được kết thúc.');
      void stop();
    };
    track.addEventListener('ended', onEnded);
    return () => track.removeEventListener('ended', onEnded);
  }, [mode, stream, stop]);

  const enableCamera = async () => {
    stream?.getTracks().forEach((track) => track.stop());
    setStream(null);
    setMode('camera');
    setCameraError('');
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      setStream(media);
    } catch {
      setCameraError('Không thể truy cập webcam. Hãy cấp quyền camera hoặc chuyển sang Chia sẻ tab hay YouTube.');
    }
  };

  const enableYoutube = () => {
    stream?.getTracks().forEach((track) => track.stop());
    setStream(null);
    setMode('youtube');
    setCameraError('');
  };

  const enableTab = () => {
    stream?.getTracks().forEach((track) => track.stop());
    setStream(null);
    setMode('tab');
    setCameraError('');
  };

  const embedYoutube = () => {
    const id = youtubeVideoId(youtubeUrl);
    setYoutubeId(id);
    setCameraError(id ? '' : 'Hãy nhập URL video hoặc livestream YouTube trực tiếp, ví dụ youtube.com/live/ID.');
  };

  const shareBrowserTab = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setCameraError('Trình duyệt này không hỗ trợ chia sẻ tab. Hãy dùng Chrome hoặc Edge trên localhost/HTTPS.');
      return;
    }
    try {
      const options: DisplayMediaStreamOptions & { selfBrowserSurface: 'exclude' } = {
        video: {
          displaySurface: 'browser',
          frameRate: { ideal: 30, max: 30 },
          width: { ideal: 1280, max: 1280 },
          height: { ideal: 720, max: 720 },
        },
        audio: false,
        selfBrowserSurface: 'exclude',
      };
      const media = await navigator.mediaDevices.getDisplayMedia(options);
      if (!media.getVideoTracks().length) {
        media.getTracks().forEach((track) => track.stop());
        throw new Error('No video track');
      }
      stream?.getTracks().forEach((track) => track.stop());
      setStream(media);
    } catch {
      setCameraError(mode === 'youtube'
        ? 'Chưa chia sẻ được tab. Hãy chọn tab đang phát YouTube trong hộp thoại của trình duyệt.'
        : 'Chưa chia sẻ được tab. Hãy chọn một tab trong hộp thoại của trình duyệt.');
    }
  };

  return (
    <PageShell>
      <PageHeader
        eyebrow="Phân tích trực tiếp"
        title="Phân tích trực tiếp"
        description="Kết nối camera, tab trình duyệt hoặc livestream YouTube để nhận mô tả hành động theo thời gian thực."
        action={
          <Pill tone={session ? 'green' : 'blue'}>
            <Sparkles size={16} aria-hidden="true" /> {session ? `Đang kết nối · ${session.id.slice(0, 8)}` : 'Sẵn sàng phân tích'}
          </Pill>
        }
      />
      {reconnectAttempt > 0 ? (
        <div className="notice warning" role="status">
          <strong>Mất kết nối luồng tạm thời:</strong> Đang tự kết nối lại (lần {reconnectAttempt}/{maxReconnectAttempts})...
        </div>
      ) : null}
      {error ? <div className="notice warning" role="alert"><strong>Không thể tiếp tục phiên:</strong> {error}</div> : null}
      {cameraError ? <div className="notice warning" role="alert">{cameraError}</div> : null}
      <p className="video-live-hint">
        Muốn tải tệp video có sẵn (MP4, WebM, MOV) lên để phân tích chạy nền và xem ảnh minh chứng?{' '}
        <Link to="/video-analysis" className="text-link">Mở Phân tích video</Link>.
      </p>
      <div className="live-grid">
        <Card className="camera-card">
          <ModelPicker value={modelId} onChange={setModelId} disabled={locked} />
          <div className="segmented live-source-tabs" role="tablist" aria-label="Nguồn hình ảnh trực tiếp">
            <button type="button" role="tab" aria-selected={mode === 'camera'} className={mode === 'camera' ? 'active' : ''} onClick={enableCamera} disabled={locked}>Camera</button>
            <button type="button" role="tab" aria-selected={mode === 'tab'} className={mode === 'tab' ? 'active' : ''} onClick={enableTab} disabled={locked}>Chia sẻ tab</button>
            <button type="button" role="tab" aria-selected={mode === 'youtube'} className={mode === 'youtube' ? 'active' : ''} onClick={enableYoutube} disabled={locked}>YouTube</button>
          </div>
          {mode === 'tab' ? <div className="youtube-source">
            <div className="youtube-capture-row">
              <Button icon={Monitor} variant="secondary" onClick={shareBrowserTab} disabled={locked}>
                {stream ? 'Chọn tab khác' : 'Chọn tab để chia sẻ'}
              </Button>
              <small>Chọn tab đang phát video. Nhịp lấy khung hình theo mô hình đã chọn.</small>
            </div>
            {stream ? <div className="youtube-capture-preview tab-capture-preview">
              <strong>Xem trước tab đang chia sẻ</strong>
              <div className="live-video-stage"><video ref={videoRef} autoPlay playsInline muted />
                <PersonOverlay videoRef={videoRef} observation={observation} /></div>
            </div> : <div className="notice">Chọn một tab trình duyệt để chia sẻ trước khi bắt đầu phiên phân tích.</div>}
          </div> : mode === 'youtube' ? <div className="youtube-source">
            <div className="youtube-url-row">
              <input
                type="url"
                aria-label="URL livestream YouTube"
                placeholder="https://www.youtube.com/live/..."
                value={youtubeUrl}
                onChange={(event) => setYoutubeUrl(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter') embedYoutube(); }}
                disabled={locked}
              />
              <Button onClick={embedYoutube} variant="secondary" disabled={locked}>Nhúng video</Button>
            </div>
            {youtubeId ? <>
              {!stream ? <div className="youtube-player">
                <iframe
                  title="Livestream YouTube"
                  src={`https://www.youtube-nocookie.com/embed/${youtubeId}?playsinline=1`}
                  allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div> : null}
              <a className="text-link" href={`https://www.youtube.com/watch?v=${youtubeId}`} target="_blank" rel="noopener noreferrer">Mở video trong tab YouTube để chia sẻ</a>
              <div className="youtube-capture-row">
                <Button icon={Monitor} variant="secondary" onClick={shareBrowserTab} disabled={locked}>Chia sẻ tab YouTube</Button>
                <small>Trong hộp thoại, chọn tab YouTube đang phát. AI nhận khung hình từ tab được chia sẻ.</small>
              </div>
              {stream ? <div className="youtube-capture-preview">
                <strong>Xem trước tab đang chia sẻ</strong>
                <div className="live-video-stage"><video ref={videoRef} autoPlay playsInline muted />
                  <PersonOverlay videoRef={videoRef} observation={observation} /></div>
              </div> : null}
            </> : <div className="notice">Nhập liên kết video hoặc livestream YouTube để bắt đầu.</div>}
          </div> : stream ? <CameraMock stream={stream} videoRef={videoRef}
            overlay={<PersonOverlay videoRef={videoRef} observation={observation} />} />
            : <div className="camera-mock camera-empty">
              <Camera size={36} aria-hidden="true" />
              <p>Cấp quyền webcam để xem hình ảnh trực tiếp và bắt đầu phân tích.</p>
              <Button icon={Camera} variant="secondary" onClick={enableCamera} disabled={locked}>Bật Camera</Button>
            </div>}
          <div className="control-row">
            <Button icon={Play} onClick={() => start(mode, videoRef.current, modelId)} disabled={locked || !modelId || (mode === 'camera' && !stream) || (mode === 'tab' && !stream) || (mode === 'youtube' && (!youtubeId || !stream))}>
              {isConnecting ? 'Đang kết nối...' : 'Bắt đầu'}
            </Button>
            {status === 'paused' ? (
              <Button icon={Play} variant="secondary" onClick={resume}>Tiếp tục</Button>
            ) : (
              <Button icon={Pause} variant="secondary" onClick={pause} disabled={status !== 'running'}>Tạm dừng</Button>
            )}
            <Button icon={Square} variant="danger" onClick={stop} disabled={!session || status === 'stopped'}>Dừng phiên</Button>
          </div>
          <small className="mock-label">
            {mode === 'camera'
              ? 'Khung hình camera được gửi an toàn qua máy chủ đến AI Service. Kết quả hiển thị sau khi đủ dữ liệu.'
              : mode === 'tab'
                ? 'Khung hình từ tab được chia sẻ gửi đến AI Service. Tạm dừng chỉ dừng gửi ảnh, không dừng nội dung tab.'
                : 'Player nhúng chỉ để xem trước. Khung hình phân tích lấy từ tab YouTube bạn chia sẻ.'}
          </small>
        </Card>
        <div className="live-results-stack">
          <Timeline
            events={history}
            activeId={current?.id}
            showPending={status === 'running' && session?.modelVersion.startsWith('openai:')}
          />
          <PredictionPanel event={current} status={status}>
            {current?.eventType ? <AnalysisEventDetails event={current} /> : null}
            {session?.mode === 'LIVE' && observation ? <div className="person-caption-list">
              <strong>Người đang quan sát ({observation.number_of_persons_detected})</strong>
              {observation.persons.length ? observation.persons.map((person) => {
                const caption = latestCaptionByPerson.get(`${person.track_id}:${person.generation}`);
                const unknown = unknownSubjects.includes(`${person.track_id}:${person.generation}`);
                return <div className="person-caption-row" key={`${person.track_id}:${person.generation}`}>
                  <span>{person.track_id}</span>
                  <p>{person.caption || (unknown ? 'Chưa rõ hành động của người này.' : caption ? `${caption.message} (${caption.timestamp})` : 'Đang chờ mô tả cho người này.')}
                    {person.action && person.action !== 'unknown' ? ` · ${person.action}` : ''}
                    {person.role && person.role !== 'unknown' ? ` · ${person.role}` : ''}
                    {person.carry?.length ? ` · ${person.carry.join(', ')}` : ''}</p>
                </div>;
              }) : <small>Chưa phát hiện người trong khung hình hiện tại.</small>}
            </div> : null}
          </PredictionPanel>
        </div>
      </div>
      <div className="dashboard-row">
        <StatCard icon={Users} label="Trạng thái phiên" value={session ? session.status : 'Chưa tạo'} meta="Luồng trực tiếp" tone="green" />
        <StatCard icon={Zap} label="Sự kiện đã nhận" value={String(history.length)} meta="Cập nhật trực tiếp" />
        <StatCard icon={Box} label="Mô hình đang dùng" value={session?.modelVersion ?? 'Chưa chọn'} meta="Phiên bản suy luận" />
      </div>
      {session?.mode === 'LIVE' ? (
        <details className="metrics-disclosure">
          <summary>Thông số kỹ thuật luồng ({metrics.acknowledgedFrames} khung hình đã xử lý)</summary>
          <LiveMetricsPanel metrics={metrics} />
        </details>
      ) : null}
      <PredictionTable events={history} title="Nhật ký sự kiện của phiên hiện tại" />
    </PageShell>
  );
}
