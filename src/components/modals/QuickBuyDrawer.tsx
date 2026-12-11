import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Zap,
  Wallet,
  CreditCard,
  ShieldCheck,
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
        `Wallet short by ৳${shortfall}. Tap "Top Up ৳${shortfall}" or switch to bKash / Nagad QR.`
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={`Quick checkout for ${game.name}`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[88dvh] flex flex-col bg-[#0B1120] border-t sm:border border-cyan-500/40 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden animate-modal-pop"
      >
        {/* Top Accent Line */}
        <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#00F0FF] to-transparent shrink-0" />

        {/* Header */}
        <div className="px-4 py-3.5 sm:px-6 bg-[#080D1B] border-b border-[#18233F] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl overflow-hidden border border-cyan-500/40 bg-black shrink-0">
              <SafeImage src={game.image} alt={game.name} fallbackLabel={game.name} className="w-full h-full object-cover" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                <span className="text-[#00F0FF]">{game.categoryLabel}</span>
                <span className="text-slate-600">·</span>
                <span
                  className={
                    panelStatus === 'safe'
                      ? 'text-emerald-400'
                      : panelStatus === 'testing'
                      ? 'text-amber-300'
                      : 'text-rose-400'
                  }
                >
                  {panelStatus === 'safe' ? 'Safe & Undetected' : panelStatus === 'testing' ? 'Testing' : 'Maintenance'}
                </span>
              </div>
              <h3 className="font-display text-sm sm:text-base font-black text-white truncate">
                {game.name}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick buy"
            className="w-9 h-9 rounded-xl bg-[#111B33] hover:bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          {/* Duration Grid */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-extrabold text-white uppercase tracking-wider">
                {language === 'bn' ? 'প্যাকেজ ও মেয়াদ বাছাই করুন' : 'Select Duration'}
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullDetail(game.id);
                }}
                className="text-[11px] font-bold text-[#00F0FF] hover:underline flex items-center gap-1 cursor-pointer"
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
                    className={`p-3 rounded-2xl border text-left transition-all flex flex-col justify-between gap-1.5 min-h-[76px] ${
                      isOutOfStock
                        ? 'bg-[#080C17]/60 border-slate-800/70 opacity-50 cursor-not-allowed'
                        : isSelected
                        ? 'bg-[#0F203D] border-[#00F0FF] shadow-[0_0_16px_rgba(0,240,255,0.22)] cursor-pointer'
                        : 'bg-[#070B16] border-[#192440] hover:border-cyan-500/45 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1 w-full">
                      <span className="text-xs font-bold text-white leading-tight line-clamp-1">
                        {pkg.name}
                      </span>
                      {metric?.isBestValue && !isOutOfStock && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[9px] font-black uppercase shrink-0">
                          BEST
                        </span>
                      )}
                      {savedPct > 0 && !metric?.isBestValue && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-black uppercase shrink-0 inline-flex items-center gap-0.5">
                          <Crown className="w-2.5 h-2.5" />-{savedPct}%
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline justify-between gap-1 w-full">
                      <span className="text-[10px] text-slate-400 tabular-nums truncate">
                        {isOutOfStock
                          ? 'Out of Stock'
                          : typeof pkg.availableKeysCount === 'number'
                          ? `${pkg.availableKeysCount} key${pkg.availableKeysCount === 1 ? '' : 's'}`
                          : metric?.unitCostLabel || 'In Stock'}
                      </span>
                      <span className="font-mono-num text-sm font-black text-[#00F0FF]">
                        ৳{metric ? metric.effectivePrice : pkg.price}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity & Payment Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Quantity */}
            <div className="p-3 rounded-2xl bg-[#070B16] border border-[#192440] flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-white block">Quantity</span>
                <span className="text-[10px] text-slate-400">
                  {typeof selectedPackage?.availableKeysCount === 'number'
                    ? `${selectedPackage.availableKeysCount} keys ready`
                    : 'License keys'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  disabled={quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-8 h-8 rounded-lg bg-[#111B33] hover:bg-slate-800 text-slate-200 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono-num text-sm font-black text-white w-5 text-center">
                  {quantity}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  disabled={maxAvailableQty > 0 && quantity >= maxAvailableQty}
                  onClick={() => setQuantity((q) => Math.min(Math.max(1, maxAvailableQty), q + 1))}
                  className="w-8 h-8 rounded-lg bg-[#111B33] hover:bg-slate-800 text-slate-200 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Payment Toggle */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('wallet')}
                className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  paymentMethod === 'wallet'
                    ? 'bg-emerald-950/50 border-emerald-500 text-emerald-200'
                    : 'bg-[#070B16] border-[#192440] text-slate-400 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-bold">
                  <Wallet className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Wallet</span>
                </div>
                <span className="font-mono-num text-xs font-black block mt-0.5 text-white">
                  ৳{userBalance}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('bkash')}
                className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  paymentMethod !== 'wallet'
                    ? 'bg-cyan-950/50 border-[#00F0FF] text-cyan-200'
                    : 'bg-[#070B16] border-[#192440] text-slate-400 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-bold">
                  <CreditCard className="w-3.5 h-3.5 text-[#00F0FF]" />
                  <span>Online Pay</span>
                </div>
                <span className="text-[10px] block mt-0.5 text-slate-300 truncate">
                  bKash / Nagad / UPI (INR)
                </span>
              </button>
            </div>
          </div>

          {inlineError && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{inlineError}</span>
              </span>
              {paymentMethod === 'wallet' && shortfall > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onTopUpShortfall(shortfall);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-black text-xs cursor-pointer"
                >
                  Top Up ৳{shortfall}
                </button>
              )}
            </div>
          )}

          {panelStatus !== 'safe' && (
            <div className="p-2.5 rounded-xl bg-amber-950/40 border border-amber-500/30 text-amber-200 text-[11px] flex items-center gap-2">
              {panelStatus === 'maintenance' ? <Wrench className="w-3.5 h-3.5 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
              <span>{game.panelStatusNote || 'Check live status notes in full specs before ordering.'}</span>
            </div>
          )}
        </div>

        {/* Sticky Footer CTA */}
        <div className="p-4 sm:px-5 bg-[#080D1B] border-t border-[#18233F] flex items-center gap-3 shrink-0 safe-area-bottom">
          <div className="min-w-0">
            <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Total</span>
            <span className="font-mono-num text-xl font-black text-[#00F0FF]">৳{totalPrice}</span>
          </div>

          {paymentMethod === 'wallet' && shortfall > 0 ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onTopUpShortfall(shortfall);
              }}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#04101E] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Zap className="w-4 h-4" />
              <span>Add Shortfall ৳{shortfall}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirmQuickBuy}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#00D8F5] hover:bg-[#3CE9FF] text-[#04101E] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_8px_22px_rgba(0,216,245,0.28)] cursor-pointer transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{paymentMethod === 'wallet' ? 'Instant Wallet Checkout' : 'Proceed to QR Pay'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
