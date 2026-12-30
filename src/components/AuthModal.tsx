import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import './AuthModal.css';
import { LegalModal, type LegalTab } from './LegalModal';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  pendingExamTitle?: string;
  notice?: string | null;
  initialTab?: 'login' | 'register';
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function isEmbeddedWebview(
  userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : ''
): boolean {
  if (
    /FBAN|FBAV|FB_IAB|FBIOS|Instagram|Zalo|Line\/|TikTok|musical_ly|BytedanceWebview|Messenger|MicroMessenger|; wv\)/i.test(
      userAgent
    )
  ) {
    return true;
  }
  return /iPhone|iPad|iPod/i.test(userAgent) && !/Safari\//i.test(userAgent);
}

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Email hoặc mật khẩu không chính xác.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email chưa được xác nhận. Vui lòng kiểm tra hộp thư của bạn.';
  }
  if (lower.includes('user already registered')) {
    return 'Email này đã được đăng ký. Vui lòng chuyển sang Đăng nhập.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.';
  }
  if (lower.includes('password should be at least')) {
    return 'Mật khẩu quá ngắn. Vui lòng chọn mật khẩu dài hơn.';
  }
  return message;
}

const GoogleIcon: React.FC = () => (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
  </svg>
);

const DecorativeWaves: React.FC = () => (
  <svg
    className="dn-doan-chuot"
    viewBox="0 0 640 160"
    fill="none"
    preserveAspectRatio="xMidYMax slice"
    aria-hidden="true"
  >
    <path
      d="M0 118C76 62 152 142 240 94C328 46 404 114 494 74C554 47 602 68 640 92V160H0V118Z"
      fill="#ffffff"
      fillOpacity="0.06"
    />
    <path
      d="M0 132C94 84 188 150 288 106C388 62 478 134 568 96C598 83 622 86 640 98V160H0V132Z"
      fill="#ffffff"
      fillOpacity="0.08"
    />
    <path
      d="M36 160C92 48 164 48 220 160"
      stroke="#ffffff"
      strokeOpacity="0.16"
      strokeWidth="2"
    />
    <path
      d="M210 160C274 28 366 28 430 160"
      stroke="#ffffff"
      strokeOpacity="0.22"
      strokeWidth="2.2"
    />
    <path
      d="M420 160C476 58 548 58 604 160"
      stroke="#ffffff"
      strokeOpacity="0.14"
      strokeWidth="2"
    />
    <circle cx="128" cy="76" r="4" fill="#ffffff" fillOpacity="0.28" />
    <circle cx="320" cy="61" r="5" fill="#ffffff" fillOpacity="0.34" />
    <circle cx="512" cy="84" r="3.5" fill="#ffffff" fillOpacity="0.24" />
    <line
      x1="0"
      y1="146"
      x2="640"
      y2="146"
      stroke="#ffffff"
      strokeOpacity="0.12"
      strokeWidth="1"
    />
  </svg>
);

interface PasswordFieldProps {
  id: string;
  name: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  autoComplete: string;
  placeholder: string;
  shown: boolean;
  onToggleShown: () => void;
  invalid?: boolean;
}

const PasswordField: React.FC<PasswordFieldProps> = ({
  id,
  name,
  value,
  onChange,
  autoComplete,
  placeholder,
  shown,
  onToggleShown,
  invalid,
}) => (
  <div className="dn-o">
    <input
      id={id}
      name={name}
      type={shown ? 'text' : 'password'}
      autoComplete={autoComplete}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={`dn-input dn-co-nut${invalid ? ' dn-sai' : ''}`}
    />
    <button
      type="button"
      className="dn-hien"
      onClick={onToggleShown}
      aria-label={shown ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
    >
      {shown ? 'Ẩn' : 'Hiện'}
    </button>
  </div>
);

type FieldErrors = Partial<
  Record<'fullName' | 'email' | 'password' | 'confirmPassword' | 'terms', string>
>;

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  pendingExamTitle,
  notice,
  initialTab = 'login',
}) => {
  if (!isOpen) return null;
  return (
    <AuthModalContent
      key={initialTab}
      onClose={onClose}
      pendingExamTitle={pendingExamTitle}
      notice={notice}
      initialTab={initialTab}
    />
  );
};

