import { useCallback, useEffect, useRef, useState } from 'react';
import { authMode, getAccessToken } from '@/infrastructure/auth/supabaseAuth';
import { getLocalCsrfToken } from '@/infrastructure/auth/localAuth';
import { registerActiveSessionCleanup } from '@/infrastructure/auth/activeSession';
import type { StreamAnalysisEventDto, StreamCaptionDto, StreamObservationDto, StreamResponseDto } from '@/adapters/api/contracts';
import { formatEventTimestamp } from '@/adapters/mappers/causalStreamMapper';
import { segmentLabels } from '@/domain/entities/analysis';
import type { AnalysisSession, PredictionEvent, SessionStatus } from '@/domain/entities/analysis';
import { appConfig } from '@/infrastructure/config/appConfig';
import { ApiError } from '@/infrastructure/http/HttpClient';
import { causalStreamRepository } from '@/infrastructure/di/container';
import { StreamingClient, StreamingError } from '@/infrastructure/ws/StreamingClient';
import { SessionUseCases } from '@/use-cases/sessions/SessionUseCases';
import { enqueueLiveFrame, shouldCompressFrame, type QueuedFrame } from './liveQueue';

const DEFAULT_FRAME_INTERVAL_MS = 500;
const SAMPLE_POLL_MS = 100;
const OPENAI_BACKLOG_LIMIT = 24;
const SCRATCH110K_BACKLOG_LIMIT = 32;
const FILE_VIDEO_PAUSE_DEPTH = 8;
const FILE_VIDEO_RESUME_DEPTH = 3;
const MAX_RECONNECT_ATTEMPTS = 6;
const sessionUseCases = new SessionUseCases(causalStreamRepository);

export interface LiveMetrics {
  acknowledgedFrames: number;
  droppedFrames: number;
  reconnects: number;
  queueDepth: number;
  queueWaitMs: number | null;
  roundTripMs: number | null;
  inferenceMs: number | null;
  stepLatencyMs: number | null;
  otherMs: number | null;
  captionLagMs: number | null;
}

const initialMetrics: LiveMetrics = {
  acknowledgedFrames: 0, droppedFrames: 0, reconnects: 0, queueDepth: 0,
  queueWaitMs: null, roundTripMs: null, inferenceMs: null, stepLatencyMs: null,
  otherMs: null, captionLagMs: null,
};

const errorMessage = (error: unknown): string => {
  if (error instanceof ApiError && error.code === 'MODEL_BUSY')
    return 'Một model khác đang có phiên phân tích. Hãy kết thúc phiên đó trước khi chuyển model.';
  if (error instanceof ApiError && error.code === 'MODEL_NOT_INSTALLED')
    return 'Model chưa có đủ trọng số trên AI Service.';
  if (error instanceof ApiError) return `${error.message} (${error.code})`;
  if (error instanceof StreamingError) return `${error.message} (${error.code})`;
  return 'Đã xảy ra lỗi ngoài dự kiến.';
};

const captureFrame = async (
  video: HTMLVideoElement, canvas: HTMLCanvasElement, compressed: boolean,
): Promise<string | null> => {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth || !video.videoHeight) return null;
  const longestSide = Math.max(video.videoWidth, video.videoHeight);
  const scale = Math.min(1, (compressed ? 480 : 640) / longestSide);
  const width = Math.max(1, Math.round(video.videoWidth * scale));
  const height = Math.max(1, Math.round(video.videoHeight * scale));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.drawImage(video, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', compressed ? 0.55 : 0.72);
  });
  if (!blob) return null;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result.split(',', 2)[1] ?? null : null);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
};

