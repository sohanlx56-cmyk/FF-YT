import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useOrder } from '../../context/OrderContext';
import { useAdmin } from '../../context/AdminContext';
import {
  Gamepad2,
  Mail,
  Lock,
  Phone,
  AlertCircle,
  Eye,
  EyeOff,
  ShieldCheck,
} from 'lucide-react';
import { OFFICIAL_PAYMENT_LOGOS } from '../../utils/paymentLogos';

interface CustomerAuthPortalProps {
  onSuccessRedirect?: () => void;
  onExploreGuest?: () => void;
}

export const CustomerAuthPortal: React.FC<CustomerAuthPortalProps> = ({
  onSuccessRedirect,
  onExploreGuest
}) => {
  const { login, registerCustomer, loginWithGoogle, isLoading, redirectError, clearRedirectError } = useAuth();
  const { showToast } = useOrder();
  const { siteSettings } = useAdmin();

  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
  const [loginMethod, setLoginMethod] = useState<'email' | 'phone'>('email');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (redirectError) {
      setErrorMessage(redirectError);
      showToast('error', 'Google Login Failed!', redirectError);
      clearRedirectError();
    }
  }, [redirectError]);

  const brandPrefix = siteSettings.brandPrefix || '2XE';
  const brandHighlight = siteSettings.brandHighlight || 'SHOP';
  const authSubtitle = siteSettings.authSubtitle || 'Trusted Digital Panel, License Key & Top-Up Store';

  // Login Form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Registration Form
  const [regFirstName, setRegFirstName] = useState('');
  const [regLastName, setRegLastName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const targetEmail =
      loginMethod === 'email'
        ? loginEmail.trim()
        : `${loginPhone.trim().replace(/[^0-9]/g, '')}@2xeshop.phone`;
    if (!targetEmail || !loginPassword) {
      const err = 'Please provide your credentials.';
      setErrorMessage(err);
      showToast('warning', 'Missing Fields!', err);
      return;
    }

    const res = await login(targetEmail, loginPassword);
    if (res.success) {
      showToast('success', 'Login Successful!', `Welcome back to ${brandPrefix}${brandHighlight}!`);
      onSuccessRedirect?.();
    } else {
      const err = res.error || 'Invalid credentials or user not found.';
      setErrorMessage(err);
      showToast('error', 'Login Failed!', err);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!regFirstName.trim() || !regLastName.trim() || !regUsername.trim() || !regEmail.trim() || !regPhone.trim()) {
      const err = 'Please fill in all registration fields.';
      setErrorMessage(err);
      showToast('warning', 'Missing Fields!', err);
      return;
    }

    if (regPassword !== regConfirmPassword) {
      const err = 'Passwords do not match. Please re-enter.';
      setErrorMessage(err);
      showToast('warning', 'Passwords do not match!', err);
      return;
    }

    if (regPassword.length < 6) {
      const err = 'Password must be at least 6 characters long.';
      setErrorMessage(err);
      showToast('warning', 'Password too short! (Minimum 6 characters)', err);
      return;
    }

    const res = await registerCustomer({
      firstName: regFirstName.trim(),
      lastName: regLastName.trim(),
      username: regUsername.trim(),
      email: regEmail.trim(),
      phone: regPhone.trim(),
      whatsapp: regPhone.trim(),
      password: regPassword
    });

    if (res.success) {
      showToast('success', `Registration Successful! Welcome to ${brandPrefix}${brandHighlight}`, 'Your customer dashboard is ready.');
      onSuccessRedirect?.();
    } else {
      const err = res.error || 'Registration failed. Email or username might already exist.';
      setErrorMessage(err);
      showToast('error', 'Registration Failed!', err);
    }
  };

  const handleGoogleAuth = async () => {
    setErrorMessage('');
    const res = await loginWithGoogle();
    if (res.redirecting) {
      return;
    }
    if (res.success) {
      showToast('success', 'Google Login Successful!', `Welcome to ${brandPrefix}${brandHighlight}!`);
      onSuccessRedirect?.();
    } else {
      const err = res.error || 'Google sign-in was cancelled or failed.';
      setErrorMessage(err);
      showToast('error', 'Google Login Failed!', err);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-10 relative">
      {/* Subtle bright studio washes */}
      <div className="absolute top-12 left-1/2 -translate-x-1/2 w-[520px] h-[320px] bg-blue-100/70 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 right-10 w-80 h-80 bg-emerald-100/50 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 relative z-10 shadow-[0_20px_50px_rgba(15,23,42,0.08)] overflow-hidden animate-gaming-enter">
        {/* Top Royal-Blue Accent Bar */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-600 via-sky-500 to-emerald-500" />

        {/* Brand Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-13 h-13 rounded-2xl bg-gradient-to-br from-blue-600 to-blue-700 text-white shadow-md shadow-blue-600/20 mb-3 overflow-hidden">
            {siteSettings.logoUrl ? (
              <img src={siteSettings.logoUrl} alt="Logo" className="w-full h-full object-cover" />
            ) : (
              <Gamepad2 className="w-6 h-6" />
            )}
          </div>
          <h1 className="font-display text-2xl font-black text-slate-900 tracking-tight">
            {brandPrefix}
            <span className="text-blue-600">{brandHighlight}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">{authSubtitle}</p>

          <div className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Verified Secure Storefront</span>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl border border-slate-200 mb-5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('login');
              setErrorMessage('');
            }}
            className={`py-2.5 text-xs font-extrabold uppercase tracking-wide rounded-lg transition-all cursor-pointer ${
              activeTab === 'login'
                ? 'bg-white text-blue-700 shadow-xs border border-slate-200/80'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('register');
              setErrorMessage('');
            }}
            className={`py-2.5 text-xs font-extrabold uppercase tracking-wide rounded-lg transition-all cursor-pointer ${
              activeTab === 'register'
                ? 'bg-white text-blue-700 shadow-xs border border-slate-200/80'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Register
          </button>
        </div>

        {/* Error Notice */}
        {errorMessage && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Google Sign-In Button */}
        <button
          type="button"
          onClick={handleGoogleAuth}
          disabled={isLoading}
          className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-bold text-xs sm:text-sm flex items-center justify-center gap-3 shadow-xs transition-all active:scale-[0.99] cursor-pointer disabled:opacity-60 mb-5"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.16 0 9.94 0 12s.45 3.84 1.25 5.42l4.03-3.15z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
            />
          </svg>
          <span>{activeTab === 'login' ? 'Continue with Google' : 'Register with Google'}</span>
        </button>

        {/* Divider */}
        <div className="relative my-4 text-center">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-200" />
          </div>
          <span className="relative px-3 bg-white text-[11px] text-slate-500 font-medium">
            Or continue with email / phone
          </span>
        </div>

        {/* LOGIN FORM */}
        {activeTab === 'login' && (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div className="flex items-center justify-end space-x-2 text-[11px] text-slate-500">
              <span>Sign in via:</span>
              <button
                type="button"
                onClick={() => setLoginMethod('email')}
                className={`font-bold transition-colors cursor-pointer ${loginMethod === 'email' ? 'text-blue-600' : 'hover:text-slate-900'}`}
              >
                Email
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={() => setLoginMethod('phone')}
                className={`font-bold transition-colors cursor-pointer ${loginMethod === 'phone' ? 'text-blue-600' : 'hover:text-slate-900'}`}
              >
                Phone
              </button>
            </div>

            {loginMethod === 'email' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
                  <input
                    type="email"
                    required
                    placeholder="you@example.com"
                    value={loginEmail}
                    onChange={e => setLoginEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 text-xs sm:text-sm focus:outline-none focus:bg-white focus:border-blue-500"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
                <div className="relative">
                  <Phone className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
                  <input
                    type="tel"
                    required
                    placeholder="01XXXXXXXXX"
                    value={loginPhone}
                    onChange={e => setLoginPhone(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 text-xs sm:text-sm focus:outline-none focus:bg-white focus:border-blue-500 font-mono"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="Enter your password"
                  value={loginPassword}
                  onChange={e => setLoginPassword(e.target.value)}
                  className="w-full pl-10 pr-10 py-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 text-xs sm:text-sm focus:outline-none focus:bg-white focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm tracking-wide shadow-md shadow-blue-600/20 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60"
            >
              {isLoading ? 'Signing in...' : 'Login'}
            </button>

            <div className="text-center pt-1 text-xs text-slate-500">
              New to {brandPrefix}{brandHighlight}?{' '}
              <button
                type="button"
                onClick={() => {
                  setActiveTab('register');
                  setErrorMessage('');
                }}
                className="font-bold text-blue-600 hover:underline cursor-pointer"
              >
                Register Now
              </button>
            </div>
          </form>
        )}

        {/* REGISTRATION FORM */}
        {activeTab === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">First Name</label>
                <input
                  type="text"
                  required
                  placeholder="First name"
                  value={regFirstName}
                  onChange={e => setRegFirstName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Last Name</label>
                <input
                  type="text"
                  required
                  placeholder="Last name"
                  value={regLastName}
                  onChange={e => setRegLastName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
              <input
                type="text"
                required
                placeholder="e.g. sohan99"
                value={regUsername}
                onChange={e => setRegUsername(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                required
                placeholder="email@domain.com"
                value={regEmail}
                onChange={e => setRegEmail(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number (WhatsApp)</label>
              <input
                type="tel"
                required
                placeholder="017XXXXXXXX"
                value={regPhone}
                onChange={e => setRegPhone(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 text-xs focus:outline-none focus:bg-white focus:border-blue-500 font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  placeholder="Min 6 chars"
                  value={regPassword}
                  onChange={e => setRegPassword(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm Password</label>
                <input
                  type="password"
                  required
                  placeholder="Repeat pass"
                  value={regConfirmPassword}
                  onChange={e => setRegConfirmPassword(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm tracking-wide shadow-md shadow-blue-600/20 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60 mt-2"
            >
              {isLoading ? 'Creating Account...' : 'Create Account'}
            </button>

            <div className="text-center pt-1 text-xs text-slate-500">
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setActiveTab('login');
                  setErrorMessage('');
                }}
                className="font-bold text-blue-600 hover:underline cursor-pointer"
              >
                Login
              </button>
            </div>
          </form>
        )}

        {/* Accepted Payments Trust Row */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-center gap-2.5">
          <img src={OFFICIAL_PAYMENT_LOGOS.bkash} alt="bKash" className="h-6 w-6 rounded-md object-cover border border-slate-200" />
          <img src={OFFICIAL_PAYMENT_LOGOS.nagad} alt="Nagad" className="h-6 w-6 rounded-md object-cover border border-slate-200" />
          <img src={OFFICIAL_PAYMENT_LOGOS.upi} alt="UPI / PhonePe" className="h-6 w-6 rounded-md object-cover border border-slate-200" />
          <span className="text-[11px] font-semibold text-slate-500">Trusted Payments</span>
        </div>

        {/* Guest Explore Option */}
        {onExploreGuest && (
          <div className="mt-3 text-center">
            <button
              type="button"
              onClick={onExploreGuest}
              className="w-full py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
            >
              Browse Panel Catalog as Guest →
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
