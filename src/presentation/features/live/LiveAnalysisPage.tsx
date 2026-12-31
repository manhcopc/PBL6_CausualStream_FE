import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity, ArrowRight, Box, Camera, Clock3, Layers, Monitor, Pause, Play,
  RefreshCw, RotateCcw, Sparkles, Square, Users,
} from 'lucide-react';
import {
  Button,
  CameraMock,
  Card,
  PageHeader,
  PageShell,
  Pill,
  PredictionPanel,
  Timeline,
} from '@/presentation/components';
import { AnalysisEventDetails } from '@/presentation/components/AnalysisEventDetails';
import { AnalysisWindows, useAnalysisWindows } from '@/presentation/features/video/AnalysisWindows';
import { useLiveSession } from './hooks/useLiveSession';
import { LiveEventFeed } from './LiveEventFeed';
import { LiveMetricsPanel } from './LiveMetricsPanel';
import { PersonOverlay } from './PersonOverlay';
import { PersonRoster } from './PersonRoster';
import { ModelPicker } from './ModelPicker';
import { EdgeActionPicker } from './EdgeActionPicker';
import {
  collectTrackOptions,
  filterLiveFeedEvents,
  latestLiveCaptionsByPerson,
  latestLivePrediction,
  LIVE_REFERENCE_LABEL,
  sessionHasReviewLane,
} from './reviewLabels';
import { youtubeVideoId } from './youtube';

