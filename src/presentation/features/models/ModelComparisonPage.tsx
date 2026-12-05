import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, BarChart3, Box, Clock3, FileText, RefreshCw } from 'lucide-react';
import type { ModelCatalogItem } from '@/domain/entities/analysis';
import { causalStreamRepository } from '@/infrastructure/di/container';
import { Button, Card, CardTitle, InfoRows, PageHeader, PageShell, Pill, StatCard } from '@/presentation/components';
import { useBackendOverview } from '@/presentation/hooks/useBackendOverview';
import { useModelActivity } from './useModelActivity';

const formatMs = (value: number | null | undefined): string => value == null
  ? 'Chưa có' : `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value)} ms`;
const formatDate = (value: string | null | undefined): string => value
  ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))
  : 'Chưa có phiên';
const outputLabel: Record<string, string> = {
  caption: 'Caption', micro_step: 'Bước phân tích',
  scene_popup: 'Cảnh mới', chapter_summary: 'Tóm tắt chương',
  bbox: 'Khung người', person_caption: 'Mô tả người',
  scene_caption: 'Mô tả cảnh', action_event: 'Sự kiện hành động',
};
const modelStatus = (model: ModelCatalogItem): string => !model.available
  ? 'Thiếu trọng số' : model.loaded ? 'Đã nạp vào bộ nhớ' : 'Có thể chọn, chưa nạp';
const metricLabel: Record<string, string> = {
  bleu1: 'BLEU-1', bleu2: 'BLEU-2', bleu3: 'BLEU-3', bleu4: 'BLEU-4',
  meteor: 'METEOR', rouge_l: 'ROUGE-L', cider: 'CIDEr',
  verb_acc: 'Verb accuracy', same_cam_grounding: 'Grounding · cùng camera',
  directional_rev_grounding: 'Grounding · đảo hướng',
  black_silence_rate: 'Tỷ lệ im lặng · frame đen',
  task1_bleu1: 'Task 1 · BLEU-1', task1_bleu2: 'Task 1 · BLEU-2',
  task1_bleu4: 'Task 1 · BLEU-4', task1_rouge_l: 'Task 1 · ROUGE-L',
  task1_cider: 'Task 1 · CIDEr', task2_avg_chapters: 'Task 2 · số chương trung bình',
  task2_loc_f1: 'Task 2 · Localization F1', task2_bleu4: 'Task 2 · BLEU-4',
  task2_meteor: 'Task 2 · METEOR', task2_cider: 'Task 2 · CIDEr',
  task2_soda_c: 'Task 2 · SODA-C',
  boundary_f1_4s: 'Boundary F1 @4s',
  boundary_f1_4s_uca: 'Boundary F1 @4s · UCA',
  boundary_f1_4s_charades: 'Boundary F1 @4s · Charades',
};
const formatScore = (value: number) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 }).format(value);

