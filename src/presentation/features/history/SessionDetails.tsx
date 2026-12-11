import { Database } from 'lucide-react';
import type { AnalysisSession, PredictionEvent } from '@/domain/entities/analysis';
import { Card, CardTitle, InfoRows, Pill, Timeline } from '@/presentation/components';

import { AnalysisWindows, useAnalysisWindows } from '@/presentation/features/video/AnalysisWindows';

interface SessionDetailsProps {
  session: AnalysisSession | null;
  events: PredictionEvent[];
  onRetry?: () => void;
}

const formatDateTime = (value: string | null): string =>
  value ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'medium' }).format(new Date(value)) : 'Chưa kết thúc';

export function SessionDetails({ session, events, onRetry }: SessionDetailsProps) {
  const { results, error } = useAnalysisWindows(
    session?.mode === 'LIVE' ? session.id : undefined,
    session?.status === 'ACTIVE' || session?.status === 'CREATED',
  );
  if (!session) {
    return <Card className="session-panel"><p>Chưa có phiên nào từ Backend.</p></Card>;
  }

  return (
    <Card className="session-panel">
      <CardTitle icon={Database} title="Chi tiết phiên" action={<Pill tone={session.status === 'ACTIVE' ? 'green' : 'gray'}>{session.status}</Pill>} />
      <InfoRows rows={[
        ['Mã phiên', session.id],
        ['Bắt đầu', formatDateTime(session.startedAt)],
        ['Kết thúc', formatDateTime(session.endedAt)],
        ['Nguồn / Mode', `${session.source} / ${session.mode}`],
        ['Model Version', session.modelVersion],
        ['Model ID', session.modelId ?? 'Chưa ghi nhận'],
        ...(session.mode === 'DEMO' ? [['Demo Cursor', String(session.cursor)] as [string, string]] : []),
        ['Sự kiện đã lưu', String(events.length)],
        ['Tóm tắt cuối', session.finalizationPending ? 'Đang chờ AI kết nối lại' : 'Đã hoàn tất hoặc không áp dụng'],
      ]} />
      {results?.job || results?.items.length ? <AnalysisWindows key={session.id} sessionId={session.id} results={results} onRetry={onRetry} /> : null}
      {error ? <p role="alert">{error}</p> : null}
      {events.length ? <Timeline events={events} activeId={events[events.length - 1]?.id} /> : null}
    </Card>
  );
}
