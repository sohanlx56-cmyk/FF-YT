import React, { useState, useEffect } from 'react';
import { LanguageProvider } from './context/LanguageContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { OrderProvider } from './context/OrderContext';
import { AdminProvider, useAdmin } from './context/AdminContext';
import { Navbar } from './components/layout/Navbar';
import { BottomNav, ActiveTab } from './components/layout/BottomNav';
import { NoticeBanner } from './components/layout/NoticeBanner';
import { FloatingSupport } from './components/layout/FloatingSupport';
import { Footer } from './components/layout/Footer';
import { ToastContainer } from './components/common/ToastContainer';
import { Toaster } from 'sonner';

// Customer Auth Portal
import { CustomerAuthPortal } from './components/auth/CustomerAuthPortal';
import { CyberLoadingSkeleton } from './components/common/CyberLoadingSkeleton';
import { CyberAmbientBackdrop } from './components/common/CyberAmbientBackdrop';

// Lazy loaded Admin Components
const AdminLogin = React.lazy(() => import('./components/admin/AdminLogin').then(m => ({ default: m.AdminLogin })));
const AdminLayout = React.lazy(() => import('./components/admin/AdminLayout').then(m => ({ default: m.AdminLayout })));

// Home Components (Eager for instant hero LCP)
import { HeroSection } from './components/home/HeroSection';
import { LiveTickerBar } from './components/home/LiveTickerBar';
import { MarketplacePulseBar } from './components/home/MarketplacePulseBar';
import { PopularPanelsBanner } from './components/home/PopularPanelsBanner';
import { CategoryPills } from './components/home/CategoryPills';
import { FeaturedGames } from './components/home/FeaturedGames';
import { CustomerReviews } from './components/home/CustomerReviews';

// Lazy loaded Page Views
const GameDetailPage = React.lazy(() => import('./components/pages/GameDetailPage').then(m => ({ default: m.GameDetailPage })));
const AllGamesPage = React.lazy(() => import('./components/pages/AllGamesPage').then(m => ({ default: m.AllGamesPage })));
const AddFundsPage = React.lazy(() => import('./components/pages/AddFundsPage').then(m => ({ default: m.AddFundsPage })));
const MyOrdersPage = React.lazy(() => import('./components/pages/MyOrdersPage').then(m => ({ default: m.MyOrdersPage })));
const MyKeysPage = React.lazy(() => import('./components/pages/MyKeysPage').then(m => ({ default: m.MyKeysPage })));
const AccountPage = React.lazy(() => import('./components/pages/AccountPage').then(m => ({ default: m.AccountPage })));
const OrderTrackingPage = React.lazy(() => import('./components/pages/OrderTrackingPage').then(m => ({ default: m.OrderTrackingPage })));
const SupportPage = React.lazy(() => import('./components/pages/SupportPage').then(m => ({ default: m.SupportPage })));
const LegalPage = React.lazy(() => import('./components/pages/LegalPage').then(m => ({ default: m.LegalPage })));
const ResellerPanelPage = React.lazy(() => import('./components/pages/ResellerPanelPage').then(m => ({ default: m.ResellerPanelPage })));

// Modals
import { CheckoutModal } from './components/modals/CheckoutModal';
import { AuthModal } from './components/modals/AuthModal';
import { SearchModal } from './components/modals/SearchModal';
import { FirebaseSetupModal } from './components/modals/FirebaseSetupModal';
import { QuickBuyDrawer } from './components/modals/QuickBuyDrawer';
import { PanelCompareModal } from './components/modals/PanelCompareModal';
import { PayhubReturnModal } from './components/modals/PayhubReturnModal';
import { isValidPayhubOrderId } from './utils/payhub';

import { GAMES } from './data/mockData';
import { Game, GameCategory, TopUpPackage, PaymentMethodType } from './types';
import { Wrench, Megaphone, Sparkles, AlertTriangle, X, GitCompare, ArrowRight, ShieldCheck } from 'lucide-react';

