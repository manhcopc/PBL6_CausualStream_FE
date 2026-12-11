import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Clock3, FileText, Film, Mic2, RefreshCw, RotateCcw, Search, Zap } from 'lucide-react';
import { Button, Card, CardTitle, PageHeader, PageShell, Pill, StatCard } from '@/presentation/components';
import { SessionDetails } from './SessionDetails';
import { AnalysisEventDetails } from '@/presentation/components/AnalysisEventDetails';
import { AnalysisWindows, useAnalysisWindows } from '@/presentation/features/video/AnalysisWindows';
import type { AnalysisSession, BackendSessionStatus, ModelCatalogItem } from '@/domain/entities/analysis';
import { causalStreamRepository } from '@/infrastructure/di/container';
import { useSessionHistory } from './hooks/useSessionHistory';

const formatShortDate = (value: string | null | undefined): string => value
  ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))
  : 'Chưa rõ thời gian';

const sessionStatusTone = (status: BackendSessionStatus): 'green' | 'amber' | 'red' | 'gray' => {
  if (status === 'ACTIVE') return 'green';
  if (status === 'FAILED') return 'red';
  if (status === 'CREATED' || status === 'PAUSED') return 'amber';
  return 'gray';
};

const sessionSourceLabel = (source: AnalysisSession['source']): string => {
  if (source === 'VIDEO') return 'Video tệp';
  if (source === 'CAMERA') return 'Trực tiếp';
  return 'Demo';
};