const streamCaptionToEvent = (message: StreamCaptionDto): PredictionEvent => ({
  id: message.event_id,
  sessionId: message.stream_id,
  timestamp: formatEventTimestamp(message.end_ms, message.start_ms, message.end_ms),
  seconds: message.end_ms / 1_000,
  startMs: message.start_ms,
  endMs: message.end_ms,
  segmentStatus: message.segment_status,
  action: message.segment_status ? segmentLabels[message.segment_status] : 'Phát mô tả mới',
  actionEn: 'Streaming caption',
  confidence: null,
  inferenceMs: message.inference_ms,
  processingDelayMs: message.processing_delay_ms,
  modelId: message.model_id,
  decision: message.caption === null ? 'WAIT' : 'SPEAK',
  captionDecision: message.caption === null ? 'WAIT' : 'EMIT',
  message: message.caption ?? (message.segment_status ? segmentLabels[message.segment_status] : '–'),
  source: message.is_mock ? 'AI Mock' : 'AI Service',
  description: `Sự kiện ${message.start_ms}-${message.end_ms} ms từ ${message.model_id}.`,
  subjectTrackId: message.subject_track_id ?? null,
  subjectGeneration: message.subject_generation ?? null,
});

const streamAnalysisToEvent = (message: StreamAnalysisEventDto): PredictionEvent => ({
  id: message.event_id,
  sessionId: message.stream_id,
  timestamp: formatEventTimestamp(message.end_ms, message.start_ms, message.end_ms),
  seconds: message.end_ms / 1_000,
  startMs: message.start_ms,
  endMs: message.end_ms,
  action: ({ micro_step: 'Bước phân tích', scene_popup: 'Cảnh mới', chapter_summary: 'Tóm tắt chương', person_caption: 'Mô tả người', scene_caption: 'Mô tả cảnh', action_event: 'Sự kiện hành động' })[message.event_type],
  actionEn: message.event_type,
  confidence: typeof message.payload.confidence === 'number' ? message.payload.confidence : null,
  inferenceMs: typeof message.payload.model_latency_ms === 'number' ? message.payload.model_latency_ms : null,
  processingDelayMs: typeof message.payload.latency_ms === 'number' ? message.payload.latency_ms : null,
  modelId: message.model_id,
  decision: message.caption ? 'SPEAK' : 'WAIT',
  captionDecision: message.caption ? 'EMIT' : 'WAIT',
  message: message.caption ?? 'Không có mô tả',
  source: 'AI Service',
  description: `${message.event_type} từ ${message.model_id}`,
  eventType: message.event_type,
  subjectTrackId: typeof message.payload.track_id === 'string' ? message.payload.track_id : null,
  subjectGeneration: typeof message.payload.track_id === 'string' ? 0 : null,
  analysisPayload: message.payload,
});

