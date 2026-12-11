import React, { useState, useEffect } from 'react';
import { Game, TopUpPackage, PaymentMethodType } from '../../types';
import { 
  CheckCircle2, 
  Zap, 
  ChevronLeft, 
  Wallet, 
  CreditCard, 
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
  Sparkles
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
  onOpenAddFunds
}) => {
  const { user } = useAuth();
  const { showToast } = useOrder();
  const { coupons } = useAdmin();
  const { language, t } = useLanguage();
  const [showCompatSpecs, setShowCompatSpecs] = useState(false);
  const [copiedCoupon, setCopiedCoupon] = useState<string | null>(null);

  // Selected package state persisted per game in sessionStorage
  const [selectedPackageId, setSelectedPackageId] = useState<string>(() => {
    try {
      const saved = sessionStorage.getItem(`2xe_pkg_${game.id}`);
      if (saved && game.packages.some(p => p.id === saved)) return saved;
    } catch {
      // ignore
    }
    return game.packages.find(p => p.inStock)?.id || game.packages[0]?.id || '';
  });

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(`2xe_pkg_${game.id}`);
      if (saved && game.packages.some(p => p.id === saved)) {
        setSelectedPackageId(saved);
        return;
      }
    } catch {
      // ignore
    }
    setSelectedPackageId(game.packages.find(p => p.inStock)?.id || game.packages[0]?.id || '');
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

  // Quantity state
  const [quantity, setQuantity] = useState<number>(1);
  const [checkoutInlineError, setCheckoutInlineError] = useState<string>('');

  // Customer WhatsApp state (requirement 8: customer's own WhatsApp number saved to profile)
  const [customerWhatsApp, setCustomerWhatsApp] = useState<string>(() => {
    return user?.whatsapp || user?.phone || '';
  });

  // Payment Method choice: 'wallet' vs 'bkash' (or UPI/Nagad)
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<PaymentMethodType>('wallet');

  useEffect(() => {
    if (!customerWhatsApp && (user?.whatsapp || user?.phone)) {
      setCustomerWhatsApp(user.whatsapp || user.phone || '');
    }
  }, [user?.whatsapp, user?.phone]);

  const selectedPackage = game.packages.find(p => p.id === selectedPackageId) || game.packages[0];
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

  const handleBuyNow = () => {
    setCheckoutInlineError('');
    const stockCheck = checkPackagePurchaseEligibility(selectedPackage, quantity, game.productType);
    if (!stockCheck.eligible || !selectedPackage) {
      const msg = stockCheck.reason || 'Out of Stock — This package duration is currently out of stock.';
      setCheckoutInlineError(msg);
      showToast('error', 'Out of Stock', msg);
      return;
    }

    // STRICT WALLET VALIDATION: Reject cleanly with zero order creation & zero stock mutation
    if (selectedPaymentMethod === 'wallet' && userBalance < totalPrice) {
      const msg = `Insufficient Wallet Balance! Available: ৳${userBalance}, Required: ৳${totalPrice}. Top up your wallet or select Direct QR Scanner.`;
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
      paymentMethod: selectedPaymentMethod
    });
  };

  return (
    <div className="py-6 sm:py-10 max-w-4xl mx-auto px-3 sm:px-6 animate-in fade-in duration-200">
      
      {/* Back & Ask AI Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-gray-400 hover:text-white group cursor-pointer transition-colors"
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
          className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0C2138] hover:bg-[#112D4D] border border-cyan-500/40 text-cyan-200 text-xs font-bold cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#00F0FF]" />
          <span>Ask AI About This Panel</span>
        </button>
      </div>

      {/* Panel Header Banner */}
      <div className="relative rounded-2xl overflow-hidden bg-[#0B1120] border border-[#1A2542] shadow-2xl mb-6">
        <div className="relative h-44 sm:h-56 w-full overflow-hidden bg-[#060A15]">
          <img
            src={game.bannerImage || game.image}
            alt={game.name}
            className="w-full h-full object-cover object-center"
            onError={(e) => {
              (e.target as HTMLImageElement).src = '/assets/images/logo_banner.jpg';
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1120] via-[#0B1120]/70 to-transparent"></div>

          <div className="absolute bottom-4 left-4 sm:left-6 flex items-end gap-3.5 sm:gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border-2 border-cyan-500/60 shadow-2xl bg-black shrink-0">
              <img
                src={game.image}
                alt={game.name}
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/assets/images/logo_banner.jpg';
                }}
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="px-2 py-0.5 rounded-lg bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-[10px] font-bold uppercase tracking-wider">
                  {game.categoryLabel}
                </span>
                {game.verified && (
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    Verified Legit
                  </span>
                )}
                <span
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase border flex items-center gap-1 ${
                    panelStatus === 'safe'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : panelStatus === 'testing'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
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
                      ? 'SAFE & UNDETECTED'
                      : panelStatus === 'testing'
                      ? 'RISK / TESTING'
                      : 'MAINTENANCE'}
                  </span>
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl font-black text-white tracking-wide">
                {game.name}
              </h1>
              {game.banglaName && (
                <p className="text-xs text-gray-300 font-medium">
                  {game.banglaName}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="px-4 py-3 sm:px-6 bg-[#0c1020] border-t border-gray-800 flex flex-wrap items-center justify-between text-xs text-gray-400 gap-2">
          <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
            <Zap className="w-3.5 h-3.5" />
            <span>Delivery: {game.deliveryTime}</span>
          </div>
          <div>100% Legit Software • Download Hub & Setup Guide unlock automatically after order completion</div>
        </div>

        {(panelStatus !== 'safe' || game.panelStatusNote) && (
          <div
            className={`px-4 py-2.5 sm:px-6 border-t text-xs flex items-center gap-2 ${
              panelStatus === 'maintenance'
                ? 'bg-rose-950/40 border-rose-500/30 text-rose-200'
                : panelStatus === 'testing'
                ? 'bg-amber-950/40 border-amber-500/30 text-amber-200'
                : 'bg-emerald-950/30 border-emerald-500/20 text-emerald-200'
            }`}
          >
            {panelStatus === 'maintenance' ? (
              <Wrench className="w-4 h-4 text-rose-400 shrink-0" />
            ) : panelStatus === 'testing' ? (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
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
        <div className="border-t border-gray-800/90 bg-[#080D1B]">
          <button
            type="button"
            onClick={() => setShowCompatSpecs((v) => !v)}
            className="w-full px-4 py-2.5 sm:px-6 flex items-center justify-between text-xs font-bold text-slate-200 hover:text-[#00F0FF] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Cpu className="w-3.5 h-3.5 text-[#00F0FF]" />
              <span>
                {language === 'bn'
                  ? `ডিভাইস উপযোগিতা: ${compatSpecs.osRequirement}`
                  : `Compatibility & Setup Guide · ${compatSpecs.osRequirement}`}
              </span>
            </span>
            {showCompatSpecs ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showCompatSpecs && (
            <div className="px-4 pb-4 sm:px-6 text-xs space-y-2 border-t border-[#141D35] pt-3">
              <div className="flex flex-wrap gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-[#0D162D] border border-cyan-500/30 text-cyan-200 font-semibold">
                  OS: {compatSpecs.osRequirement}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-[#0D162D] border border-emerald-500/30 text-emerald-300 font-semibold">
                  {compatSpecs.privilegeRequirement}
                </span>
              </div>
              <ol className="list-decimal list-inside space-y-1 text-slate-300">
                {(language === 'bn' ? compatSpecs.installationFlowBn : compatSpecs.installationFlow).map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </div>

      {/* ORDER CONFIGURATION STEPS */}
      <div className="space-y-6">
        
        {/* STEP 1: Select Package & Live Key Stock */}
        <div className="relative rounded-2xl overflow-hidden bg-[#0B1120] border border-[#1A2542] p-5 sm:p-6 shadow-xl">
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#00F0FF] to-transparent" />
          
          <div className="flex items-center gap-3 mb-5 pb-3 border-b border-[#16203A]">
            <div className="w-8 h-8 rounded-xl bg-[#00D8F5] text-[#04101E] font-black text-xs flex items-center justify-center">
              1
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-white tracking-wide">
                Select Duration & License Key
              </h2>
              <p className="text-xs text-slate-400">
                Choose license duration package with live pre-stocked key inventory
              </p>
            </div>
          </div>

          {/* 2-Column Selectable Card Grid */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
            {game.packages.map(pkg => {
              const isSelected = selectedPackageId === pkg.id;
              const stockCheck = checkPackagePurchaseEligibility(pkg, 1, game.productType);
              const isOutOfStock = !stockCheck.eligible;
              const effectivePrice = getResellerUnitPrice(pkg, user, false);
              const savedPct = isResellerUser ? getResellerSavingsPercent(pkg, user, false) : 0;
              const adminDiscountPct = !isResellerUser && pkg.discountPercent && pkg.discountPercent > 0 ? pkg.discountPercent : 0;
              const strikePrice =
                isResellerUser && effectivePrice < pkg.price
                  ? pkg.price
                  : adminDiscountPct > 0 && (pkg.basePrice || pkg.originalPrice) > effectivePrice
                  ? (pkg.basePrice || pkg.originalPrice)
                  : null;
              const hasLiveKeyCount = typeof pkg.availableKeysCount === 'number';

              const metric = packageMetrics[pkg.id];

              return (
                <button
                  key={pkg.id}
                  type="button"
                  disabled={isOutOfStock}
                  onClick={() => setSelectedPackageId(pkg.id)}
                  className={`p-3.5 sm:p-4 rounded-2xl border text-left transition-all relative flex flex-col justify-between select-none overflow-hidden ${
                    isOutOfStock
                      ? 'bg-[#080b18]/60 border-gray-800/80 opacity-60 cursor-not-allowed'
                      : isSelected
                      ? 'bg-gradient-to-br from-[#18264d] via-[#101b3d] to-[#0c132c] border-2 border-cyan-400 shadow-[0_0_22px_rgba(0,240,255,0.35)] ring-1 ring-cyan-400/80 cursor-pointer'
                      : 'bg-gradient-to-br from-[#0f152d] to-[#090e22] border border-slate-800/90 hover:border-cyan-500/40 hover:bg-[#131b38] cursor-pointer'
                  }`}
                >
                  <div className="flex flex-col gap-1.5 mb-2 w-full">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <div className={`w-2 h-2 rounded-full shrink-0 transition-all ${
                          isSelected && !isOutOfStock ? 'bg-[#00F0FF] shadow-[0_0_8px_rgba(0,240,255,1)]' : 'bg-slate-600'
                        }`} />
                        <span className="text-xs sm:text-sm font-bold text-white leading-tight break-words">
                          {pkg.name}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      {isOutOfStock ? (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-950/80 text-rose-300 border border-rose-500/30 font-bold uppercase whitespace-nowrap">
                          OUT OF STOCK
                        </span>
                      ) : savedPct > 0 ? (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold uppercase inline-flex items-center gap-0.5 whitespace-nowrap">
                          <Crown className="w-2.5 h-2.5" />-{savedPct}%
                        </span>
                      ) : adminDiscountPct > 0 ? (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold uppercase whitespace-nowrap">
                          -{adminDiscountPct}% OFF
                        </span>
                      ) : pkg.badge ? (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-[#00F0FF] border border-cyan-500/30 font-bold uppercase whitespace-nowrap">
                          {pkg.badge}
                        </span>
                      ) : null}

                      {!isOutOfStock && metric?.isBestValue && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-black uppercase whitespace-nowrap">
                          BEST VALUE
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-end justify-between gap-2 mt-1 w-full">
                    <div>
                      <span className={`block text-[10px] sm:text-[11px] font-semibold tabular-nums ${
                        isOutOfStock
                          ? 'text-rose-400'
                          : hasLiveKeyCount && (pkg.availableKeysCount || 0) <= 3
                          ? 'text-amber-300'
                          : 'text-slate-400'
                      }`}>
                        {hasLiveKeyCount
                          ? pkg.availableKeysCount! > 0
                            ? `${pkg.availableKeysCount} Key${pkg.availableKeysCount === 1 ? '' : 's'} Left`
                            : '0 Keys Left'
                          : pkg.inStock
                          ? 'In Stock'
                          : 'Out of Stock'}
                      </span>
                      {!isOutOfStock && metric && (
                        <span className="block text-[9px] font-mono-num text-slate-500">
                          {metric.unitCostLabel}
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline gap-1.5">
                      {strikePrice && (
                        <span className="text-[11px] text-slate-500 line-through tabular-nums">৳{strikePrice}</span>
                      )}
                      <span className="font-mono-num text-sm sm:text-base font-black text-[#00F0FF]">
                        ৳{effectivePrice}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Quantity Selector */}
          <div className="mt-6 pt-4 border-t border-gray-800 flex items-center justify-between">
            <div>
              <span className="text-sm font-bold text-white">Quantity</span>
              <p className="text-[11px] text-gray-400">
                Number of distinct license keys
                {typeof selectedPackage?.availableKeysCount === 'number' && selectedPackage.availableKeysCount > 0 && (
                  <span className="text-cyan-400 font-semibold ml-1 tabular-nums">
                    ({selectedPackage.availableKeysCount} available)
                  </span>
                )}
              </p>
            </div>

            <div className="flex items-center gap-3 bg-[#080a12] border border-gray-700 rounded-2xl px-3 py-1.5">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                className="w-7 h-7 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer"
                disabled={quantity <= 1}
              >
                <Minus className="w-3.5 h-3.5" />
              </button>

              <span className="text-base font-bold text-white w-6 text-center font-mono tabular-nums">
                {quantity}
              </span>

              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQuantity(prev => Math.min(Math.max(1, maxAvailableQty), prev + 1))}
                disabled={maxAvailableQty > 0 && quantity >= maxAvailableQty}
                className="w-7 h-7 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* STEP 2: Payment Options (Wallet vs Manual QR) */}
        <div className="bg-[#0B1120] border border-[#1A2542] rounded-2xl p-5 sm:p-6 shadow-xl">
          <div className="flex items-center gap-3 mb-4 pb-3 border-b border-gray-800">
            <div className="w-7 h-7 rounded-full bg-emerald-500 text-black font-extrabold text-xs flex items-center justify-center">
              2
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">
                Payment Method
              </h2>
              <p className="text-xs text-gray-400">
                Wallet purchases deliver keys instantaneously; Manual QR requires Admin approval
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Wallet Pay */}
            <button
              type="button"
              onClick={() => setSelectedPaymentMethod('wallet')}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                selectedPaymentMethod === 'wallet'
                  ? 'bg-[#102422] border-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.2)]'
                  : 'bg-[#0d1020] border-gray-800 hover:border-gray-700'
              }`}
            >
              <div className="flex items-center justify-between mb-3 w-full">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                      2XESHOP WALLET
                    </h3>
                    <p className="text-[11px] text-gray-400">Instant Auto Delivery</p>
                  </div>
                </div>

                <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                  selectedPaymentMethod === 'wallet' ? 'border-emerald-400 bg-emerald-400' : 'border-gray-600'
                }`}>
                  {selectedPaymentMethod === 'wallet' && <div className="w-1.5 h-1.5 rounded-full bg-black"></div>}
                </div>
              </div>

              <div className="w-full py-2 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold text-xs rounded-xl text-center tabular-nums">
                WALLET PAY (৳{userBalance})
              </div>

              <div className="mt-3 pt-3 border-t border-gray-800 text-[11px] space-y-1 w-full">
                <div className="flex items-center justify-between text-gray-300">
                  <span>Available Balance</span>
                  <span className={`font-bold tabular-nums ${hasSufficientWalletBalance ? 'text-emerald-400' : 'text-rose-400'}`}>
                    ৳{userBalance}
                  </span>
                </div>
                <div className="flex items-center justify-between text-gray-300">
                  <span>Order Price</span>
                  <span className="font-bold text-cyan-400 tabular-nums">৳{totalPrice}</span>
                </div>

                {!hasSufficientWalletBalance && (
                  <div className="pt-2">
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenAddFunds(walletShortfall);
                      }}
                      className="w-full py-1.5 text-[11px] bg-amber-500/20 border border-amber-500/40 text-amber-300 hover:bg-amber-500/30 rounded-lg font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                    >
                      Short by ৳{walletShortfall} — Top Up Exact Amount
                    </span>
                  </div>
                )}
              </div>
            </button>

            {/* Direct QR Scanner Pay */}
            <button
              type="button"
              onClick={() => setSelectedPaymentMethod('bkash')}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                selectedPaymentMethod !== 'wallet'
                  ? 'bg-[#151c34] border-blue-500 shadow-[0_0_15px_rgba(59,130,246,0.2)]'
                  : 'bg-[#0d1020] border-gray-800 hover:border-gray-700'
              }`}
            >
              <div className="flex items-center justify-between mb-3 w-full">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-600/20 text-blue-400 flex items-center justify-center">
                    <CreditCard className="w-5 h-5 text-blue-400" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                      BKASH / NAGAD / UPI (INR)
                    </h3>
                    <p className="text-[11px] text-gray-400">QR Pay & Automated UPI / Paytm</p>
                  </div>
                </div>

                <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                  selectedPaymentMethod !== 'wallet' ? 'border-blue-400 bg-blue-400' : 'border-gray-600'
                }`}>
                  {selectedPaymentMethod !== 'wallet' && <div className="w-1.5 h-1.5 rounded-full bg-black"></div>}
                </div>
              </div>

              <div className="w-full py-2 bg-blue-500/20 border border-blue-500/40 text-blue-300 font-bold text-xs rounded-xl text-center">
                BKASH / NAGAD QR OR UPI / PAYTM (INR)
              </div>

              <div className="mt-3 pt-3 border-t border-gray-800 text-[11px] text-gray-400">
                <p>Pay via bKash/Nagad QR proof or automated Indian UPI / Paytm (INR) gateway at checkout.</p>
              </div>
            </button>
          </div>
        </div>

        {/* ORDER SUMMARY & BUY NOW BUTTON */}
        <div className="bg-[#0B1120] border border-[#1A2542] rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs text-slate-400">Selected Package & Duration</p>
              <h3 className="text-base sm:text-lg font-bold text-white">
                {game.name} — <span className="text-[#00F0FF]">{selectedPackage?.name}</span> (x{quantity})
              </h3>
              <p className="text-xs text-emerald-400 mt-1 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  {selectedPaymentMethod === 'wallet'
                    ? 'Instant Wallet Deduction & Immediate License Key Delivery'
                    : 'Manual Verification — Key Delivered Right After Admin Approval'}
                </span>
              </p>
            </div>

            <div className="text-left sm:text-right">
              <span className="text-xs text-slate-400">Total Payable Amount</span>
              <div className="font-mono-num text-2xl sm:text-3xl font-black text-[#00F0FF]">
                ৳{totalPrice}
              </div>
            </div>
          </div>

          {eligibleCoupons.length > 0 && (
            <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/35 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-indigo-200">
                <Tag className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span>
                  Promo available for this order: <strong className="font-mono text-[#00F0FF]">{eligibleCoupons[0].code}</strong> ({eligibleCoupons[0].discountPercent}% off at checkout)
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(eligibleCoupons[0].code);
                  setCopiedCoupon(eligibleCoupons[0].code);
                  setTimeout(() => setCopiedCoupon(null), 1800);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/40 text-indigo-200 text-[11px] font-bold cursor-pointer"
              >
                {copiedCoupon === eligibleCoupons[0].code ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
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
            <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{checkoutInlineError}</span>
              </div>
              {selectedPaymentMethod === 'wallet' && !hasSufficientWalletBalance && (
                <button
                  type="button"
                  onClick={() => onOpenAddFunds(walletShortfall)}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs whitespace-nowrap cursor-pointer"
                >
                  Top Up ৳{walletShortfall} Now
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleBuyNow}
            className="w-full py-3.5 sm:py-4 rounded-xl bg-[#00D8F5] hover:bg-[#3CE9FF] text-[#04101E] font-black text-sm sm:text-base tracking-wider uppercase shadow-[0_8px_24px_rgba(0,216,245,0.28)] active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>{selectedPaymentMethod === 'wallet' ? 'BUY NOW VIA WALLET' : 'PROCEED TO QR PAYMENT'}</span>
            <span>•</span>
            <span className="font-mono-num">৳{totalPrice}</span>
          </button>
        </div>

      </div>
    </div>
  );
};
