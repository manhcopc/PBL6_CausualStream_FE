import { Link } from 'react-router-dom';
import {
  Activity, AlertTriangle, BarChart3, Box, CheckCircle2, LineChart as LineChartIcon,
  RefreshCw, Shield, Sparkles, Users, Video, Zap,
} from 'lucide-react';
import { CameraMock, PageShell, Pill, StatCard } from '@/presentation/components';
import { useBackendOverview } from '@/presentation/hooks/useBackendOverview';

export function HomePage() {
  const { model, system, error, isLoading, refresh } = useBackendOverview();
  const aiOnline = system?.aiService.status === 'ONLINE';
  const backendOnline = system?.backend.status === 'ONLINE';
  const ready = backendOnline && aiOnline;

  return (
    <PageShell>
      <section className="hero-grid">
        <div className="hero-copy">
          <div className="soft-label">
            <Sparkles size={18} aria-hidden="true" />
            AI cho một thế giới an toàn và chủ động hơn
          </div>
          <h1>
            Causal<span>Stream</span>
          </h1>
          <h2>Trợ lý thị giác thời gian thực với AI</h2>
          <p>
            Hệ thống nhận biết sớm hành động từ video, ước lượng độ tin cậy và cung cấp thông báo theo thời gian
            thực.
          </p>
          <div className="action-card-grid">
            <Link to="/live" className="mode-card research">
              <div className="round-icon"><BarChart3 size={30} aria-hidden="true" /></div>
              <div>
                <strong>Phân tích trực tiếp</strong>
                <span>Kết nối camera, chia sẻ tab hoặc livestream YouTube để nhận mô tả hành động tức thì.</span>
                <em>Bắt đầu trực tiếp</em>
              </div>
            </Link>
            <Link to="/video-analysis" className="mode-card secondary-mode">
              <div className="round-icon"><Video size={30} aria-hidden="true" /></div>
              <div>
                <strong>Phân tích tệp video</strong>
                <span>Tải video MP4, WebM hoặc MOV lên để phân tích chạy nền và xem ảnh minh chứng trong Lịch sử.</span>
                <em>Tải video lên</em>
              </div>
            </Link>
          </div>
        </div>
        <CameraMock />
      </section>
      <div className="status-strip">
        <div>
          <span className={`live-dot ${aiOnline ? '' : 'is-offline'}`} />
          <strong>AI Service: <b>{isLoading ? 'Đang kiểm tra...' : aiOnline ? 'Sẵn sàng' : 'Chưa kết nối'}</b></strong>
        </div>
        <div><Box aria-hidden="true" /><strong>Mô hình hiện hành: <b>{model?.modelVersion ?? 'Chưa nạp'}</b></strong></div>
        <div><Activity aria-hidden="true" /><strong>Phiên đang hoạt động: <b>{system?.activeSessions ?? '—'}</b></strong></div>
        <div className="status-strip-action">
          {isLoading ? (
            <Pill tone="blue">Đang kiểm tra dịch vụ...</Pill>
          ) : ready ? (
            <Pill tone="green"><CheckCircle2 size={16} aria-hidden="true" /> Hệ thống sẵn sàng</Pill>
          ) : (
            <div className="inline-error-row">
              <Pill tone={error ? 'red' : 'amber'}>
                <AlertTriangle size={16} aria-hidden="true" /> {error ? 'Mất kết nối dịch vụ' : 'Một số dịch vụ chưa sẵn sàng'}
              </Pill>
              <button type="button" className="inline-retry-btn" onClick={refresh}>
                <RefreshCw size={14} aria-hidden="true" /> Thử lại
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="feature-grid">
        <StatCard icon={Shield} label="Phát hiện sớm" value="Chủ động" meta="Dự đoán hành động trước khi rủi ro xảy ra." />
        <StatCard icon={Zap} label="Phản hồi thời gian thực" value="Trực tiếp" meta="Cảnh báo theo ngữ cảnh thực tế." tone="green" />
        <StatCard icon={Users} label="Ứng dụng đa lĩnh vực" value="An toàn hơn" meta="Từ lao động, sức khỏe đến giáo dục." />
        <StatCard icon={LineChartIcon} label="Theo dõi kết quả" value="Lịch sử" meta="Xem lại sự kiện theo từng phiên phân tích." tone="purple" />
      </div>
    </PageShell>
  );
}