export function useLiveSession() {
  const [session, setSession] = useState<AnalysisSession | null>(null);
  const [status, setStatus] = useState<SessionStatus>('idle');
  const [history, setHistory] = useState<PredictionEvent[]>([]);
  const [error, setError] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);
  const [metrics, setMetrics] = useState<LiveMetrics>(initialMetrics);
  const [observation, setObservation] = useState<StreamObservationDto | null>(null);
  const [unknownSubjects, setUnknownSubjects] = useState<string[]>([]);
  const [videoBuffering, setVideoBuffering] = useState(false);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const lastRoundTripRef = useRef<number | null>(null);
  const activeSessionIdRef = useRef<string | null>(null);
  const unregisterActiveCleanupRef = useRef<(() => void) | null>(null);
  const streamClientRef = useRef<StreamingClient | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileVideoRef = useRef(false);
  const streamStartedAtRef = useRef(0);
  const frameIndexRef = useRef(0);
  const flushLiveRef = useRef<(() => void) | null>(null);
  const lastCapturedTimestampRef = useRef(-1);

  useEffect(() => () => {
    streamClientRef.current?.close();
    unregisterActiveCleanupRef.current?.();
    if (activeSessionIdRef.current) {
      const sessionId = activeSessionIdRef.current;
      void getAccessToken().then((token) => fetch(`${appConfig.apiBaseUrl}/api/v1/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE', keepalive: true,
        credentials: authMode === 'local' ? 'include' : undefined,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(authMode === 'local' && getLocalCsrfToken() ? { 'X-CSRF-Token': getLocalCsrfToken()! } : {}),
        },
      })).catch(() => undefined);
      activeSessionIdRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (status !== 'running' || !session || session.mode !== 'LIVE') return;
    let cancelled = false;
    let sending = false;
    let ended = false;
    let finishing = false;
    let capturing = false;
    let pausedForBackpressure = false;
    const queue: QueuedFrame[] = [];
    const canvas = document.createElement('canvas');
    const frameIntervalMs = session.frameIntervalMs || DEFAULT_FRAME_INTERVAL_MS;
    const backlogLimit = session.modelVersion.startsWith('openai:')
      ? OPENAI_BACKLOG_LIMIT
      : session.modelVersion.startsWith('scratch110k:')
        ? SCRATCH110K_BACKLOG_LIMIT
        : undefined;

    const finish = () => {
      if (cancelled || finishing || !ended || sending || queue.length) return;
      finishing = true;
      setVideoBuffering(false);
      setStatus('stopped');
      streamClientRef.current?.close();
      void sessionUseCases.complete(session.id)
        .then((result) => {
          activeSessionIdRef.current = null;
          setSession((value) => value ? { ...value, status: 'COMPLETED' } : value);
          if (result.finalizationPending) setError('Phiên đã dừng. Backend sẽ thử lấy tóm tắt cuối khi AI kết nối lại.');
        })
        .catch((requestError) => setError(errorMessage(requestError)));
    };

    const sendWithRecovery = async (item: QueuedFrame): Promise<{ response: StreamResponseDto | null; roundTripMs: number | null }> => {
      let lastError: unknown = new StreamingError('STREAM_CLOSED', 'Luồng đã đóng.');
      for (let attempt = 0; attempt <= MAX_RECONNECT_ATTEMPTS; attempt += 1) {
        if (cancelled) throw lastError;
        if (attempt > 0) {
          if (!cancelled) setReconnectAttempt(attempt);
          streamClientRef.current?.close();
          await new Promise((resolve) => window.setTimeout(resolve, Math.min(500 * (2 ** (attempt - 1)), 4_000)));
          if (cancelled) throw lastError;
          try {
            const remote = await sessionUseCases.get(session.id);
            if (remote.status !== 'ACTIVE') {
              throw new StreamingError('SESSION_NOT_ACTIVE', 'Phiên không còn hoạt động.');
            }
            if (remote.lastFrameIndex !== null && remote.lastFrameIndex >= item.frame.frame_index) {
              const storedEvents = await causalStreamRepository.listSessionEvents(session.id);
              if (!cancelled) {
                setHistory((current) => {
                  const known = new Set(current.map((event) => event.id));
                  return [...current, ...storedEvents.filter((event) => !known.has(event.id))];
                });
              }
              return { response: null, roundTripMs: null };
            }
            const replacement = new StreamingClient(appConfig.wsBaseUrl, (value) => {
              if (!cancelled && value.stream_id === session.id) setObservation(value);
            }, (value) => {
              if (!cancelled && value.stream_id === session.id) {
                const modelMs = value.payload.model_latency_ms;
                const stepMs = value.payload.latency_ms;
                if (typeof modelMs === 'number' || typeof stepMs === 'number') {
                  setMetrics((current) => ({
                    ...current,
                    inferenceMs: typeof modelMs === 'number' ? modelMs : current.inferenceMs,
                    stepLatencyMs: typeof stepMs === 'number' ? stepMs : current.stepLatencyMs,
                  }));
                }
                setHistory((items) => {
                  const byId = new Map(items.map((event) => [event.id, event]));
                  byId.set(value.event_id, streamAnalysisToEvent(value));
                  return [...byId.values()].sort((a, b) => a.seconds - b.seconds);
                });
              }
            });
            await replacement.connect(session.id);
            if (cancelled) {
              replacement.close();
              throw lastError;
            }
            streamClientRef.current = replacement;
            setMetrics((current) => ({ ...current, reconnects: current.reconnects + 1 }));
          } catch (recoveryError) {
            lastError = recoveryError;
            if (recoveryError instanceof StreamingError && recoveryError.code === 'SESSION_NOT_ACTIVE') throw recoveryError;
            continue;
          }
        }
        try {
          const client = streamClientRef.current;
          if (!client) throw new StreamingError('STREAM_CLOSED', 'Luồng đã đóng.');
          const attemptStartedAt = performance.now();
          const response = await client.sendFrame(item.frame);
          if (!cancelled) setReconnectAttempt(0);
          return { response, roundTripMs: Math.round(performance.now() - attemptStartedAt) };
        } catch (sendError) {
          lastError = sendError;
          if (sendError instanceof StreamingError && ![
            'STREAM_CLOSED', 'STREAM_NOT_OPEN', 'WEBSOCKET_ERROR', 'RESPONSE_TIMEOUT',
            'FRAME_OUT_OF_ORDER', 'AI_SERVICE_UNAVAILABLE',
          ].includes(sendError.code)) throw sendError;
        }
      }
      throw lastError;
    };

    const sendNext = async () => {
      if (cancelled || sending || !queue.length) {
        finish();
        return;
      }
      const item = queue.shift();
      if (!item) return;
      sending = true;
      try {
        const sentAt = performance.now();
        const { response, roundTripMs } = await sendWithRecovery(item);
        if (cancelled) return;
        const receivedAt = performance.now();
        const caption = response?.type === 'observation' ? response.caption : response?.type === 'caption' ? response : null;
        const captions = response?.type === 'segment_batch' ? response.segments : caption ? [caption] : [];
        const lastCaption = captions[captions.length - 1];
        const inferenceMs = response?.type === 'no_event' ? response.inference_ms ?? null
          : captions.find((entry) => entry.inference_ms !== null)?.inference_ms ?? null;
        if (!cancelled && response?.type === 'observation') setObservation(response);
        if (roundTripMs !== null) lastRoundTripRef.current = roundTripMs;
        const currentMediaMs = fileVideoRef.current
          ? (videoRef.current?.currentTime ?? 0) * 1_000
          : receivedAt - streamStartedAtRef.current;
        setMetrics((current) => ({
          ...current,
          acknowledgedFrames: current.acknowledgedFrames + 1,
          queueDepth: queue.length,
          queueWaitMs: Math.round(sentAt - item.capturedAt),
          roundTripMs: roundTripMs ?? current.roundTripMs,
          inferenceMs: inferenceMs ?? current.inferenceMs,
          otherMs: inferenceMs === null || roundTripMs === null
            ? current.otherMs : Math.max(0, Math.round(roundTripMs - inferenceMs)),
          captionLagMs: lastCaption
            ? Math.max(0, Math.round(currentMediaMs - lastCaption.end_ms)) : current.captionLagMs,
        }));
        if (captions.length) {
          if (caption?.subject_track_id != null) {
            const key = `${caption.subject_track_id}:${caption.subject_generation ?? 0}`;
            setUnknownSubjects((current) => current.filter((value) => value !== key));
          }
          setHistory((items) => {
            const byId = new Map(items.map((event) => [event.id, event]));
            for (const entry of captions) byId.set(entry.event_id, streamCaptionToEvent(entry));
            return [...byId.values()].sort((a, b) => a.seconds - b.seconds);
          });
        }
        if (!cancelled && response?.type === 'no_event' && response.caption_status === 'unknown' && response.subject_track_id != null) {
          const key = `${response.subject_track_id}:${response.subject_generation ?? 0}`;
          setUnknownSubjects((current) => current.includes(key) ? current : [...current, key]);
        }
      } catch (requestError) {
        if (cancelled) return;
        setError(errorMessage(requestError));
        setStatus('stopped');
        streamClientRef.current?.close();
        void sessionUseCases.complete(session.id)
          .then((result) => {
            activeSessionIdRef.current = null;
            setSession((value) => value ? { ...value, status: 'COMPLETED' } : value);
            if (result.finalizationPending) setError('Phiên đã dừng. Backend sẽ thử lấy tóm tắt cuối khi AI kết nối lại.');
          })
          .catch(() => undefined);
        return;
      } finally {
        sending = false;
      }
      if (pausedForBackpressure && !cancelled && !ended && queue.length <= FILE_VIDEO_RESUME_DEPTH) {
        pausedForBackpressure = false;
        setVideoBuffering(false);
        void videoRef.current?.play().catch(() => {
          if (!cancelled) setError('Không thể tiếp tục phát video sau khi chờ AI xử lý.');
        });
      }
      if (!cancelled) void sendNext();
    };

    const flush = () => {
      if (cancelled || ended) return;
      ended = true;
      setVideoBuffering(false);
      const capturedAt = performance.now();
      const timestamp = fileVideoRef.current
        ? Math.round((videoRef.current?.currentTime ?? 0) * 1_000)
        : Math.round(capturedAt - streamStartedAtRef.current);
      if (lastCapturedTimestampRef.current >= 0) {
        queue.push({
          frame: {
            type: 'flush', stream_id: session.id, frame_index: frameIndexRef.current++,
            timestamp_ms: Math.max(lastCapturedTimestampRef.current, timestamp),
          },
          capturedAt,
        });
      }
      void sendNext();
    };
    flushLiveRef.current = flush;

    const capture = async () => {
      const video = videoRef.current;
      if (cancelled || !video || capturing || ended) return;
      const capturedAt = performance.now();
      if (fileVideoRef.current && video.ended) {
        flush();
        return;
      }
      if (video.paused) return;

      const timestamp = fileVideoRef.current
        ? Math.round(video.currentTime * 1_000)
        : Math.max(0, Math.round(capturedAt - streamStartedAtRef.current));
      const sampleSlot = Math.floor(timestamp / frameIntervalMs);
      if (sampleSlot <= Math.floor(lastCapturedTimestampRef.current / frameIntervalMs)) return;

      capturing = true;
      try {
        const image = await captureFrame(video, canvas, shouldCompressFrame(queue.length, lastRoundTripRef.current));
        if (!image || cancelled || ended) return;
        lastCapturedTimestampRef.current = timestamp;
        const dropped = enqueueLiveFrame(queue, {
          frame: {
            type: 'frame', stream_id: session.id, frame_index: frameIndexRef.current++,
            timestamp_ms: timestamp, image_b64: image,
          },
          capturedAt,
        }, backlogLimit);
        setMetrics((current) => ({ ...current, queueDepth: queue.length, droppedFrames: current.droppedFrames + dropped }));
        if (fileVideoRef.current && !pausedForBackpressure && queue.length >= FILE_VIDEO_PAUSE_DEPTH) {
          pausedForBackpressure = true;
          video.pause();
          setVideoBuffering(true);
        }
        void sendNext();
      } catch {
        if (!cancelled) setError('Không thể chụp khung hình từ nguồn video.');
      } finally {
        capturing = false;
      }
    };

    const intervalId = window.setInterval(() => { void capture(); }, SAMPLE_POLL_MS);
    void capture();
    return () => {
      cancelled = true;
      if (flushLiveRef.current === flush) flushLiveRef.current = null;
      window.clearInterval(intervalId);
    };
  }, [session, status]);

  const start = useCallback(async (
    mode: 'camera' | 'video' | 'tab' | 'youtube',
    video: HTMLVideoElement | null = null,
    modelId?: string,
  ) => {
    streamClientRef.current?.close();
    setIsConnecting(true);
    setError('');
    setHistory([]);
    setMetrics(initialMetrics);
    setObservation(null);
    setUnknownSubjects([]);
    setVideoBuffering(false);
    lastRoundTripRef.current = null;
    try {
      const created = await sessionUseCases.startLive(mode === 'video' || mode === 'tab' || mode === 'youtube' ? 'VIDEO' : 'CAMERA', modelId);
      const streamingClient = new StreamingClient(appConfig.wsBaseUrl, (value) => {
        if (value.stream_id === created.id) setObservation(value);
      }, (value) => {
        if (value.stream_id === created.id) {
          const modelMs = value.payload.model_latency_ms;
          const stepMs = value.payload.latency_ms;
          if (typeof modelMs === 'number' || typeof stepMs === 'number') {
            setMetrics((current) => ({
              ...current,
              inferenceMs: typeof modelMs === 'number' ? modelMs : current.inferenceMs,
              stepLatencyMs: typeof stepMs === 'number' ? stepMs : current.stepLatencyMs,
            }));
          }
          setHistory((items) => {
            const byId = new Map(items.map((event) => [event.id, event]));
            byId.set(value.event_id, streamAnalysisToEvent(value));
            return [...byId.values()].sort((a, b) => a.seconds - b.seconds);
          });
        }
      });
      try {
        await streamingClient.connect(created.id);
        if (mode === 'video' && video) {
          video.currentTime = 0;
          await video.play();
        }
      } catch (streamError) {
        streamingClient.close();
        await sessionUseCases.complete(created.id).catch(() => undefined);
        throw streamError;
      }
      streamClientRef.current = streamingClient;
      videoRef.current = video;
      fileVideoRef.current = mode === 'video';
      streamStartedAtRef.current = performance.now();
      frameIndexRef.current = 0;
      lastCapturedTimestampRef.current = -1;
      setSession(created);
      activeSessionIdRef.current = created.id;
      unregisterActiveCleanupRef.current?.();
      unregisterActiveCleanupRef.current = registerActiveSessionCleanup(async () => {
        const id = activeSessionIdRef.current;
        if (!id) return;
        streamClientRef.current?.close();
        await sessionUseCases.complete(id);
        activeSessionIdRef.current = null;
      });
      setStatus('running');
    } catch (requestError) {
      setError(errorMessage(requestError));
      setStatus('idle');
    } finally {
      setIsConnecting(false);
    }
  }, []);

  const pause = useCallback(async () => {
    if (!session) return;
    try {
      setSession(await sessionUseCases.pause(session.id));
      if (fileVideoRef.current) videoRef.current?.pause();
      setStatus('paused');
      setVideoBuffering(false);
      setObservation(null);
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  }, [session]);

  const resume = useCallback(async () => {
    if (!session) return;
    try {
      setSession(await sessionUseCases.resume(session.id));
      if (fileVideoRef.current) await videoRef.current?.play();
      setStatus('running');
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  }, [session]);

  const stop = useCallback(async () => {
    if (session?.modelVersion.startsWith('openai:') && flushLiveRef.current) {
      if (fileVideoRef.current) videoRef.current?.pause();
      flushLiveRef.current();
      return;
    }
    streamClientRef.current?.close();
    streamClientRef.current = null;
    if (fileVideoRef.current) videoRef.current?.pause();
    setVideoBuffering(false);
    setReconnectAttempt(0);
    setStatus('stopped');
    setObservation(null);
    if (!session) return;
    try {
      const result = await sessionUseCases.complete(session.id);
      activeSessionIdRef.current = null;
      setSession((value) => value ? { ...value, status: 'COMPLETED' } : value);
      if (result.finalizationPending) setError('Phiên đã dừng. Backend sẽ thử lấy tóm tắt cuối khi AI kết nối lại.');
      else {
        const saved = await causalStreamRepository.listSessionEvents(session.id);
        setHistory((current) => {
          const byId = new Map(current.map((event) => [event.id, event]));
          for (const event of saved) byId.set(event.id, event);
          return [...byId.values()].sort((a, b) => a.seconds - b.seconds);
        });
      }
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  }, [session]);

  return {
    session, status, history, error, isConnecting, metrics, observation,
    unknownSubjects, videoBuffering, reconnectAttempt, maxReconnectAttempts: MAX_RECONNECT_ATTEMPTS,
    start, pause, resume, stop,
  };
}
