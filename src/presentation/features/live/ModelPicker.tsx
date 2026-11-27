import { useEffect, useState } from 'react';
import type { ModelCatalogItem } from '@/domain/entities/analysis';
import { causalStreamRepository } from '@/infrastructure/di/container';

type Props = {
  value: string;
  onChange: (modelId: string) => void;
  disabled?: boolean;
};

export function ModelPicker({ value, onChange, disabled = false }: Props) {
  const [models, setModels] = useState<ModelCatalogItem[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void causalStreamRepository.listModels(controller.signal)
      .then((items) => {
        setModels(items);
        if (!value) onChange(
          items.find((item) => item.model_id === 'scratch110k' && item.available)?.model_id
          ?? items.find((item) => item.available)?.model_id ?? '',
        );
      })
      .catch(() => { if (!controller.signal.aborted) setError('Không tải được danh sách model từ Backend.'); });
    return () => controller.abort();
  }, []);

  return <div className="model-picker">
    <label htmlFor="analysis-model">Model phân tích</label>
    <select id="analysis-model" value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled}>
      <option value="">Chọn model</option>
      {models.map((item) => <option key={item.model_id} value={item.model_id} disabled={!item.available}>
        {item.name} {item.available ? `(${item.sample_frames} frame, ${item.output_types.join(', ')})` : '(chưa có trọng số)'}
      </option>)}
    </select>
    {error ? <small>{error}</small> : null}
    {!error && models.length > 0 && !models.some((item) => item.available)
      ? <small>Chưa có trọng số model trên AI Service. Bạn vẫn có thể chạy Demo.</small> : null}
  </div>;
}
