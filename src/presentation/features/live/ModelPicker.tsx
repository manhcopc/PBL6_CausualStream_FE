import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { ModelCatalogItem } from '@/domain/entities/analysis';
import { causalStreamRepository } from '@/infrastructure/di/container';

export const DEFAULT_MODEL_STORAGE_KEY = 'causalstream:default-model';

type Props = {
  value: string;
  onChange: (modelId: string) => void;
  disabled?: boolean;
};

export function ModelPicker({ value, onChange, disabled = false }: Props) {
  const [models, setModels] = useState<ModelCatalogItem[]>([]);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError('');
    void causalStreamRepository.listModels(controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return;
        setModels(items);
        if (!value) {
          const savedDefault = window.localStorage.getItem(DEFAULT_MODEL_STORAGE_KEY);
          const preferred = savedDefault
            ? items.find((item) => item.model_id === savedDefault && item.available && item.streaming_ready)?.model_id
            : undefined;
          onChange(
            preferred
            ?? items.find((item) => item.model_id === 'scratch110k' && item.available && item.streaming_ready)?.model_id
            ?? items.find((item) => item.available && item.streaming_ready)?.model_id ?? '',
          );
        }
      })
      .catch(() => { if (!controller.signal.aborted) setError('Không tải được danh sách mô hình từ hệ thống.'); })
      .finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    return () => controller.abort();
  }, [revision]);

  return <div className="model-picker">
    <label htmlFor="analysis-model">Mô hình phân tích</label>
    <select id="analysis-model" value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled || isLoading}>
      <option value="">{isLoading ? 'Đang tải danh sách mô hình...' : 'Chọn mô hình'}</option>
      {models.map((item) => <option key={item.model_id} value={item.model_id} disabled={!item.available || !item.streaming_ready}>
        {item.name} {!item.available ? '(chưa có trọng số)' : !item.streaming_ready ? '(chưa hỗ trợ trực tiếp)'
          : `(${item.sample_frames} khung hình)`}
      </option>)}
    </select>
    {error ? <div className="inline-error-row">
      <small role="alert">{error}</small>
      <button type="button" className="inline-retry-btn" onClick={() => setRevision((count) => count + 1)}>
        <RefreshCw size={14} aria-hidden="true" /> Thử lại
      </button>
    </div> : null}
    {!error && !isLoading && models.length > 0 && !models.some((item) => item.available && item.streaming_ready)
      ? <small>Chưa có mô hình nào sẵn sàng cho phân tích trực tiếp trên AI Service.</small> : null}
  </div>;
}