export function LiveAnalysisPage() {
  const {
    session, status, history, error, isConnecting, metrics, observation,
    unknownSubjects, reconnectAttempt, maxReconnectAttempts, start, pause, resume, stop,
  } = useLiveSession();
  const [mode, setMode] = useState<'camera' | 'tab' | 'youtube'>('camera');
  const [modelId, setModelId] = useState('');
  const [targetActions, setTargetActions] = useState<string[]>([]);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [youtubeId, setYoutubeId] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState('');
  const [resultsTab, setResultsTab] = useState<'windows' | 'events'>('windows');
  const [feedQuery, setFeedQuery] = useState('');
  const [trackFilter, setTrackFilter] = useState('ALL');
  const [feedPage, setFeedPage] = useState(1);
  const videoRef = useRef<HTMLVideoElement>(null);

  const {
    results: analysisResults,
    error: analysisError,
    isLoading: analysisLoading,
    reload: reloadAnalysis,
  } = useAnalysisWindows(
    session?.mode === 'LIVE' ? session.id : undefined,
    status === 'running' || status === 'paused',
  );

  const roster = session?.mode === 'LIVE' ? observation?.roster : undefined;
  const hasReviewLane = sessionHasReviewLane(session);
  const feedHistory = useMemo(() => filterLiveFeedEvents(history), [history]);
  const current = useMemo(() => latestLivePrediction(history), [history]);
  const latestCaptionByPerson = useMemo(() => latestLiveCaptionsByPerson(history), [history]);
  const locked = isConnecting || status === 'running' || status === 'paused';
  const trackOptions = useMemo(() => collectTrackOptions(feedHistory, roster), [feedHistory, roster]);
  const selectedTrackId = trackFilter === 'ALL' ? null : trackFilter;
  const hasFeedFilter = Boolean(feedQuery.trim()) || trackFilter !== 'ALL';
  const showSegments = Boolean(
    feedHistory.some((event) => event.segmentStatus)
    || (status === 'running' && session?.modelVersion.startsWith('openai:')),
  );
  const windowCount = analysisResults?.items.length ?? 0;

  useEffect(() => {
    setTrackFilter('ALL');
  }, [session?.id]);

  useEffect(() => {
    setFeedPage(1);
  }, [feedQuery, trackFilter]);

  // Refresh 15-second analysis windows once more after a session stops so closed windows appear immediately.
  useEffect(() => {
    if ((status === 'stopped' || session?.status === 'COMPLETED') && session?.mode === 'LIVE') {
      reloadAnalysis(false);
    }
  }, [status, session?.id, session?.mode, session?.status, reloadAnalysis]);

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
        title="Phân tích trực tiếp"
        action={session ? (
          <Pill tone={status === 'running' ? 'green' : status === 'paused' ? 'amber' : 'gray'}>
            <Sparkles size={16} aria-hidden="true" /> Phiên #{session.id.slice(0, 8)}
          </Pill>
        ) : undefined}
      />
      {reconnectAttempt > 0 ? (
        <div className="notice warning" role="status">
          <strong>Mất kết nối luồng tạm thời:</strong> Đang tự kết nối lại (lần {reconnectAttempt}/{maxReconnectAttempts})...
        </div>
      ) : null}
      {error ? <div className="notice warning" role="alert"><strong>Không thể tiếp tục phiên:</strong> {error}</div> : null}
      {cameraError ? <div className="notice warning" role="alert">{cameraError}</div> : null}

      <div className="live-grid live-studio-grid">
        <Card className="camera-card">
          <ModelPicker value={modelId} onChange={setModelId} disabled={locked} />
          {modelId === 'causal_edge_live' ? (
            <EdgeActionPicker
              value={targetActions}
              onChange={setTargetActions}
              disabled={locked}
              context="live"
            />
          ) : null}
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
          </div> : stream ? (
            <CameraMock
              stream={stream}
              videoRef={videoRef}
              status={status}
              overlay={<PersonOverlay videoRef={videoRef} observation={observation} />}
            />
          ) : (
            <div className="camera-mock camera-empty">
              <Camera size={36} aria-hidden="true" />
              <p>Cấp quyền webcam để xem hình ảnh trực tiếp và bắt đầu phân tích.</p>
              <Button icon={Camera} variant="secondary" onClick={enableCamera} disabled={locked}>Bật Camera</Button>
            </div>
          )}
          <div className="control-row">
            <Button icon={Play} onClick={() => start(mode, videoRef.current, modelId, targetActions)} disabled={locked || !modelId || (mode === 'camera' && !stream) || (mode === 'tab' && !stream) || (mode === 'youtube' && (!youtubeId || !stream))}>
              {isConnecting ? 'Đang kết nối...' : 'Bắt đầu'}
            </Button>
            {status === 'paused' ? (
              <Button icon={Play} variant="secondary" onClick={resume}>Tiếp tục</Button>
            ) : (
              <Button icon={Pause} variant="secondary" onClick={pause} disabled={status !== 'running'}>Tạm dừng</Button>
            )}
            <Button icon={Square} variant="danger" onClick={() => { void stop(); }} disabled={!session || status === 'stopped'}>Dừng phiên</Button>
          </div>
          {session?.mode === 'LIVE' ? (
            <details className="metrics-disclosure live-inline-metrics">
              <summary>Thông số kỹ thuật luồng ({metrics.acknowledgedFrames} khung hình)</summary>
              <LiveMetricsPanel metrics={metrics} />
            </details>
          ) : null}
        </Card>

        <div className="live-results-stack live-studio-results">
          <div className="live-session-strip" aria-label="Tóm tắt phiên trực tiếp">
            <span className="live-strip-item">
              <Users size={15} aria-hidden="true" />
              <strong>{session ? session.status : 'Chưa tạo phiên'}</strong>
            </span>
            <span className="live-strip-item">
              <Activity size={15} aria-hidden="true" />
              <strong>{feedHistory.length} sự kiện</strong>
            </span>
            <span className="live-strip-item">
              <Box size={15} aria-hidden="true" />
              <strong>{session?.modelVersion ?? (modelId || 'Chưa chọn mô hình')}</strong>
            </span>
            {session ? (
              <Link to={`/history?session_id=${encodeURIComponent(session.id)}`} className="text-link home-models-link">
                Mở Lịch sử <ArrowRight size={14} aria-hidden="true" />
              </Link>
            ) : null}
          </div>

          <PredictionPanel
            event={current}
            status={status}
            referenceLabel={hasReviewLane ? LIVE_REFERENCE_LABEL : undefined}
          >
            {current?.eventType ? <AnalysisEventDetails event={current} /> : null}
            {session?.mode === 'LIVE' && observation ? (
              <div className="person-caption-list">
                <strong>Người đang quan sát ({observation.number_of_persons_detected})</strong>
                <div className="person-caption-scroll">
                  {observation.persons.length ? observation.persons.map((person) => {
                    const caption = latestCaptionByPerson.get(`${person.track_id}:${person.generation}`);
                    const unknown = unknownSubjects.includes(`${person.track_id}:${person.generation}`);
                    return (
                      <div className="person-caption-row" key={`${person.track_id}:${person.generation}`}>
                        <span>{person.track_id}</span>
                        <p>
                          {person.caption || (unknown ? 'Chưa rõ hành động của người này.' : caption ? `${caption.message} (${caption.timestamp})` : 'Đang chờ mô tả cho người này.')}
                          {person.action && person.action !== 'unknown' ? ` · ${person.action}` : ''}
                          {person.role && person.role !== 'unknown' ? ` · ${person.role}` : ''}
                          {person.carry?.length ? ` · ${person.carry.join(', ')}` : ''}
                        </p>
                      </div>
                    );
                  }) : <small className="muted">Chưa phát hiện người trong khung hình hiện tại.</small>}
                </div>
              </div>
            ) : null}
          </PredictionPanel>

          <PersonRoster
            roster={roster}
            selectedTrackId={selectedTrackId}
            onSelectTrack={(id) => setTrackFilter(id ?? 'ALL')}
          />

          {showSegments ? (
            <Timeline
              events={feedHistory}
              activeId={current?.id}
              showPending={status === 'running' && session?.modelVersion.startsWith('openai:')}
            />
          ) : null}

          <Card className="live-feed-card">
            <div className="live-results-tabs-head">
              <div className="segmented" role="tablist" aria-label="Chế độ xem kết quả trực tiếp">
                <button
                  type="button"
                  role="tab"
                  aria-selected={resultsTab === 'windows'}
                  className={resultsTab === 'windows' ? 'active' : ''}
                  onClick={() => setResultsTab('windows')}
                >
                  <Layers size={15} aria-hidden="true" /> Khối 15 giây ({windowCount})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={resultsTab === 'events'}
                  className={resultsTab === 'events' ? 'active' : ''}
                  onClick={() => setResultsTab('events')}
                >
                  <Clock3 size={15} aria-hidden="true" /> Dòng sự kiện ({feedHistory.length})
                </button>
              </div>
              {resultsTab === 'windows' && session ? (
                <button
                  type="button"
                  className="inline-retry-btn"
                  onClick={() => reloadAnalysis(false)}
                  disabled={analysisLoading}
                >
                  <RefreshCw size={13} aria-hidden="true" /> Cập nhật
                </button>
              ) : resultsTab === 'events' && hasFeedFilter ? (
                <button
                  type="button"
                  className="inline-retry-btn"
                  onClick={() => { setFeedQuery(''); setTrackFilter('ALL'); }}
                >
                  <RotateCcw size={13} aria-hidden="true" /> Xóa lọc
                </button>
              ) : null}
            </div>

            {resultsTab === 'windows' ? (
              <div className="live-windows-wrap">
                {analysisError ? (
                  <div className="notice warning inline-error-row" role="alert">
                    <span>{analysisError}</span>
                    <button type="button" className="inline-retry-btn" onClick={() => reloadAnalysis(false)}>
                      <RefreshCw size={13} aria-hidden="true" /> Thử lại
                    </button>
                  </div>
                ) : null}
                {session && analysisResults && (
                  analysisResults.items.length > 0
                  || Object.keys(analysisResults.actions).length > 0
                  || (analysisResults.provisional?.length ?? 0) > 0
                ) ? (
                  <AnalysisWindows
                    key={session.id}
                    sessionId={session.id}
                    results={analysisResults}
                    trackId={selectedTrackId}
                    reviewLane={hasReviewLane}
                  />
                ) : session ? (
                  <div className="empty-cta-box compact-empty">
                    <Layers size={30} aria-hidden="true" />
                    <strong>{status === 'running' ? 'Đang tổng hợp khối 15 giây...' : 'Chưa có khối 15 giây nào'}</strong>
                    <p>
                      {status === 'running'
                        ? 'Hệ thống tự động gom hành động, tóm tắt cảnh và ảnh minh chứng theo từng cụm 15 giây.'
                        : 'Bắt đầu hoặc chạy thêm vài giây để hệ thống tạo các khối 15 giây và ảnh minh chứng.'}
                    </p>
                  </div>
                ) : (
                  <div className="empty-cta-box compact-empty">
                    <Layers size={30} aria-hidden="true" />
                    <strong>Chưa có khối 15 giây</strong>
                    <p>Chọn mô hình, bật nguồn hình ảnh ở cột bên trái rồi bấm “Bắt đầu”. Các khối 15 giây và ảnh minh chứng sẽ hiển thị tại đây.</p>
                  </div>
                )}
              </div>
            ) : (
              <LiveEventFeed
                events={feedHistory}
                latestEventId={current?.id}
                feedQuery={feedQuery}
                onFeedQueryChange={setFeedQuery}
                trackFilter={trackFilter}
                onTrackFilterChange={setTrackFilter}
                trackOptions={trackOptions}
                hasRoster={Boolean(roster && roster.length > 0)}
                reviewLane={hasReviewLane}
                feedPage={feedPage}
                onFeedPageChange={setFeedPage}
              />
            )}
          </Card>
        </div>
      </div>
    </PageShell>
  );
}
