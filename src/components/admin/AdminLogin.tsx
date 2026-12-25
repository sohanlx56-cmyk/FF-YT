import React, { useEffect, useState } from 'react';
import { useAdmin } from '../../context/AdminContext';
import {
  Lock,
  Mail,
  ArrowRight,
  AlertCircle,
  ShieldCheck,
  Eye,
  EyeOff,
  Send,
  KeyRound,
  RefreshCw,
  ArrowLeft,
  Clock,
  CheckCircle2,
  Settings,
  Globe,
  ShieldAlert,
  Copy,
  Check,
} from 'lucide-react';
import { CyberAmbientBackdrop } from '../common/CyberAmbientBackdrop';
import { BrandLogoMark } from '../common/BrandLogoMark';
import {
  ADMIN_OTP_LENGTH,
  ADMIN_OTP_TTL_MS,
  formatOtpCountdown,
  isValidOtpCode,
  normalizeOrigin,
  sanitizeOtpInput,
} from '../../utils/adminOtpHelpers';

interface AdminLoginProps {
  onBackToStore: () => void;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({ onBackToStore }) => {
  const {
    loginAdmin,
    loginAdminWithGoogle,
    pendingAdminOtp,
    sendAdminOtp,
    sendDirectAdminOtp,
    verifyAdminOtp,
    cancelAdminOtp,
    siteSettings,
  } = useAdmin();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [nowTs, setNowTs] = useState(() => Date.now());

  const copySecretName = (name: string) => {
    navigator.clipboard?.writeText(name).catch(() => {});
    setCopiedKey(name);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const currentOrigin =
    typeof window !== 'undefined' ? normalizeOrigin(window.location.origin) : '';
  const lockedOrigin = normalizeOrigin(siteSettings.lockedAdminOrigin);
  const isWrongOrigin = Boolean(
    lockedOrigin && currentOrigin && lockedOrigin !== currentOrigin
  );

  useEffect(() => {
    if (!pendingAdminOtp) {
      setOtpCode('');
      return;
    }
    setNowTs(Date.now());
    const timer = window.setInterval(() => setNowTs(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [pendingAdminOtp]);

  const expiresRemainingMs = pendingAdminOtp?.expiresAt
    ? Math.max(0, pendingAdminOtp.expiresAt - nowTs)
    : 0;
  const expiryPct = Math.max(
    0,
    Math.min(100, (expiresRemainingMs / ADMIN_OTP_TTL_MS) * 100)
  );
  const resendRemainingMs = pendingAdminOtp?.resendAvailableAt
    ? Math.max(0, pendingAdminOtp.resendAvailableAt - nowTs)
    : 0;
  const isOtpExpired = Boolean(
    pendingAdminOtp?.telegramConfigured &&
      pendingAdminOtp?.expiresAt &&
      expiresRemainingMs === 0
  );
  const isUrgent = expiresRemainingMs > 0 && expiresRemainingMs <= 15000;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (!email.trim() || !password) {
      setErrorMsg('Please enter both your email and password.');
      return;
    }

    setIsLoading(true);
    const res = await loginAdmin(email.trim(), password);
    setIsLoading(false);

    if (!res.success) {
      setErrorMsg(
        res.error || 'Sign-in failed. Please verify your email and password.'
      );
      return;
    }

    if (res.requiresOtp && res.telegramConfigured) {
      setInfoMsg('Fresh 6-digit OTP sent to your Telegram Bot (valid for 1 minute).');
    } else if (res.error) {
      setErrorMsg(res.error);
    }
  };

  const handleDirectTelegramOtp = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setIsLoading(true);
    const res = await sendDirectAdminOtp();
    setIsLoading(false);

    if (res.success) {
      setInfoMsg('Fresh 6-digit OTP sent to your Telegram Bot (valid for 60 seconds).');
    } else if (res.error) {
      setErrorMsg(res.error);
    }
  };

  const handleGoogleAdminLogin = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setIsGoogleLoading(true);
    const res = await loginAdminWithGoogle();
    setIsGoogleLoading(false);

    if (!res.success) {
      setErrorMsg(
        res.error || 'Google sign-in failed. Please try again.'
      );
      return;
    }

    if (res.requiresOtp && res.telegramConfigured) {
      setInfoMsg('Fresh 6-digit OTP sent to your Telegram Bot (valid for 1 minute).');
    } else if (res.error) {
      setErrorMsg(res.error);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const clean = sanitizeOtpInput(otpCode);
    if (!isValidOtpCode(clean)) {
      setErrorMsg(`Please enter the exact ${ADMIN_OTP_LENGTH}-digit OTP code.`);
      return;
    }

    setIsLoading(true);
    const res = await verifyAdminOtp(clean);
    setIsLoading(false);

    if (!res.success) {
      setErrorMsg(res.error || 'Invalid or expired OTP code. Please try again.');
    }
  };

  const handleResendOtp = async () => {
    if (resendRemainingMs > 0 || isResending) return;
    setErrorMsg('');
    setInfoMsg('');
    setIsResending(true);
    const res = await sendAdminOtp();
    setIsResending(false);

    if (res.success) {
      setOtpCode('');
      setInfoMsg('A brand-new 6-digit OTP has been sent to Telegram (60 seconds).');
    } else if (res.configured) {
      setErrorMsg(res.error || 'Could not resend Telegram OTP.');
    } else {
      setErrorMsg(
        res.error ||
          'Telegram Bot secrets are missing. Add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in Vercel Environment Variables.'
      );
    }
  };

  const handleCancelOtp = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setOtpCode('');
    await cancelAdminOtp();
  };

  const rawPrefix = (siteSettings.brandPrefix || 'FF YT').trim();
  const brandPrefix = `${rawPrefix} `;
  const brandHighlight = (siteSettings.brandHighlight || 'SHOP').trim();

  return (
    <div className="min-h-screen bg-[#05070E] text-slate-100 flex flex-col justify-center items-center px-4 py-10 relative overflow-hidden selection:bg-red-500 selection:text-white">
      <CyberAmbientBackdrop variant="admin" />

      <div className="w-full max-w-md relative z-10">
        {/* Brand Header */}
        <div className="text-center mb-6">
          <div className="flex justify-center mb-3.5">
            <BrandLogoMark size="lg" logoUrl={siteSettings.logoUrl} />
          </div>

          <h1 className="text-2xl sm:text-3xl font-black tracking-wider text-white">
            <span>{brandPrefix}</span>
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-red-500 via-rose-400 to-amber-400">
              {brandHighlight}
            </span>
          </h1>

          <div className="inline-flex items-center gap-1.5 mt-2 px-3.5 py-1 rounded-full bg-red-950/75 border border-red-500/40 text-amber-300 font-bold text-[10px] uppercase tracking-widest shadow-[0_0_24px_-6px_rgba(220,38,38,0.65)]">
            <ShieldCheck className="w-3.5 h-3.5 text-red-400" />
            <span>1-Min Telegram OTP Protected</span>
          </div>

          <p className="text-xs text-slate-400 mt-2 leading-relaxed">
            {pendingAdminOtp
              ? 'Enter the fresh 6-digit Telegram OTP within 60 seconds to unlock.'
              : 'Sign in with any Gmail or Email, then verify via mandatory Telegram OTP.'}
          </p>
        </div>

        {/* Locked Origin Warning */}
        {isWrongOrigin && (
          <div className="mb-4 p-3.5 rounded-2xl bg-amber-950/85 border border-amber-500/60 text-amber-100 text-xs flex items-start gap-2.5 shadow-xl">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5 leading-relaxed">
              <p className="font-bold text-amber-300">Old / Unofficial Website Link</p>
              <p className="text-[11px] text-amber-100/90">
                This store is locked to{' '}
                <span className="font-mono font-bold text-white">{lockedOrigin}</span>.
                Switch to the official link to make Admin changes safely.
              </p>
            </div>
          </div>
        )}

        {/* Step Indicator */}
        <div className="flex items-center justify-center gap-2 mb-5">
          <div
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
              pendingAdminOtp
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                : 'bg-red-950/70 border-red-500/45 text-red-200'
            }`}
          >
            {pendingAdminOtp ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-red-400" />
            )}
            <span>1. Gmail / Email</span>
          </div>
          <div className="w-6 h-px bg-slate-700" />
          <div
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
              pendingAdminOtp
                ? 'bg-amber-950/70 border-amber-500/50 text-amber-200'
                : 'bg-slate-900/80 border-slate-800 text-slate-500'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>2. 1-Min OTP</span>
          </div>
        </div>

        {/* Obsidian Glass Card */}
        <div className="bg-[#0C101C]/95 backdrop-blur-xl rounded-3xl p-6 sm:p-8 shadow-[0_24px_64px_-12px_rgba(220,38,38,0.28)] border border-red-500/35">
          {errorMsg && (
            <div className="mb-5 p-3.5 rounded-2xl bg-rose-950/80 border border-rose-500/50 text-rose-200 text-xs flex items-start gap-2.5 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p>{errorMsg}</p>
                {errorMsg.includes('Email/Password sign-in is disabled') && (
                  <p className="text-[11px] text-amber-200">
                    Tap <strong className="text-white">Continue with Google</strong> below (works with any Gmail + 1-min Telegram OTP).
                  </p>
                )}
              </div>
            </div>
          )}

          {infoMsg && (
            <div className="mb-5 p-3.5 rounded-2xl bg-emerald-950/70 border border-emerald-500/45 text-emerald-200 text-xs flex items-start gap-2.5 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {!pendingAdminOtp ? (
            /* STEP 1: Direct Telegram OTP (Instant Owner Access), Google, or Email/Password */
            <div className="space-y-4">
              <button
                type="button"
                onClick={handleDirectTelegramOtp}
                disabled={isLoading || isGoogleLoading}
                className="w-full py-3.5 rounded-2xl glow-btn-crimson text-white font-black text-sm tracking-wide uppercase transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 active:scale-[0.98]"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>
                  {isLoading
                    ? 'Sending 1-Min OTP...'
                    : 'Send Instant 1-Min Telegram OTP'}
                </span>
              </button>
              <p className="text-[11px] text-center text-emerald-300/95 -mt-1.5">
                Fastest owner access — sends a 60s code directly to your Telegram Bot.
              </p>

              <button
                type="button"
                onClick={handleGoogleAdminLogin}
                disabled={isLoading || isGoogleLoading}
                className="w-full py-3 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs tracking-wide transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-55 active:scale-[0.98] shadow-lg"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#EA4335" d="M12 5.04c1.66 0 3.16.57 4.34 1.69l3.25-3.25C17.62 1.62 15.05.5 12 .5 7.36.5 3.38 3.16 1.46 7.04l3.8 2.95C6.16 7.12 8.84 5.04 12 5.04z"/>
                  <path fill="#4285F4" d="M23.49 12.27c0-.78-.07-1.53-.2-2.27H12v4.3h6.45c-.28 1.48-1.12 2.74-2.38 3.58l3.67 2.85c2.14-1.97 3.75-4.88 3.75-8.46z"/>
                  <path fill="#FBBC05" d="M5.26 14.01a7.17 7.17 0 0 1 0-4.02l-3.8-2.95a11.5 11.5 0 0 0 0 9.92l3.8-2.95z"/>
                  <path fill="#34A853" d="M12 23.5c3.24 0 5.95-1.07 7.94-2.91l-3.67-2.85c-1.07.72-2.44 1.15-4.27 1.15-3.16 0-5.84-2.08-6.74-4.95l-3.8 2.95C3.38 20.84 7.36 23.5 12 23.5z"/>
                </svg>
                <span>
                  {isGoogleLoading
                    ? 'Verifying Google...'
                    : 'Continue with Google (Cloud Edit)'}
                </span>
              </button>

              <div className="flex items-center gap-3 py-1">
                <div className="flex-1 h-px bg-slate-800" />
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  Or Email &amp; Password
                </span>
                <div className="flex-1 h-px bg-slate-800" />
              </div>

              <form onSubmit={handleLogin} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-red-400/80 absolute left-4 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      autoComplete="username"
                      placeholder="you@gmail.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="admin-dark-input w-full pl-11 pr-4 py-3 rounded-2xl bg-[#070A12] border border-slate-700/90 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/25 shadow-inner transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-red-400/80 absolute left-4 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      placeholder="••••••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="admin-dark-input w-full pl-11 pr-11 py-3 rounded-2xl bg-[#070A12] border border-slate-700/90 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/25 shadow-inner transition-all"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-300 transition-colors cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading || isGoogleLoading}
                  className="w-full mt-1 py-3.5 rounded-2xl glow-btn-crimson text-white font-black text-sm tracking-wider uppercase active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55"
                >
                  {isLoading ? (
                    <span>Sending Telegram OTP...</span>
                  ) : (
                    <>
                      <span>Send 1-Min Telegram OTP</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </div>
          ) : pendingAdminOtp.telegramConfigured ? (
            /* STEP 2A: Mandatory 60-Second Dynamic Telegram OTP */
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-red-950/40 border border-red-500/35 flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-red-600 to-amber-500 flex items-center justify-center shrink-0 shadow-lg">
                  <Send className="w-4 h-4 text-white" />
                </div>
                <div className="text-xs leading-relaxed min-w-0">
                  <p className="font-bold text-white">
                    Fresh 1-Minute OTP Sent to Telegram
                  </p>
                  <p className="text-slate-300 mt-0.5 truncate">
                    Account:{' '}
                    <span className="text-amber-300 font-semibold">
                      {pendingAdminOtp.email}
                    </span>
                  </p>
                  {currentOrigin && (
                    <p className="text-slate-400 mt-0.5 flex items-center gap-1 truncate">
                      <Globe className="w-3 h-3 shrink-0" />
                      <span className="font-mono text-[10px] truncate">{currentOrigin}</span>
                    </p>
                  )}
                  {pendingAdminOtp.maskedChatId && (
                    <p className="text-slate-400 mt-0.5">
                      Chat ID:{' '}
                      <span className="font-mono text-slate-200">
                        {pendingAdminOtp.maskedChatId}
                      </span>
                    </p>
                  )}
                </div>
              </div>

              {!pendingAdminOtp.isFirestoreOwner && (
                <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-500/35 text-[11px] text-amber-200 leading-relaxed">
                  <strong>Note:</strong> This Gmail can open Admin once you enter the Telegram OTP, but only the owner Gmail (<span className="font-mono">sohan647644@gmail.com</span>) or UIDs in <span className="font-mono">/admins</span> can save cloud database edits.
                </div>
              )}

              {/* Live 60-Second Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400 font-semibold flex items-center gap-1">
                    <Clock className={`w-3.5 h-3.5 ${isUrgent ? 'text-rose-400 animate-pulse' : 'text-amber-400'}`} />
                    <span>{isOtpExpired ? 'OTP Expired — Request a New One' : 'Expires in 60 seconds'}</span>
                  </span>
                  <span
                    className={`font-mono font-black ${
                      isOtpExpired || isUrgent ? 'text-rose-400' : 'text-amber-300'
                    }`}
                  >
                    {isOtpExpired ? '00:00' : formatOtpCountdown(expiresRemainingMs)}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      isUrgent || isOtpExpired
                        ? 'bg-gradient-to-r from-rose-600 to-red-500'
                        : 'bg-gradient-to-r from-amber-400 via-red-500 to-rose-500'
                    }`}
                    style={{ width: `${expiryPct}%` }}
                  />
                </div>
              </div>

              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5 mb-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                    <span>Enter 6-Digit Telegram OTP</span>
                  </label>

                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    maxLength={ADMIN_OTP_LENGTH}
                    placeholder="000000"
                    value={otpCode}
                    onChange={(e) => setOtpCode(sanitizeOtpInput(e.target.value))}
                    className="admin-dark-input w-full py-3.5 px-4 rounded-2xl bg-[#070A12] border border-red-500/45 text-white placeholder-slate-600 text-center text-2xl font-mono font-black tracking-[0.55em] focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/25 shadow-inner transition-all"
                  />
                </div>

                <button
                  type="submit"
                  disabled={
                    isLoading ||
                    isOtpExpired ||
                    otpCode.length !== ADMIN_OTP_LENGTH
                  }
                  className="w-full py-3.5 rounded-2xl glow-btn-crimson text-white font-black text-sm tracking-wider uppercase active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isLoading ? (
                    <span>Verifying OTP...</span>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Verify OTP &amp; Unlock Admin</span>
                    </>
                  )}
                </button>
              </form>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={isResending || resendRemainingMs > 0}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200 disabled:text-slate-500 cursor-pointer transition-colors"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isResending ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {isResending
                      ? 'Sending...'
                      : resendRemainingMs > 0
                        ? `Resend in ${Math.ceil(resendRemainingMs / 1000)}s`
                        : 'Resend Fresh OTP'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleCancelOtp}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Change Account</span>
                </button>
              </div>
            </div>
          ) : (
            /* STEP 2B: Fail-Closed Setup Required (NO BYPASS) */
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-rose-950/65 border border-rose-500/50 text-rose-100 text-xs space-y-3 leading-relaxed">
                <div className="flex items-center gap-2 font-bold text-amber-300">
                  <Settings className="w-4 h-4 shrink-0" />
                  <span>Add These Env Vars in Vercel</span>
                </div>
                <p className="text-slate-200">
                  Open <strong className="text-white">Vercel Project → Settings → Environment Variables</strong> and add these exact names:
                </p>
                <div className="space-y-2">
                  {[
                    { name: 'TELEGRAM_BOT_TOKEN', desc: '@BotFather token' },
                    { name: 'TELEGRAM_CHAT_ID', desc: '@userinfobot ID / channel ID' },
                    { name: 'ALLOWED_ADMIN_ORIGIN', desc: `Optional lock: ${currentOrigin || 'your URL'}` },
                  ].map((item) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between gap-2 bg-black/45 px-3 py-2 rounded-xl border border-rose-500/30"
                    >
                      <div className="min-w-0">
                        <span className="font-mono text-[11px] font-bold text-amber-300 block truncate">
                          {item.name}
                        </span>
                        <span className="text-[10px] text-slate-400 block truncate">
                          {item.desc}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => copySecretName(item.name)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        {copiedKey === item.name ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-300">
                  Then open your Telegram bot and press <strong>/start</strong> (or add it as Admin in your channel), and tap Retry below.
                </p>
              </div>

              {/* Visible 6-Digit OTP Box Preview (unlocks automatically once Secrets are saved) */}
              <div className="space-y-1.5 opacity-75">
                <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                  <span>6-Digit Telegram OTP Box (Unlocks After Setup)</span>
                </label>
                <input
                  type="text"
                  disabled
                  placeholder="000000"
                  className="admin-dark-input w-full py-3.5 px-4 rounded-2xl bg-[#070A12] border border-slate-700 text-slate-500 placeholder-slate-600 text-center text-2xl font-mono font-black tracking-[0.55em] cursor-not-allowed"
                />
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={isResending}
                  className="w-full py-3.5 rounded-2xl glow-btn-crimson text-white font-black text-xs tracking-wider uppercase active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${isResending ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {isResending ? 'Checking Telegram...' : 'Retry Sending 1-Min OTP'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleCancelOtp}
                  className="inline-flex items-center justify-center gap-1.5 text-xs text-slate-400 hover:text-white pt-1 cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back / Change Account</span>
                </button>
              </div>
            </div>
          )}

          <div className="mt-6 pt-5 border-t border-slate-800/90 text-center">
            <button
              type="button"
              onClick={onBackToStore}
              className="text-xs text-slate-400 hover:text-amber-300 transition-colors cursor-pointer"
            >
              ← Return to {brandPrefix}
              {brandHighlight} Storefront
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
