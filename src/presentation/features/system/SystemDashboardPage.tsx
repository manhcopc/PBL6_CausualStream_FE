import { Box, Clock3, Database, RefreshCw, Sparkles, Users } from 'lucide-react';
import { Button, PageHeader, PageShell, Pill, StatCard } from '@/presentation/components';
import { useBackendOverview } from '@/presentation/hooks/useBackendOverview';

export function SystemDashboardPage() {
  const { system, model, error, isLoading, updatedAt, refresh } = useBackendOverview();
  const backendOnline = system?.backend.status === 'ONLINE';
  const aiOnline = system?.aiService.status === 'ONLINE';
  const updatedLabel = updatedAt ? updatedAt.toLocaleTimeString('vi-VN') : '--:--:--';

  return (
    <PageShell>
      <PageHeader
        eyebrow="Giám sát hệ thống"
        title="Trạng thái hệ thống"
        description="Theo dõi tình trạng kết nối của máy chủ Backend và dịch vụ AI suy luận theo thời gian thực."
        action={<div className="control-row"><Pill tone="blue"><Clock3 size={16} aria-hidden="true" /> Cập nhật {updatedLabel}</Pill><Button icon={RefreshCw} onClick={refresh} disabled={isLoading}>{isLoading ? 'Đang kiểm tra...' : 'Làm mới'}</Button></div>}
      />
      {error ? (
        <div className="notice warning inline-error-row" role="alert">
          <span>{error}</span>
          <button type="button" className="inline-retry-btn" onClick={refresh}>
            <RefreshCw size={14} aria-hidden="true" /> Thử lại
          </button>
        </div>
      ) : null}
      <div className="summary-grid system-cards">
        <StatCard icon={Database} label="Máy chủ API" value={isLoading && !system ? 'Đang kiểm tra' : backendOnline ? 'ONLINE' : 'OFFLINE'} meta="Kiểm tra trực tiếp từ máy chủ" tone={backendOnline ? 'green' : 'red'} />
        <StatCard icon={Sparkles} label="Dịch vụ AI" value={isLoading && !system ? 'Đang kiểm tra' : aiOnline ? 'ONLINE' : 'OFFLINE'} meta={model?.provider ?? 'Chưa kết nối'} tone={aiOnline ? 'green' : 'red'} />
        <StatCard icon={Users} label="Phiên đang hoạt động" value={String(system?.activeSessions ?? 0)} meta="Đang chạy trên hệ thống" tone="blue" />
        <StatCard icon={Box} label="Mô hình hiện hành" value={model?.modelVersion ?? 'Chưa nạp'} meta={model?.realModelReady ? 'Mô hình đã nạp, sẵn sàng phân tích' : 'Chưa nạp mô hình trực tiếp'} tone={model?.realModelReady ? 'green' : 'amber'} />
      </div>
      <div className="notice">Hệ thống hiện chưa cung cấp chuỗi thời gian CPU, RAM, GPU để hiển thị biểu đồ tài nguyên.</div>
    </PageShell>
  );
}
