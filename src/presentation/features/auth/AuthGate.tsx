import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { authEnabled, supabaseAuth } from '@/infrastructure/auth/supabaseAuth';
import { cleanupActiveSession } from '@/infrastructure/auth/activeSession';

type Identity = { email: string; signOut: () => Promise<void> };
const IdentityContext = createContext<Identity>({ email: 'Chế độ cục bộ', signOut: async () => {} });
export const useIdentity = () => useContext(IdentityContext);

export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(authEnabled);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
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

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabaseAuth) return;
    setSubmitting(true);
    setError('');
    try {
      const { error: signInError } = await supabaseAuth.auth.signInWithPassword({ email, password });
      if (signInError) setError('Không đăng nhập được. Kiểm tra email và mật khẩu.');
    } catch {
      setError('Không kết nối được tới Supabase Auth. Hãy thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  return <main className="auth-screen"><form className="auth-card" onSubmit={(event) => { void signIn(event); }}>
    <h1>Đăng nhập CausalStream</h1>
    <p>Dùng tài khoản được tạo trong Supabase Auth.</p>
    <label>Email<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
    <label>Mật khẩu<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
    {error ? <p role="alert">{error}</p> : null}
    <button type="submit" disabled={submitting}>{submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}</button>
  </form></main>;
}
