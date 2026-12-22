import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Zap,
  Wallet,
  AlertTriangle,
  Wrench,
  ArrowRight,
  Plus,
  Minus,
  ExternalLink,
  CheckCircle2,
  Crown,
} from 'lucide-react';
import { Game, PaymentMethodType, TopUpPackage } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { SafeImage } from '../common/SafeImage';
import { checkPackagePurchaseEligibility } from '../../utils/pricingAndStock';
import { getResellerUnitPrice, getResellerSavingsPercent } from '../../utils/resellerPricing';
import { computePackageValueMetrics } from '../../utils/gamingPlatformHelpers';
import { OFFICIAL_PAYMENT_LOGOS } from '../../utils/paymentLogos';

interface QuickBuyDrawerProps {
  game: Game | null;
  isOpen: boolean;
  onClose: () => void;
  onOpenFullDetail: (gameId: string) => void;
  onProceedToCheckout: (orderData: {
    game: Game;
    selectedPackage: TopUpPackage;
    quantity: number;
    totalPrice: number;
    fields: Record<string, string>;
    paymentMethod: PaymentMethodType;
  }) => void;
  onTopUpShortfall: (shortfallAmount: number) => void;
}

export const QuickBuyDrawer: React.FC<QuickBuyDrawerProps> = ({
  game,
  isOpen,
  onClose,
  onOpenFullDetail,
  onProceedToCheckout,
  onTopUpShortfall,
}) => {
  const { user } = useAuth();
  const { language } = useLanguage();

  const [selectedPackageId, setSelectedPackageId] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('wallet');
  const [inlineError, setInlineError] = useState<string>('');

  useEffect(() => {
    if (!isOpen || !game) return;
    const firstAvailable = game.packages.find((p) => checkPackagePurchaseEligibility(p, 1, game.productType).eligible);
    setSelectedPackageId(firstAvailable?.id || game.packages[0]?.id || '');
    setQuantity(1);
    setPaymentMethod('wallet');
    setInlineError('');
  }, [isOpen, game?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const valueMetrics = useMemo(() => {
    if (!game) return {};
    return computePackageValueMetrics(game.packages, game.productType, user);
  }, [game, user]);

  if (!isOpen || !game) return null;

  const selectedPackage = game.packages.find((p) => p.id === selectedPackageId) || game.packages[0];
  const isReseller = Boolean(user && user.role === 'reseller');
  const unitPrice = selectedPackage ? getResellerUnitPrice(selectedPackage, user, false) : 0;
  const totalPrice = unitPrice * quantity;
  const userBalance = user?.walletBalance ?? user?.balance ?? 0;
  const shortfall = Math.max(0, totalPrice - userBalance);
  const hasSufficientWallet = userBalance >= totalPrice;
  const panelStatus = game.panelStatus || 'safe';

  const maxAvailableQty =
    selectedPackage &&
    (game.productType === 'game_key' || game.productType === 'voucher') &&
    typeof selectedPackage.availableKeysCount === 'number'
      ? Math.max(0, selectedPackage.availableKeysCount)
      : 99;

  const handleConfirmQuickBuy = () => {
    setInlineError('');
    if (!selectedPackage) return;
    const stockCheck = checkPackagePurchaseEligibility(selectedPackage, quantity, game.productType);
    if (!stockCheck.eligible) {
      setInlineError(stockCheck.reason || 'This duration is currently out of stock.');
      return;
    }
    if (paymentMethod === 'wallet' && !hasSufficientWallet) {
      setInlineError(
        `Wallet short by ৳${shortfall}. Tap "Top Up ৳${shortfall}" or switch to Instant Pay.`
      );
      return;
    }

    onClose();
    onProceedToCheckout({
      game,
      selectedPackage,
      quantity,
      totalPrice,
      fields: user?.whatsapp || user?.phone ? { whatsapp: user.whatsapp || user.phone || '' } : {},
      paymentMethod,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={`Quick checkout for ${game.name}`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[88dvh] flex flex-col bg-white border-t sm:border border-slate-200 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden animate-modal-pop"
      >
        {/* Top Accent Line */}
        <div className="h-[3px] w-full bg-gradient-to-r from-blue-600 via-sky-500 to-emerald-500 shrink-0" />

        {/* Header */}
        <div className="px-4 py-3.5 sm:px-6 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl overflow-hidden border border-slate-200 bg-white shadow-sm shrink-0">
              <SafeImage src={game.image} alt={game.name} fallbackLabel={game.name} className="w-full h-full object-cover" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                <span className="text-blue-600">{game.categoryLabel}</span>
                <span className="text-slate-300">·</span>
                <span
                  className={
                    panelStatus === 'safe'
                      ? 'text-emerald-600'
                      : panelStatus === 'testing'
                      ? 'text-amber-600'
                      : 'text-rose-600'
                  }
                >
                  {panelStatus === 'safe' ? 'Safe & Undetected' : panelStatus === 'testing' ? 'Testing' : 'Maintenance'}
                </span>
              </div>
              <h3 className="font-display text-sm sm:text-base font-black text-slate-900 truncate">
                {game.name}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick buy"
            className="w-9 h-9 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1 bg-white">
          {/* Duration Grid */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                {language === 'bn' ? 'প্যাকেজ ও মেয়াদ বাছাই করুন' : 'Select Duration'}
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullDetail(game.id);
                }}
                className="text-[11px] font-bold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>{language === 'bn' ? 'বিস্তারিত দেখুন' : 'Full Specs & Guide'}</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {game.packages.map((pkg) => {
                const metric = valueMetrics[pkg.id];
                const isSelected = selectedPackage?.id === pkg.id;
                const isOutOfStock = metric ? !metric.isInStock : !pkg.inStock;
                const savedPct = isReseller ? getResellerSavingsPercent(pkg, user, false) : 0;

                return (
                  <button
                    key={pkg.id}
                    type="button"
                    disabled={isOutOfStock}
                    onClick={() => setSelectedPackageId(pkg.id)}
                    className={`p-3 rounded-2xl border-2 text-left transition-all flex flex-col justify-between gap-1.5 min-h-[76px] ${
                      isOutOfStock
                        ? 'bg-slate-50 border-slate-200 opacity-50 cursor-not-allowed'
                        : isSelected
                        ? 'bg-blue-50/80 border-blue-600 shadow-sm cursor-pointer'
                        : 'bg-white border-slate-200 hover:border-blue-300 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1 w-full">
                      <span className="text-xs font-bold text-slate-900 leading-tight line-clamp-1">
                        {pkg.name}
                      </span>
                      {metric?.isBestValue && !isOutOfStock && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-200 text-emerald-700 text-[9px] font-black uppercase shrink-0">
                          BEST
                        </span>
                      )}
                      {savedPct > 0 && !metric?.isBestValue && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 text-[9px] font-black uppercase shrink-0 inline-flex items-center gap-0.5">
                          <Crown className="w-2.5 h-2.5" />-{savedPct}%
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline justify-between gap-1 w-full">
                      <span className="text-[10px] text-slate-500 tabular-nums truncate font-medium">
                        {isOutOfStock
                          ? 'Unavailable'
                          : metric?.unitCostLabel || 'Instant Auto API'}
                      </span>
                      <span className={`font-mono-num text-sm font-black ${isSelected ? 'text-blue-700' : 'text-slate-900'}`}>
                        ৳{metric ? metric.effectivePrice : pkg.price}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity & Payment Row */}
          <div className="space-y-3">
            {/* Quantity */}
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-900 block">
                  {language === 'bn' ? 'পরিমাণ (Quantity)' : 'Quantity'}
                </span>
                <span className="text-[10px] text-emerald-700 font-semibold">
                  Instant API Key Delivery
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  disabled={quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-8 h-8 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono-num text-sm font-black text-slate-900 w-6 text-center">
                  {quantity}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  disabled={maxAvailableQty > 0 && quantity >= maxAvailableQty}
                  onClick={() => setQuantity((q) => Math.min(Math.max(1, maxAvailableQty), q + 1))}
                  className="w-8 h-8 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* 2-Card Payment Selector */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPaymentMethod('wallet')}
                className={`relative rounded-2xl border-2 text-left transition-all overflow-hidden cursor-pointer ${
                  paymentMethod === 'wallet'
                    ? 'border-emerald-500 bg-emerald-50/40 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="p-3 flex flex-col items-center justify-center min-h-[54px]">
                  <div className="flex items-center gap-1.5 text-emerald-700">
                    <Wallet className="w-4 h-4" />
                    <span className="font-mono-num text-sm font-black">৳{userBalance}</span>
                  </div>
                </div>
                <div className={`px-3 py-1.5 text-[11px] font-bold text-center ${
                  paymentMethod === 'wallet' ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-600'
                }`}>
                  Wallet Pay
                </div>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('bkash')}
                className={`relative rounded-2xl border-2 text-left transition-all overflow-hidden cursor-pointer ${
                  paymentMethod !== 'wallet'
                    ? 'border-blue-600 bg-blue-50/40 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="p-3 flex items-center justify-center gap-1.5 min-h-[54px]">
                  <img src={OFFICIAL_PAYMENT_LOGOS.bkash} alt="bKash" className="w-6 h-6 rounded-md object-cover border border-slate-200" />
                  <img src={OFFICIAL_PAYMENT_LOGOS.nagad} alt="Nagad" className="w-6 h-6 rounded-md object-cover border border-slate-200" />
                  <img src={OFFICIAL_PAYMENT_LOGOS.upi} alt="UPI" className="w-6 h-6 rounded-md object-cover border border-slate-200" />
                </div>
                <div className={`px-3 py-1.5 text-[11px] font-bold text-center ${
                  paymentMethod !== 'wallet' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                }`}>
                  Instant Pay
                </div>
              </button>
            </div>
          </div>

          {inlineError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-medium">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{inlineError}</span>
              </span>
              {paymentMethod === 'wallet' && shortfall > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onTopUpShortfall(shortfall);
                  }}
                  className="btn-tactile px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs cursor-pointer"
                >
                  Top Up ৳{shortfall}
                </button>
              )}
            </div>
          )}

          {panelStatus !== 'safe' && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] flex items-center gap-2 font-medium">
              {panelStatus === 'maintenance' ? <Wrench className="w-3.5 h-3.5 shrink-0 text-amber-600" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600" />}
              <span>{game.panelStatusNote || 'Check live status notes in full specs before ordering.'}</span>
            </div>
          )}
        </div>

        {/* Sticky Footer CTA */}
        <div className="p-4 sm:px-5 bg-slate-50 border-t border-slate-200 flex items-center gap-3 shrink-0 safe-area-bottom">
          <div className="min-w-0">
            <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold block">Total</span>
            <span className="font-mono-num text-xl font-black text-slate-900">৳{totalPrice}</span>
          </div>

          {paymentMethod === 'wallet' && shortfall > 0 ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onTopUpShortfall(shortfall);
              }}
              className="btn-tactile flex-1 min-h-[46px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-sm"
            >
              <Zap className="w-4 h-4" />
              <span>Add Shortfall ৳{shortfall}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirmQuickBuy}
              className="btn-tactile flex-1 min-h-[46px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{paymentMethod === 'wallet' ? 'Buy Now' : 'Proceed to Pay'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
