import type { PredictionEvent } from '@/domain/entities/analysis';

const eventLabels: Record<string, string> = {
  micro_step: 'bước phân tích',
  scene_popup: 'cảnh mới',
  chapter_summary: 'tóm tắt chương',
  person_caption: 'mô tả người',
  scene_caption: 'mô tả cảnh',
  action_event: 'sự kiện hành động',
};

const fields: Record<string, Array<[string, string]>> = {
  micro_step: [
    ['action_vi', 'Hành động'], ['action', 'Nhãn hành động'],
    ['confidence', 'Độ tin cậy'], ['active_prob', 'Xác suất hoạt động'],
    ['silence_prob', 'Xác suất tĩnh'], ['latency_ms', 'Thời gian bước xử lý'],
    ['model_latency_ms', 'Thời gian model'], ['is_silence', 'Cảnh tĩnh'],
    ['motion_roi_box', 'Vùng chuyển động'],
  ],
  scene_popup: [
    ['headline_vi', 'Thông báo'], ['active_regions', 'Vùng hoạt động'],
    ['initial_action', 'Hành động ban đầu'], ['is_quiet', 'Cảnh tĩnh'],
  ],
  chapter_summary: [
    ['title_vi', 'Tiêu đề'], ['summary_en', 'Tóm tắt tiếng Anh'],
    ['duration_sec', 'Thời lượng'], ['primary_action', 'Hành động chính'],
    ['close_reason', 'Lý do kết thúc'], ['active_regions_avg', 'Vùng hoạt động trung bình'],
    ['has_interaction', 'Có tương tác'],
  ],
  person_caption: [
    ['track_id', 'Người'], ['action', 'Hành động'], ['action_conf', 'Độ tin cậy'],
    ['role', 'Tương tác'], ['carry', 'Vật mang theo'], ['clarity', 'Độ rõ'],
  ],
  scene_caption: [['source', 'Nguồn mô tả']],
  action_event: [
    ['track_id', 'Người'], ['action', 'Hành động'], ['action_conf', 'Độ tin cậy'],
    ['stage', 'Giai đoạn'], ['live_action', 'Hành động lúc live'], ['changed', 'Đã sửa so với live'],
    ['role', 'Tương tác'], ['carry', 'Vật mang theo'], ['zone', 'Vị trí'],
    ['faithful', 'Đã đối chiếu dữ liệu'],
  ],
};

const display = (key: string, value: unknown): string => {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'Có' : 'Không';
  if (typeof value === 'number') {
    if (['confidence', 'action_conf', 'active_prob', 'silence_prob'].includes(key)) return `${Math.round(value * 100)}%`;
    if (key.endsWith('_ms')) return `${value} ms`;
    if (key.endsWith('_sec')) return `${value} giây`;
    return String(value);
  }
  if (typeof value === 'string') {
    if (key === 'stage' && value === 'reviewed') return 'Kết quả chính thức';
    if ((key === 'live_action' || key === 'action') && value.trim().toLowerCase() === 'unknown') return 'chưa rõ';
    return value;
  }
  return JSON.stringify(value);
};

export function AnalysisEventDetails({ event, compact = false }: { event: PredictionEvent; compact?: boolean }) {
  if (!event.eventType || !event.analysisPayload) return null;
  const payload = event.analysisPayload;
  const rows = (fields[event.eventType] ?? [])
    .filter(([key]) => payload[key] !== undefined && payload[key] !== null);
  return (
    <details className={`analysis-event-details ${compact ? 'compact' : ''}`}>
      <summary>Chi tiết {eventLabels[event.eventType] ?? event.eventType}</summary>
      <dl>
        {rows.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{display(key, payload[key])}</dd></div>)}
      </dl>
      <details className="analysis-payload">
        <summary>Dữ liệu gốc</summary>
        <pre>{JSON.stringify(payload, null, 2)}</pre>
      </details>
    </details>
  );
}
