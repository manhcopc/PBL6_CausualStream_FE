import { useEffect, useRef, useState } from 'react';
import { Box, Gauge, Monitor, Pause, Play, Sparkles, Square, Users, Zap } from 'lucide-react';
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
  const { session, status, history, error, isConnecting, metrics, observation, unknownSubjects, start, pause, resume, stop } = useLiveSession();
  const [mode, setMode] = useState<'demo' | 'camera' | 'video' | 'tab' | 'youtube'>('demo');
  const [modelId, setModelId] = useState('');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoName, setVideoName] = useState('');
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
  useEffect(() => () => { if (videoUrl) URL.revokeObjectURL(videoUrl); }, [videoUrl]);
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
      setCameraError('Chia sẻ tab đã dừng. Phiên LIVE được kết thúc.');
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
      setMode('demo');
      setCameraError('Không thể truy cập webcam. Phiên phân tích vẫn dùng kịch bản Demo của backend.');
    }
  };

  const enableDemo = () => {
    stream?.getTracks().forEach((track) => track.stop());
    setStream(null);
    setMode('demo');
  };

  const enableVideo = () => {
    stream?.getTracks().forEach((track) => track.stop());
    setStream(null);
    setMode('video');
    setCameraError('');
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
      // The preview has its own frame rate; AI sampling follows the selected model.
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

  const selectVideo = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      setCameraError('Vui lòng chọn một tệp video.');
      return;
    }
    setVideoUrl(URL.createObjectURL(file));
    setVideoName(file.name);
    setCameraError('');
  };

  return (
    <PageShell>
      <PageHeader
        eyebrow="Phân tích trực tiếp"
        title="Phân tích trực tiếp"
        description="Điều khiển phiên phân tích và nhận caption events từ CausalStream Backend theo thời gian thực."
        action={
          <Pill tone={session ? 'green' : 'blue'}>
            <Sparkles size={16} /> {session ? `Backend session ${session.id.slice(0, 8)}` : 'Sẵn sàng kết nối Backend'}
          </Pill>
        }
      />
      {error ? <div className="notice warning"><strong>Không thể tiếp tục phiên:</strong> {error}</div> : null}
      {cameraError ? <div className="notice warning">{cameraError}</div> : null}
      {status === 'stopped' && !error && !cameraError && mode === 'video' ? <div className="notice">Phiên video đã kết thúc; kết quả đã được lưu trong Lịch sử.</div> : null}
      <div className="live-grid">
        <Card className="camera-card">
          {mode !== 'demo' ? <ModelPicker value={modelId} onChange={setModelId} disabled={locked} /> : null}
          <div className="segmented live-source-tabs">
            <button className={mode === 'demo' ? 'active' : ''} onClick={enableDemo} disabled={locked}>Demo Mode</button>
            <button className={mode === 'camera' ? 'active' : ''} onClick={enableCamera} disabled={locked}>Camera Live</button>
            <button className={mode === 'video' ? 'active' : ''} onClick={enableVideo} disabled={locked}>Video Live</button>
            <button className={mode === 'tab' ? 'active' : ''} onClick={enableTab} disabled={locked}>Chia sẻ tab</button>
            <button className={mode === 'youtube' ? 'active' : ''} onClick={enableYoutube} disabled={locked}>YouTube Live</button>
          </div>
          {mode === 'video' ? <>
            <input type="file" accept="video/*" aria-label="Chọn video để thử luồng LIVE" onChange={(event) => selectVideo(event.target.files?.[0])} disabled={status === 'running' || status === 'paused'} />
            {videoName ? <small>{videoName}</small> : null}
            <div className="camera-mock">
              <video ref={videoRef} src={videoUrl ?? undefined} muted playsInline />
              <PersonOverlay videoRef={videoRef} observation={observation} fileVideo />
            </div>
          </> : mode === 'tab' ? <div className="youtube-source">
            <div className="youtube-capture-row">
              <Button icon={Monitor} variant="secondary" onClick={shareBrowserTab} disabled={locked}>
                {stream ? 'Chọn tab khác' : 'Chọn tab để chia sẻ'}
              </Button>
              <small>Chọn tab đang phát video. Nhịp lấy ảnh theo model đã chọn.</small>
            </div>
            {stream ? <div className="youtube-capture-preview tab-capture-preview">
              <strong>Xem trước tab đang chia sẻ</strong>
              <div className="live-video-stage"><video ref={videoRef} autoPlay playsInline muted />
                <PersonOverlay videoRef={videoRef} observation={observation} /></div>
            </div> : <div className="notice">Chia sẻ tab trước khi bắt đầu phiên phân tích trực tiếp.</div>}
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
                  title="Livestream YouTube để demo"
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
          </div> : <CameraMock stream={mode === 'camera' ? stream : null} videoRef={videoRef}
            overlay={<PersonOverlay videoRef={videoRef} observation={observation} />} />}
          <div className="control-row">
            <Button icon={Play} onClick={() => start(mode, videoRef.current, modelId)} disabled={locked || (mode !== 'demo' && !modelId) || (mode === 'camera' && !stream) || (mode === 'video' && !videoUrl) || (mode === 'tab' && !stream) || (mode === 'youtube' && (!youtubeId || !stream))}>
              {isConnecting ? 'Đang kết nối...' : 'Start'}
            </Button>
            <Button icon={Pause} variant="secondary" onClick={pause} disabled={status !== 'running'}>Pause</Button>
            <Button icon={Play} variant="secondary" onClick={resume} disabled={status !== 'paused'}>Resume</Button>
            <Button icon={Square} variant="ghost" onClick={stop} disabled={!session || status === 'stopped'}>Stop</Button>
          </div>
          <small className="mock-label">
            {mode === 'camera'
              ? 'Khung hình camera được gửi qua Backend đến AI Service. Kết quả hiển thị sau khi AI xử lý đủ dữ liệu.'
              : mode === 'video'
                ? 'Video phát trong trình duyệt; phiên kết thúc khi video hết. Caption được lưu trong lịch sử phiên.'
                : mode === 'tab'
                  ? 'Khung hình từ tab được chia sẻ đi qua Backend đến AI Service. Pause tạm dừng gửi frame, không điều khiển nội dung tab.'
                : mode === 'youtube'
                  ? 'Player nhúng chỉ để xem. Khung hình phân tích lấy từ tab bạn chọn chia sẻ; Pause tạm dừng gửi frame, không điều khiển YouTube.'
                : 'Demo có 4 bước và tự kết thúc; chọn Camera, Video hoặc Chia sẻ tab để phân tích nguồn hình ảnh thật.'}
          </small>
        </Card>
        <Timeline
          events={history}
          activeId={current?.id}
          showPending={status === 'running' && session?.modelVersion.startsWith('openai:')}
          onSeek={mode === 'video' && !locked ? (seconds) => {
            if (videoRef.current) videoRef.current.currentTime = seconds;
          } : undefined}
        />
      </div>
      <div className="dashboard-row">
        <PredictionPanel event={current} status={status}>
          {current?.eventType ? <AnalysisEventDetails event={current} /> : null}
          {session?.mode === 'LIVE' && observation ? <div className="person-caption-list">
            <strong>Người đang quan sát ({observation.number_of_persons_detected})</strong>
            {observation.persons.length ? observation.persons.map((person) => {
              const caption = latestCaptionByPerson.get(`${person.track_id}:${person.generation}`);
              const unknown = unknownSubjects.includes(`${person.track_id}:${person.generation}`);
              return <div className="person-caption-row" key={`${person.track_id}:${person.generation}`}>
                <span>{person.track_id}</span>
                <p>{unknown ? 'Chưa rõ hành động của người này.' : caption ? `${caption.message} (${caption.timestamp})` : 'Đang chờ mô tả cho người này.'}</p>
              </div>;
            }) : <small>Chưa phát hiện người trong khung hình hiện tại.</small>}
          </div> : null}
        </PredictionPanel>
        <StatCard icon={Users} label="Phiên hiện tại" value={session ? session.status : 'Chưa tạo'} meta={session?.mode ?? (mode === 'demo' ? 'DEMO' : 'LIVE')} tone="green" />
        <StatCard icon={Zap} label="Sự kiện đã nhận" value={String(history.length)} meta="Từ Backend API" />
        <StatCard icon={Gauge} label="Chế độ xử lý" value={session?.mode ?? (mode === 'demo' ? 'DEMO' : 'LIVE')} meta="Luồng phiên hiện tại" tone="green" />
        <StatCard icon={Box} label="Phiên bản mô hình" value={session?.modelVersion ?? 'Chưa xác định'} meta="Do backend cung cấp" />
      </div>
      {session?.mode === 'LIVE' ? <LiveMetricsPanel metrics={metrics} /> : null}
      <PredictionTable events={history} title="Caption events của phiên hiện tại" />
    </PageShell>
  );
}
