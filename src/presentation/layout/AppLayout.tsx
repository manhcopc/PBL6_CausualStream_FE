import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Box, Camera, ChevronDown, Clock3, Home, LogOut, Menu, Settings, SlidersHorizontal, UserRound, Video } from 'lucide-react';
import { useIdentity } from '@/presentation/features/auth/AuthGate';
import { authEnabled } from '@/infrastructure/auth/supabaseAuth';

const navItems = [
  { path: '/', label: 'Trang chủ', icon: Home },
  { path: '/live', label: 'Phân tích trực tiếp', icon: Camera },
  { path: '/video-analysis', label: 'Phân tích video', icon: Video },
  { path: '/history', label: 'Lịch sử', icon: Clock3 },
  { path: '/models', label: 'Mô hình đang chạy', icon: Box },
  { path: '/system', label: 'Hệ thống', icon: Settings },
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const accountButtonRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  const identity = useIdentity();

  useEffect(() => {
    setMenuOpen(false);
    setAccountOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!accountOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!accountRef.current?.contains(event.target as Node)) setAccountOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAccountOpen(false);
        accountButtonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [accountOpen]);

  return (
    <header className="topbar">
      <Link to="/" className="brand" aria-label="CausalStream home"><span className="brand-mark">∞</span><span>CausalStream</span></Link>
      <button className="icon-button mobile-menu" onClick={() => { setAccountOpen(false); setMenuOpen((value) => !value); }} aria-label="Mở menu" aria-expanded={menuOpen} aria-controls="main-navigation"><Menu size={20} /></button>
      <nav id="main-navigation" className={`nav-list ${menuOpen ? 'is-open' : ''}`}>
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className="nav-link"
            data-label={item.label}
            aria-label={item.label}
            onClick={() => setMenuOpen(false)}
          >
            <item.icon size={19} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="account-control" ref={accountRef} onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setAccountOpen(false);
      }}>
        <button
          ref={accountButtonRef}
          className="account-trigger"
          type="button"
          aria-label={`Tài khoản: ${identity.email}`}
          aria-expanded={accountOpen}
          aria-controls="account-dropdown"
          title={identity.email}
          onClick={() => { setMenuOpen(false); setAccountOpen((value) => !value); }}
        >
          <UserRound size={19} />
          <span className="account-email">{identity.email}</span>
          <ChevronDown className="account-chevron" size={16} />
        </button>
        <div id="account-dropdown" className="account-dropdown" hidden={!accountOpen}>
          <div className="account-identity"><small>{authEnabled ? 'Đăng nhập bằng' : 'Chế độ chạy'}</small><strong>{identity.email}</strong></div>
          <Link className="account-action" to="/settings" onClick={() => setAccountOpen(false)}><SlidersHorizontal size={18} /> Tài khoản &amp; cài đặt</Link>
          {authEnabled ? <button className="account-action account-signout" type="button" onClick={() => { setAccountOpen(false); void identity.signOut(); }}><LogOut size={18} /> Đăng xuất</button> : null}
        </div>
      </div>
    </header>
  );
}
