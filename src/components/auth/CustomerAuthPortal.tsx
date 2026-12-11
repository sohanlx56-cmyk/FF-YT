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
  EyeOff
} from 'lucide-react';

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
  const primaryColor = siteSettings.theme?.primaryColor || '#00F0FF';
  const accentColor = siteSettings.theme?.accentColor || '#3B82F6';
  const authSubtitle = siteSettings.authSubtitle || 'Premium Digital Panel, Software & Gaming Services';

  // Login Form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Registration Form (Mandatory fields: First Name, Last Name, Username, Email, Phone Number, Password, Confirm Password)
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

    const targetEmail = loginMethod === 'email' ? loginEmail.trim() : `${loginPhone.trim().replace(/[^0-9]/g, '')}@2xeshop.phone`;
    if (!targetEmail || !loginPassword) {
      const err = 'Please provide your credentials.';
      setErrorMessage(err);
      showToast('warning', 'Missing Fields!', err);
      return;
    }

    const res = await login(targetEmail, loginPassword);
    if (res.success) {
      showToast('success', 'Login Successful!', 'Welcome back to 2XESHOP!');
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
      showToast('success', 'Registration Successful! Welcome to 2XESHOP', 'Your customer dashboard is ready.');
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
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-8 relative">
      {/* Background ambient glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-cyan-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />

      <div
        className="w-full max-w-md glass-floating rounded-2xl p-6 sm:p-8 relative z-10 overflow-hidden animate-gaming-enter"
        style={{ borderColor: `${primaryColor}4D` }}
      >
        {/* Top ambient highlight line */}
        <div
          className="absolute top-0 left-0 right-0 h-[2px]"
          style={{ background: `linear-gradient(to right, transparent, ${primaryColor}, transparent)` }}
        />
        
        {/* Brand header */}
        <div className="text-center mb-6">
          <div
            className="inline-flex items-center justify-center w-12 h-12 rounded-xl text-[#04101E] shadow-lg mb-3 overflow-hidden"
            style={{ background: `linear-gradient(135deg, ${primaryColor}, ${accentColor})` }}
          >
            {siteSettings.logoUrl ? (
              <img src={siteSettings.logoUrl} alt="Logo" className="w-full h-full object-cover" />
            ) : (
              <Gamepad2 className="w-6 h-6" />
            )}
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-black text-white tracking-wider">
            {brandPrefix}
            <span style={{ color: primaryColor }}>{brandHighlight}</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {authSubtitle}
          </p>
        </div>

        {/* Tab switcher: Login vs Register */}
        <div className="grid grid-cols-2 p-1 bg-[#060A15] rounded-xl border border-[#1A2542] mb-6">
          <button
            type="button"
            onClick={() => {
              setActiveTab('login');
              setErrorMessage('');
            }}
            className={`py-2.5 text-xs font-extrabold uppercase tracking-wider rounded-lg transition-all cursor-pointer ${
              activeTab === 'login'
                ? 'bg-[#00D8F5] text-[#04101E]'
                : 'text-slate-400 hover:text-white'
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
            className={`py-2.5 text-xs font-extrabold uppercase tracking-wider rounded-lg transition-all cursor-pointer ${
              activeTab === 'register'
                ? 'bg-[#00D8F5] text-[#04101E]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Register
          </button>
        </div>

        {/* Error Notice */}
        {errorMessage && (
          <div className="mb-4 p-3 rounded-xl bg-red-950/60 border border-red-500/40 text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Google Sign-in Option (Screenshots 2 & 9) */}
        <button
          type="button"
          onClick={handleGoogleAuth}
          disabled={isLoading}
          className="w-full py-3 px-4 rounded-2xl bg-white hover:bg-gray-100 text-gray-800 font-bold text-xs sm:text-sm flex items-center justify-center gap-3 shadow-md transition-all active:scale-[0.98] cursor-pointer disabled:opacity-60 mb-5"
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
          <span>{activeTab === 'login' ? 'Login with Google' : 'Register with Google'}</span>
        </button>

        {/* Divider */}
        <div className="relative my-4 text-center">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-gray-800"></div>
          </div>
          <span className="relative px-3 bg-[#101426] text-[11px] text-gray-500 font-medium">
            Or sign in with credentials
          </span>
        </div>

        {/* LOGIN FORM */}
        {activeTab === 'login' && (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div className="flex items-center justify-end space-x-2 text-[11px] text-gray-400">
              <span>Sign in via:</span>
              <button
                type="button"
                onClick={() => setLoginMethod('email')}
                className={`font-semibold transition-colors ${loginMethod === 'email' ? 'text-cyan-400' : 'hover:text-white'}`}
              >
                Email
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={() => setLoginMethod('phone')}
                className={`font-semibold transition-colors ${loginMethod === 'phone' ? 'text-cyan-400' : 'hover:text-white'}`}
              >
                Phone
              </button>
            </div>

            {loginMethod === 'email' ? (
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-3.5 text-gray-500" />
                  <input
                    type="email"
                    required
                    placeholder="Email"
                    value={loginEmail}
                    onChange={e => setLoginEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[#090c16] border border-gray-700 text-white placeholder-gray-500 text-xs sm:text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 absolute left-3.5 top-3.5 text-gray-500" />
                  <input
                    type="tel"
                    required
                    placeholder="01XXXXXXXXX"
                    value={loginPhone}
                    onChange={e => setLoginPhone(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[#090c16] border border-gray-700 text-white placeholder-gray-500 text-xs sm:text-sm focus:outline-none focus:border-blue-500 font-mono"
                  />
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-gray-300">
                  Password
                </label>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-3.5 text-gray-500" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="Password"
                  value={loginPassword}
                  onChange={e => setLoginPassword(e.target.value)}
                  className="w-full pl-10 pr-10 py-3 rounded-2xl bg-[#090c16] border border-gray-700 text-white placeholder-gray-500 text-xs sm:text-sm focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-3.5 text-gray-500 hover:text-gray-300"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm tracking-wide shadow-lg shadow-blue-950/50 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
            >
              {isLoading ? 'Signing in...' : 'Login'}
            </button>

            <div className="text-center pt-2 text-xs text-gray-400">
              New user to 2XESHOP?{' '}
              <button
                type="button"
                onClick={() => {
                  setActiveTab('register');
                  setErrorMessage('');
                }}
                className="font-bold text-blue-400 hover:underline"
              >
                Register Now
              </button>
            </div>
          </form>
        )}

        {/* REGISTRATION FORM (Requirement 3: First Name, Last Name, Username, Email, Phone Number, Password, Confirm Password) */}
        {activeTab === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  First Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="LX"
                  value={regFirstName}
                  onChange={e => setRegFirstName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#090c16] border border-gray-700 text-white text-xs focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Last Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="Sohan"
                  value={regLastName}
                  onChange={e => setRegLastName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#090c16] border border-gray-700 text-white text-xs focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-1">
                Username
              </label>
              <input
                type="text"
                required
                placeholder="e.g. lxsohan99"
                value={regUsername}
                onChange={e => setRegUsername(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#090c16] border border-gray-700 text-white text-xs focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                placeholder="email@domain.com"
                value={regEmail}
                onChange={e => setRegEmail(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#090c16] border border-gray-700 text-white text-xs focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-1">
                Phone Number (WhatsApp)
              </label>
              <input
                type="tel"
                required
                placeholder="017XXXXXXXX"
                value={regPhone}
                onChange={e => setRegPhone(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#090c16] border border-gray-700 text-white text-xs focus:outline-none focus:border-blue-500 font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  placeholder="Min 6 chars"
                  value={regPassword}
                  onChange={e => setRegPassword(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#090c16] border border-gray-700 text-white text-xs focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Confirm Password
                </label>
                <input
                  type="password"
                  required
                  placeholder="Repeat pass"
                  value={regConfirmPassword}
                  onChange={e => setRegConfirmPassword(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#090c16] border border-gray-700 text-white text-xs focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm tracking-wide shadow-lg shadow-blue-950/50 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60 mt-3"
            >
              {isLoading ? 'Creating Account...' : 'Register & Open Dashboard'}
            </button>

            <div className="text-center pt-2 text-xs text-gray-400">
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setActiveTab('login');
                  setErrorMessage('');
                }}
                className="font-bold text-blue-400 hover:underline"
              >
                Login
              </button>
            </div>
          </form>
        )}

        {/* Guest Explore Option */}
        {onExploreGuest && (
          <div className="mt-6 pt-5 border-t border-gray-800 text-center">
            <button
              type="button"
              onClick={onExploreGuest}
              className="w-full py-2.5 px-3 rounded-xl bg-gray-900/60 hover:bg-gray-800 text-xs text-gray-400 hover:text-white transition-colors"
            >
              Browse Panel Catalog as Guest →
            </button>
          </div>
        )}

      </div>
    </div>
  );
};
