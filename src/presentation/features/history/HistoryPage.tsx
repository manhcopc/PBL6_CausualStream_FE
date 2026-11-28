import { useEffect, useMemo, useState } from 'react';
import { BarChart3, FileText, Mic2, RefreshCw, Search, Zap } from 'lucide-react';
import { Button, Card, CardTitle, PageHeader, PageShell, Pill, StatCard } from '@/presentation/components';
import { SessionDetails } from './SessionDetails';
import { AnalysisEventDetails } from '@/presentation/components/AnalysisEventDetails';
import type { ModelCatalogItem } from '@/domain/entities/analysis';
import { causalStreamRepository } from '@/infrastructure/di/container';
import { useSessionHistory } from './hooks/useSessionHistory';

export function HistoryPage() {
  const {
    sessions, total, modelFilter, setModelFilter, selectedId, selectedSession,
    events, isLoading, isLoadingMore, error, setSelectedId, loadMore, refresh,
  } = useSessionHistory();
  const [models, setModels] = useState<ModelCatalogItem[]>([]);
  const [query, setQuery] = useState('');
  const [decision, setDecision] = useState('ALL');
  const [eventType, setEventType] = useState('ALL');
  useEffect(() => {
    const controller = new AbortController();
    causalStreamRepository.listModels(controller.signal)
      .then((items) => { if (!controller.signal.aborted) setModels(items); })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  const isDemo = selectedSession?.mode === 'DEMO';
  const isPbl6 = (selectedSession?.modelId ?? selectedSession?.modelVersion)?.startsWith('pbl6:')
    || events.some((event) => event.eventType);
  const allowedDecisions = isPbl6 ? ['ALL'] : isDemo
    ? ['ALL', 'EMIT', 'REVISE', 'WITHDRAW', ...(events.some((event) => event.captionDecision === 'WAIT') ? ['WAIT'] : [])]
    : ['ALL', 'EMIT'];
  const selectedDecision = allowedDecisions.includes(decision) ? decision : 'ALL';
  const filtered = useMemo(() => events.filter((event) => {
    const matchesQuery = `${event.action} ${event.message}`.toLowerCase().includes(query.toLowerCase());
    const matchesType = eventType === 'ALL' || (eventType === 'caption' ? !event.eventType : event.eventType === eventType);
    return matchesQuery && matchesType && (selectedDecision === 'ALL' || event.captionDecision === selectedDecision || event.decision === selectedDecision);
  }), [selectedDecision, eventType, events, query]);
  const emitted = events.filter((event) => !event.eventType && (event.captionDecision === 'EMIT' || (!event.captionDecision && event.decision === 'SPEAK'))).length;
  const microSteps = events.filter((event) => event.eventType === 'micro_step').length;
  const scenePopups = events.filter((event) => event.eventType === 'scene_popup').length;
  const chapterSummaries = events.filter((event) => event.eventType === 'chapter_summary').length;
  const revised = events.filter((event) => event.captionDecision === 'REVISE').length;
  const withdrawn = events.filter((event) => event.captionDecision === 'WITHDRAW').length;

  return (
    <PageShell>
      <PageHeader
        eyebrow="Lịch sử dự đoán"
        title="Lịch sử phiên Backend"
        description="Xem các phiên và sự kiện phân tích đã được lưu bởi CausalStream Backend."
        action={<Button icon={RefreshCw} variant="secondary" onClick={refresh}>Làm mới</Button>}
      />
      {error ? <div className="notice warning">{error}</div> : null}
      <Card className="filter-bar">
        <select aria-label="Lọc theo model" value={modelFilter} onChange={(event) => setModelFilter(event.target.value)}>
          <option value="">Tất cả model</option>
          {models.map((model) => <option key={model.model_id} value={model.model_id}>{model.name}</option>)}
        </select>
        <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)} disabled={sessions.length === 0}>
          {sessions.length === 0 ? <option>Chưa có phiên Backend</option> : null}
          {sessions.map((session) => <option key={session.id} value={session.id}>{session.id.slice(0, 8)} · {session.modelId ?? session.modelVersion} · {session.status}</option>)}
        </select>
        <label className="search-box">
          <Search size={18} />
          <input placeholder="Tìm nội dung sự kiện..." value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <select value={selectedDecision} onChange={(event) => setDecision(event.target.value)} disabled={isPbl6}>
          <option value="ALL">Quyết định: Tất cả</option>
          <option value="EMIT">EMIT</option>
          {isDemo ? <option value="REVISE">REVISE</option> : null}
          {isDemo ? <option value="WITHDRAW">WITHDRAW</option> : null}
          {isDemo && allowedDecisions.includes('WAIT') ? <option value="WAIT">WAIT</option> : null}
        </select>
        <select aria-label="Lọc theo loại kết quả" value={eventType} onChange={(event) => setEventType(event.target.value)}>
          <option value="ALL">Loại: Tất cả</option>
          <option value="caption">Caption</option>
          <option value="micro_step">Bước phân tích</option>
          <option value="scene_popup">Cảnh mới</option>
          <option value="chapter_summary">Tóm tắt chương</option>
        </select>
      </Card>
      <div className="history-pagination">
        <span>Đã tải {sessions.length} / {total} phiên</span>
        {sessions.length < total ? <Button variant="secondary" onClick={() => void loadMore()} disabled={isLoadingMore}>
          {isLoadingMore ? 'Đang tải...' : 'Tải thêm phiên'}
        </Button> : null}
      </div>
      <div className="history-layout">
        <div>
          <div className="summary-grid history-summary">
            <StatCard icon={BarChart3} label="Sự kiện trong phiên" value={String(events.length)} meta="Dữ liệu từ API" />
            <StatCard icon={Mic2} label={isPbl6 ? 'Bước phân tích' : 'Caption đã tạo'} value={String(isPbl6 ? microSteps : emitted)} meta={isPbl6 ? 'micro_step' : 'Sự kiện EMIT'} tone="green" />
            {isPbl6 ? <>
              <StatCard icon={Zap} label="Cảnh mới" value={String(scenePopups)} meta="scene_popup" tone="blue" />
              <StatCard icon={Zap} label="Tóm tắt chương" value={String(chapterSummaries)} meta="chapter_summary" tone="purple" />
            </> : null}
            {isDemo ? <StatCard icon={Zap} label="Caption đã sửa" value={String(revised)} meta="Sự kiện REVISE" tone="purple" /> : null}
            {isDemo ? <StatCard icon={Zap} label="Caption đã thu hồi" value={String(withdrawn)} meta="Sự kiện WITHDRAW" tone="purple" /> : null}
          </div>
          <Card className="table-card">
            <CardTitle icon={FileText} title={isLoading ? 'Đang tải lịch sử...' : 'Sự kiện đã lưu'} />
            <div className="table-wrap">
              <table>
                <thead><tr><th>#</th><th>Phiên</th><th>Thời gian</th><th>Người</th><th>Loại kết quả</th><th>Trạng thái</th><th>Nội dung</th><th>Model</th><th>Suy luận</th><th>Bước xử lý</th></tr></thead>
                <tbody>
                  {filtered.map((event, index) => (
                    <tr key={event.id}>
                      <td>{index + 1}</td>
                      <td className="linkish">{event.sessionId.slice(0, 8)}</td>
                      <td>{event.timestamp}</td>
                      <td>{event.subjectTrackId ?? 'Toàn cảnh'}</td>
                      <td>{event.action}</td>
                      <td><Pill tone={event.captionDecision === 'WITHDRAW' ? 'amber' : event.captionDecision === 'REVISE' ? 'blue' : event.captionDecision === 'WAIT' ? 'gray' : 'green'}>{event.segmentStatus ? event.action : event.captionDecision ?? event.decision}</Pill></td>
                      <td>{event.message}{event.eventType ? <AnalysisEventDetails event={event} compact /> : null}</td>
                      <td>{event.modelId ?? selectedSession?.modelId ?? selectedSession?.modelVersion ?? '—'}</td>
                      <td>{event.inferenceMs == null ? '—' : `${event.inferenceMs} ms`}</td>
                      <td>{event.eventType === 'micro_step' && event.processingDelayMs != null ? `${event.processingDelayMs} ms` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!isLoading && filtered.length === 0 ? <div className="table-empty">Không có sự kiện phù hợp trong phiên này.</div> : null}
            </div>
          </Card>
        </div>
        <SessionDetails session={selectedSession} events={events} />
      </div>
    </PageShell>
  );
}
