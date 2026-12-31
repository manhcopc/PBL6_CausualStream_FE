import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Check, Clock3, Copy, Shield } from 'lucide-react';
import { segmentLabels } from '@/domain/entities/analysis';
import type { PredictionEvent, SessionStatus } from '@/domain/entities/analysis';
import { Card, CardTitle, Pill } from './ui';

const statusMeta: Record<SessionStatus, { label: string; tone: 'green' | 'amber' | 'gray' }> = {
  idle: { label: 'Chờ bắt đầu', tone: 'gray' },
  running: { label: 'Đang phân tích', tone: 'green' },
  paused: { label: 'Đang tạm dừng', tone: 'amber' },
  stopped: { label: 'Đã dừng', tone: 'gray' },
};

const decisionLabel: Record<PredictionEvent['decision'], string> = {
  SPEAK: 'Phát mô tả',
  UPDATE: 'Cập nhật',
  WAIT: 'Đang quan sát',
};

export function CameraMock({
  stream,
  videoRef: externalVideoRef,
  overlay,
  status = 'idle',
}: {
  stream: MediaStream;
  videoRef?: RefObject<HTMLVideoElement>;
  overlay?: ReactNode;
  status?: SessionStatus;
}) {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const videoRef = externalVideoRef ?? localVideoRef;

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <div className="camera-mock is-live-stream">
      <video ref={videoRef} autoPlay playsInline muted />
      {overlay}
      <div className="camera-top-left">
        <span className={`live-dot ${status === 'running' ? '' : status === 'paused' ? 'is-paused' : 'is-idle'}`} />
        {status === 'running' ? 'Đang phân tích' : status === 'paused' ? 'Tạm dừng' : 'Webcam sẵn sàng'}
      </div>
    </div>
  );
}

export function PredictionPanel({
  event,
  status,
  referenceLabel,
  children,
}: {
  event?: PredictionEvent;
  status: SessionStatus;
  referenceLabel?: string;
  children?: ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const meta = statusMeta[status];
  const hasMessage = Boolean(event && event.message && event.message !== '-');
  const displayMessage = hasMessage
    ? event!.message
    : status === 'running'
      ? 'Đang quan sát khung hình, mô tả sẽ hiển thị khi đủ dữ liệu.'
      : status === 'paused'
        ? 'Phiên đang tạm dừng. Bấm Tiếp tục để nhận mô tả mới.'
        : 'Chưa có mô tả. Hãy chọn mô hình, nguồn hình ảnh và bấm Bắt đầu.';

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copyMessage = () => {
    if (!hasMessage || !event) return;
    void navigator.clipboard?.writeText(event.message)
      .then(() => setCopied(true))
      .catch(() => undefined);
  };

  return (
    <Card className="prediction-panel">
      <CardTitle
        icon={Shield}
        title="Mô tả mới nhất"
        action={(
          <div className="prediction-panel-badges">
            {referenceLabel ? <Pill tone="amber">{referenceLabel}</Pill> : null}
            <Pill tone={meta.tone}>{meta.label}</Pill>
          </div>
        )}
      />
      <div className="message-box">
        <div className="message-box-head">
          <div className="message-box-badges">
            {event ? <Pill tone={event.decision === 'SPEAK' ? 'green' : event.decision === 'UPDATE' ? 'blue' : 'gray'}>{decisionLabel[event.decision]}</Pill> : null}
            {event?.timestamp ? <span className="live-meta-chip"><Clock3 size={13} aria-hidden="true" /> {event.timestamp}</span> : null}
            {event?.subjectTrackId ? <Pill tone="gray">Người {event.subjectTrackId}</Pill> : null}
            {event?.confidence != null ? <Pill tone="blue">Tin cậy {Math.round(event.confidence * 100)}%</Pill> : null}
            {event?.inferenceMs != null ? <span className="live-meta-chip">{event.inferenceMs} ms</span> : null}
          </div>
          <button
            type="button"
            className="inline-retry-btn live-copy-btn"
            onClick={copyMessage}
            disabled={!hasMessage}
            aria-label="Sao chép nội dung mô tả"
          >
            {copied ? <><Check size={14} aria-hidden="true" /> Đã chép</> : <><Copy size={14} aria-hidden="true" /> Sao chép</>}
          </button>
        </div>
        <blockquote className={!hasMessage ? 'is-placeholder' : ''}>{displayMessage}</blockquote>
      </div>
      {children}
    </Card>
  );
}

export function Timeline({ events, activeId, showPending, onSeek }: {
  events: PredictionEvent[];
  activeId?: string;
  showPending?: boolean;
  onSeek?: (seconds: number) => void;
}) {
  const segments = events.filter((event) => event.segmentStatus);
  if (segments.length || showPending) {
    return (
      <Card className="timeline-card">
        <CardTitle icon={Clock3} title="Cụm thời gian 5 giây" />
        <div className="segment-grid">
          {segments.map((event) => (
            <article key={event.id} className="segment-card" data-active={event.id === activeId}>
              {onSeek && event.startMs != null
                ? <button type="button" className="text-link" onClick={() => onSeek(event.startMs! / 1_000)}>{event.timestamp}</button>
                : <strong>{event.timestamp}</strong>}
              <small>{segmentLabels[event.segmentStatus!]}</small>
              {event.segmentStatus === 'event' ? <p>{event.message}</p> : null}
            </article>
          ))}
          {showPending ? <p role="status" className="segment-card">Đang chờ kết quả cho lô tiếp theo có chuyển động.</p> : null}
        </div>
      </Card>
    );
  }
  const visibleEvents = events.slice(-8);
  return (
    <Card className="timeline-card">
      <CardTitle icon={Clock3} title="Dòng thời gian dự đoán" action={<small>{visibleEvents.length} / {events.length} sự kiện gần nhất</small>} />
      {visibleEvents.length > 0 ? (
        <div className="timeline">
          {visibleEvents.map((event) => (
            <div key={event.id} className={`timeline-node ${event.id === activeId ? 'active' : ''}`}>
              <span />
              <strong>{decisionLabel[event.decision]}</strong>
              <em>{event.timestamp}</em>
              <small>{event.subjectTrackId ? `${event.subjectTrackId} · ` : ''}{event.action}</small>
            </div>
          ))}
        </div>
      ) : (
        <div className="live-timeline-empty">Chưa có mốc dự đoán nào trong phiên này.</div>
      )}
    </Card>
  );
}
