import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Box, Camera, Clock3, Home, LogOut, Menu, Settings, SlidersHorizontal, Video } from 'lucide-react';
import { useIdentity } from '@/presentation/features/auth/AuthGate';
import { authEnabled } from '@/infrastructure/auth/supabaseAuth';

const navItems = [
  { path: '/', label: 'Trang chủ', icon: Home },
  { path: '/live', label: 'Phân tích trực tiếp', icon: Camera },
  { path: '/video-analysis', label: 'Phân tích video', icon: Video },
  { path: '/history', label: 'Lịch sử', icon: Clock3 },
  { path: '/models', label: 'Mô hình đang chạy', icon: Box },
  { path: '/system', label: 'Hệ thống', icon: Settings },
  { path: '/settings', label: 'Tài khoản', icon: SlidersHorizontal },
] as const;

export function AppLayout() {
  return (
    <div className="app-shell">
      <Header />
      <main className="main-shell"><Outlet /></main>
    </div>
  );
}

function Header() {
  const [open, setOpen] = useState(false);
  const identity = useIdentity();
  return (
    <header className="topbar">
      <Link to="/" className="brand" aria-label="CausalStream home"><span className="brand-mark">∞</span><span>CausalStream</span></Link>
      <button className="icon-button mobile-menu" onClick={() => setOpen((value) => !value)} aria-label="Mở menu"><Menu size={20} /></button>
      <nav className={`nav-list ${open ? 'is-open' : ''}`}>
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className="nav-link"
            data-label={item.label}
            aria-label={item.label}
            onClick={() => setOpen(false)}
          >
            <item.icon size={19} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="profile-cluster"><strong>{identity.email}</strong>{authEnabled ? <button className="icon-button" type="button" aria-label="Đăng xuất" title="Đăng xuất" onClick={() => { void identity.signOut(); }}><LogOut size={20} /></button> : null}</div>
    </header>
  );
}