function MainAppContent() {
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const { isAdminLoggedIn, siteSettings, products } = useAdmin();

  // Route State: Support /admin, /admin/, /admin/* and #admin cleanly
  const checkIsAdminRoute = () => {
    const cleanPath = window.location.pathname.toLowerCase().replace(/\/+$/, '');
    const hash = window.location.hash.toLowerCase();
    return (
      cleanPath === '/admin' ||
      cleanPath.startsWith('/admin/') ||
      hash === '#admin' ||
      hash.startsWith('#admin/')
    );
  };

  const [isAdminPath, setIsAdminPath] = useState<boolean>(checkIsAdminRoute);

  // Track if guest explicitly opted to explore marketplace before registering
  const [hasExploredGuest, setHasExploredGuest] = useState<boolean>(() => {
    return sessionStorage.getItem('2xe_guest_browse') === 'true';
  });

  // Dismissed broadcast alert ID
  const [dismissedBroadcastId, setDismissedBroadcastId] = useState<string | null>(() => {
    return sessionStorage.getItem('2xe_dismissed_broadcast');
  });

  const readSavedNav = () => {
    try {
      const raw = sessionStorage.getItem('2xe_nav_state');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  };
  const initialNav = React.useMemo(readSavedNav, []);

  const [currentTab, setCurrentTab] = useState<ActiveTab>(() => initialNav.currentTab || 'home');
  const [ordersFilter, setOrdersFilter] = useState<string>(() => initialNav.ordersFilter || 'all');
  const [selectedCategory, setSelectedCategory] = useState<GameCategory>(() => initialNav.selectedCategory || 'all');
  const [selectedGameId, setSelectedGameId] = useState<string>(() => initialNav.selectedGameId || 'drip-wire');
  const [trackOrderId, setTrackOrderId] = useState<string | undefined>(undefined);
  const [legalPageTab, setLegalPageTab] = useState<string>(() => initialNav.legalPageTab || 'terms');

  useEffect(() => {
    try {
      sessionStorage.setItem(
        '2xe_nav_state',
        JSON.stringify({ currentTab, ordersFilter, selectedCategory, selectedGameId, legalPageTab })
      );
    } catch {
      // ignore
    }
  }, [currentTab, ordersFilter, selectedCategory, selectedGameId, legalPageTab]);

  // Modals & Drawers state
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [isFirebaseModalOpen, setIsFirebaseModalOpen] = useState(false);
  const [quickBuyGame, setQuickBuyGame] = useState<Game | null>(null);
  const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);
  const [fundPrefillAmount, setFundPrefillAmount] = useState<number | undefined>(undefined);
  const [pendingPayhubOrderId, setPendingPayhubOrderId] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const raw = (params.get('payhub_order_id') || params.get('order_id') || '').trim();
      return raw && isValidPayhubOrderId(raw) ? raw : null;
    } catch {
      return null;
    }
  });

  const handleDismissPayhubReturn = () => {
    setPendingPayhubOrderId(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('payhub_order_id');
      url.searchParams.delete('order_id');
      const nextUrl = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState({}, '', nextUrl || '/');
    } catch {
      // ignore
    }
  };

  // Saved Favorites (localStorage), Compare List (max 3), Recently Viewed (sessionStorage)
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('2xe_favorites');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [compareIds, setCompareIds] = useState<string[]>([]);

  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => {
    try {
      const raw = sessionStorage.getItem('2xe_recent');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Global Ctrl+K / Cmd+K / '/' Search Shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isAdminPath) return;
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchModalOpen((prev) => !prev);
      } else if (!isInputFocused && e.key === '/') {
        e.preventDefault();
        setIsSearchModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAdminPath]);

  const handleToggleFavorite = (gameId: string) => {
    setFavoriteIds((prev) => {
      const next = prev.includes(gameId) ? prev.filter((id) => id !== gameId) : [gameId, ...prev];
      try {
        localStorage.setItem('2xe_favorites', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleToggleCompare = (gameId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(gameId)) return prev.filter((id) => id !== gameId);
      if (prev.length >= 3) return [...prev.slice(1), gameId];
      return [...prev, gameId];
    });
  };

  const handleClearRecentlyViewed = () => {
    setRecentlyViewedIds([]);
    try {
      sessionStorage.removeItem('2xe_recent');
    } catch {
      // ignore
    }
  };

  // Checkout Modal State
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [checkoutData, setCheckoutData] = useState<{
    game: Game;
    selectedPackage: TopUpPackage;
    quantity: number;
    totalPrice: number;
    fields: Record<string, string>;
    paymentMethod: PaymentMethodType;
  } | null>(null);

  // Apply dynamic theme CSS variables + SEO title/meta live whenever siteSettings changes
  useEffect(() => {
    const theme = siteSettings.theme;
    if (theme) {
      const root = document.documentElement.style;
      root.setProperty('--theme-bg', theme.bgColor || '#080A12');
      root.setProperty('--theme-surface', theme.surfaceColor || '#0c1020');
      root.setProperty('--theme-card', theme.cardColor || '#101630');
      root.setProperty('--theme-primary', theme.primaryColor || '#00f0ff');
      root.setProperty('--theme-secondary', theme.secondaryColor || '#7000ff');
      root.setProperty('--theme-accent', theme.accentColor || '#2563eb');
      root.setProperty('--theme-success', theme.successColor || '#10b981');
      root.setProperty('--theme-text', theme.textColor || '#f1f5f9');
      root.setProperty('--theme-border', theme.borderColor || '#1e293b');
    }

    if (siteSettings.seoTitle) {
      document.title = siteSettings.seoTitle;
    }
    if (siteSettings.seoDescription) {
      const metaDesc = document.querySelector('meta[name="description"]');
      if (metaDesc) {
        metaDesc.setAttribute('content', siteSettings.seoDescription);
      }
    }
  }, [siteSettings]);

  // Sync /admin URL or #admin hash changes via popstate/hashchange
  useEffect(() => {
    const handleLocationChange = () => {
      setIsAdminPath(checkIsAdminRoute());
    };
    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
    };
  }, []);

  const handleOpenAdminPanel = () => {
    if (window.location.pathname !== '/admin') {
      window.history.pushState({}, '', '/admin');
    }
    setIsAdminPath(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectGame = (gameId: string) => {
    setSelectedGameId(gameId);
    setCurrentTab('game-detail');
    setRecentlyViewedIds((prev) => {
      const next = [gameId, ...prev.filter((id) => id !== gameId)].slice(0, 6);
      try {
        sessionStorage.setItem('2xe_recent', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAuth = (mode: 'login' | 'register' = 'login') => {
    setAuthModalMode(mode);
    setIsAuthModalOpen(true);
  };

  const handleTrackOrder = (orderId: string) => {
    setTrackOrderId(orderId);
    setCurrentTab('track');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenLegal = (page: string) => {
    setLegalPageTab(page);
    setCurrentTab('legal' as any);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleProceedToCheckout = (data: {
    game: Game;
    selectedPackage: TopUpPackage;
    quantity: number;
    totalPrice: number;
    fields: Record<string, string>;
    paymentMethod: PaymentMethodType;
  }) => {
    setCheckoutData(data);
    setIsCheckoutOpen(true);
  };

  // Compute dynamic root wrapper background from theme settings
  const theme = siteSettings.theme;
  const sections = siteSettings.sections;
  const fullBrandName = `${siteSettings.brandPrefix || '2XE'}${siteSettings.brandHighlight || 'SHOP'}`;

  const getBgStyle = (): React.CSSProperties => {
    if (!theme) return { backgroundColor: '#060A15' };
    if (theme.bgMode === 'gradient' && theme.bgGradient) {
      return { background: theme.bgGradient };
    }
    if (theme.bgMode === 'image' && theme.bgImageUrl) {
      const opacity = typeof theme.bgOverlayOpacity === 'number' ? theme.bgOverlayOpacity : 0.84;
      return {
        backgroundImage: `linear-gradient(rgba(6,10,21,${opacity}), rgba(6,10,21,${opacity})), url("${theme.bgImageUrl}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      };
    }
    return { backgroundColor: theme.bgColor || '#060A15' };
  };

  const rootBgStyle = getBgStyle();
  const gridOverlayClass = theme?.showGridBg !== false ? 'cyber-grid-bg' : '';

  // 1. ADMIN PANEL ROUTE (/admin)
  if (isAdminPath) {
    return (
      <React.Suspense fallback={<CyberLoadingSkeleton />}>
        {!isAdminLoggedIn ? (
          <AdminLogin
            onBackToStore={() => {
              setIsAdminPath(false);
              window.history.pushState({}, '', '/');
            }}
          />
        ) : (
          <AdminLayout
            onExitAdmin={() => {
              setIsAdminPath(false);
              window.history.pushState({}, '', '/');
            }}
          />
        )}
      </React.Suspense>
    );
  }

  // 2. MAINTENANCE MODE CHECK (If enabled by admin and user is not admin)
  if (siteSettings?.isMaintenanceMode && user?.role !== 'admin') {
    return (
      <div style={rootBgStyle} className="relative min-h-screen text-white flex items-center justify-center p-6 text-center">
        <CyberAmbientBackdrop variant="storefront" />
        <div className="relative z-10 max-w-md glass-floating rounded-3xl p-8 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center justify-center mx-auto mb-4 animate-bounce">
            <Wrench className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-black text-white mb-2">{fullBrandName} Under Maintenance</h1>
          <p className="text-xs text-gray-400 mb-6 leading-relaxed">
            {siteSettings.maintenanceMessage || 'We are currently performing scheduled server upgrades to enhance key delivery speed. We will be back online shortly!'}
          </p>
          <a
            href={siteSettings.telegramChannelUrl || 'https://t.me/official_2xe'}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-lg transition-colors"
          >
            Join Telegram for Realtime Status
          </a>
        </div>
      </div>
    );
  }

  // 3. Preserve PayHub redirect return while auth restores or if customer needs to sign in
  if (pendingPayhubOrderId && isAuthLoading && !isAuthenticated) {
    return (
      <div
        style={rootBgStyle}
        className={`relative min-h-screen text-slate-100 flex items-center justify-center p-6 ${gridOverlayClass}`}
      >
        <CyberAmbientBackdrop variant="storefront" />
        <div className="relative z-10 max-w-sm w-full glass-floating rounded-3xl p-7 text-center space-y-4 shadow-2xl">
          <div className="w-12 h-12 rounded-full border-2 border-cyan-500/30 border-t-cyan-400 animate-spin mx-auto" />
          <div className="space-y-1">
            <h2 className="text-base font-black text-white">Restoring Payment Session...</h2>
            <p className="text-xs text-slate-400">
              Preparing server verification for <span className="font-mono text-cyan-300">{pendingPayhubOrderId}</span>.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // 4. Show Login/Register page first when visitors open the website
  const allowGuestBrowse = sections?.guestBrowseEnabled !== false;
  if (!isAuthenticated && (!hasExploredGuest || !allowGuestBrowse || pendingPayhubOrderId)) {
    return (
      <div
        style={rootBgStyle}
        className={`relative min-h-screen text-slate-100 flex flex-col justify-between selection:bg-cyan-500 selection:text-slate-950 ${gridOverlayClass}`}
      >
        <CyberAmbientBackdrop variant="storefront" />
        <div className="relative z-10 py-2 px-4 bg-[#070B18]/80 backdrop-blur-md border-b border-cyan-500/15 text-center text-xs text-slate-300 flex items-center justify-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          <span>
            {siteSettings.welcomeBannerText || `Welcome to ${fullBrandName} — Bangladesh #1 Digital Panel & Gaming Marketplace`}
          </span>
        </div>

        {pendingPayhubOrderId && (
          <div className="relative z-10 max-w-md mx-auto mt-4 px-4 w-full">
            <div className="p-3.5 rounded-2xl bg-cyan-950/70 backdrop-blur-md border border-cyan-500/40 text-cyan-200 text-xs flex items-center gap-2.5 shadow-lg">
              <ShieldCheck className="w-5 h-5 text-cyan-400 shrink-0" />
              <span>
                Sign in to your account to verify and claim UPI / Paytm payment{' '}
                <strong className="font-mono text-white">{pendingPayhubOrderId}</strong>.
              </span>
            </div>
          </div>
        )}

        <div className="relative z-10 flex-1 flex flex-col justify-center">
          <CustomerAuthPortal
            onSuccessRedirect={() => {
              if (!pendingPayhubOrderId) {
                setCurrentTab('home');
              }
            }}
            onExploreGuest={
              allowGuestBrowse && !pendingPayhubOrderId
                ? () => {
                    sessionStorage.setItem('2xe_guest_browse', 'true');
                    setHasExploredGuest(true);
                  }
                : undefined
            }
          />
        </div>

        <div className="relative z-10 text-center py-4 text-xs text-slate-400 border-t border-slate-800/60 bg-[#050814]/70 backdrop-blur-md">
          {siteSettings.copyrightText || `© 2026 ${fullBrandName}. All rights reserved.`}
        </div>
      </div>
    );
  }

  const catalog = products && products.length > 0 ? products : GAMES;
  const currentGame = catalog.find(g => g.id === selectedGameId) || catalog[0];

  const broadcast = siteSettings.broadcast;
  const showBroadcast =
    broadcast?.active && broadcast.id !== dismissedBroadcastId && broadcast.message;

  return (
    <div
      style={rootBgStyle}
      className={`relative min-h-screen text-slate-100 flex flex-col selection:bg-cyan-500 selection:text-slate-950 overflow-x-clip ${gridOverlayClass}`}
    >
      <CyberAmbientBackdrop variant="storefront" />

      {/* Global Announcement Notice Bar */}
      {sections?.showNoticeBar !== false && (
        <div className="relative z-40">
          <NoticeBanner />
        </div>
      )}

      {/* Desktop & Mobile Header */}
      <Navbar
        currentTab={currentTab}
        onSelectTab={(tab) => {
          if (tab === 'my-orders') setOrdersFilter('all');
          setCurrentTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenAuth={handleOpenAuth}
        onOpenSearch={() => setIsSearchModalOpen(true)}
        onOpenFirebaseModal={() => setIsFirebaseModalOpen(true)}
        onOpenAdmin={handleOpenAdminPanel}
      />

      {/* Admin Live Global Broadcast Alert */}
      {showBroadcast && (
        <div
          className={`px-4 py-2.5 border-b text-xs ${
            broadcast.type === 'warning'
              ? 'bg-amber-950/90 border-amber-500/40 text-amber-200'
              : broadcast.type === 'promo'
              ? 'bg-gradient-to-r from-purple-950/90 via-indigo-950/90 to-cyan-950/90 border-purple-500/40 text-purple-100'
              : 'bg-cyan-950/90 border-cyan-500/40 text-cyan-100'
          }`}
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {broadcast.type === 'warning' ? (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              ) : broadcast.type === 'promo' ? (
                <Sparkles className="w-4 h-4 text-purple-400 shrink-0 animate-pulse" />
              ) : (
                <Megaphone className="w-4 h-4 text-cyan-400 shrink-0" />
              )}
              <div className="truncate">
                {broadcast.title && <strong className="mr-2 uppercase tracking-wider">{broadcast.title}:</strong>}
                <span>{broadcast.message}</span>
              </div>
            </div>
            <button
              onClick={() => {
                sessionStorage.setItem('2xe_dismissed_broadcast', broadcast.id);
                setDismissedBroadcastId(broadcast.id);
              }}
              className="p-1 rounded-lg hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
              aria-label="Dismiss alert"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Toast Alerts Container */}
      <ToastContainer />

      {/* Main Content Area with Suspense for code splitting */}
      <main className="relative z-10 flex-1 pb-16 md:pb-0">
        <React.Suspense fallback={<CyberLoadingSkeleton />}>
        {currentTab === 'home' && (
          <>
            {/* Dramatic Esports Gaming Hero Banner */}
            <HeroSection
              onExploreGames={() => {
                setCurrentTab('games');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onAddFunds={() => {
                setCurrentTab('add-fund');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onSelectGame={handleSelectGame}
            />

            {/* Live Marketplace Activity Ticker */}
            {sections?.showLiveFeed !== false && (
              <LiveTickerBar
                onClickOrder={() => {
                  setCurrentTab('track');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            )}

            {/* Real-Time Marketplace Pulse & Expandable Panel Status Matrix */}
            <MarketplacePulseBar onSelectGame={handleSelectGame} />

            {/* Popular Panels Promotional Banner Row */}
            <PopularPanelsBanner
              products={catalog}
              onSelectGame={handleSelectGame}
            />

            {/* Product Categories Filter Bar */}
            {sections?.showCategories !== false && (
              <CategoryPills
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                products={catalog}
              />
            )}

            {/* Categorized Free Fire Panels Catalog Grid */}
            {sections?.showFeaturedCatalog !== false && (
              <FeaturedGames
                games={catalog}
                selectedCategory={selectedCategory}
                customCategories={siteSettings.categories}
                onSelectGame={handleSelectGame}
                onQuickBuy={(game) => setQuickBuyGame(game)}
                onResetCategory={() => setSelectedCategory('all')}
                favoriteIds={favoriteIds}
                onToggleFavorite={handleToggleFavorite}
                comparedIds={compareIds}
                onToggleCompare={handleToggleCompare}
                recentlyViewedIds={recentlyViewedIds}
                onClearRecentlyViewed={handleClearRecentlyViewed}
              />
            )}

            {/* Verified Panel Buyer Reviews & Proofs */}
            {sections?.showReviews !== false && <CustomerReviews />}
          </>
        )}

        {currentTab === 'games' && (
          <AllGamesPage
            onSelectGame={handleSelectGame}
            onQuickBuy={(game) => setQuickBuyGame(game)}
            initialCategory={selectedCategory}
            favoriteIds={favoriteIds}
            onToggleFavorite={handleToggleFavorite}
            comparedIds={compareIds}
            onToggleCompare={handleToggleCompare}
          />
        )}

        {currentTab === 'game-detail' && (
          <GameDetailPage
            game={currentGame}
            onBack={() => {
              setCurrentTab('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onProceedToCheckout={handleProceedToCheckout}
            onOpenAddFunds={(shortfall) => {
              setFundPrefillAmount(typeof shortfall === 'number' && shortfall > 0 ? shortfall : undefined);
              setCurrentTab('add-fund');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {currentTab === 'add-fund' && (
          <AddFundsPage
            initialAmount={fundPrefillAmount}
            onDepositSubmitted={() => {
              setFundPrefillAmount(undefined);
              setOrdersFilter('verification');
              setCurrentTab('my-orders');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {currentTab === 'my-orders' && (
          <MyOrdersPage
            initialFilter={ordersFilter}
            onTrackOrder={handleTrackOrder}
            onOpenMyKeys={() => {
              setCurrentTab('my-keys');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onExploreGames={() => {
              setCurrentTab('games');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {currentTab === 'my-keys' && (
          <MyKeysPage onRenewProduct={handleSelectGame} />
        )}

        {currentTab === 'account' && (
          <AccountPage
            onSelectTab={(tab) => {
              setCurrentTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenAuth={() => handleOpenAuth('login')}
            onOpenAdmin={handleOpenAdminPanel}
          />
        )}

        {currentTab === 'track' && (
          <OrderTrackingPage
            initialOrderId={trackOrderId}
            onExploreGames={() => setCurrentTab('games')}
            onOpenSupport={() => setCurrentTab('support')}
          />
        )}

        {currentTab === 'support' && (
          <SupportPage />
        )}

        {currentTab === 'reseller' && (
          <ResellerPanelPage
            onOpenAddFunds={() => {
              setCurrentTab('add-fund');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenMyKeys={() => {
              setCurrentTab('my-keys');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {currentTab === ('legal' as any) && (
          <LegalPage
            initialTab={legalPageTab}
            onBack={() => setCurrentTab('home')}
          />
        )}
        </React.Suspense>
      </main>

      {/* Floating Support Chat & Direct Channels Widget */}
      <FloatingSupport
        onOpenAuth={() => handleOpenAuth('login')}
        onOpenSupportModal={() => {
          setCurrentTab('support');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Compact Floating Compare Pill Bar (when >= 1 panel selected for comparison) */}
      {compareIds.length > 0 && (
        <div className="fixed bottom-[72px] left-3 md:bottom-6 md:left-5 z-30 flex items-center gap-1.5 sm:gap-2 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-2xl bg-[#0D1426]/95 border border-[#00F0FF]/60 shadow-[0_10px_28px_rgba(0,0,0,0.75)] backdrop-blur-xl animate-gaming-enter">
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-extrabold text-white">
            <GitCompare className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#00F0FF]" />
            <span>Compare ({compareIds.length}/3)</span>
          </div>
          <button
            type="button"
            onClick={() => setIsCompareModalOpen(true)}
            className="px-2 py-1 sm:px-2.5 rounded-xl bg-[#00D8F5] hover:bg-[#3CE9FF] text-[#04101E] text-[10px] sm:text-[11px] font-black uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <span>Open</span>
            <ArrowRight className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setCompareIds([])}
            aria-label="Clear compare list"
            className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <BottomNav
        currentTab={currentTab}
        onSelectTab={(tab) => {
          if (tab === 'my-orders') setOrdersFilter('all');
          setCurrentTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Footer */}
      <Footer
        onSelectTab={(tab) => {
          if (tab === 'my-orders') setOrdersFilter('all');
          setCurrentTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenLegal={handleOpenLegal}
        onOpenAdmin={handleOpenAdminPanel}
      />

      {/* Modals & Drawers */}
      <QuickBuyDrawer
        game={quickBuyGame}
        isOpen={Boolean(quickBuyGame)}
        onClose={() => setQuickBuyGame(null)}
        onOpenFullDetail={handleSelectGame}
        onProceedToCheckout={handleProceedToCheckout}
        onTopUpShortfall={(shortfall) => {
          setFundPrefillAmount(shortfall > 0 ? shortfall : undefined);
          setCurrentTab('add-fund');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      <PanelCompareModal
        games={catalog.filter((g) => compareIds.includes(g.id))}
        isOpen={isCompareModalOpen}
        onClose={() => setIsCompareModalOpen(false)}
        onRemoveGame={(id) => {
          setCompareIds((prev) => prev.filter((item) => item !== id));
        }}
        onSelectGame={handleSelectGame}
      />

      <CheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        orderData={checkoutData}
        onOrderCompleted={(order, targetTab) => {
          setIsCheckoutOpen(false);
          if (targetTab === 'my-keys') {
            setCurrentTab('my-keys');
          } else if (targetTab === 'my-orders') {
            setOrdersFilter(order.paymentMethod === 'wallet' ? 'completed' : 'verification');
            setCurrentTab('my-orders');
          } else if (order.digitalCode || order.paymentMethod === 'wallet') {
            setOrdersFilter('completed');
            setCurrentTab('my-orders');
          } else {
            const isVerifying =
              (order.orderStatus || '').toLowerCase().includes('verification') ||
              order.paymentStatus === 'VERIFICATION_PENDING';
            setOrdersFilter(isVerifying ? 'verification' : 'all');
            setCurrentTab('my-orders');
          }
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenMyKeys={() => {
          setCurrentTab('my-keys');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenTrackOrder={(orderId) => {
          handleTrackOrder(orderId);
        }}
      />

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        initialMode={authModalMode}
      />

      <SearchModal
        isOpen={isSearchModalOpen}
        onClose={() => setIsSearchModalOpen(false)}
        onSelectGame={handleSelectGame}
        favoriteIds={favoriteIds}
      />

      <FirebaseSetupModal
        isOpen={isFirebaseModalOpen}
        onClose={() => setIsFirebaseModalOpen(false)}
      />

      <PayhubReturnModal
        payhubOrderId={pendingPayhubOrderId}
        onDismiss={handleDismissPayhubReturn}
        onOpenMyOrders={(filter) => {
          setOrdersFilter(filter || 'all');
          setCurrentTab('my-orders');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenMyKeys={() => {
          setCurrentTab('my-keys');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenWallet={() => {
          setCurrentTab('add-fund');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenAuth={() => handleOpenAuth('login')}
      />

    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <OrderProvider>
          <AdminProvider>
            <Toaster richColors position="top-right" theme="dark" closeButton />
            <MainAppContent />
          </AdminProvider>
        </OrderProvider>
      </AuthProvider>
    </LanguageProvider>
  );
}
