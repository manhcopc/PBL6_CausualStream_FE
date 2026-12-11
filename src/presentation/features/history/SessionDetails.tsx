import { Database } from 'lucide-react';
import type { AnalysisSession, BackendSessionStatus, PredictionEvent } from '@/domain/entities/analysis';
import { Card, CardTitle, InfoRows, Pill, Timeline } from '@/presentation/components';

interface SessionDetailsProps {
  session: AnalysisSession | null;
  events: PredictionEvent[];
}

const formatDateTime = (value: string | null): string =>
  value ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'medium' }).format(new Date(value)) : 'Chưa kết thúc';

const statusTone = (status: BackendSessionStatus): 'green' | 'amber' | 'red' | 'gray' => {
  if (status === 'ACTIVE') return 'green';
  if (status === 'FAILED') return 'red';
  if (status === 'CREATED' || status === 'PAUSED') return 'amber';
  return 'gray';
};

export function SessionDetails({ session, events }: SessionDetailsProps) {
  if (!session) {
    return <Card className="session-panel"><p>Chưa có phiên nào được chọn.</p></Card>;
  }

  return (
    <Card className="session-panel">
      <CardTitle icon={Database} title="Chi tiết phiên" action={<Pill tone={statusTone(session.status)}>{session.status}</Pill>} />
      <InfoRows rows={[
        ['Mã phiên', session.id],
        ['Bắt đầu', formatDateTime(session.startedAt ?? session.createdAt)],
        ['Kết thúc', formatDateTime(session.endedAt)],
        ['Nguồn / Chế độ', `${session.source === 'VIDEO' ? 'Video tệp' : session.source === 'CAMERA' ? 'Trực tiếp' : 'Demo'} / ${session.mode}`],
        ['Model Version', session.modelVersion],
        ['Model ID', session.modelId ?? 'Chưa ghi nhận'],
        ...(session.mode === 'DEMO' ? [['Demo Cursor', String(session.cursor)] as [string, string]] : []),
        ['Sự kiện đã lưu', String(events.length)],
        ['Tóm tắt cuối', session.finalizationPending ? 'Đang chờ AI kết nối lại' : 'Đã hoàn tất hoặc không áp dụng'],
      ]} />
      {events.length ? <Timeline events={events} activeId={events[events.length - 1]?.id} /> : null}
    </Card>
  );
}
