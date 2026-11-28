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
        title="Hệ thống"
        description="Trạng thái vận hành được đọc trực tiếp từ CausalStream Backend và AI Service."
        action={<div className="control-row"><Pill tone="blue"><Clock3 size={16} /> Cập nhật {updatedLabel}</Pill><Button icon={RefreshCw} onClick={refresh} disabled={isLoading}>Làm mới</Button></div>}
      />
      {error ? <div className="notice warning">{error}</div> : null}
      <div className="summary-grid system-cards">
        <StatCard icon={Database} label="API Server" value={backendOnline ? 'ONLINE' : 'OFFLINE'} meta="GET /api/v1/system/status" tone={backendOnline ? 'green' : 'red'} />
        <StatCard icon={Sparkles} label="AI Service" value={aiOnline ? 'ONLINE' : 'OFFLINE'} meta={model?.provider ?? 'Chưa kết nối'} tone={aiOnline ? 'green' : 'red'} />
        <StatCard icon={Users} label="Phiên đang hoạt động" value={String(system?.activeSessions ?? 0)} meta="Đếm từ database" tone="blue" />
        <StatCard icon={Box} label="Provider hiện hành" value={model?.modelVersion ?? 'N/A'} meta={model?.realModelReady ? 'Model đã nạp, LIVE sẵn sàng' : 'Chưa nạp model LIVE'} tone={model?.realModelReady ? 'green' : 'amber'} />
      </div>
      <div className="notice">Backend hiện chưa cung cấp chuỗi thời gian CPU, RAM, GPU và độ trễ để vẽ biểu đồ.</div>
    </PageShell>
  );
}
