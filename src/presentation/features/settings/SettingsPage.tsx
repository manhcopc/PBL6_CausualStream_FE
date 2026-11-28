import { Link } from 'react-router-dom';
import { Box, LogOut, User } from 'lucide-react';
import { authEnabled } from '@/infrastructure/auth/supabaseAuth';
import { Button, Card, CardTitle, PageHeader, PageShell } from '@/presentation/components';
import { useIdentity } from '@/presentation/features/auth/AuthGate';

export function SettingsPage() {
  const identity = useIdentity();

  return <PageShell>
    <PageHeader eyebrow="Tài khoản" title="Tài khoản và cài đặt"
      description="Quản lý phiên đăng nhập và mở các cấu hình đang có trong ứng dụng." />
    <div className="settings-grid">
      <Card>
        <CardTitle icon={User} title="Phiên đăng nhập" />
        <p>{authEnabled ? identity.email : 'Chế độ cục bộ không xác thực'}</p>
        <p>Lịch sử phân tích chỉ hiển thị những phiên do tài khoản này tạo.</p>
        {authEnabled ? <Button icon={LogOut} variant="secondary" onClick={() => { void identity.signOut(); }}>Đăng xuất</Button> : null}
      </Card>
      <Card>
        <CardTitle icon={Box} title="Chọn model phân tích" />
        <p>Chọn model trước khi bắt đầu trên trang LIVE hoặc phân tích video.</p>
        <p><Link to="/live" className="text-link">Mở phân tích LIVE</Link></p>
        <p><Link to="/video-analysis" className="text-link">Mở phân tích video</Link></p>
        <p><Link to="/models" className="text-link">Xem trạng thái các model</Link></p>
      </Card>
    </div>
  </PageShell>;
}
