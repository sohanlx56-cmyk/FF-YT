import React, { useState } from 'react';
import { 
  LayoutDashboard, 
  Package, 
  ShoppingBag, 
  Users, 
  CreditCard, 
  Send, 
  Globe, 
  Image as ImageIcon, 
  LogOut, 
  ExternalLink, 
  ShieldCheck, 
  Menu, 
  X,
  Palette,
  LayoutGrid,
  Gift,
  MessageSquare,
  Crown,
  Radio,
  MessageSquareHeart,
  RefreshCw,
  AlertTriangle,
  PieChart,
  MessageCircle,
  FileText,
  Sparkles,
  Search,
  Webhook,
  Smartphone
} from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../../config/firebase';
import { useAdmin } from '../../context/AdminContext';
import { useOrder } from '../../context/OrderContext';
import { AdminDashboard } from './AdminDashboard';
import { AdminProductManager } from './AdminProductManager';
import { AdminOrderManager } from './AdminOrderManager';
import { AdminCustomerManager } from './AdminCustomerManager';
import { AdminPaymentSettings } from './AdminPaymentSettings';
import { AdminTelegramSettings } from './AdminTelegramSettings';
import { AdminWebsiteLinks } from './AdminWebsiteLinks';
import { AdminBannerManager } from './AdminBannerManager';
import { AdminThemeCustomizer } from './AdminThemeCustomizer';
import { AdminStoreBuilder } from './AdminStoreBuilder';
import { AdminMarketingManager } from './AdminMarketingManager';
import { AdminSupportManager } from './AdminSupportManager';
import { AdminSystemSecurity } from './AdminSystemSecurity';
import { AdminResellerManager } from './AdminResellerManager';
import { AdminLiveStatusManager } from './AdminLiveStatusManager';
import { AdminReviewsManager } from './AdminReviewsManager';
import { AdminFinanceManager } from './AdminFinanceManager';
import { AdminCrmAndChatManager } from './AdminCrmAndChatManager';
import { AdminPageBuilder } from './AdminPageBuilder';
import { AdminControlCenter } from './AdminControlCenter';
import { AdminSupplierApiManager } from './AdminSupplierApiManager';
import { AdminPaymentApiManager } from './AdminPaymentApiManager';
import { ScreenshotModal } from './ScreenshotModal';
import { CyberAmbientBackdrop } from '../common/CyberAmbientBackdrop';

export type AdminTab = 
  | 'overview'
  | 'products'
  | 'keys'
  | 'orders'
  | 'customers'
  | 'finance'
  | 'crm'
  | 'resellers'
  | 'panel-status'
  | 'reviews'
  | 'payments'
  | 'payment-api'
  | 'theme'
  | 'builder'
  | 'pages'
  | 'marketing'
  | 'support'
  | 'telegram'
  | 'links'
  | 'banners'
  | 'supplier-api'
  | 'control-center'
  | 'security';

