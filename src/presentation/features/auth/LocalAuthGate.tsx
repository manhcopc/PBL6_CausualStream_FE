import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  clearLocalCsrfToken, localAuthConfig, localConfirmPasswordReset, localLogin, localLogout, localMe,
  localRegister, localRequestPasswordReset, localVerifyEmail,
  type LocalAuthConfig, type LocalIdentity,
} from '@/infrastructure/auth/localAuth';
import { cleanupActiveSession } from '@/infrastructure/auth/activeSession';
import { IdentityContext } from './AuthIdentity';

type View = 'sign-in' | 'sign-up' | 'verify-confirm' | 'reset-request' | 'reset-confirm';

export function LocalAuthGate({ children }: { children: ReactNode }) {
  const initialFragment = useRef<URLSearchParams | null>(null);
  const [identity, setIdentity] = useState<LocalIdentity | null>(null);
  const [config, setConfig] = useState<LocalAuthConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<View>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [verifyToken, setVerifyToken] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    void localAuthConfig().then((result) => { if (active) setConfig(result); }).catch(() => undefined);
    if (!initialFragment.current) initialFragment.current = new URLSearchParams(window.location.hash.slice(1));
    const fragment = initialFragment.current;
    const verify = fragment.get('verify');
    const reset = fragment.get('reset');
    if (verify || reset) window.history.replaceState(null, '', window.location.pathname + window.location.search);
    if (verify) {
      setVerifyToken(verify);
      setView('verify-confirm');
      setLoading(false);
    } else if (reset) {
      setResetToken(reset);
      setView('reset-confirm');
      setLoading(false);
    } else {
      void localMe().then((result) => { if (active) setIdentity(result); })
        .catch(() => undefined).finally(() => { if (active) setLoading(false); });
    }
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const expired = () => { clearLocalCsrfToken(); setIdentity(null); setError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'); };
    window.addEventListener('causalstream:auth-expired', expired);
    return () => window.removeEventListener('causalstream:auth-expired', expired);
  }, []);

  async function signOut() {
    try { await cleanupActiveSession(); } catch { /* The login session must still be revoked. */ }
    try { await localLogout(); }
    finally { clearLocalCsrfToken(); setIdentity(null); setView('sign-in'); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      if (view === 'sign-in') {
        setIdentity(await localLogin(email, password));
      } else if (view === 'sign-up') {
        await localRegister(email);
        setNotice('Nếu địa chỉ hợp lệ, hãy mở email xác minh để đặt mật khẩu.');
        setView('sign-in');
      } else if (view === 'verify-confirm') {
        await localVerifyEmail(verifyToken, password);
        setNotice('Email đã xác minh. Bạn có thể đăng nhập.');
        setVerifyToken('');
        setPassword('');
        setView('sign-in');
      } else if (view === 'reset-request') {
        await localRequestPasswordReset(email);
        setNotice('Nếu tài khoản tồn tại, hãy kiểm tra email để đặt lại mật khẩu.');
        setView('sign-in');
      } else {
        await localConfirmPasswordReset(resetToken, password);
        setNotice('Đã cập nhật mật khẩu. Hãy đăng nhập.');
        setResetToken('');
        setPassword('');
        setView('sign-in');
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể hoàn tất yêu cầu.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <div className="route-loading">Đang kiểm tra đăng nhập...</div>;
  if (identity) return <IdentityContext.Provider value={{ email: identity.email, signOut }}>{children}</IdentityContext.Provider>;

  const title = ({ 'sign-in': 'Đăng nhập CausalStream', 'sign-up': 'Tạo tài khoản CausalStream',
    'verify-confirm': 'Xác minh và đặt mật khẩu',
    'reset-request': 'Đặt lại mật khẩu', 'reset-confirm': 'Tạo mật khẩu mới' })[view];
  return <main className="auth-screen"><form className="auth-card" onSubmit={(event) => { void submit(event); }}>
    <h1>{title}</h1>
    <p>Mỗi tài khoản có lịch sử phân tích riêng.</p>
    {view !== 'reset-confirm' && view !== 'verify-confirm' ? <label>Email<input type="email" autoComplete="username"
      value={email} onChange={(event) => setEmail(event.target.value)} required /></label> : null}
    {view !== 'reset-request' && view !== 'sign-up' ? <label>
      Mật khẩu
      <div className="auth-password-field">
        <input
          type={showPassword ? 'text' : 'password'}
          autoComplete={view === 'sign-in' ? 'current-password' : 'new-password'}
          minLength={view === 'sign-in' ? 1 : 12}
          placeholder={view === 'sign-in' ? 'Nhập mật khẩu' : 'Tối thiểu 12 ký tự'}
          aria-describedby={view !== 'sign-in' ? 'auth-password-hint' : undefined}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        <button
          type="button"
          className="auth-password-toggle"
          aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          onClick={() => setShowPassword((value) => !value)}
        >
          {showPassword ? 'Ẩn' : 'Hiện'}
        </button>
      </div>
      {view !== 'sign-in' ? <small id="auth-password-hint" className="auth-hint">Mật khẩu mới cần tối thiểu 12 ký tự.</small> : null}
    </label> : null}
    {error ? <p className="auth-alert" role="alert">{error}</p> : null}
    {notice ? <p className="auth-notice" role="status">{notice}</p> : null}
    <button type="submit" disabled={submitting}>{submitting ? 'Đang xử lý...' : title}</button>
    {view !== 'sign-in' ? <button type="button" className="auth-switch" onClick={() => {
      setView('sign-in'); setError(''); setPassword('');
    }}>Quay lại đăng nhập</button> : null}
    {view === 'sign-in' && config?.registration_enabled ? <button type="button" className="auth-switch"
      onClick={() => { setView('sign-up'); setError(''); setPassword(''); }}>Chưa có tài khoản? Đăng ký</button> : null}
    {view === 'sign-in' && config?.password_reset_enabled ? <button type="button" className="auth-switch"
      onClick={() => { setView('reset-request'); setError(''); setPassword(''); }}>Quên mật khẩu?</button> : null}
    {view === 'sign-in' && config && !config.registration_enabled ? <p>Đăng ký email sẽ mở khi hệ thống gửi thư được cấu hình.</p> : null}
  </form></main>;
}