export function HistoryPage() {
  const {
    sessions, total, modelFilter, setModelFilter, selectedId, selectedSession,
    events, isLoading, isLoadingMore, error, setSelectedId, loadMore, refresh,
  } = useSessionHistory();
  const [models, setModels] = useState<ModelCatalogItem[]>([]);
  const [query, setQuery] = useState('');
  const [decision, setDecision] = useState('ALL');
  const [eventType, setEventType] = useState('ALL');

  const {
    results: analysisResults,
    error: analysisError,
    isLoading: analysisLoading,
    reload: reloadAnalysis,
  } = useAnalysisWindows(
    selectedSession?.mode === 'LIVE' ? selectedSession.id : undefined,
    selectedSession?.status === 'ACTIVE' || selectedSession?.status === 'CREATED',
  );

  useEffect(() => {
    const controller = new AbortController();
    causalStreamRepository.listModels(controller.signal)
      .then((items) => { if (!controller.signal.aborted) setModels(items); })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const hasAnalysisWindows = Boolean(analysisResults?.job || analysisResults?.items.length);
  const showEventTable = !hasAnalysisWindows || events.length > 0;
  const analysisActionCount = analysisResults ? Object.keys(analysisResults.actions).length : 0;

  const isDemo = selectedSession?.mode === 'DEMO';
  const allowedDecisions = isDemo
    ? ['ALL', 'EMIT', 'REVISE', 'WITHDRAW', ...(events.some((event) => event.captionDecision === 'WAIT') ? ['WAIT'] : [])]
    : ['ALL', 'EMIT'];
  const selectedDecision = allowedDecisions.includes(decision) ? decision : 'ALL';
  const hasActiveFilter = Boolean(query.trim()) || selectedDecision !== 'ALL' || eventType !== 'ALL';

  const clearFilters = () => {
    setQuery('');
    setDecision('ALL');
    setEventType('ALL');
  };

  const filtered = useMemo(() => events.filter((event) => {
    const matchesQuery = `${event.action} ${event.message}`.toLowerCase().includes(query.toLowerCase());
    const matchesType = eventType === 'ALL' || (eventType === 'caption' ? !event.eventType : event.eventType === eventType);
    return matchesQuery && matchesType && (selectedDecision === 'ALL' || event.captionDecision === selectedDecision || event.decision === selectedDecision);
  }), [selectedDecision, eventType, events, query]);

  const emitted = events.filter((event) => !event.eventType && (event.captionDecision === 'EMIT' || (!event.captionDecision && event.decision === 'SPEAK'))).length;
  const scenePopups = events.filter((event) => event.eventType === 'scene_popup').length;
  const chapterSummaries = events.filter((event) => event.eventType === 'chapter_summary').length;
  const revised = events.filter((event) => event.captionDecision === 'REVISE').length;
  const withdrawn = events.filter((event) => event.captionDecision === 'WITHDRAW').length;

  const handleRefreshAll = () => {
    refresh();
    reloadAnalysis(false);
  };

  const handleRetryJob = () => {
    reloadAnalysis(true);
    refresh();
  };

  return (
    <PageShell>
      <PageHeader
        eyebrow="Lịch sử phân tích"
        title="Lịch sử phiên phân tích"
        description="Tra cứu các phiên trực tiếp và video tải lên, lọc nhanh sự kiện và xem ảnh minh chứng."
        action={<Button icon={RefreshCw} variant="secondary" onClick={handleRefreshAll} disabled={isLoading}>Làm mới</Button>}
      />
      {error ? (
        <div className="notice warning inline-error-row" role="alert">
          <span>{error}</span>
          <button type="button" className="inline-retry-btn" onClick={handleRefreshAll}>
            <RefreshCw size={14} aria-hidden="true" /> Thử lại
          </button>
        </div>
      ) : null}
      <Card className="filter-bar">
        <select aria-label="Lọc theo mô hình" value={modelFilter} onChange={(event) => setModelFilter(event.target.value)}>
          <option value="">Tất cả mô hình</option>
          {models.map((model) => <option key={model.model_id} value={model.model_id}>{model.name}</option>)}
        </select>
        {showEventTable ? <>
          <label className="search-box">
            <Search size={18} aria-hidden="true" />
            <input
              aria-label="Tìm nội dung sự kiện"
              placeholder="Tìm nội dung sự kiện..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <select aria-label="Lọc theo trạng thái quyết định" value={selectedDecision} onChange={(event) => setDecision(event.target.value)}>
            <option value="ALL">Trạng thái: Tất cả</option>
            <option value="EMIT">Đã phát mô tả (EMIT)</option>
            {isDemo ? <option value="REVISE">Đã sửa (REVISE)</option> : null}
            {isDemo ? <option value="WITHDRAW">Đã thu hồi (WITHDRAW)</option> : null}
            {isDemo && allowedDecisions.includes('WAIT') ? <option value="WAIT">Đang chờ (WAIT)</option> : null}
          </select>
          <select aria-label="Lọc theo loại kết quả" value={eventType} onChange={(event) => setEventType(event.target.value)}>
            <option value="ALL">Loại: Tất cả</option>
            <option value="caption">Mô tả (Caption)</option>
            <option value="micro_step">Bước phân tích</option>
            <option value="scene_popup">Cảnh mới</option>
            <option value="chapter_summary">Tóm tắt chương</option>
            <option value="person_caption">Mô tả người</option>
            <option value="scene_caption">Mô tả cảnh</option>
            <option value="action_event">Sự kiện hành động</option>
          </select>
          {hasActiveFilter ? (
            <Button icon={RotateCcw} variant="ghost" onClick={clearFilters}>Xóa bộ lọc</Button>
          ) : null}
        </> : null}
      </Card>

      {sessions.length > 0 ? (
        <Card className="history-sessions-card">
          <CardTitle
            icon={Clock3}
            title={`Danh sách phiên (${sessions.length} / ${total})`}
            action={sessions.length < total ? (
              <Button variant="secondary" onClick={() => void loadMore()} disabled={isLoadingMore}>
                {isLoadingMore ? 'Đang tải...' : 'Tải thêm phiên'}
              </Button>
            ) : null}
          />
          <div className="history-session-list" role="listbox" aria-label="Danh sách phiên gần đây">
            {sessions.map((session) => {
              const active = session.id === selectedId;
              return (
                <button
                  key={session.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={`history-session-item ${active ? 'selected' : ''}`}
                  onClick={() => setSelectedId(session.id)}
                >
                  <div className="history-session-head">
                    <strong>{formatShortDate(session.startedAt ?? session.createdAt)}</strong>
                    <Pill tone={sessionStatusTone(session.status)}>{session.status}</Pill>
                  </div>
                  <small>{sessionSourceLabel(session.source)} · {session.modelId ?? session.modelVersion} · #{session.id.slice(0, 8)}</small>
                </button>
              );
            })}
          </div>
        </Card>
      ) : null}

      {!isLoading && sessions.length === 0 ? (
        <Card className="empty-cta-box">
          <Clock3 size={40} aria-hidden="true" />
          <h2>Chưa có phiên phân tích nào</h2>
          <p>
            {modelFilter
              ? 'Chưa có phiên nào sử dụng mô hình đang lọc. Bạn có thể chọn "Tất cả mô hình" hoặc bắt đầu phiên mới.'
              : 'Các phiên phân tích trực tiếp và video của bạn sẽ tự động được lưu tại đây.'}
          </p>
          <div className="control-row">
            {modelFilter ? <Button variant="secondary" onClick={() => setModelFilter('')}>Xem tất cả mô hình</Button> : null}
            <Link to="/live" className="btn primary">Bắt đầu phân tích trực tiếp</Link>
            <Link to="/video-analysis" className="btn secondary">Phân tích tệp video</Link>
          </div>
        </Card>
      ) : (
        <div className="history-layout">
          <div className="history-main-stack">
            <div className="summary-grid history-summary">
              {hasAnalysisWindows ? <>
                <StatCard icon={Film} label="Cửa sổ phân tích" value={String(analysisResults?.items.length ?? 0)} meta="Phân tích video nền" tone="blue" />
                <StatCard icon={Zap} label="Hành động phát hiện" value={String(analysisActionCount)} meta="Kèm ảnh minh chứng" tone="green" />
              </> : <>
                <StatCard icon={BarChart3} label="Sự kiện trong phiên" value={String(events.length)} meta="Tổng số bản ghi" />
                <StatCard icon={Mic2} label="Mô tả đã phát" value={String(emitted)} meta="Sự kiện phát mô tả" tone="green" />
              </>}
              {events.some((event) => event.eventType) ? <>
                <StatCard icon={Zap} label="Cảnh mới" value={String(scenePopups)} meta="Chuyển cảnh nổi bật" tone="blue" />
                <StatCard icon={Zap} label="Tóm tắt chương" value={String(chapterSummaries)} meta="Tổng hợp theo đoạn" tone="purple" />
              </> : null}
              {isDemo ? <StatCard icon={Zap} label="Mô tả đã sửa" value={String(revised)} meta="Phiên dữ liệu cũ" tone="purple" /> : null}
              {isDemo ? <StatCard icon={Zap} label="Mô tả đã thu hồi" value={String(withdrawn)} meta="Phiên dữ liệu cũ" tone="purple" /> : null}
            </div>

            {analysisError ? (
              <div className="notice warning inline-error-row" role="alert">
                <span>{analysisError}</span>
                <button type="button" className="inline-retry-btn" onClick={() => reloadAnalysis(false)}>
                  <RefreshCw size={14} aria-hidden="true" /> Thử lại
                </button>
              </div>
            ) : null}

            {selectedSession && (hasAnalysisWindows || (selectedSession.source === 'VIDEO' && analysisLoading)) ? (
              <Card>
                <CardTitle icon={Film} title="Kết quả phân tích theo cửa sổ & ảnh minh chứng" />
                {analysisLoading && !analysisResults ? (
                  <div className="notice">Đang tải kết quả phân tích của phiên...</div>
                ) : analysisResults ? (
                  <AnalysisWindows
                    key={selectedSession.id}
                    sessionId={selectedSession.id}
                    results={analysisResults}
                    onRetry={handleRetryJob}
                  />
                ) : null}
              </Card>
            ) : null}

            {showEventTable ? (
              <Card className="table-card">
                <CardTitle icon={FileText} title={isLoading ? 'Đang tải danh sách sự kiện...' : `Sự kiện đã lưu (${filtered.length})`} />
                <div className="table-wrap">
                  <table className="history-table">
                    <thead><tr><th>#</th><th>Phiên</th><th>Thời gian</th><th>Người</th><th>Loại kết quả</th><th>Trạng thái</th><th>Nội dung</th><th>Mô hình</th><th>Suy luận</th><th>Bước xử lý</th></tr></thead>
                    <tbody>
                      {filtered.map((event, index) => (
                        <tr key={event.id}>
                          <td>{index + 1}</td>
                          <td className="linkish">{event.sessionId.slice(0, 8)}</td>
                          <td>{event.timestamp}</td>
                          <td>{event.subjectTrackId ?? 'Toàn cảnh'}</td>
                          <td>{event.action}</td>
                          <td><Pill tone={event.captionDecision === 'WITHDRAW' ? 'amber' : event.captionDecision === 'REVISE' ? 'blue' : event.captionDecision === 'WAIT' ? 'gray' : 'green'}>{event.segmentStatus ? event.action : event.captionDecision ?? event.decision}</Pill></td>
                          <td className="col-message">{event.message}{event.eventType ? <AnalysisEventDetails event={event} compact /> : null}</td>
                          <td>{event.modelId ?? selectedSession?.modelId ?? selectedSession?.modelVersion ?? '—'}</td>
                          <td>{event.inferenceMs == null ? '—' : `${event.inferenceMs} ms`}</td>
                          <td className="col-compact">{event.eventType === 'micro_step' && event.processingDelayMs != null ? `${event.processingDelayMs} ms` : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!isLoading && filtered.length === 0 ? (
                    <div className="table-empty">
                      <p>{hasActiveFilter ? 'Không có sự kiện nào khớp với bộ lọc hiện tại.' : 'Phiên này chưa ghi nhận sự kiện nào.'}</p>
                      {hasActiveFilter ? <Button icon={RotateCcw} variant="secondary" onClick={clearFilters}>Xóa bộ lọc</Button> : null}
                    </div>
                  ) : null}
                </div>
              </Card>
            ) : null}
          </div>
          <SessionDetails session={selectedSession} events={events} />
        </div>
      )}
    </PageShell>
  );
}