class AdminErrorBoundary extends React.Component<
  { children: React.ReactNode; resetKey: string },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: any) {
    console.error('[Admin Tab Error Caught]:', error, info);
  }

  componentDidUpdate(prevProps: any) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, error: null });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-[#101426] border border-rose-500/40 rounded-3xl p-8 text-center max-w-lg mx-auto my-12 shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center mx-auto mb-4">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-bold text-white mb-2">Workspace Tab Recovered</h3>
          <p className="text-xs text-gray-400 mb-6 leading-relaxed">
            A temporary data glitch was safely caught. The session remains fully protected with zero screen crashes.
          </p>
          <button
            onClick={() => this.setState({ hasError: false, error: null })}
            className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow-lg transition-colors cursor-pointer"
          >
            Reload Tab Workspace
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

interface AdminLayoutProps {
  onExitAdmin: () => void;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({ onExitAdmin }) => {
  const {
    adminUser,
    isCloudAdminActive,
    logoutAdmin,
    products,
    keyStock,
    supportTickets,
    siteSettings,
    reviews,
    liveChats,
    customPages,
    supplierApis,
    refreshFromServer
  } = useAdmin();
  const { orders, deposits, refreshOrdersAndDeposits, showToast } = useOrder();
  const [currentTab, setCurrentTabState] = useState<AdminTab>(() => {
    try {
      return (sessionStorage.getItem('2xe_admin_tab') as AdminTab) || 'overview';
    } catch {
      return 'overview';
    }
  });
  const setCurrentTab = (tab: AdminTab) => {
    setCurrentTabState(tab);
    try {
      sessionStorage.setItem('2xe_admin_tab', tab);
    } catch {
      // ignore
    }
  };

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isSyncingNow, setIsSyncingNow] = useState(false);
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [selectedScreenshot, setSelectedScreenshot] = useState<{
    url: string;
    refId: string;
  } | null>(null);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setIsSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const searchResults = React.useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return [];
    const results: { title: string; subtitle: string; tab: AdminTab; badge: string }[] = [];

    orders.forEach((o) => {
      if (
        o.orderId.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        (o.customerEmail || '').toLowerCase().includes(q) ||
        o.gameName.toLowerCase().includes(q)
      ) {
        results.push({
          title: `${o.orderId} — ${o.gameName}`,
          subtitle: `${o.customerName} • ৳${o.totalPrice} (${o.orderStatus})`,
          tab: 'orders',
          badge: 'Order'
        });
      }
    });

    products.forEach((p) => {
      if (p.name.toLowerCase().includes(q) || p.categoryLabel.toLowerCase().includes(q)) {
        results.push({
          title: p.name,
          subtitle: `${p.categoryLabel} • ${p.packages?.length || 0} packages`,
          tab: 'products',
          badge: 'Product'
        });
      }
    });

    supportTickets.forEach((t) => {
      if (t.subject.toLowerCase().includes(q) || t.name.toLowerCase().includes(q)) {
        results.push({
          title: t.subject,
          subtitle: `${t.name} • ${t.status}`,
          tab: 'support',
          badge: 'Ticket'
        });
      }
    });

    customPages.forEach((pg) => {
      if (pg.title.toLowerCase().includes(q) || pg.slug.toLowerCase().includes(q)) {
        results.push({
          title: pg.title,
          subtitle: `/${pg.slug} • ${pg.published ? 'Published' : 'Draft'}`,
          tab: 'pages',
          badge: 'Page'
        });
      }
    });

    return results.slice(0, 12);
  }, [globalQuery, orders, products, keyStock, supportTickets, customPages]);

  const handleManualSync = async () => {
    setIsSyncingNow(true);
    await Promise.all([refreshFromServer(), refreshOrdersAndDeposits()]);
    setIsSyncingNow(false);
    showToast('success', 'Cloud Data Synced', 'Fetched latest live orders, deposits, and catalog from Firestore.');
  };

  const pendingOrdersCount = orders.filter(o => o.orderStatus === 'Pending' || o.orderStatus === 'Payment Verification').length;
  const pendingDepositsCount = deposits.filter(d => d.status === 'VERIFICATION_PENDING' || d.status === 'UNPAID').length;
  const openTicketsCount = supportTickets.filter(t => t.status !== 'RESOLVED').length;
  const pendingReviewsCount = reviews.filter(r => r.status === 'PENDING').length;
  const openChatsCount = liveChats.filter(c => c.status === 'OPEN').length;
  const brandName = `${siteSettings.brandPrefix || 'FF YT '}${siteSettings.brandHighlight || 'SHOP'}`;

  const navItems = [
    { id: 'overview' as AdminTab, label: 'Dashboard & Analytics', icon: LayoutDashboard },
    { id: 'products' as AdminTab, label: 'Products & Packages', icon: Package },
    { 
      id: 'supplier-api' as AdminTab, 
      label: 'Reseller Key API (Auto-Buy)', 
      icon: Webhook,
      badge: supplierApis.filter(s => s.enabled).length > 0 ? `${supplierApis.filter(s => s.enabled).length} API` : 'LIVE',
      badgeColor: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
    },
    { 
      id: 'orders' as AdminTab, 
      label: 'Orders & Verification', 
      icon: ShoppingBag,
      badge: pendingOrdersCount > 0 ? `${pendingOrdersCount}` : undefined,
      badgeColor: 'bg-amber-500/20 text-amber-300 animate-pulse border border-amber-500/30'
    },
    { 
      id: 'customers' as AdminTab, 
      label: 'Customers & Deposits', 
      icon: Users,
      badge: pendingDepositsCount > 0 ? `${pendingDepositsCount}` : undefined,
      badgeColor: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
    },
    { id: 'finance' as AdminTab, label: 'Finance & Accounting', icon: PieChart },
    {
      id: 'crm' as AdminTab,
      label: 'Customer CRM & Live Chat',
      icon: MessageCircle,
      badge: openChatsCount > 0 ? `${openChatsCount} Chat` : undefined,
      badgeColor: 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
    },
    { id: 'resellers' as AdminTab, label: 'Resellers & Wholesale', icon: Crown },
    { id: 'panel-status' as AdminTab, label: 'Live Panel Status', icon: Radio },
    {
      id: 'reviews' as AdminTab,
      label: 'Reviews & Proofs',
      icon: MessageSquareHeart,
      badge: pendingReviewsCount > 0 ? `${pendingReviewsCount} New` : undefined,
      badgeColor: 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
    },
    { id: 'payments' as AdminTab, label: 'Payment Numbers & TrxID', icon: CreditCard },
    { id: 'payment-api' as AdminTab, label: 'Payment App API (BongoPay)', icon: Smartphone },
    { id: 'theme' as AdminTab, label: 'Brand & Theme Studio', icon: Palette },
    { id: 'builder' as AdminTab, label: 'Storefront & Categories', icon: LayoutGrid },
    { id: 'pages' as AdminTab, label: 'Dynamic Page Builder', icon: FileText },
    { id: 'marketing' as AdminTab, label: 'Coupons & Broadcasts', icon: Gift },
    { 
      id: 'support' as AdminTab, 
      label: 'Support Ticket Desk', 
      icon: MessageSquare,
      badge: openTicketsCount > 0 ? `${openTicketsCount}` : undefined,
      badgeColor: 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
    },
    { id: 'telegram' as AdminTab, label: 'Telegram Bot Alerts', icon: Send },
    { id: 'links' as AdminTab, label: 'Website Links & Header', icon: Globe },
    { id: 'banners' as AdminTab, label: 'Hero, Ticker & Banners', icon: ImageIcon },
    { id: 'control-center' as AdminTab, label: 'Control Center & AI', icon: Sparkles },
    { id: 'security' as AdminTab, label: 'System, Auth & Backup', icon: ShieldCheck }
  ];

  return (
    <div className="admin-dark-shell relative min-h-screen bg-[#060914] text-slate-100 flex flex-col md:flex-row font-sans">
      <CyberAmbientBackdrop variant="admin" />

      {/* MOBILE TOP HEADER */}
      <div className="md:hidden flex items-center justify-between px-4 py-3 bg-[#090F20]/95 backdrop-blur-xl border-b border-red-500/25 sticky top-0 z-50">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-red-600 via-rose-500 to-amber-500 flex items-center justify-center font-black text-white text-[10px]">
            FF YT
          </div>
          <div>
            <span className="font-extrabold text-sm text-white">ADMIN PANEL</span>
            <span className="block text-[10px] text-amber-400 font-mono">FF YT SHOP</span>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 rounded-xl bg-slate-800/90 text-gray-200 hover:text-white cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* SIDEBAR NAVIGATION */}
      <aside className={`
        ${mobileMenuOpen ? 'block' : 'hidden'} md:block
        w-full md:w-64 bg-[#0A0F1F]/95 backdrop-blur-xl border-r border-red-500/20 flex flex-col justify-between shrink-0
        fixed md:sticky top-0 z-40 h-[calc(100vh-56px)] md:h-screen overflow-y-auto shadow-[8px_0_32px_rgba(0,0,0,0.55)]
      `}>
        <div>
          {/* Desktop Logo Brand */}
          <div className="hidden md:flex items-center justify-between px-6 py-5 border-b border-slate-800">
            <div className="flex items-center space-x-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-red-600 via-rose-500 to-amber-500 flex items-center justify-center font-black text-white text-[11px] shadow-lg shadow-red-950/60">
                FF YT
              </div>
              <div>
                <span className="font-black text-sm text-white tracking-wider">{brandName}</span>
                <span className="block text-[10px] text-amber-400 font-bold uppercase tracking-widest">
                  MASTER CONTROL
                </span>
              </div>
            </div>
          </div>

          {/* Admin User Info Card */}
          <div className="p-4 mx-3 my-3 rounded-2xl bg-[#12162a] border border-gray-800/80">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 font-black text-xs flex items-center justify-center">
                S
              </div>
              <div className="overflow-hidden">
                <p className="text-xs font-bold text-white truncate">
                  {adminUser?.name || 'LX Sohan'}
                </p>
                <p className="text-[10px] text-gray-400 font-mono truncate">
                  {adminUser?.email || 'sohan647644@gmail.com'}
                </p>
              </div>
            </div>
            <div className="mt-2.5 pt-2 border-t border-gray-800/60 flex items-center justify-between text-[10px]">
              <span className="text-emerald-400 font-semibold flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> Super Admin
              </span>
              <span className="px-1.5 py-0.5 rounded bg-cyan-950/80 text-cyan-300 font-mono">
                SECURE
              </span>
            </div>
          </div>

          {/* Nav Items List */}
          <nav className="px-3 py-2 space-y-1">
            {navItems.map(item => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setCurrentTab(item.id);
                    setMobileMenuOpen(false);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-cyan-600/30 to-blue-600/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
                      : 'text-gray-400 hover:text-white hover:bg-gray-800/40'
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-cyan-400' : 'text-gray-500'}`} />
                    <span>{item.label}</span>
                  </div>

                  {item.badge && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${item.badgeColor || 'bg-gray-800 text-gray-300'}`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer Controls */}
        <div className="p-3 border-t border-gray-800 space-y-2">
          <button
            onClick={onExitAdmin}
            className="w-full flex items-center justify-center space-x-2 py-2 px-3 rounded-xl bg-gray-800/70 hover:bg-gray-700 text-gray-300 hover:text-white text-xs font-medium transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open Customer Site</span>
          </button>

          <button
            onClick={() => {
              logoutAdmin();
              onExitAdmin();
            }}
            className="w-full flex items-center justify-center space-x-2 py-2 px-3 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-medium transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out Admin</span>
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT WORKSPACE */}
      <main className="relative z-10 flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto overflow-x-hidden">
        <div className="max-w-6xl mx-auto">
          {/* Cloud Session Status + Manual Sync Bar */}
          <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-2xl glass-panel text-xs">
            {isCloudAdminActive ? (
              <div className="flex items-center gap-2 text-emerald-300 font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>Live Cross-Device Firestore Sync Active</span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5 text-amber-300">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="font-semibold">
                  Firebase Admin সেশন সংযুক্ত নেই — ডিপোজিট Approve করতে Google দিয়ে লগইন করুন।
                </span>
                <button
                  type="button"
                  disabled={isConnectingGoogle}
                  onClick={async () => {
                    setIsConnectingGoogle(true);
                    try {
                      const cred = await signInWithPopup(auth, googleProvider);
                      if (cred.user.email?.toLowerCase() === 'sohan647644@gmail.com') {
                        showToast('success', 'Admin Google Connected', 'এখন ডিপোজিট Approve ও সব সেটিংস সেভ করা যাবে।');
                        await refreshFromServer().catch(() => {});
                      } else {
                        showToast('warning', 'Different Email', `দয়া করে sohan647644@gmail.com দিয়ে লগইন করুন (${cred.user.email}).`);
                      }
                    } catch (err: any) {
                      showToast('error', 'Google Connect Failed', err?.message || 'Pop-up blocked or cancelled.');
                    } finally {
                      setIsConnectingGoogle(false);
                    }
                  }}
                  className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black cursor-pointer disabled:opacity-60"
                >
                  {isConnectingGoogle ? 'Connecting...' : 'Connect Google Admin'}
                </button>
              </div>
            )}

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsSearchOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#090c16] hover:bg-slate-800 border border-slate-700 text-slate-300 font-semibold text-[11px] cursor-pointer transition-colors"
                title="Global Admin Search (Ctrl+K)"
              >
                <Search className="w-3.5 h-3.5 text-cyan-400" />
                <span>Search</span>
                <kbd className="hidden sm:inline px-1.5 py-0.2 rounded bg-slate-800 text-[9px] text-slate-400">Ctrl+K</kbd>
              </button>

              <button
                type="button"
                onClick={handleManualSync}
                disabled={isSyncingNow}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-500/40 text-cyan-300 font-bold text-[11px] shrink-0 cursor-pointer disabled:opacity-60 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingNow ? 'animate-spin' : ''}`} />
                <span>{isSyncingNow ? 'Syncing...' : 'Sync Live Data'}</span>
              </button>
            </div>
          </div>

          <AdminErrorBoundary resetKey={currentTab}>
            {currentTab === 'overview' && (
              <AdminDashboard 
                onNavigateTab={(tab) => setCurrentTab(tab as AdminTab)} 
                onPreviewScreenshot={(imgUrl, orderId) => setSelectedScreenshot({ url: imgUrl, refId: orderId })}
              />
            )}

            {currentTab === 'products' && (
              <AdminProductManager />
            )}

            {currentTab === 'keys' && (
              <AdminSupplierApiManager />
            )}

            {currentTab === 'orders' && (
              <AdminOrderManager 
                onPreviewScreenshot={(imgUrl, orderId) => setSelectedScreenshot({ url: imgUrl, refId: orderId })}
              />
            )}

            {currentTab === 'customers' && (
              <AdminCustomerManager />
            )}

            {currentTab === 'finance' && (
              <AdminFinanceManager />
            )}

            {currentTab === 'crm' && (
              <AdminCrmAndChatManager />
            )}

            {currentTab === 'resellers' && (
              <AdminResellerManager />
            )}

            {currentTab === 'panel-status' && (
              <AdminLiveStatusManager />
            )}

            {currentTab === 'reviews' && (
              <AdminReviewsManager />
            )}

            {currentTab === 'payments' && (
              <AdminPaymentSettings />
            )}

            {currentTab === 'payment-api' && (
              <AdminPaymentApiManager />
            )}

            {currentTab === 'telegram' && (
              <AdminTelegramSettings />
            )}

            {currentTab === 'links' && (
              <AdminWebsiteLinks />
            )}

            {currentTab === 'banners' && (
              <AdminBannerManager />
            )}

            {currentTab === 'theme' && (
              <AdminThemeCustomizer />
            )}

            {currentTab === 'builder' && (
              <AdminStoreBuilder />
            )}

            {currentTab === 'pages' && (
              <AdminPageBuilder />
            )}

            {currentTab === 'marketing' && (
              <AdminMarketingManager />
            )}

            {currentTab === 'support' && (
              <AdminSupportManager />
            )}

            {currentTab === 'supplier-api' && (
              <AdminSupplierApiManager />
            )}

            {currentTab === 'control-center' && (
              <AdminControlCenter />
            )}

            {currentTab === 'security' && (
              <AdminSystemSecurity />
            )}
          </AdminErrorBoundary>
        </div>
      </main>

      {/* Global Search Modal (Ctrl+K) */}
      {isSearchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setIsSearchOpen(false)}
        >
          <div
            className="w-full max-w-xl glass-floating rounded-3xl p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 pb-2 border-b border-slate-800">
              <Search className="w-4 h-4 text-cyan-400" />
              <input
                type="text"
                autoFocus
                placeholder="Search orders, products, secret keys, tickets, or custom pages..."
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                className="flex-1 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setIsSearchOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-1.5 text-xs">
              {!globalQuery.trim() ? (
                <p className="py-6 text-center text-slate-500">
                  Type an Order ID, customer name, product title, or key code to jump instantly.
                </p>
              ) : searchResults.length === 0 ? (
                <p className="py-6 text-center text-slate-500">No matching records found.</p>
              ) : (
                searchResults.map((res, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setCurrentTab(res.tab);
                      setIsSearchOpen(false);
                      setGlobalQuery('');
                    }}
                    className="w-full text-left p-3 rounded-xl bg-[#090c16] hover:bg-[#151c38] border border-slate-800 hover:border-cyan-500/40 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <div>
                      <p className="font-bold text-white">{res.title}</p>
                      <p className="text-[11px] text-slate-400">{res.subtitle}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[10px] font-bold shrink-0">
                      {res.badge}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Screenshot Preview Modal */}
      <ScreenshotModal
        isOpen={!!selectedScreenshot}
        onClose={() => setSelectedScreenshot(null)}
        imageUrl={selectedScreenshot?.url || ''}
        referenceId={selectedScreenshot?.refId}
      />

    </div>
  );
};
