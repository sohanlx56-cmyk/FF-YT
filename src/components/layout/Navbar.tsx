import React, { useState, useMemo } from 'react';
import {
  Gamepad2,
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

  const brandPrefix = siteSettings.brandPrefix || '2XE';
  const brandHighlight = siteSettings.brandHighlight || 'SHOP';
  const primaryColor = siteSettings.theme?.primaryColor || '#00F0FF';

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
    if (!name) return '2X';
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
    <header className="sticky top-0 z-40 bg-[#060A15]/78 backdrop-blur-xl border-b border-cyan-500/15 shadow-[0_8px_32px_rgba(0,0,0,0.45)]">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 sm:h-16 gap-2 sm:gap-4">
          {/* Left: Brand Mark */}
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className="flex items-center gap-2.5 text-left group cursor-pointer shrink-0"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0D162E] border border-cyan-400/40 flex items-center justify-center overflow-hidden shrink-0 group-hover:border-[#00F0FF] transition-colors">
              {siteSettings.logoUrl ? (
                <img src={siteSettings.logoUrl} alt="Logo" className="w-full h-full object-cover" />
              ) : (
                <Gamepad2 className="w-4 h-4 sm:w-5 sm:h-5 text-[#00F0FF]" />
              )}
            </div>
            <span className="font-display text-lg sm:text-xl font-black tracking-tight text-white whitespace-nowrap">
              {brandPrefix}
              <span style={{ color: primaryColor }}>{brandHighlight}</span>
            </span>
          </button>

          {/* Center: Clean Text Navigation Links with Active Cyan Underline */}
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
                  className={`relative py-2 text-xs lg:text-[13px] font-bold uppercase tracking-wide whitespace-nowrap transition-colors cursor-pointer ${
                    isActive ? 'text-white' : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <span>{label}</span>
                  {isActive && (
                    <span className="absolute left-0 right-0 -bottom-[1px] h-[2px] bg-[#00F0FF] rounded-full shadow-[0_0_8px_#00F0FF]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Controls: Search (Ctrl+K), Notification Bell, Orders, Language, Wallet, Auth */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Search Trigger with Ctrl+K Hint */}
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search panels"
              className="flex items-center gap-2 h-8 sm:h-9 px-2.5 sm:px-3 rounded-lg bg-[#0C1324] hover:bg-[#111B33] border border-[#1B2644] hover:border-cyan-500/45 text-xs text-slate-400 hover:text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5 text-[#00F0FF] shrink-0" />
              <span className="hidden lg:inline text-xs text-slate-400">Search panels...</span>
              <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded bg-[#070B16] border border-[#1F2D52] text-[10px] font-mono text-slate-400">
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
                className="relative w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-lg bg-[#0C1324] hover:bg-[#111B33] border border-[#1B2644] hover:border-cyan-500/45 text-slate-300 hover:text-[#00F0FF] transition-colors cursor-pointer shrink-0"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-[#00D8F5] text-[#04101E] text-[9px] font-black flex items-center justify-center">
                    {notifications.length}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-72 sm:w-80 glass-floating rounded-2xl p-3 z-50 animate-gaming-enter">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800 mb-2">
                    <span className="text-xs font-black text-white uppercase tracking-wider">
                      Live Activity Center
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
                      aria-label="Close notifications"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {notifications.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">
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
                          className="w-full text-left p-2.5 rounded-xl bg-[#070B16] hover:bg-[#111A32] border border-[#17223F] transition-colors flex items-start gap-2.5 cursor-pointer"
                        >
                          <div
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                              note.severity === 'success'
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : note.severity === 'warning'
                                ? 'bg-amber-500/15 text-amber-400'
                                : 'bg-cyan-500/15 text-[#00F0FF]'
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
                            <p className="text-xs font-bold text-white truncate">{note.title}</p>
                            <p className="text-[11px] text-slate-400 leading-snug line-clamp-2">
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

            {/* Category Grid Quick Button */}
            <button
              type="button"
              onClick={() => onSelectTab('games')}
              aria-label="Browse all categories"
              title="All Panel Categories"
              className="hidden sm:flex w-9 h-9 items-center justify-center rounded-lg bg-[#0C1324] hover:bg-[#111B33] border border-[#1B2644] hover:border-cyan-500/45 text-slate-300 hover:text-[#00F0FF] transition-colors cursor-pointer shrink-0"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>

            {/* Quick Orders Button */}
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => onSelectTab('my-orders')}
                aria-label="My Orders"
                title="My Orders"
                className="hidden sm:flex w-9 h-9 items-center justify-center rounded-lg bg-[#0C1324] hover:bg-[#111B33] border border-[#1B2644] hover:border-cyan-500/45 text-slate-300 hover:text-[#00F0FF] transition-colors cursor-pointer shrink-0"
              >
                <ShoppingBag className="w-4 h-4" />
              </button>
            )}

            {/* Compact Language Switch */}
            <button
              type="button"
              onClick={toggleLanguage}
              title="Switch Language"
              className="flex items-center gap-1 h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg bg-[#0C1324] hover:bg-[#111B33] border border-[#1B2644] hover:border-cyan-500/45 text-[11px] font-bold text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Globe className="w-3.5 h-3.5 text-[#00F0FF]" />
              <span>{language === 'en' ? 'BN' : 'EN'}</span>
            </button>

            {/* Authenticated Wallet Balance */}
            {isAuthenticated && user && (
              <button
                type="button"
                onClick={() => onSelectTab('add-fund')}
                title="Wallet Balance (Click to Add Funds)"
                className="flex items-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-3 rounded-lg bg-[#09202B] hover:bg-[#0C2B3A] border border-cyan-400/45 text-[#00F0FF] font-mono-num font-extrabold text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
                  className="flex items-center gap-1.5 h-8 sm:h-9 pl-1 pr-1.5 rounded-lg bg-[#0C1324] hover:bg-[#111B33] border border-[#1B2644] transition-colors cursor-pointer shrink-0"
                >
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-gradient-to-tr from-cyan-400 to-blue-500 text-[#04101E] font-black text-[11px] flex items-center justify-center">
                    {getInitials(user.displayName)}
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
                </button>

                {userDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-56 glass-floating rounded-xl p-2 z-50 animate-gaming-enter">
                    <div className="px-3 py-2 border-b border-slate-800">
                      <p className="text-xs font-bold text-white truncate">{user.displayName}</p>
                      <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-[#00F0FF]">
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
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:text-white hover:bg-slate-800/60 rounded-lg transition-colors cursor-pointer"
                      >
                        <User className="w-4 h-4 text-cyan-400" />
                        <span>Account Dashboard</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onSelectTab('my-orders');
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:text-white hover:bg-slate-800/60 rounded-lg transition-colors cursor-pointer"
                      >
                        <ShoppingBag className="w-4 h-4 text-blue-400" />
                        <span>My Orders</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onSelectTab('add-fund');
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:text-white hover:bg-slate-800/60 rounded-lg transition-colors cursor-pointer"
                      >
                        <Wallet className="w-4 h-4 text-emerald-400" />
                        <span>Add Funds</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onSelectTab('my-keys');
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:text-white hover:bg-slate-800/60 rounded-lg transition-colors cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4 text-amber-400" />
                        <span>My License Keys</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onOpenFirebaseModal();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:text-white hover:bg-slate-800/60 rounded-lg transition-colors cursor-pointer"
                      >
                        <Database className="w-4 h-4 text-purple-400" />
                        <span>Sync & DB Status</span>
                      </button>

                      {(user.role === 'reseller' || user.role === 'admin' || user.email === 'sohan647644@gmail.com') && (
                        <button
                          type="button"
                          onClick={() => {
                            setUserDropdownOpen(false);
                            onSelectTab('reseller');
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-amber-300 hover:text-white bg-amber-950/30 hover:bg-amber-900/40 border border-amber-500/30 rounded-lg transition-colors mt-1 cursor-pointer"
                        >
                          <Crown className="w-4 h-4 text-amber-400" />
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
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-[#00F0FF] hover:text-white bg-cyan-950/40 hover:bg-cyan-900/50 border border-cyan-500/30 rounded-lg transition-colors mt-1 cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4 text-[#00F0FF]" />
                          <span>Open Admin Panel</span>
                        </button>
                      )}
                    </div>

                    <div className="pt-1 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          logout();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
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
                  className="h-8 sm:h-9 px-3 sm:px-4 rounded-lg bg-[#00D8F5] hover:bg-[#3CE9FF] text-[#04101E] font-extrabold text-xs uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {t('Login', 'লগইন')}
                </button>
              </div>
            )}

            {/* Mobile Drawer Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle navigation menu"
              className="md:hidden w-8 h-8 flex items-center justify-center text-slate-300 hover:text-white rounded-lg bg-[#0C1324] border border-[#1B2644] shrink-0"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#080D1C]/92 backdrop-blur-xl border-b border-cyan-500/20 px-4 py-3 space-y-1.5 animate-gaming-enter">
          {[
            { id: 'home' as ActiveTab, label: t('Home', 'হোম') },
            { id: 'games' as ActiveTab, label: t('All Panels', 'সকল প্যানেল') },
            { id: 'add-fund' as ActiveTab, label: t('Add Fund', 'অ্যাড ফান্ড') },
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
              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-bold transition-colors ${
                currentTab === item.id
                  ? 'bg-cyan-500/15 text-[#00F0FF] border border-cyan-500/30'
                  : 'text-slate-300 hover:bg-slate-800/50'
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
                className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-bold text-amber-300 hover:bg-amber-900/20 border border-amber-500/20 flex items-center gap-2"
              >
                <Crown className="w-4 h-4 text-amber-400" />
                <span>Reseller Portal</span>
              </button>
            )}
          <button
            type="button"
            onClick={() => {
              onOpenFirebaseModal();
              setMobileMenuOpen(false);
            }}
            className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-slate-400 hover:text-white border border-slate-800"
          >
            Database Status & Sync
          </button>
        </div>
      )}
    </header>
  );
};