export function ModelComparisonPage() {
  const { system, error: overviewError, isLoading: overviewLoading, refresh } = useBackendOverview();
  const [models, setModels] = useState<ModelCatalogItem[]>([]);
  const [selectedModelId, setSelectedModelId] = useState('');
  const [catalogError, setCatalogError] = useState('');
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const { activity, isLoading: activityLoading, error: activityError } = useModelActivity(selectedModelId, revision);

  useEffect(() => {
    const controller = new AbortController();
    setCatalogLoading(true);
    setCatalogError('');
    causalStreamRepository.listModels(controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return;
        setModels(items);
        setSelectedModelId((current) => items.some((item) => item.model_id === current)
          ? current : items[0]?.model_id ?? '');
      })
      .catch(() => { if (!controller.signal.aborted) setCatalogError('Không thể tải danh mục model từ Backend.'); })
      .finally(() => { if (!controller.signal.aborted) setCatalogLoading(false); });
    return () => controller.abort();
  }, [revision]);

  const selected = models.find((item) => item.model_id === selectedModelId);
  const refreshAll = () => { refresh(); setRevision((value) => value + 1); };

  return (
    <PageShell>
      <PageHeader
        eyebrow="Danh mục mô hình" title="Báo cáo mô hình AI"
        description="Xem tốc độ đo trên MacBook và kết quả vận hành từ các phiên đã lưu của từng model."
        action={<Button icon={RefreshCw} variant="secondary" onClick={refreshAll} disabled={overviewLoading || catalogLoading || activityLoading}>Làm mới</Button>}
      />
      {overviewError ? <div className="notice warning">{overviewError}</div> : null}
      {catalogError ? <div className="notice warning">{catalogError}</div> : null}
      {activityError ? <div className="notice warning">{activityError}</div> : null}

      <div className="model-catalog-summary">
        <Pill tone={system?.aiService.status === 'ONLINE' ? 'green' : 'amber'}>AI Service: {system?.aiService.status ?? 'Đang kiểm tra'}</Pill>
        <span>{catalogLoading ? 'Đang tải danh mục...' : `${models.length} model · ${models.filter((item) => item.available).length} có trọng số`}</span>
        <span>{models.find((item) => item.loaded)?.name ?? 'Hiện chưa có model nào được nạp'}</span>
      </div>

      <div className="model-catalog-grid">
        {models.map((item) => (
          <button type="button" key={item.model_id}
            className={`model-catalog-item ${selectedModelId === item.model_id ? 'selected' : ''}`}
            aria-pressed={selectedModelId === item.model_id}
            onClick={() => setSelectedModelId(item.model_id)}>
            <strong>{item.name}</strong>
            <small>{item.model_id}</small>
            <span>{modelStatus(item)}</span>
            <small>{item.sample_frames} frame · {item.output_types.map((type) => outputLabel[type] ?? type).join(', ')}</small>
            {item.latency_benchmark ? <small>
              CPU {formatMs(item.latency_benchmark.cpu_median_ms)} · MPS {formatMs(item.latency_benchmark.mps_median_ms)}
              {item.latency_benchmark.mps_experimental ? ' (thử nghiệm)' : ''}
            </small> : null}
          </button>
        ))}
      </div>

      {selected ? <>
        <div className="model-detail-grid">
          <Card className="model-overview-card">
            <CardTitle icon={Box} title={selected.name} action={<Pill tone={selected.loaded ? 'green' : selected.available ? 'blue' : 'amber'}>{modelStatus(selected)}</Pill>} />
            <InfoRows rows={[
              ['Model ID', selected.model_id],
              ['Khung hình đầu vào', String(selected.sample_frames)],
              ['Nhịp lấy khung hình', formatMs(selected.frame_interval_ms)],
              ['Cửa sổ phân tích', formatMs(selected.window_ms)],
              ['Khoảng cách suy luận', formatMs(selected.inference_interval_ms)],
              ['Loại kết quả', selected.output_types.map((type) => outputLabel[type] ?? type).join(', ')],
              ['Hỗ trợ streaming', selected.streaming_ready ? 'Có' : 'Không'],
              ['Phiên LIVE gần nhất', formatDate(activity?.lastSessionAt)],
            ]} />
          </Card>
          {selected.latency_benchmark ? <Card className="model-benchmark-card">
            <CardTitle icon={Clock3} title="Benchmark độ trễ trên MacBook" />
            <div className="summary-grid model-benchmark-grid">
              <StatCard icon={Clock3} label="CPU · trung vị" value={formatMs(selected.latency_benchmark.cpu_median_ms)} meta={`${selected.latency_benchmark.observations} lần đo`} tone="blue" />
              <StatCard icon={Clock3} label={selected.latency_benchmark.mps_experimental ? 'MPS thử nghiệm · trung vị' : 'MPS · trung vị'} value={formatMs(selected.latency_benchmark.mps_median_ms)} meta={selected.latency_benchmark.input_description} tone="purple" />
            </div>
            <p>Đo trên {selected.latency_benchmark.hardware} ngày {selected.latency_benchmark.measured_at}. Chỉ tính suy luận, chưa gồm thu frame, mạng hoặc các bước xử lý khác.</p>
            {selected.latency_benchmark.mps_experimental ? <p>MPS của model này dùng phép toán dự phòng trên CPU trong thử nghiệm; runtime hiện tại chạy CPU.</p> : null}
            <small>Nguồn: {selected.latency_benchmark.source}. Đầu vào các nhóm model khác nhau nên không dùng số này để kết luận model nào tốt hơn về chất lượng.</small>
          </Card> : selected.model_id === 'causal_edge_live' ? <Card className="model-benchmark-card">
            <CardTitle icon={Clock3} title="Đo thử trên MacBook M4 Pro" />
            <p>Với 6 giây đầu của video1.mp4 ở 640×360, pipeline lai MPS/CPU mất 10,57 giây khi phân tích sâu tối đa 4 người. Tất cả người được phát hiện vẫn có khung nhận diện.</p>
            <small>Đây là một lần đo có tính lượt suy luận đầu tiên, chưa tính thời gian nạp trọng số và chưa phải điểm đánh giá độ chính xác hoặc tốc độ bảo đảm cho mọi video.</small>
          </Card> : null}
        </div>
        {selected.latency_benchmark && selected.model_id === 'causal_edge_live' ? <Card className="model-benchmark-card">
          <CardTitle icon={Clock3} title="Đo thử trên MacBook M4 Pro" />
          <p>Với 6 giây đầu của video1.mp4 ở 640×360, pipeline lai MPS/CPU mất 10,57 giây khi phân tích sâu tối đa 4 người. Tất cả người được phát hiện vẫn có khung nhận diện.</p>
          <small>Đây là một lần đo có tính lượt suy luận đầu tiên, chưa tính thời gian nạp trọng số và chưa phải điểm đánh giá độ chính xác hoặc tốc độ bảo đảm cho mọi video.</small>
        </Card> : null}
        {selected.training_evaluation?.length ? <Card className="model-training-card">
          <CardTitle icon={BarChart3} title="Kết quả đánh giá khi huấn luyện" />
          {selected.training_evaluation.map((snapshot) => <section key={snapshot.dataset}>
            <h3>{snapshot.dataset}{snapshot.epoch != null ? ` · epoch ${snapshot.epoch}` : ''}</h3>
            <div className="training-metrics">{Object.entries(snapshot.metrics).map(([key, value]) =>
              <div key={key}><span>{metricLabel[key] ?? key}</span><strong>{formatScore(value)}</strong></div>)}</div>
            <small>Nguồn: {snapshot.source}</small>
          </section>)}
          <p>Các số đo dùng tập dữ liệu và định nghĩa metric khác nhau; không so sánh trực tiếp chất lượng giữa các model từ những giá trị này.</p>
        </Card> : <div className="notice">Chưa có kết quả đánh giá khi huấn luyện được xác minh cho model này.</div>}
        {!activityLoading && activity?.sessionCount === 0 ? <div className="notice">
          Chưa có phiên LIVE nào được lưu cho model này. Metric vận hành sẽ xuất hiện sau khi chạy phân tích.
        </div> : null}
        <div className="summary-grid model-activity-grid">
          <StatCard icon={Activity} label="Phiên LIVE đã lưu" value={activityLoading ? '...' : String(activity?.sessionCount ?? 0)} meta={`Thống kê từ ${activity?.sampledSessions ?? 0} phiên gần nhất`} />
          <StatCard icon={FileText} label="Caption đã lưu" value={activityLoading ? '...' : String(activity?.captionCount ?? 0)} meta="Trong các phiên khảo sát" tone="green" />
          <StatCard icon={Clock3} label="Model P50" value={activityLoading ? '...' : formatMs(activity?.p50InferenceMs)} meta={`${activity?.inferenceSamples ?? 0} mẫu có thời gian`} tone="blue" />
          <StatCard icon={BarChart3} label="Model P95" value={activityLoading ? '...' : formatMs(activity?.p95InferenceMs)} meta="Thời gian suy luận model" tone="purple" />
        </div>
        <Card className="model-sample-card">
          <CardTitle icon={FileText} title="Phạm vi số liệu" />
          <p>Số phiên là tổng phiên LIVE của model này. Số sự kiện và P50/P95 lấy từ tối đa 5 phiên gần nhất. Thời gian model và bước xử lý do AI trả về, chưa gồm mạng. AI nạp model được chọn khi bắt đầu phiên.</p>
          <p>Chỉ hiển thị metric train có trong manifest nguồn; các model chưa có manifest đánh giá sẽ để trống.</p>
          <Link to={`/history?model_id=${encodeURIComponent(selected.model_id)}`} className="text-link">Xem lịch sử phiên của model</Link>
        </Card>
      </> : !catalogLoading && !catalogError ? <Card><p>Chưa có model trong danh mục.</p></Card> : null}
    </PageShell>
  );
}