const AuthModalContent: React.FC<Omit<AuthModalProps, 'isOpen'>> = ({
  onClose,
  pendingExamTitle,
  notice,
  initialTab = 'login',
}) => {
  const [tab, setTab] = useState<'login' | 'register'>(initialTab);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [copyStatus, setCopyStatus] = useState<string | null>(null);
  const [legalTab, setLegalTab] = useState<LegalTab | null>(null);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotSuccess, setForgotSuccess] = useState<string | null>(null);
  const [forgotLoading, setForgotLoading] = useState(false);

  const embedded = isEmbeddedWebview();

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    let metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const createdMeta = !metaTheme;
    if (!metaTheme) {
      metaTheme = document.createElement('meta');
      metaTheme.setAttribute('name', 'theme-color');
      document.head.appendChild(metaTheme);
    }
    const prevTheme = metaTheme.getAttribute('content');
    metaTheme.setAttribute('content', '#cd1627');

    return () => {
      document.body.style.overflow = prevOverflow;
      if (createdMeta) {
        metaTheme?.remove();
      } else if (prevTheme !== null) {
        metaTheme?.setAttribute('content', prevTheme);
      }
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (legalTab !== null) return;
      if (forgotOpen) {
        setForgotOpen(false);
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [legalTab, forgotOpen, onClose]);

  const switchTab = (next: 'login' | 'register') => {
    setTab(next);
    setFieldErrors({});
    setFormError(null);
    setSuccessMsg(null);
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setForgotOpen(false);
  };

  const clearFieldError = (key: keyof FieldErrors) => {
    setFieldErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  };

  const validateLogin = (): boolean => {
    const errors: FieldErrors = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      errors.email = 'Email là bắt buộc';
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = 'Email không hợp lệ';
    }
    if (!password) {
      errors.password = 'Mật khẩu là bắt buộc';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const validateRegister = (): boolean => {
    const errors: FieldErrors = {};
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      errors.fullName = 'Họ tên là bắt buộc';
    } else if (trimmedName.length < 3) {
      errors.fullName = 'Họ tên phải có ít nhất 3 ký tự';
    }

    if (!trimmedEmail) {
      errors.email = 'Email là bắt buộc';
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = 'Email không hợp lệ';
    }

    if (!password) {
      errors.password = 'Mật khẩu là bắt buộc';
    } else if (password.length < 8) {
      errors.password = 'Mật khẩu phải có ít nhất 8 ký tự';
    } else if (/\s/.test(password)) {
      errors.password = 'Mật khẩu không được chứa dấu cách';
    }

    if (!confirmPassword) {
      errors.confirmPassword = 'Xác nhận mật khẩu là bắt buộc';
    } else if (password !== confirmPassword) {
      errors.confirmPassword = 'Mật khẩu xác nhận không khớp';
    }

    if (!agreedToTerms) {
      errors.terms =
        'Vui lòng đồng ý với Điều khoản sử dụng và Chính sách bảo mật để tạo tài khoản.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleGoogleLogin = async () => {
    setFormError(null);
    setSuccessMsg(null);
    setGoogleLoading(true);
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (oauthError) {
        setFormError(translateAuthError(oauthError.message));
        setGoogleLoading(false);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Đăng nhập bằng Google thất bại.');
      setGoogleLoading(false);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyStatus('Đã sao chép liên kết. Dán vào Chrome hoặc Safari để mở.');
    } catch {
      setCopyStatus('Bấm nút ⋯ ở góc màn hình rồi chọn Mở bằng trình duyệt.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);

    if (tab === 'login') {
      if (!validateLogin()) return;
      setLoading(true);
      try {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) {
          setFormError(translateAuthError(signInError.message));
        } else {
          onClose();
        }
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!validateRegister()) return;
    setLoading(true);
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim() || email.trim().split('@')[0],
          },
        },
      });
      if (signUpError) {
        setFormError(translateAuthError(signUpError.message));
      } else if (data.session) {
        onClose();
      } else {
        setSuccessMsg(
          'Đăng ký thành công! Nếu hệ thống yêu cầu xác nhận email, hãy kiểm tra hộp thư của bạn để kích hoạt tài khoản.'
        );
        setPassword('');
        setConfirmPassword('');
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Đăng ký thất bại.');
    } finally {
      setLoading(false);
    }
  };

  const openForgotModal = () => {
    setForgotEmail(email.trim());
    setForgotError(null);
    setForgotSuccess(null);
    setForgotOpen(true);
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = forgotEmail.trim();
    if (!trimmed) {
      setForgotError('Email là bắt buộc');
      return;
    }
    if (!EMAIL_REGEX.test(trimmed)) {
      setForgotError('Email không hợp lệ');
      return;
    }
    setForgotError(null);
    setForgotSuccess(null);
    setForgotLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
        redirectTo: window.location.origin,
      });
      if (error) {
        setForgotError(translateAuthError(error.message));
      } else {
        setForgotSuccess(
          'Đã gửi liên kết đặt lại mật khẩu tới email của bạn. Vui lòng kiểm tra cả thư mục Spam.'
        );
      }
    } catch (err) {
      setForgotError(
        err instanceof Error ? err.message : 'Không gửi được email đặt lại mật khẩu.'
      );
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div
      className="dn-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="dn-khung">
        <button
          type="button"
          className="dn-dong-trang"
          onClick={onClose}
          aria-label="Đóng"
          title="Đóng"
        >
          <X size={18} />
        </button>

        <section className="dn-ben-do" aria-label="Giới thiệu Parabol">
          <img
            className="dn-trong-dong"
            src="/aeck/trongdong.svg"
            alt=""
            aria-hidden="true"
          />

          <div className="dn-logo" aria-label="Parabol">
            <svg
              className="dn-logo-mark"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 64 64"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M12 54C14.5 32 23 14.5 32 10C41 14.5 49.5 32 52 54"
                stroke="#ffffff"
                strokeWidth="7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <i aria-hidden="true" />
            <span className="dn-logo-chu">PARABOL</span>
          </div>

          <p className="dn-khau-hieu">
            Độc lập tư duy
            <span>Nâng tầm tri thức</span>
          </p>

          <DecorativeWaves />
        </section>

        <section className="dn-ben-form">
          <div className="dn-the-form">
            <h1 id="auth-modal-title" className="dn-tieu-de">
              {tab === 'login' ? 'Đăng nhập' : 'Đăng ký tài khoản'}
            </h1>
            <p className="dn-mo-ta">
              {tab === 'login' ? (
                <>
                  Chưa có tài khoản?{' '}
                  <button
                    type="button"
                    className="dn-mo-ta-nut"
                    onClick={() => switchTab('register')}
                  >
                    Đăng ký ngay
                  </button>
                </>
              ) : (
                <>
                  Đã có tài khoản?{' '}
                  <button
                    type="button"
                    className="dn-mo-ta-nut"
                    onClick={() => switchTab('login')}
                  >
                    Đăng nhập ngay
                  </button>
                </>
              )}
            </p>

            {(pendingExamTitle || notice) && (
              <div className="dn-thong-bao">
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>
                  {notice ? (
                    notice
                  ) : (
                    <>
                      Đăng nhập để vào phòng thi:{' '}
                      <strong>{pendingExamTitle}</strong>
                    </>
                  )}
                </span>
              </div>
            )}

            {formError && (
              <div className="dn-thong-bao dn-thong-bao-loi" role="alert">
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{formError}</span>
              </div>
            )}

            {successMsg && (
              <div className="dn-thong-bao dn-thong-bao-ok" role="status">
                <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{successMsg}</span>
              </div>
            )}

            <form className="dn-form" onSubmit={handleSubmit} noValidate>
              {tab === 'register' && (
                <div>
                  <label htmlFor="auth-fullName" className="dn-nhan">
                    Họ tên
                  </label>
                  <input
                    id="auth-fullName"
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      clearFieldError('fullName');
                    }}
                    placeholder="Họ và tên hiển thị"
                    className={`dn-input${fieldErrors.fullName ? ' dn-sai' : ''}`}
                  />
                  {fieldErrors.fullName && (
                    <p className="dn-loi">{fieldErrors.fullName}</p>
                  )}
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="dn-nhan">
                  Email
                </label>
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value.replace(/\s/g, ''));
                    clearFieldError('email');
                  }}
                  placeholder="Email đăng nhập"
                  className={`dn-input${fieldErrors.email ? ' dn-sai' : ''}`}
                />
                {fieldErrors.email && (
                  <p className="dn-loi">{fieldErrors.email}</p>
                )}
              </div>

              <div>
                <label htmlFor="auth-password" className="dn-nhan">
                  Mật khẩu
                </label>
                <PasswordField
                  id="auth-password"
                  name="password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    clearFieldError('password');
                  }}
                  autoComplete={
                    tab === 'login' ? 'current-password' : 'new-password'
                  }
                  placeholder={
                    tab === 'login'
                      ? 'Nhập mật khẩu của bạn'
                      : 'Ít nhất 8 ký tự, có chữ và số'
                  }
                  shown={showPassword}
                  onToggleShown={() => setShowPassword((prev) => !prev)}
                  invalid={Boolean(fieldErrors.password)}
                />
                {fieldErrors.password && (
                  <p className="dn-loi">{fieldErrors.password}</p>
                )}
              </div>

              {tab === 'register' && (
                <div>
                  <label htmlFor="auth-confirmPassword" className="dn-nhan">
                    Nhập lại mật khẩu
                  </label>
                  <PasswordField
                    id="auth-confirmPassword"
                    name="confirmPassword"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      clearFieldError('confirmPassword');
                    }}
                    autoComplete="new-password"
                    placeholder="Xác nhận lại mật khẩu"
                    shown={showConfirmPassword}
                    onToggleShown={() =>
                      setShowConfirmPassword((prev) => !prev)
                    }
                    invalid={Boolean(fieldErrors.confirmPassword)}
                  />
                  {fieldErrors.confirmPassword && (
                    <p className="dn-loi">{fieldErrors.confirmPassword}</p>
                  )}
                </div>
              )}

              {tab === 'login' && (
                <div className="dn-hang">
                  <button
                    type="button"
                    className="dn-quen"
                    onClick={openForgotModal}
                  >
                    Quên mật khẩu?
                  </button>
                </div>
              )}

              {tab === 'register' && (
                <div>
                  <div className="dn-dieu-khoan-check">
                    <input
                      id="agree-terms-checkbox"
                      type="checkbox"
                      checked={agreedToTerms}
                      onChange={(e) => {
                        setAgreedToTerms(e.target.checked);
                        if (e.target.checked) {
                          clearFieldError('terms');
                          setFormError(null);
                        }
                      }}
                    />
                    <label htmlFor="agree-terms-checkbox">
                      Tôi đồng ý với{' '}
                      <button
                        type="button"
                        className="dn-link-do"
                        onClick={(e) => {
                          e.preventDefault();
                          setLegalTab('terms');
                        }}
                      >
                        Điều khoản sử dụng
                      </button>{' '}
                      và{' '}
                      <button
                        type="button"
                        className="dn-link-do"
                        onClick={(e) => {
                          e.preventDefault();
                          setLegalTab('privacy');
                        }}
                      >
                        Chính sách bảo mật
                      </button>{' '}
                      của Parabol.
                    </label>
                  </div>
                  {fieldErrors.terms && (
                    <p className="dn-loi">{fieldErrors.terms}</p>
                  )}
                </div>
              )}

              <button
                type="submit"
                className="dn-nut"
                disabled={loading || googleLoading}
                style={tab === 'register' ? { marginTop: 4 } : undefined}
              >
                {loading ? (
                  <>
                    <span className="dn-xoay" aria-hidden="true" />
                    {tab === 'login' ? 'Đang đăng nhập...' : 'Đang đăng ký...'}
                  </>
                ) : tab === 'login' ? (
                  'Đăng nhập'
                ) : (
                  'Đăng ký'
                )}
              </button>
            </form>

            <div className="dn-hoac">
              <span>hoặc</span>
            </div>

            {embedded ? (
              <div className="dn-google-nhung">
                <p>
                  Ứng dụng này không cho đăng nhập bằng Google. Bấm nút{' '}
                  <b>⋯</b> ở góc màn hình, chọn <b>Mở bằng trình duyệt</b> để
                  dùng Google, hoặc dùng email ở trên.
                </p>
                <button type="button" onClick={handleCopyUrl}>
                  Sao chép liên kết
                </button>
                {copyStatus && <p className="dn-goi-y">{copyStatus}</p>}
              </div>
            ) : (
              <div
                className={`dn-google${googleLoading ? ' dn-google-tai' : ''}`}
                aria-busy={googleLoading}
              >
                <button
                  type="button"
                  className="dn-google-mat"
                  onClick={handleGoogleLogin}
                  disabled={loading || googleLoading}
                >
                  <GoogleIcon />
                  {tab === 'login'
                    ? 'Đăng nhập bằng Google'
                    : 'Đăng ký bằng Google'}
                </button>
                {googleLoading && (
                  <div className="dn-google-cho">
                    <span
                      className="dn-xoay dn-xoay-toi"
                      aria-hidden="true"
                    />
                    Đang đăng nhập bằng Google...
                  </div>
                )}
              </div>
            )}

            <p className="dn-dieu-khoan">
              Bằng việc tiếp tục với Google, bạn đồng ý với{' '}
              <button
                type="button"
                className="dn-link-do"
                onClick={() => setLegalTab('terms')}
              >
                Điều khoản sử dụng
              </button>{' '}
              và{' '}
              <button
                type="button"
                className="dn-link-do"
                onClick={() => setLegalTab('privacy')}
              >
                Chính sách bảo mật
              </button>{' '}
              của Parabol.
            </p>
          </div>
        </section>
      </div>

      {forgotOpen && (
        <div
          className="qmk-lop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="qmk-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setForgotOpen(false);
          }}
        >
          <div className="qmk-hop">
            <button
              type="button"
              className="qmk-dong"
              onClick={() => setForgotOpen(false)}
              aria-label="Đóng"
            >
              ×
            </button>
            <h2 id="qmk-title" className="qmk-tieude">
              Quên mật khẩu
            </h2>
            <p className="qmk-mota">
              Nhập email đăng ký tài khoản. Hệ thống sẽ gửi liên kết để bạn đặt
              lại mật khẩu mới.
            </p>

            <form onSubmit={handleForgotSubmit} noValidate>
              <div>
                <label htmlFor="forgot-email" className="dn-nhan">
                  Email
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  value={forgotEmail}
                  onChange={(e) => {
                    setForgotEmail(e.target.value.replace(/\s/g, ''));
                    if (forgotError) setForgotError(null);
                  }}
                  placeholder="Email đăng nhập"
                  className={`dn-input${forgotError ? ' dn-sai' : ''}`}
                />
                {forgotError && <p className="dn-loi">{forgotError}</p>}
              </div>

              {forgotSuccess && (
                <div className="dn-thong-bao dn-thong-bao-ok" role="status">
                  <CheckCircle2
                    size={16}
                    style={{ flexShrink: 0, marginTop: 1 }}
                  />
                  <span>{forgotSuccess}</span>
                </div>
              )}

              <button
                type="submit"
                className="dn-nut qmk-nut"
                disabled={forgotLoading}
              >
                {forgotLoading ? (
                  <>
                    <span className="dn-xoay" aria-hidden="true" />
                    Đang gửi...
                  </>
                ) : (
                  'Gửi liên kết đặt lại'
                )}
              </button>
            </form>

            <button
              type="button"
              className="qmk-lai"
              onClick={() => setForgotOpen(false)}
            >
              Quay lại đăng nhập
            </button>
          </div>
        </div>
      )}

      <LegalModal
        isOpen={legalTab !== null}
        initialTab={legalTab ?? 'terms'}
        onClose={() => setLegalTab(null)}
      />
    </div>
  );
};
