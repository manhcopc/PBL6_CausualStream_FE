import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { Card, PageShell } from '@/presentation/components';

export function NotFoundPage() {
  return (
    <PageShell>
      <Card className="empty-state">
        <Search size={48} aria-hidden="true" />
        <h1>Không tìm thấy trang</h1>
        <p>Đường dẫn này chưa tồn tại trong CausalStream.</p>
        <Link to="/" className="btn primary">Quay lại trang chủ</Link>
      </Card>
    </PageShell>
  );
}
