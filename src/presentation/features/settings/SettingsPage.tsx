import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Box, CheckCircle2, LogOut, User } from 'lucide-react';
import type { ModelCatalogItem } from '@/domain/entities/analysis';
import { authEnabled } from '@/infrastructure/auth/supabaseAuth';
import { causalStreamRepository } from '@/infrastructure/di/container';
import { Button, Card, CardTitle, PageHeader, PageShell } from '@/presentation/components';
import { useIdentity } from '@/presentation/features/auth/AuthGate';
import { DEFAULT_MODEL_STORAGE_KEY } from '@/presentation/features/live/ModelPicker';

export function SettingsPage() {
  const identity = useIdentity();
  const [models, setModels] = useState<ModelCatalogItem[]>([]);
  const [defaultModel, setDefaultModel] = useState(() => window.localStorage.getItem(DEFAULT_MODEL_STORAGE_KEY) ?? '');
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    causalStreamRepository.listModels(controller.signal)
      .then((items) => { if (!controller.signal.aborted) setModels(items); })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const handleDefaultModelChange = (modelId: string) => {
    setDefaultModel(modelId);
    if (modelId) {
      window.localStorage.setItem(DEFAULT_MODEL_STORAGE_KEY, modelId);
      setSavedNotice('Đã lưu mô hình mặc định cho các phiên phân tích mới.');
    } else {
      window.localStorage.removeItem(DEFAULT_MODEL_STORAGE_KEY);
      setSavedNotice('Đã khôi phục lựa chọn mô hình tự động của hệ thống.');
    }
  };

  return <PageShell>
    <PageHeader
      eyebrow="Tài khoản"
      title="Tài khoản và cài đặt"
      description="Quản lý phiên đăng nhập và tùy chọn mô hình mặc định cho thiết bị này."
    />
    <div className="settings-grid">
      <Card>
        <CardTitle icon={User} title="Phiên đăng nhập" />
        <p><strong>{authEnabled ? identity.email : 'Chế độ cục bộ không xác thực'}</strong></p>
        <p>Lịch sử phân tích chỉ hiển thị những phiên do tài khoản này tạo.</p>
        {authEnabled ? (
          <div className="control-row">
            <Button icon={LogOut} variant="danger" onClick={() => { void identity.signOut(); }}>Đăng xuất</Button>
          </div>
        ) : null}
      </Card>
      <Card>
        <CardTitle icon={Box} title="Mô hình phân tích mặc định" />
        <p>Chọn mô hình ưu tiên tự động chọn sẵn khi bạn mở Phân tích trực tiếp hoặc Phân tích video.</p>
        <div className="model-picker">
          <label htmlFor="default-model-select">Mô hình ưu tiên</label>
          <select
            id="default-model-select"
            value={defaultModel}
            onChange={(event) => handleDefaultModelChange(event.target.value)}
          >
            <option value="">Tự động (mặc định hệ thống)</option>
            {models.map((item) => (
              <option key={item.model_id} value={item.model_id} disabled={!item.available || !item.streaming_ready}>
                {item.name} {!item.available ? '(chưa có trọng số)' : !item.streaming_ready ? '(chưa hỗ trợ trực tiếp)' : ''}
              </option>
            ))}
          </select>
        </div>
        {savedNotice ? (
          <div className="notice success" role="status"><CheckCircle2 size={16} aria-hidden="true" /> {savedNotice}</div>
        ) : null}
        <div className="settings-quick-links">
          <Link to="/live" className="text-link">Mở Phân tích trực tiếp</Link>
          <Link to="/video-analysis" className="text-link">Mở Phân tích video</Link>
          <Link to="/models" className="text-link">Xem báo cáo các mô hình</Link>
        </div>
      </Card>
    </div>
  </PageShell>;
}
