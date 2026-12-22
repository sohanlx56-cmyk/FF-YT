import React, { useState, useEffect } from 'react';
import { Game, TopUpPackage, PaymentMethodType } from '../../types';
import {
  CheckCircle2,
  Zap,
  ChevronLeft,
  Wallet,
  ShieldCheck,
  Plus,
  Minus,
  AlertTriangle,
  Wrench,
  Crown,
  Cpu,
  Tag,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Sparkles,
  RefreshCw,
  Info,
} from 'lucide-react';
import { openAiSpecialist } from '../../services/aiAssistantClient';
import { useAuth } from '../../context/AuthContext';
import { useOrder } from '../../context/OrderContext';
import { useAdmin } from '../../context/AdminContext';
import { useLanguage } from '../../context/LanguageContext';
import { getResellerUnitPrice, getResellerSavingsPercent } from '../../utils/resellerPricing';
import { checkPackagePurchaseEligibility } from '../../utils/pricingAndStock';
import {
  computePackageValueMetrics,
  getDeviceCompatibilitySpecs,
  getEligibleCouponsForOrder,
} from '../../utils/gamingPlatformHelpers';
import { OFFICIAL_PAYMENT_LOGOS } from '../../utils/paymentLogos';

interface GameDetailPageProps {
  game: Game;
  onBack: () => void;
  onProceedToCheckout: (orderData: {
    game: Game;
    selectedPackage: TopUpPackage;
    quantity: number;
    totalPrice: number;
    fields: Record<string, string>;
    paymentMethod: PaymentMethodType;
  }) => void;
  onOpenAddFunds: (prefillAmount?: number) => void;
}

