import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { authEnabled, authMode, supabaseAuth } from '@/infrastructure/auth/supabaseAuth';
import { cleanupActiveSession } from '@/infrastructure/auth/activeSession';
import { IdentityContext } from './AuthIdentity';
import { LocalAuthGate } from './LocalAuthGate';
import { signinErrorMessage, signupErrorMessage } from './authErrors';

export { useIdentity } from './AuthIdentity';

export function AuthGate({ children }: { children: ReactNode }) {
  if (authMode === 'local') return <LocalAuthGate>{children}</LocalAuthGate>;
  return <SupabaseAuthGate>{children}</SupabaseAuthGate>;
}

function SupabaseAuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(authEnabled);
  const [authView, setAuthView] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!supabaseAuth) return;
    let active = true;
    void supabaseAuth.auth.getSession().then(({ data }) => {
      if (active) { setSession(data.session); setLoading(false); }
    }).catch(() => { if (active) setLoading(false); });
    const { data: listener } = supabaseAuth.auth.onAuthStateChange((_event, next) => {
      if (active) { setSession(next); setLoading(false); }
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  if (!authEnabled) return <IdentityContext.Provider value={{ email: 'Chế độ cục bộ', signOut: async () => {} }}>{children}</IdentityContext.Provider>;
  if (!supabaseAuth) return <main className="auth-screen"><section className="auth-card">
    <h1>Chưa cấu hình đăng nhập</h1>
    <p>Đặt VITE_SUPABASE_URL và VITE_SUPABASE_PUBLISHABLE_KEY trên Vercel rồi triển khai lại.</p>
  </section></main>;
  if (loading) return <div className="route-loading">Đang kiểm tra đăng nhập...</div>;
  if (session) return <IdentityContext.Provider value={{
    email: session.user.email ?? 'Người dùng',
    signOut: async () => {
      try { await cleanupActiveSession(); } finally { await supabaseAuth?.auth.signOut(); }
    },
  }}>{children}</IdentityContext.Provider>;

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabaseAuth) return;
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      if (authView === 'sign-up') {
        const { data, error: signUpError } = await supabaseAuth.auth.signUp({
          email, password, options: { emailRedirectTo: window.location.origin },
        });
        if (signUpError) {
          setError(signupErrorMessage(signUpError));
        } else if (!data.session) {
          setNotice('Nếu địa chỉ hợp lệ, Supabase sẽ gửi email xác nhận. Xác nhận email rồi đăng nhập.');
          setPassword('');
          setAuthView('sign-in');
        }
      } else {
        const { error: signInError } = await supabaseAuth.auth.signInWithPassword({ email, password });
        if (signInError) setError(signinErrorMessage(signInError));
      }
    } catch {
      setError('Không kết nối được tới Supabase Auth. Hãy thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  return <main className="auth-screen"><form className="auth-card" onSubmit={(event) => { void submitAuth(event); }}>
    <h1>{authView === 'sign-up' ? 'Tạo tài khoản CausalStream' : 'Đăng nhập CausalStream'}</h1>
    <p>{authView === 'sign-up' ? 'Mỗi tài khoản có lịch sử phân tích riêng.' : 'Đăng nhập để xem lịch sử phân tích của bạn.'}</p>
    <label>Email<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
    <label>Mật khẩu<input type="password" autoComplete={authView === 'sign-up' ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
    {error ? <p role="alert">{error}</p> : null}
    {notice ? <p role="status">{notice}</p> : null}
    <button type="submit" disabled={submitting}>{submitting ? 'Đang xử lý...' : authView === 'sign-up' ? 'Tạo tài khoản' : 'Đăng nhập'}</button>
    <button type="button" className="auth-switch" disabled={submitting} onClick={() => {
      setAuthView((current) => current === 'sign-in' ? 'sign-up' : 'sign-in');
      setError(''); setNotice(''); setPassword('');
    }}>{authView === 'sign-in' ? 'Chưa có tài khoản? Đăng ký' : 'Đã có tài khoản? Đăng nhập'}</button>
  </form></main>;
}
