import React, { useState, useMemo } from 'react';
import {
  Wallet,
  Search,
  Globe,
  User,
  Menu,
  X,
  ShieldCheck,
  LogOut,
  ChevronDown,
  ShoppingBag,
  Database,
  Crown,
  LayoutGrid,
  Bell,
  Clock,
  Sparkles,
  Key,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useAdmin } from '../../context/AdminContext';
import { useOrder } from '../../context/OrderContext';
import { ActiveTab } from './BottomNav';
import { buildRealUserNotifications } from '../../utils/gamingPlatformHelpers';
import { BrandLogoMark } from '../common/BrandLogoMark';

interface NavbarProps {
  currentTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onOpenSearch: () => void;
  onOpenFirebaseModal: () => void;
  onOpenAdmin?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  onSelectTab,
  onOpenAuth,
  onOpenSearch,
  onOpenFirebaseModal,
  onOpenAdmin,
}) => {
  const { user, isAuthenticated, logout } = useAuth();
  const { language, toggleLanguage, t } = useLanguage();
  const { siteSettings } = useAdmin();
  const { orders, deposits, digitalKeys } = useOrder();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const brandPrefix = siteSettings.brandPrefix || 'FF YT ';
  const brandHighlight = siteSettings.brandHighlight || 'SHOP';

  const notifications = useMemo(
    () =>
      buildRealUserNotifications({
        orders: isAuthenticated && user ? orders.filter((o) => o.userId === user.uid) : [],
        deposits: isAuthenticated && user ? deposits.filter((d) => d.userId === user.uid) : [],
        digitalKeys: isAuthenticated && user ? digitalKeys.filter((k) => !k.userId || k.userId === user.uid) : [],
        broadcast: siteSettings.broadcast,
      }),
    [isAuthenticated, user, orders, deposits, digitalKeys, siteSettings.broadcast]
  );

  const navConfig = siteSettings.navItems || [];
  const getNavLabel = (url: string, defEn: string, defBn: string) => {
    const found = navConfig.find((n) => n.url === url);
    if (found && !found.visible) return null;
    if (found) return language === 'bn' ? found.labelBn || found.label : found.label;
    return t(defEn, defBn);
  };

  const getInitials = (name?: string) => {
    if (!name) return 'FF';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return name.slice(0, 2).toUpperCase();
  };

  const navItems: { id: ActiveTab; url: string; en: string; bn: string }[] = [
    { id: 'home', url: '#home', en: 'Home', bn: 'হোম' },
    { id: 'games', url: '#games', en: 'All Panels', bn: 'সকল প্যানেল' },
    { id: 'track', url: '#track', en: 'Track Order', bn: 'ট্র্যাক অর্ডার' },
    { id: 'my-keys', url: '#keys', en: 'My Keys', bn: 'মাই কিজ' },
    { id: 'support', url: '#support', en: 'Support', bn: 'সাপোর্ট' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xl border-b border-rose-100 shadow-[0_6px_24px_-10px_rgba(220,38,38,0.12)]">
      <div className="h-[2.5px] w-full glow-top-bar" />
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 sm:h-16 gap-2 sm:gap-4">
          {/* Left: Brand Mark */}
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className="flex items-center gap-2.5 text-left group cursor-pointer shrink-0"
          >
            <BrandLogoMark
              size="sm"
              logoUrl={siteSettings.logoUrl}
              className="group-hover:scale-105 transition-transform duration-200"
            />
            <span className="font-display text-lg sm:text-xl font-black tracking-tight text-slate-900 whitespace-nowrap">
              {brandPrefix}
              <span className="text-gradient-cyan">{brandHighlight}</span>
            </span>
          </button>

          {/* Center: Clean Text Navigation Links */}
          <nav className="hidden md:flex items-center gap-5 lg:gap-6">
            {navItems.map((item) => {
              const label = getNavLabel(item.url, item.en, item.bn);
              if (!label) return null;
              const isActive = currentTab === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative py-2 text-xs lg:text-[13px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    isActive ? 'text-red-700' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{label}</span>
                  {isActive && (
                    <span className="absolute left-0 right-0 -bottom-[1px] h-[3px] bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 rounded-full shadow-[0_2px_10px_rgba(220,38,38,0.55)]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search panels"
              className="btn-tactile flex items-center gap-2 h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl bg-rose-50/60 hover:bg-rose-50 border border-rose-200/80 text-xs text-slate-700 hover:text-red-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5 text-red-600 shrink-0" />
              <span className="hidden lg:inline text-xs text-slate-500">Search panels...</span>
              <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded bg-white border border-rose-200 text-[10px] font-mono text-slate-500">
                /
              </kbd>
            </button>

            {/* Real-Time User Notification Bell (Zero Fake Events) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((v) => !v);
                  setUserDropdownOpen(false);
                }}
                aria-label="Notifications"
                title="Real-Time Alerts & Orders"
                className="btn-tactile relative w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-xl bg-rose-50/60 hover:bg-rose-50 border border-rose-200/80 text-slate-700 hover:text-red-600 cursor-pointer shrink-0"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-bold flex items-center justify-center">
                    {notifications.length}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-72 sm:w-80 bg-white border border-slate-200 shadow-xl rounded-2xl p-3 z-50 animate-gaming-enter">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2">
                    <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Activity Center
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                      aria-label="Close notifications"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {notifications.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-500">
                      All caught up! No pending alerts right now.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-72 overflow-y-auto">
                      {notifications.map((note) => (
                        <button
                          key={note.id}
                          type="button"
                          onClick={() => {
                            setNotificationsOpen(false);
                            if (note.targetTab) onSelectTab(note.targetTab);
                          }}
                          className="w-full text-left p-2.5 rounded-xl bg-slate-50 hover:bg-blue-50/70 border border-slate-100 transition-colors flex items-start gap-2.5 cursor-pointer"
                        >
                          <div
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                              note.severity === 'success'
                                ? 'bg-emerald-100 text-emerald-700'
                                : note.severity === 'warning'
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-blue-100 text-blue-700'
                            }`}
                          >
                            {note.kind === 'key_unbound' || note.kind === 'key_expiring' ? (
                              <Key className="w-3.5 h-3.5" />
                            ) : note.kind === 'order_ready' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : note.kind === 'broadcast' ? (
                              <Sparkles className="w-3.5 h-3.5" />
                            ) : (
                              <Clock className="w-3.5 h-3.5" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">{note.title}</p>
                            <p className="text-[11px] text-slate-600 leading-snug line-clamp-2">
                              {note.message}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onSelectTab('games')}
              aria-label="Browse all categories"
              title="All Panel Categories"
              className="btn-tactile hidden sm:flex w-9 h-9 items-center justify-center rounded-xl bg-rose-50/60 hover:bg-rose-50 border border-rose-200/80 text-slate-700 hover:text-red-600 cursor-pointer shrink-0"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>

            {isAuthenticated && (
              <button
                type="button"
                onClick={() => onSelectTab('my-orders')}
                aria-label="My Orders"
                title="My Orders"
                className="btn-tactile hidden sm:flex w-9 h-9 items-center justify-center rounded-xl bg-rose-50/60 hover:bg-rose-50 border border-rose-200/80 text-slate-700 hover:text-red-600 cursor-pointer shrink-0"
              >
                <ShoppingBag className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={toggleLanguage}
              title="Switch Language"
              className="btn-tactile flex items-center gap-1 h-8 sm:h-9 px-2 sm:px-2.5 rounded-xl bg-rose-50/60 hover:bg-rose-50 border border-rose-200/80 text-[11px] font-bold text-slate-700 hover:text-red-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Globe className="w-3.5 h-3.5 text-red-600" />
              <span>{language === 'en' ? 'BN' : 'EN'}</span>
            </button>

            {isAuthenticated && user && (
              <button
                type="button"
                onClick={() => onSelectTab('add-fund')}
                title="Wallet Balance (Click to Add Funds)"
                className="glow-btn-emerald btn-tactile flex items-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-xl text-white font-mono-num font-bold text-xs cursor-pointer whitespace-nowrap shrink-0"
              >
                <Wallet className="w-3.5 h-3.5 shrink-0" />
                <span>৳{user.balance}</span>
              </button>
            )}

            {/* Account Dropdown or Login Button */}
            {isAuthenticated && user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setUserDropdownOpen(!userDropdownOpen);
                    setNotificationsOpen(false);
                  }}
                  aria-label="Open account menu"
                  className="flex items-center gap-1.5 h-8 sm:h-9 pl-1 pr-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 transition-colors cursor-pointer shrink-0"
                >
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-teal-600 text-white font-bold text-[11px] flex items-center justify-center">
                    {getInitials(user.displayName)}
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 hidden sm:block" />
                </button>

                {userDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 shadow-xl rounded-2xl p-2 z-50 animate-gaming-enter">
                    <div className="px-3 py-2 border-b border-slate-100">
                      <p className="text-xs font-bold text-slate-900 truncate">{user.displayName}</p>
                      <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-emerald-700 font-semibold">
                        <span>Wallet:</span>
                        <span className="font-mono-num font-bold">৳{user.balance}</span>
                      </div>
                    </div>

                    <div className="py-1 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onSelectTab('account');
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer font-medium"
                      >
                        <User className="w-4 h-4 text-blue-600" />
                        <span>Profile & Rank</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onSelectTab('my-orders');
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer font-medium"
                      >
                        <ShoppingBag className="w-4 h-4 text-indigo-600" />
                        <span>My Orders</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onSelectTab('add-fund');
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer font-medium"
                      >
                        <Wallet className="w-4 h-4 text-emerald-600" />
                        <span>Add Money</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onSelectTab('my-keys');
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer font-medium"
                      >
                        <ShieldCheck className="w-4 h-4 text-amber-600" />
                        <span>My License Keys</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onOpenFirebaseModal();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer font-medium"
                      >
                        <Database className="w-4 h-4 text-slate-500" />
                        <span>Sync & DB Status</span>
                      </button>

                      {(user.role === 'reseller' || user.role === 'admin' || user.email === 'sohan647644@gmail.com') && (
                        <button
                          type="button"
                          onClick={() => {
                            setUserDropdownOpen(false);
                            onSelectTab('reseller');
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl transition-colors mt-1 cursor-pointer"
                        >
                          <Crown className="w-4 h-4 text-amber-600" />
                          <span>Reseller Portal</span>
                        </button>
                      )}

                      {onOpenAdmin && (user.role === 'admin' || user.email === 'sohan647644@gmail.com') && (
                        <button
                          type="button"
                          onClick={() => {
                            setUserDropdownOpen(false);
                            onOpenAdmin();
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-red-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors mt-1 cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4 text-red-600" />
                          <span>Open Admin Panel</span>
                        </button>
                      )}
                    </div>

                    <div className="pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          logout();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Logout</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="glow-btn-blue btn-tactile h-8 sm:h-9 px-3.5 sm:px-4 rounded-xl text-white font-bold text-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  {t('Login', 'লগইন')}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle navigation menu"
              className="md:hidden w-8 h-8 flex items-center justify-center text-slate-700 rounded-xl bg-slate-100 border border-slate-200 shrink-0"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-white border-b border-slate-200 shadow-lg px-4 py-3 space-y-1.5 animate-gaming-enter">
          {[
            { id: 'home' as ActiveTab, label: t('Home', 'হোম') },
            { id: 'games' as ActiveTab, label: t('All Panels', 'সকল প্যানেল') },
            { id: 'add-fund' as ActiveTab, label: t('Add Money', 'অ্যাড ফান্ড') },
            { id: 'track' as ActiveTab, label: t('Track Order', 'অর্ডার ট্র্যাক') },
            { id: 'my-keys' as ActiveTab, label: t('My License Keys', 'আমার কিজ') },
            { id: 'support' as ActiveTab, label: t('Support', 'সাপোর্ট') },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-sm font-bold transition-colors ${
                currentTab === item.id
                  ? 'bg-rose-50 text-red-700 border border-rose-200'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
          {isAuthenticated &&
            user &&
            (user.role === 'reseller' || user.role === 'admin' || user.email === 'sohan647644@gmail.com') && (
              <button
                type="button"
                onClick={() => {
                  onSelectTab('reseller');
                  setMobileMenuOpen(false);
                }}
                className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-bold text-amber-800 bg-amber-50 border border-amber-200 flex items-center gap-2"
              >
                <Crown className="w-4 h-4 text-amber-600" />
                <span>Reseller Portal</span>
              </button>
            )}
          <button
            type="button"
            onClick={() => {
              onOpenFirebaseModal();
              setMobileMenuOpen(false);
            }}
            className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 border border-slate-200"
          >
            Database Status & Sync
          </button>
        </div>
      )}
    </header>
  );
};