export const GameDetailPage: React.FC<GameDetailPageProps> = ({
  game,
  onBack,
  onProceedToCheckout,
  onOpenAddFunds,
}) => {
  const { user } = useAuth();
  const { showToast } = useOrder();
  const { coupons } = useAdmin();
  const { language, t } = useLanguage();
  const [showCompatSpecs, setShowCompatSpecs] = useState(false);
  const [copiedCoupon, setCopiedCoupon] = useState<string | null>(null);
  const [isRefreshingBalance, setIsRefreshingBalance] = useState(false);

  const [selectedPackageId, setSelectedPackageId] = useState<string>(() => {
    try {
      const saved = sessionStorage.getItem(`2xe_pkg_${game.id}`);
      if (saved && game.packages.some((p) => p.id === saved)) return saved;
    } catch {
      // ignore
    }
    return game.packages.find((p) => p.inStock)?.id || game.packages[0]?.id || '';
  });

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(`2xe_pkg_${game.id}`);
      if (saved && game.packages.some((p) => p.id === saved)) {
        setSelectedPackageId(saved);
        return;
      }
    } catch {
      // ignore
    }
    setSelectedPackageId(game.packages.find((p) => p.inStock)?.id || game.packages[0]?.id || '');
  }, [game.id]);

  useEffect(() => {
    if (selectedPackageId) {
      try {
        sessionStorage.setItem(`2xe_pkg_${game.id}`, selectedPackageId);
      } catch {
        // ignore
      }
    }
  }, [game.id, selectedPackageId]);

  const [quantity, setQuantity] = useState<number>(1);
  const [checkoutInlineError, setCheckoutInlineError] = useState<string>('');
  const [customerWhatsApp, setCustomerWhatsApp] = useState<string>(() => {
    return user?.whatsapp || user?.phone || '';
  });

  // Two-option primary selector: 'wallet' vs 'instant' (bKash, Nagad, UPI/Paytm)
  const [paymentMode, setPaymentMode] = useState<'wallet' | 'instant'>('wallet');
  const [instantProvider, setInstantProvider] = useState<PaymentMethodType>('bkash');

  const selectedPaymentMethod: PaymentMethodType =
    paymentMode === 'wallet' ? 'wallet' : instantProvider;

  useEffect(() => {
    if (!customerWhatsApp && (user?.whatsapp || user?.phone)) {
      setCustomerWhatsApp(user.whatsapp || user.phone || '');
    }
  }, [user?.whatsapp, user?.phone]);

  const selectedPackage = game.packages.find((p) => p.id === selectedPackageId) || game.packages[0];
  const isResellerUser = Boolean(user && user.role === 'reseller');
  const unitPrice = selectedPackage ? getResellerUnitPrice(selectedPackage, user, false) : 0;
  const totalPrice = unitPrice * quantity;
  const userBalance = user?.walletBalance ?? user?.balance ?? 0;
  const hasSufficientWalletBalance = userBalance >= totalPrice;
  const walletShortfall = Math.max(0, totalPrice - userBalance);
  const panelStatus = game.panelStatus || 'safe';

  const packageMetrics = React.useMemo(
    () => computePackageValueMetrics(game.packages, game.productType, user),
    [game.packages, game.productType, user]
  );
  const compatSpecs = React.useMemo(() => getDeviceCompatibilitySpecs(game), [game]);
  const eligibleCoupons = React.useMemo(
    () => getEligibleCouponsForOrder(coupons, totalPrice),
    [coupons, totalPrice]
  );

  const maxAvailableQty =
    selectedPackage &&
    (game.productType === 'game_key' || game.productType === 'voucher') &&
    typeof selectedPackage.availableKeysCount === 'number'
      ? Math.max(0, selectedPackage.availableKeysCount)
      : 99;

  useEffect(() => {
    if (maxAvailableQty > 0 && quantity > maxAvailableQty) {
      setQuantity(maxAvailableQty);
    }
    setCheckoutInlineError('');
  }, [selectedPackageId, selectedPaymentMethod, maxAvailableQty]);

  const handleRefreshBalance = () => {
    setIsRefreshingBalance(true);
    setTimeout(() => {
      setIsRefreshingBalance(false);
      showToast('success', 'Balance Synced', `Current balance: ৳${userBalance.toFixed(2)}`);
    }, 500);
  };

  const handleBuyNow = () => {
    setCheckoutInlineError('');
    const stockCheck = checkPackagePurchaseEligibility(selectedPackage, quantity, game.productType);
    if (!stockCheck.eligible || !selectedPackage) {
      const msg =
        stockCheck.reason || 'Out of Stock — This package duration is currently out of stock.';
      setCheckoutInlineError(msg);
      showToast('error', 'Out of Stock', msg);
      return;
    }

    if (selectedPaymentMethod === 'wallet' && userBalance < totalPrice) {
      const msg = `Insufficient Wallet Balance! Available: ৳${userBalance}, Required: ৳${totalPrice}. Top up your wallet or switch to Instant Pay (bKash / Nagad / UPI).`;
      setCheckoutInlineError(msg);
      showToast('error', 'Insufficient Balance', msg);
      return;
    }

    onProceedToCheckout({
      game,
      selectedPackage,
      quantity,
      totalPrice,
      fields: customerWhatsApp ? { whatsapp: customerWhatsApp } : {},
      paymentMethod: selectedPaymentMethod,
    });
  };

  return (
    <div className="py-6 sm:py-9 max-w-4xl mx-auto px-3 sm:px-6 animate-gaming-enter">
      {/* Back & Ask AI Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 group cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          <span>{t('Back to Digital Panels', 'প্যানেল তালিকায় ফিরে যান')}</span>
        </button>

        <button
          type="button"
          onClick={() =>
            openAiSpecialist({
              topic: 'panel-guide',
              prompt: `Explain "${game.name}" (${game.categoryLabel}): how it works, key features, pros/cons, beginner setup steps, and safety tips.`,
              autoSend: true,
            })
          }
          className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-xs font-bold cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-blue-600" />
          <span>Ask AI About This Panel</span>
        </button>
      </div>

      {/* Rich Royal-Navy / Electric-Blue Panel Header Banner */}
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#1E3A8A] to-[#0E7490] border border-cyan-400/45 shadow-[0_18px_48px_-14px_rgba(30,58,138,0.55),0_0_28px_-8px_rgba(14,165,233,0.4)] mb-6">
        <div className="h-[3px] w-full bg-gradient-to-r from-cyan-400 via-blue-500 to-emerald-400" />
        <div className="relative h-44 sm:h-56 w-full overflow-hidden bg-slate-900">
          <img
            src={game.bannerImage || game.image}
            alt={game.name}
            className="w-full h-full object-cover object-center opacity-80"
            onError={(e) => {
              (e.target as HTMLImageElement).src = '/assets/panels/nonroot.jpg';
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1533] via-[#0F1E4D]/55 to-blue-900/20" />

          <div className="absolute bottom-4 left-4 sm:left-6 flex items-end gap-3.5 sm:gap-4 pr-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border-2 border-white shadow-lg bg-white shrink-0">
              <img
                src={game.image}
                alt={game.name}
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/assets/panels/nonroot.jpg';
                }}
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="px-2 py-0.5 rounded-md bg-white/95 text-blue-700 text-[10px] font-bold uppercase tracking-wider">
                  {game.categoryLabel}
                </span>
                {game.verified && (
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500 text-white text-[10px] font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    Verified
                  </span>
                )}
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase flex items-center gap-1 ${
                    panelStatus === 'safe'
                      ? 'bg-emerald-600 text-white'
                      : panelStatus === 'testing'
                      ? 'bg-amber-500 text-white'
                      : 'bg-rose-600 text-white'
                  }`}
                >
                  {panelStatus === 'safe' ? (
                    <ShieldCheck className="w-3 h-3" />
                  ) : panelStatus === 'testing' ? (
                    <AlertTriangle className="w-3 h-3" />
                  ) : (
                    <Wrench className="w-3 h-3" />
                  )}
                  <span>
                    {panelStatus === 'safe'
                      ? 'Safe & Active'
                      : panelStatus === 'testing'
                      ? 'Testing'
                      : 'Maintenance'}
                  </span>
                </span>
              </div>

              <h1 className="font-display text-xl sm:text-2xl font-black text-white tracking-tight">
                {game.name}
              </h1>
              {game.banglaName && (
                <p className="text-xs text-slate-200 font-medium">{game.banglaName}</p>
              )}
            </div>
          </div>
        </div>

        <div className="px-4 py-3 sm:px-6 bg-white/95 backdrop-blur-md border-t border-cyan-400/25 flex flex-wrap items-center justify-between text-xs text-slate-700 gap-2">
          <div className="flex items-center gap-1.5 text-emerald-700 font-extrabold">
            <Zap className="w-3.5 h-3.5" />
            <span>Delivery: {game.deliveryTime || 'Instant Auto API'}</span>
          </div>
          <div className="font-medium text-blue-900/80">
            Instant API license key · Download &amp; Setup Guide unlock inside My Keys
          </div>
        </div>

        {(panelStatus !== 'safe' || game.panelStatusNote) && (
          <div
            className={`px-4 py-2.5 sm:px-6 border-t text-xs flex items-center gap-2 ${
              panelStatus === 'maintenance'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : panelStatus === 'testing'
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            {panelStatus === 'maintenance' ? (
              <Wrench className="w-4 h-4 text-rose-600 shrink-0" />
            ) : panelStatus === 'testing' ? (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <span>
              {game.panelStatusNote ||
                (panelStatus === 'maintenance'
                  ? 'This panel is currently undergoing server maintenance.'
                  : 'Currently in update testing phase. Check Live Status before main account use.')}
            </span>
          </div>
        )}

        {/* Collapsible Device Compatibility & Setup Checklist */}
        <div className="border-t border-slate-100 bg-slate-50/70">
          <button
            type="button"
            onClick={() => setShowCompatSpecs((v) => !v)}
            className="w-full px-4 py-3 sm:px-6 flex items-center justify-between text-xs font-bold text-slate-700 hover:text-blue-700 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Cpu className="w-3.5 h-3.5 text-blue-600" />
              <span>
                {language === 'bn'
                  ? `ডিভাইস উপযোগিতা: ${compatSpecs.osRequirement}`
                  : `Compatibility & Setup Guide · ${compatSpecs.osRequirement}`}
              </span>
            </span>
            {showCompatSpecs ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showCompatSpecs && (
            <div className="px-4 pb-4 sm:px-6 text-xs space-y-2.5 border-t border-slate-200 pt-3">
              <div className="flex flex-wrap gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-blue-700 font-semibold">
                  OS: {compatSpecs.osRequirement}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-700 font-semibold">
                  {compatSpecs.privilegeRequirement}
                </span>
              </div>
              <ol className="list-decimal list-inside space-y-1 text-slate-600">
                {(language === 'bn' ? compatSpecs.installationFlowBn : compatSpecs.installationFlow).map(
                  (step, i) => (
                    <li key={i}>{step}</li>
                  )
                )}
              </ol>
            </div>
          )}
        </div>
      </div>

      {/* ORDER CONFIGURATION STEPS */}
      <div className="space-y-6">
        {/* STEP 1: Select Duration */}
        <div className="rounded-3xl bg-white border border-rose-200/90 p-5 sm:p-6 shadow-[0_14px_38px_-14px_rgba(220,38,38,0.18)] relative overflow-hidden">
          <div className="absolute top-0 inset-x-0 h-[3px] glow-top-bar" />
          <div className="flex items-center gap-3 mb-5 pb-3 border-b border-rose-100">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-red-600 via-rose-600 to-amber-500 text-white font-extrabold text-sm flex items-center justify-center shrink-0 shadow-[0_6px_16px_-2px_rgba(220,38,38,0.48)]">
              1
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900">
                {language === 'bn' ? 'প্যাকেজ ও মেয়াদ সিলেক্ট করুন' : 'Select Duration & License Key'}
              </h2>
              <p className="text-xs text-red-700/85 font-medium">
                {language === 'bn'
                  ? 'পেমেন্টের সাথে সাথেই অটো এপিআই দিয়ে নতুন কি পাবেন'
                  : 'Choose license duration for instant live API key generation'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
            {game.packages.map((pkg) => {
              const isSelected = selectedPackageId === pkg.id;
              const stockCheck = checkPackagePurchaseEligibility(pkg, 1, game.productType);
              const isOutOfStock = !stockCheck.eligible;
              const effectivePrice = getResellerUnitPrice(pkg, user, false);
              const savedPct = isResellerUser ? getResellerSavingsPercent(pkg, user, false) : 0;
              const adminDiscountPct =
                !isResellerUser && pkg.discountPercent && pkg.discountPercent > 0
                  ? pkg.discountPercent
                  : 0;
              const strikePrice =
                isResellerUser && effectivePrice < pkg.price
                  ? pkg.price
                  : adminDiscountPct > 0 && (pkg.basePrice || pkg.originalPrice) > effectivePrice
                  ? pkg.basePrice || pkg.originalPrice
                  : null;
              const isSupplierApiPkg =
                pkg.fulfillmentMode === 'supplier_api' && Boolean(pkg.supplierApiId?.trim());
              const metric = packageMetrics[pkg.id];

              return (
                <button
                  key={pkg.id}
                  type="button"
                  disabled={isOutOfStock}
                  onClick={() => setSelectedPackageId(pkg.id)}
                  className={`btn-tactile p-3.5 sm:p-4 rounded-2xl border-2 text-left relative flex flex-col justify-between select-none overflow-hidden ${
                    isOutOfStock
                      ? 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                      : isSelected
                      ? 'bg-gradient-to-br from-[#FFFDFD] via-[#FFF4F5] to-[#FFEBEF] border-red-500 shadow-[0_12px_28px_-6px_rgba(220,38,38,0.32)] ring-2 ring-red-400/35 cursor-pointer'
                      : 'bg-gradient-to-b from-white to-[#FFF7F8] border-rose-200/85 hover:border-red-400 hover:shadow-[0_10px_22px_-8px_rgba(220,38,38,0.22)] cursor-pointer'
                  }`}
                >
                  {isSelected && !isOutOfStock && (
                    <span className="absolute top-0 left-0 w-6 h-6 bg-gradient-to-br from-red-600 to-amber-500 text-white rounded-br-xl flex items-center justify-center shadow-sm">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  )}

                  <div className="flex flex-col gap-1.5 mb-2 w-full pl-1">
                    <span className="text-xs sm:text-sm font-bold text-slate-900 leading-tight break-words pl-3">
                      {pkg.name}
                    </span>

                    <div className="flex flex-wrap items-center gap-1 pl-3">
                      {isOutOfStock ? (
                        <span className="text-[10px] font-bold text-rose-600 uppercase">
                          Out of Stock
                        </span>
                      ) : savedPct > 0 ? (
                        <span className="text-[10px] font-bold text-amber-700 inline-flex items-center gap-0.5">
                          <Crown className="w-2.5 h-2.5" />-{savedPct}%
                        </span>
                      ) : adminDiscountPct > 0 ? (
                        <span className="text-[10px] font-bold text-emerald-700">
                          -{adminDiscountPct}% OFF
                        </span>
                      ) : pkg.badge ? (
                        <span className="text-[10px] font-bold text-red-700 uppercase">
                          {pkg.badge}
                        </span>
                      ) : null}

                      {!isOutOfStock && isSupplierApiPkg && (
                        <span className="text-[10px] font-bold text-red-600 uppercase">
                          · Auto API
                        </span>
                      )}

                      {!isOutOfStock && metric?.isBestValue && (
                        <span className="text-[10px] font-bold text-emerald-700 uppercase">
                          · Best Value
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-end justify-between gap-2 mt-1 w-full">
                    <div>
                      <span
                        className={`block text-[11px] font-bold tabular-nums ${
                          isOutOfStock
                            ? 'text-rose-600'
                            : 'text-emerald-700'
                        }`}
                      >
                        {isOutOfStock
                          ? 'Unavailable'
                          : isSupplierApiPkg
                          ? 'Instant Auto API'
                          : 'Live Delivery'}
                      </span>
                      {!isOutOfStock && metric && (
                        <span className="block text-[10px] font-mono-num text-slate-400">
                          {metric.unitCostLabel}
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline gap-1.5">
                      {strikePrice && (
                        <span className="text-[11px] text-slate-400 line-through tabular-nums">
                          ৳{strikePrice}
                        </span>
                      )}
                      <span className="font-mono-num text-sm sm:text-base font-black text-emerald-700">
                        ৳{effectivePrice}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Quantity Selector */}
          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
            <div>
              <span className="text-sm font-bold text-slate-900">
                {language === 'bn' ? 'পরিমাণ (Quantity)' : 'Quantity'}
              </span>
              <p className="text-[11px] text-slate-500">
                Number of distinct license keys
                <span className="text-emerald-700 font-semibold ml-1">(Instant API Auto-Buy)</span>
              </p>
            </div>

            <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-2xl px-3 py-1.5">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                className="w-7 h-7 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer"
                disabled={quantity <= 1}
              >
                <Minus className="w-3.5 h-3.5" />
              </button>

              <span className="text-base font-bold text-slate-900 w-6 text-center font-mono tabular-nums">
                {quantity}
              </span>

              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQuantity((prev) => Math.min(Math.max(1, maxAvailableQty), prev + 1))}
                disabled={maxAvailableQty > 0 && quantity >= maxAvailableQty}
                className="w-7 h-7 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* STEP 2: Optional Contact Info (WhatsApp) */}
        <div className="rounded-3xl bg-white/95 backdrop-blur-md border border-indigo-200/80 p-5 sm:p-6 shadow-[0_12px_34px_-14px_rgba(79,70,229,0.22)] relative overflow-hidden">
          <div className="absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r from-indigo-500 via-blue-500 to-cyan-400" />
          <div className="flex items-center gap-3 mb-4">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-blue-600 text-white font-extrabold text-sm flex items-center justify-center shrink-0 shadow-[0_6px_16px_-2px_rgba(79,70,229,0.5)]">
              2
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900">
                {language === 'bn' ? 'যোগাযোগ তথ্য (ঐচ্ছিক)' : 'Delivery Contact (Optional)'}
              </h2>
              <p className="text-xs text-slate-500">
                {language === 'bn'
                  ? 'আপনার কি সাথে সাথেই My Keys-এ যুক্ত হবে'
                  : 'Your license key is always delivered directly inside My Keys'}
              </p>
            </div>
          </div>

          <input
            type="text"
            value={customerWhatsApp}
            onChange={(e) => setCustomerWhatsApp(e.target.value)}
            placeholder={language === 'bn' ? 'আপনার WhatsApp নম্বর (যেমন: 017XXXXXXXX)' : 'Your WhatsApp number (e.g. 017XXXXXXXX)'}
            className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white text-slate-900 text-sm placeholder-slate-400 focus:outline-none transition-colors"
          />
        </div>

        {/* STEP 3: Exact 2-Option Payment Selector matching User Screenshot */}
        <div className="rounded-3xl bg-white border border-blue-200/70 p-5 sm:p-6 shadow-[0_14px_38px_-16px_rgba(37,99,235,0.2)] space-y-5 relative overflow-hidden">
          <div className="glow-top-bar absolute top-0 inset-x-0 h-[3px]" />
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-white font-extrabold text-sm flex items-center justify-center shrink-0 glow-shadow-emerald">
              3
            </div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900">
              {language === 'bn' ? 'একটি পেমেন্ট অপশন বেছে নিন' : 'Select one option'}
            </h2>
          </div>

          {/* Side-by-Side 2 Large Payment Cards: Wallet Pay | Instant Pay (bKash, Nagad, UPI) */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {/* Left Card: Wallet Pay */}
            <button
              type="button"
              onClick={() => setPaymentMode('wallet')}
              className={`relative rounded-2xl overflow-hidden border-2 text-center transition-all cursor-pointer flex flex-col justify-between bg-white ${
                paymentMode === 'wallet'
                  ? 'border-emerald-500 shadow-[0_10px_28px_-6px_rgba(16,185,129,0.45)] ring-2 ring-emerald-400/30'
                  : 'border-slate-200 hover:border-blue-300 hover:shadow-[0_8px_20px_-8px_rgba(37,99,235,0.2)]'
              }`}
            >
              {paymentMode === 'wallet' && (
                <span className="absolute top-0 left-0 w-7 h-7 bg-gradient-to-br from-emerald-400 to-emerald-600 text-white rounded-br-xl flex items-center justify-center z-10 shadow-sm">
                  <Check className="w-4 h-4 stroke-[3]" />
                </span>
              )}

              <div className="px-3 py-6 sm:py-8 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                  <Wallet className="w-6 h-6 sm:w-7 sm:h-7 text-amber-500" />
                </div>
                <div className="text-center sm:text-left leading-tight">
                  <span className="block text-[10px] font-bold text-blue-600 uppercase tracking-wider">
                    FF YT SHOP
                  </span>
                  <span className="block text-base sm:text-xl font-black text-slate-900">
                    {language === 'bn' ? 'ওয়ালেট' : 'Wallet'}
                  </span>
                </div>
              </div>

              <div
                className={`w-full py-2.5 px-3 text-xs sm:text-sm font-bold text-left ${
                  paymentMode === 'wallet'
                    ? 'bg-emerald-50 text-emerald-800 border-t border-emerald-200/70'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                Wallet Pay
              </div>
            </button>

            {/* Right Card: Instant Pay (bKash, Nagad, UPI official logos) */}
            <button
              type="button"
              onClick={() => setPaymentMode('instant')}
              className={`relative rounded-2xl overflow-hidden border-2 text-center transition-all cursor-pointer flex flex-col justify-between bg-white ${
                paymentMode === 'instant'
                  ? 'border-emerald-500 shadow-[0_10px_28px_-6px_rgba(16,185,129,0.45)] ring-2 ring-emerald-400/30'
                  : 'border-slate-200 hover:border-blue-300 hover:shadow-[0_8px_20px_-8px_rgba(37,99,235,0.2)]'
              }`}
            >
              {paymentMode === 'instant' && (
                <span className="absolute top-0 left-0 w-7 h-7 bg-gradient-to-br from-emerald-400 to-emerald-600 text-white rounded-br-xl flex items-center justify-center z-10 shadow-sm">
                  <Check className="w-4 h-4 stroke-[3]" />
                </span>
              )}

              <div className="px-2.5 py-5 sm:py-7 flex flex-col items-center justify-center gap-2.5">
                <div className="flex items-center justify-center gap-1.5 sm:gap-2">
                  <img
                    src={OFFICIAL_PAYMENT_LOGOS.bkash}
                    alt="bKash"
                    className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg object-cover border border-slate-100 shadow-xs"
                  />
                  <img
                    src={OFFICIAL_PAYMENT_LOGOS.nagad}
                    alt="Nagad"
                    className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg object-cover border border-slate-100 shadow-xs bg-white"
                  />
                  <img
                    src={OFFICIAL_PAYMENT_LOGOS.upi}
                    alt="UPI / PhonePe"
                    className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg object-cover border border-slate-100 shadow-xs"
                  />
                </div>
                <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                  Auto Payment
                </span>
              </div>

              <div
                className={`w-full py-2.5 px-3 text-xs sm:text-sm font-bold text-left ${
                  paymentMode === 'instant'
                    ? 'bg-emerald-50 text-emerald-800 border-t border-emerald-200/70'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                Instant Pay
              </div>
            </button>
          </div>

          {/* When Instant Pay is selected, let user pick exact rail (bKash / Nagad / UPI-Paytm) */}
          {paymentMode === 'instant' && (
            <div className="p-3.5 rounded-2xl bg-gradient-to-br from-blue-50/70 to-cyan-50/50 border border-blue-200/70 space-y-2.5 animate-tab-panel">
              <p className="text-xs font-bold text-slate-700">
                {language === 'bn' ? 'পেমেন্ট মাধ্যম নির্বাচন করুন:' : 'Choose payment rail:'}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'bkash' as PaymentMethodType, label: 'bKash', sub: 'TrxID', logo: OFFICIAL_PAYMENT_LOGOS.bkash },
                  { id: 'nagad' as PaymentMethodType, label: 'Nagad', sub: 'TrxID', logo: OFFICIAL_PAYMENT_LOGOS.nagad },
                  { id: 'payhub' as PaymentMethodType, label: 'UPI / Paytm', sub: 'INR Auto', logo: OFFICIAL_PAYMENT_LOGOS.upi },
                ].map((opt) => {
                  const active = instantProvider === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setInstantProvider(opt.id)}
                      className={`p-2.5 rounded-xl border-2 flex flex-col items-center gap-1.5 transition-all cursor-pointer bg-white ${
                        active
                          ? 'border-blue-500 shadow-[0_8px_20px_-6px_rgba(37,99,235,0.4)] ring-2 ring-blue-400/25'
                          : 'border-slate-200 hover:border-blue-300'
                      }`}
                    >
                      <img
                        src={opt.logo}
                        alt={opt.label}
                        className="w-8 h-8 rounded-lg object-cover"
                      />
                      <div className="text-center leading-tight">
                        <span className="block text-[11px] font-bold text-slate-900 whitespace-nowrap">
                          {opt.label}
                        </span>
                        <span className="block text-[10px] text-slate-500">{opt.sub}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Account Balance & Required Price Info Lines (exact match to screenshot) */}
          <div className="space-y-2.5 text-sm text-slate-600 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <Info className="w-4 h-4 text-slate-500 shrink-0" />
              <span>
                {language === 'bn' ? 'আপনার অ্যাকাউন্ট ব্যালেন্স' : 'Your account balance'}
              </span>
              <span className="font-mono-num font-extrabold text-emerald-600">
                ৳ {userBalance.toFixed(2)}
              </span>
              <button
                type="button"
                onClick={handleRefreshBalance}
                title="Refresh balance"
                className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600 cursor-pointer transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingBalance ? 'animate-spin text-blue-600' : ''}`} />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Info className="w-4 h-4 text-slate-500 shrink-0" />
              <span>
                {language === 'bn' ? 'প্রোডাক্ট কিনতে আপনার প্রয়োজন' : 'Required amount for this product'}
              </span>
              <span className="font-mono-num font-extrabold text-emerald-600">
                ৳ {totalPrice}
              </span>
              {paymentMode === 'wallet' && !hasSufficientWalletBalance && (
                <button
                  type="button"
                  onClick={() => onOpenAddFunds(walletShortfall)}
                  className="ml-1 text-xs font-bold text-blue-600 hover:text-blue-700 underline cursor-pointer"
                >
                  {language === 'bn' ? `৳${walletShortfall} অ্যাড করুন` : `Add ৳${walletShortfall}`}
                </button>
              )}
            </div>
          </div>

          {eligibleCoupons.length > 0 && (
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-blue-900">
                <Tag className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>
                  Promo available: <strong className="font-mono">{eligibleCoupons[0].code}</strong> ({eligibleCoupons[0].discountPercent}% off)
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(eligibleCoupons[0].code);
                  setCopiedCoupon(eligibleCoupons[0].code);
                  setTimeout(() => setCopiedCoupon(null), 1800);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-blue-100 border border-blue-200 text-blue-700 text-[11px] font-bold cursor-pointer"
              >
                {copiedCoupon === eligibleCoupons[0].code ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy Code</span>
                  </>
                )}
              </button>
            </div>
          )}

          {checkoutInlineError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{checkoutInlineError}</span>
              </div>
              {selectedPaymentMethod === 'wallet' && !hasSufficientWalletBalance && (
                <button
                  type="button"
                  onClick={() => onOpenAddFunds(walletShortfall)}
                  className="glow-btn-blue px-3 py-1.5 rounded-lg text-white font-bold text-xs whitespace-nowrap cursor-pointer"
                >
                  Add Money (৳{walletShortfall})
                </button>
              )}
            </div>
          )}

          {/* Crisp Luminous Emerald Buy Now Button */}
          <button
            type="button"
            onClick={handleBuyNow}
            className="btn-tactile glow-btn-emerald w-full py-4 rounded-xl text-white font-extrabold text-base tracking-wide cursor-pointer"
          >
            {language === 'bn' ? 'Buy Now' : 'Buy Now'}
          </button>
        </div>
      </div>
    </div>
  );
};
