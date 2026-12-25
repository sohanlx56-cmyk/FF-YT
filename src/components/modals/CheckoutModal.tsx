import React, { useState, useRef } from 'react';
import { Game, TopUpPackage, PaymentMethodType, Order, CouponItem } from '../../types';
import { PAYMENT_METHODS } from '../../config/storeCatalog';
import {
  X,
  Copy,
  Check,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Wallet,
  Lock,
  ArrowRight,
  Tag,
  Key,
  Hash,
  Phone,
  ExternalLink
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useOrder } from '../../context/OrderContext';
import { useAdmin } from '../../context/AdminContext';
import { checkPackagePurchaseEligibility } from '../../utils/pricingAndStock';
import { extractOrderKeys } from '../../utils/keyStockEngine';
import { convertBdtToInr, parseAndFormatInrAmount } from '../../utils/payhub';
import { getOfficialPaymentLogo } from '../../utils/paymentLogos';
import { auth } from '../../config/firebase';

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderData: {
    game: Game;
    selectedPackage: TopUpPackage;
    quantity: number;
    totalPrice: number;
    fields: Record<string, string>;
    paymentMethod: PaymentMethodType;
  } | null;
  onOrderCompleted: (order: Order, targetTab?: 'my-orders' | 'my-keys') => void;
  onOpenMyKeys: () => void;
  onOpenTrackOrder: (orderId: string) => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  orderData,
  onOrderCompleted,
  onOpenMyKeys,
  onOpenTrackOrder
}) => {
  const { user } = useAuth();
  const { createOrder, initiatePayhubOrder, showToast } = useOrder();
  const { paymentMethods: adminPaymentMethods, coupons, incrementCouponUsage, siteSettings, products } = useAdmin();

  const initialPaymentMethod = orderData?.paymentMethod || 'bkash';
  const totalPrice = orderData?.totalPrice || 0;

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>(initialPaymentMethod);
  const customerName = user?.displayName || user?.name || 'Customer';
  const customerEmail = user?.email || '';
  const [transactionReference, setTransactionReference] = useState<string>('');
  const [senderPhone, setSenderPhone] = useState<string>(user?.whatsapp || user?.phone || '');
  const [copiedNumber, setCopiedNumber] = useState(false);
  const [copiedKeyIdx, setCopiedKeyIdx] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [inrAmountInput, setInrAmountInput] = useState<string>('');

  const submittingLockRef = useRef(false);
  const clientRequestIdRef = useRef<string>('');

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponItem | null>(null);
  const [couponError, setCouponError] = useState('');
  const [bongopayEnabled, setBongopayEnabled] = useState<boolean>(false);
  const [bongopayChecked, setBongopayChecked] = useState<boolean>(false);
  const [useManualTrx, setUseManualTrx] = useState<boolean>(false);

  React.useEffect(() => {
    if (isOpen) {
      setPaymentMethod(initialPaymentMethod);
      setErrorMessage('');
      setTransactionReference('');
      setSenderPhone(user?.whatsapp || user?.phone || '');
      setIsSubmitting(false);
      setCompletedOrder(null);
      setCouponInput('');
      setAppliedCoupon(null);
      setCouponError('');
      setInrAmountInput('');
      setUseManualTrx(false);
      submittingLockRef.current = false;
      clientRequestIdRef.current = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
      fetch('/api/bongopay/config')
        .then((r) => r.json())
        .then((d: { enabled?: boolean }) => {
          setBongopayEnabled(Boolean(d?.enabled));
          setBongopayChecked(true);
        })
        .catch(() => {
          setBongopayEnabled(false);
          setBongopayChecked(true);
        });
    }
  }, [initialPaymentMethod, isOpen, user?.whatsapp, user?.phone]);

  const discountAmount = React.useMemo(() => {
    if (!appliedCoupon || !totalPrice) return 0;
    const rawDiscount = Math.floor((totalPrice * appliedCoupon.discountPercent) / 100);
    const capped = appliedCoupon.maxDiscountBdt ? Math.min(rawDiscount, appliedCoupon.maxDiscountBdt) : rawDiscount;
    return Math.min(capped, Math.max(0, totalPrice - 1));
  }, [appliedCoupon, totalPrice]);

  if (!isOpen || !orderData) return null;

  const { game, selectedPackage, quantity, fields } = orderData;

  const activeMethods = adminPaymentMethods && adminPaymentMethods.length > 0 ? adminPaymentMethods : PAYMENT_METHODS;
  const selectedMethodConfig = activeMethods.find((m) => m.id === paymentMethod) || activeMethods[1] || PAYMENT_METHODS[1];
  const isWallet = paymentMethod === 'wallet';
  const isPayhubInr = paymentMethod === 'payhub' && !bongopayEnabled;
  const isBongoPayAuto = !isWallet && !useManualTrx && paymentMethod !== 'binance' && !isPayhubInr;
  const userBalance = user?.walletBalance ?? user?.balance ?? 0;

  const brandName = `${siteSettings.brandPrefix || '2XE'}${siteSettings.brandHighlight || 'SHOP'}`;
  const finalPayable = Math.max(1, totalPrice - discountAmount);
  const hasSufficientWallet = userBalance >= finalPayable;
  const inrToBdtRate = selectedMethodConfig?.inrToBdtRate && selectedMethodConfig.inrToBdtRate > 0 ? selectedMethodConfig.inrToBdtRate : 1.4;
  const requiredInr = convertBdtToInr(finalPayable, inrToBdtRate);
  const activeInrDisplay = inrAmountInput.trim() || requiredInr.formatted;

  const handleApplyCoupon = () => {
    setCouponError('');
    const codeClean = couponInput.trim().toUpperCase();
    if (!codeClean) {
      setCouponError('Enter a promo code');
      return;
    }
    const found = coupons.find(c => c.code.toUpperCase() === codeClean && c.active);
    if (!found) {
      setCouponError('Invalid or expired promo code');
      setAppliedCoupon(null);
      return;
    }
    if (found.minOrderAmount && totalPrice < found.minOrderAmount) {
      setCouponError(`Minimum order ৳${found.minOrderAmount} required for this code`);
      setAppliedCoupon(null);
      return;
    }
    if (found.expiresAt && new Date(found.expiresAt).getTime() < Date.now()) {
      setCouponError('This promo code has expired');
      setAppliedCoupon(null);
      return;
    }
    setAppliedCoupon(found);
    showToast('success', 'Promo Code Applied!', `Saved ${found.discountPercent}% with ${found.code}`);
  };

  const copyToClipboard = (text: string, keyIdx?: number) => {
    navigator.clipboard.writeText(text);
    if (typeof keyIdx === 'number') {
      setCopiedKeyIdx(keyIdx);
      setTimeout(() => setCopiedKeyIdx(null), 1800);
    } else {
      setCopiedNumber(true);
      setTimeout(() => setCopiedNumber(false), 2000);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingLockRef.current || isSubmitting) return;
    setErrorMessage('');

    if (!user?.uid) {
      const err = 'Please log in or register first so your order and license keys are securely tied to your account.';
      setErrorMessage(err);
      showToast('warning', 'Login Required', err);
      return;
    }

    const liveProd = products.find(p => p.id === game.id) || game;
    const livePkg = liveProd.packages?.find(pk => pk.id === selectedPackage.id) || selectedPackage;
    const stockCheck = checkPackagePurchaseEligibility(livePkg, quantity, liveProd.productType);
    if (!stockCheck.eligible) {
      const err = stockCheck.reason || 'Stock Out — This package is currently out of stock.';
      setErrorMessage(err);
      showToast('error', 'Stock Out', err);
      return;
    }

    if (isWallet) {
      if (!hasSufficientWallet) {
        const err = `Insufficient wallet balance! Available: ৳${userBalance}, Required: ৳${finalPayable}. Top up your wallet or select bKash / Nagad / Hosted Gateway.`;
        setErrorMessage(err);
        showToast('error', 'Insufficient Balance', err);
        return;
      }
    } else if (isPayhubInr) {
      const parsedInr = parseAndFormatInrAmount(activeInrDisplay);
      if (!parsedInr.ok) {
        setErrorMessage(parsedInr.error);
        showToast('warning', 'Invalid INR Amount', parsedInr.error);
        return;
      }
      if (parsedInr.numeric + 0.01 < requiredInr.numeric) {
        const err = `Minimum INR required for this order is ₹${requiredInr.formatted} (৳${finalPayable} BDT).`;
        setErrorMessage(err);
        showToast('warning', 'Amount Too Low', err);
        return;
      }
    } else if (isBongoPayAuto) {
      // No TrxID or sender phone needed — redirected to FF YT / BongoPay hosted checkout
    } else {
      const cleanTrx = transactionReference.trim();
      if (!cleanTrx || cleanTrx.length < 4) {
        const err = 'Please enter a valid Transaction ID (TrxID / UTR) from your payment receipt (minimum 4 characters).';
        setErrorMessage(err);
        showToast('warning', 'Transaction ID Required', err);
        return;
      }
    }

    submittingLockRef.current = true;
    setIsSubmitting(true);

    try {
      if (isBongoPayAuto) {
        const reqToken =
          clientRequestIdRef.current || `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        const currentUserToken = await auth?.currentUser?.getIdToken().catch(() => '');
        if (currentUserToken) {
          headers.Authorization = `Bearer ${currentUserToken}`;
        }
        const res = await fetch('/api/bongopay/create-payment', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            amount: finalPayable,
            currency: 'BDT',
            kind: 'order',
            gameId: game.id,
            packageId: selectedPackage.id,
            duration: selectedPackage.duration,
            quantity,
            order_id: `FFYT-${reqToken.slice(0, 12).toUpperCase()}`,
            customerName,
            description: `${game.name} — ${selectedPackage.name} (x${quantity})`,
            paymentMethod,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          checkout_url?: string;
          message?: string;
        };
        if (res.ok && data.ok && data.checkout_url) {
          if (appliedCoupon) {
            incrementCouponUsage(appliedCoupon.code);
          }
          showToast('info', 'Opening FF YT / BongoPay Checkout...', `Complete ৳${finalPayable} payment securely.`);
          window.location.assign(data.checkout_url);
          return;
        }
        const err =
          data.message ||
          'Add BONGOPAY_API_KEY in Vercel Environment Variables to enable instant auto checkout.';
        setErrorMessage(err);
        showToast('error', 'Auto Checkout Not Ready', err);
        return;
      }

      if (isPayhubInr) {
        const reqToken =
          clientRequestIdRef.current || `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;

        const payhubRes = await initiatePayhubOrder({
          clientRequestId: reqToken,
          gameId: game.id,
          gameName: game.name,
          packageId: selectedPackage.id,
          packageName: selectedPackage.name,
          duration: selectedPackage.duration,
          productType: game.productType,
          unitPrice: selectedPackage.price,
          quantity,
          totalPrice: finalPayable,
          couponCode: appliedCoupon?.code,
          discountAmount: discountAmount > 0 ? discountAmount : undefined,
          playerId: fields['playerId'] || fields['whatsapp'] || 'UID-DIRECT',
          serverId: fields['serverId'],
          customerName,
          customerEmail,
          amountInr: activeInrDisplay,
          inrToBdtRate
        });

        if (payhubRes.success && payhubRes.payment_url) {
          if (appliedCoupon) {
            incrementCouponUsage(appliedCoupon.code);
          }
          showToast('info', 'Redirecting to PayHub UPI / Paytm...', `Completing ₹${activeInrDisplay} INR checkout.`);
          window.location.assign(payhubRes.payment_url);
          return;
        }

        const err = payhubRes.error || 'Failed to initiate UPI / Paytm payment.';
        setErrorMessage(err);
        showToast('error', 'PayHub Error', err);
        return;
      }

      const reqToken =
        clientRequestIdRef.current || `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;

      const orderPromise = createOrder({
        clientRequestId: reqToken,
        gameId: game.id,
        gameName: game.name,
        packageId: selectedPackage.id,
        packageName: selectedPackage.name,
        duration: selectedPackage.duration,
        productType: game.productType,
        unitPrice: selectedPackage.price,
        quantity,
        totalPrice: finalPayable,
        couponCode: appliedCoupon?.code,
        discountAmount: discountAmount > 0 ? discountAmount : undefined,
        playerId: fields['playerId'] || fields['whatsapp'] || 'UID-DIRECT',
        serverId: fields['serverId'],
        customerName,
        customerEmail,
        paymentMethod,
        senderPhone: isWallet ? undefined : senderPhone.trim() || undefined,
        transactionReference: isWallet ? undefined : transactionReference.trim().toUpperCase(),
      });

      const timeoutPromise = new Promise<{ success: boolean; error?: string }>((resolve) =>
        setTimeout(() => resolve({ success: false, error: 'Request timed out. Please check your connection and retry.' }), 18000)
      );

      const res = (await Promise.race([orderPromise, timeoutPromise])) as {
        success: boolean;
        order?: Order;
        error?: string;
      };

      if (res.success && res.order) {
        if (appliedCoupon) {
          incrementCouponUsage(appliedCoupon.code);
        }

        clientRequestIdRef.current = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;

        if (res.order.paymentMethod === 'wallet' || res.order.orderStatus === 'Completed') {
          setCompletedOrder(res.order);
        } else {
          onClose();
          onOrderCompleted(res.order, 'my-orders');
        }
      } else {
        const err = res.error || 'Failed to submit order. Please try again.';
        setErrorMessage(err);
        showToast('error', 'Order Failed', err);
      }
    } catch (err: any) {
      console.error('[Submit Order Error]:', err);
      const errTxt = err?.message || 'Unexpected error placing order. Please try again.';
      setErrorMessage(errTxt);
      showToast('error', 'Payment Failed!', errTxt);
    } finally {
      submittingLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const completedKeys = completedOrder ? extractOrderKeys(completedOrder) : [];
  const selectedLogo = getOfficialPaymentLogo(selectedMethodConfig.id);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Checkout"
    >
      <div className="relative w-full max-w-xl max-h-[92dvh] flex flex-col bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-600 via-sky-500 to-emerald-500 z-10" />

        {/* Header */}
        <div className="px-5 py-4 sm:px-6 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                {completedOrder ? 'Wallet Order Completed' : 'Complete Payment & Order'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {brandName} Secure Checkout • BDT (৳)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="p-1.5 text-slate-400 hover:text-slate-800 rounded-xl hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        {completedOrder ? (
          <div className="p-5 sm:p-7 space-y-5 text-center overflow-y-auto flex-1">
            <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div>
              <div className="flex items-center justify-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                  PAID
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-bold">
                  DELIVERED
                </span>
              </div>
              <h2 className="text-2xl font-black text-slate-900 mt-1 font-mono">
                Order {completedOrder.orderId}
              </h2>
              <p className="text-xs text-slate-600 mt-1.5 max-w-md mx-auto leading-relaxed">
                Paid instantly from your Wallet Balance. Your license key{completedKeys.length > 1 ? 's are' : ' is'} delivered immediately!
              </p>
            </div>

            {completedKeys.length > 0 && (
              <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-2xl text-left space-y-2.5">
                <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5" />
                  <span>Your Delivered License Key{completedKeys.length > 1 ? `s (${completedKeys.length})` : ''}</span>
                </span>
                <div className="space-y-2">
                  {completedKeys.map((code, idx) => (
                    <div
                      key={`${code}-${idx}`}
                      className="flex items-center justify-between gap-2 bg-white px-3.5 py-2.5 rounded-xl border border-emerald-200 font-mono text-sm text-emerald-700 font-bold"
                    >
                      <span className="break-all select-all">{code}</span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(code, idx)}
                        aria-label={`Copy license key ${idx + 1}`}
                        className="p-1.5 text-slate-400 hover:text-emerald-700 rounded transition-colors cursor-pointer shrink-0"
                      >
                        {copiedKeyIdx === idx ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-600">
                  Saved permanently inside <strong>My Orders</strong> and <strong>My Keys</strong>.
                </p>
              </div>
            )}

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-left text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Product</span>
                <span className="text-slate-900 font-semibold">{completedOrder.gameName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Package</span>
                <span className="text-slate-900 font-semibold">{completedOrder.packageName} (x{completedOrder.quantity})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Deducted</span>
                <span className="text-emerald-700 font-black text-sm tabular-nums">৳{completedOrder.totalPrice}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Order Status</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px]">
                  Completed
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOrderCompleted(completedOrder, 'my-orders');
                }}
                className="py-3 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>View My Orders</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMyKeys();
                }}
                className="py-3 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors cursor-pointer"
              >
                Open My Keys
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTrackOrder(completedOrder.orderId);
                }}
                className="py-3 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition-colors cursor-pointer"
              >
                Receipt / Track
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmitOrder} className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
            {/* Order Brief Box */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-center justify-between text-xs">
              <div>
                <p className="text-slate-500 text-[11px]">Selected Item</p>
                <h4 className="font-extrabold text-slate-900 text-sm">{game.name}</h4>
                <p className="text-blue-700 font-semibold">
                  {selectedPackage.name} {selectedPackage.duration ? `(${selectedPackage.duration})` : ''} (x{quantity})
                </p>
              </div>
              <div className="text-right">
                <p className="text-slate-500 text-[11px]">Total Payable (BDT)</p>
                {discountAmount > 0 && (
                  <span className="text-[11px] text-slate-400 line-through mr-1.5 tabular-nums">৳{totalPrice}</span>
                )}
                <div className="text-xl font-black text-emerald-700 tabular-nums">৳{finalPayable}</div>
              </div>
            </div>

            {/* Promo Coupon Code Box */}
            {coupons.some(c => c.active) && (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-amber-500" />
                    <span>Have a Promo / Coupon Code?</span>
                  </span>
                  {appliedCoupon && (
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedCoupon(null);
                        setCouponInput('');
                      }}
                      className="text-[10px] text-rose-600 hover:underline font-semibold cursor-pointer"
                    >
                      Remove ({appliedCoupon.code})
                    </button>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Enter promo code (e.g. EID20)"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 font-mono text-xs uppercase focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs whitespace-nowrap transition-colors cursor-pointer"
                  >
                    Apply Code
                  </button>
                </div>

                {couponError && <p className="text-[11px] text-rose-600">{couponError}</p>}
                {!appliedCoupon && coupons.some((c) => c.active && (!c.minOrderAmount || totalPrice >= c.minOrderAmount)) && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[10px] text-slate-500">Available:</span>
                    {coupons
                      .filter(
                        (c) =>
                          c.active &&
                          (!c.minOrderAmount || totalPrice >= c.minOrderAmount) &&
                          (!c.expiresAt || new Date(c.expiresAt).getTime() >= Date.now())
                      )
                      .slice(0, 3)
                      .map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setCouponInput(c.code.toUpperCase());
                            setAppliedCoupon(c);
                            setCouponError('');
                            showToast('success', 'Promo Code Applied!', `Saved ${c.discountPercent}% with ${c.code}`);
                          }}
                          className="px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-800 font-mono text-[10px] font-bold cursor-pointer transition-colors"
                        >
                          {c.code} (-{c.discountPercent}%)
                        </button>
                      ))}
                  </div>
                )}
                {appliedCoupon && (
                  <p className="text-[11px] text-emerald-700 font-semibold">
                    ✓ {appliedCoupon.code} applied ({appliedCoupon.discountPercent}% OFF) — You saved ৳{discountAmount}!
                  </p>
                )}
              </div>
            )}

            {/* Payment Method Selector with Official Logos */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-2">
                Select Payment Method
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {activeMethods.filter((m) => m.enabled !== false).map((method) => {
                  const logoUrl = getOfficialPaymentLogo(method.id);
                  const isSelected = paymentMethod === method.id;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => {
                        setPaymentMethod(method.id);
                        setErrorMessage('');
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all text-xs font-bold flex items-center gap-2 cursor-pointer ${
                        isSelected
                          ? 'bg-blue-50 border-blue-600 text-blue-800 ring-1 ring-blue-500/40'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt={method.name}
                          className="w-6 h-6 rounded-md object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <span className="w-6 h-6 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
                          <Wallet className="w-3.5 h-3.5" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <span className="truncate block leading-tight">
                          {method.id === 'wallet'
                            ? 'Wallet'
                            : method.id === 'payhub'
                            ? 'UPI / Paytm'
                            : method.id === 'upi'
                            ? 'Direct UPI'
                            : method.name.split(' ')[0]}
                        </span>
                        {method.id === 'wallet' && (
                          <span className="text-[10px] text-emerald-700 font-bold tabular-nums">৳{userBalance}</span>
                        )}
                        {method.id === 'payhub' && (
                          <span className="text-[10px] text-blue-600 font-bold tabular-nums">₹{requiredInr.formatted}</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {isWallet ? (
              <div
                className={`p-4 rounded-2xl border text-xs space-y-2 ${
                  hasSufficientWallet
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-rose-50 border-rose-200'
                }`}
              >
                <div className={`flex items-center gap-2 font-bold ${hasSufficientWallet ? 'text-emerald-800' : 'text-rose-700'}`}>
                  <Wallet className="w-4 h-4" />
                  <span>{hasSufficientWallet ? 'Instant Wallet Pay & Auto Delivery' : 'Insufficient Wallet Balance'}</span>
                </div>
                <p className="text-slate-700 leading-relaxed">
                  {hasSufficientWallet ? (
                    <>
                      Total of <strong className="text-emerald-700 tabular-nums">৳{finalPayable}</strong> will be deducted from your wallet (<strong className="text-slate-900 tabular-nums">৳{userBalance}</strong>) and your license key will be delivered instantly with zero waiting.
                    </>
                  ) : (
                    <>
                      Your wallet balance is <strong className="text-rose-700 tabular-nums">৳{userBalance}</strong>, which is short by <strong className="text-slate-900 tabular-nums">৳{finalPayable - userBalance}</strong>. Add funds or choose bKash / Nagad / UPI / Paytm above.
                    </>
                  )}
                </p>
              </div>
            ) : isPayhubInr ? (
              <div className="p-4 sm:p-5 rounded-2xl bg-blue-50/50 border border-blue-200 text-xs space-y-4">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-blue-100">
                  <div className="flex items-center gap-2.5">
                    {selectedLogo && (
                      <img
                        src={selectedLogo}
                        alt="UPI / Paytm"
                        className="w-10 h-10 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
                      />
                    )}
                    <div>
                      <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 mb-0.5">
                        <ExternalLink className="w-3 h-3" />
                        <span>Hosted Gateway Redirect</span>
                      </span>
                      <h4 className="text-sm font-extrabold text-slate-900">UPI / Paytm / Online Gateway (INR)</h4>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[10px] text-slate-500 block">1 INR = ৳{inrToBdtRate}</span>
                    <span className="text-base font-black text-emerald-700 font-mono">₹{activeInrDisplay}</span>
                  </div>
                </div>

                <div>
                  <label htmlFor="checkout-inr-amount" className="block text-xs font-bold text-slate-800 mb-1.5">
                    Payable Amount in INR (min ₹{requiredInr.formatted})
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-black text-blue-600">₹</span>
                    <input
                      id="checkout-inr-amount"
                      type="number"
                      step="0.01"
                      min={requiredInr.numeric}
                      max="100000"
                      value={inrAmountInput === '' ? requiredInr.formatted : inrAmountInput}
                      onChange={(e) => setInrAmountInput(e.target.value)}
                      className="w-full pl-8 pr-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 font-mono text-sm font-bold focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <p className="text-[11px] text-slate-600 mt-2 leading-relaxed">
                    Redirects you to the secure hosted gateway to pay via UPI, Paytm, GPay, or PhonePe and verifies status automatically on return.
                  </p>
                </div>
              </div>
            ) : isBongoPayAuto ? (
              <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-emerald-200/70">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {selectedLogo ? (
                      <img
                        src={selectedLogo}
                        alt={selectedMethodConfig.name}
                        className="w-10 h-10 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
                      />
                    ) : (
                      <span className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                        <ExternalLink className="w-5 h-5" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 mb-0.5">
                        <ShieldCheck className="w-3 h-3" />
                        <span>Auto Payment Gateway</span>
                      </span>
                      <h4 className="text-sm font-extrabold text-slate-900 truncate">
                        {selectedMethodConfig.name} via BongoPay
                      </h4>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[10px] text-slate-500 block">Payable</span>
                    <span className="text-base font-black text-emerald-700 tabular-nums">৳{finalPayable}</span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-700 leading-relaxed">
                  {bongopayEnabled ? (
                    <>
                      No TrxID or phone number needed! Click the button below to open your secure hosted <strong>FF YT / BongoPay</strong> checkout page for <strong>৳{finalPayable}</strong>.
                    </>
                  ) : bongopayChecked ? (
                    <>
                      Auto-checkout connects directly to <strong>bongopay-nu.vercel.app</strong>. Admin: add <code className="px-1.5 py-0.5 rounded bg-white border border-emerald-200 font-mono text-[10px] font-bold">BONGOPAY_API_KEY</code> in <strong>Vercel Environment Variables</strong> to turn on instant payment redirect.
                    </>
                  ) : (
                    'Checking auto payment gateway status...'
                  )}
                </p>

                <button
                  type="button"
                  onClick={() => setUseManualTrx(true)}
                  className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  Or enter manual TrxID instead →
                </button>
              </div>
            ) : (
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    {selectedLogo ? (
                      <img
                        src={selectedLogo}
                        alt={selectedMethodConfig.name}
                        className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <span className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
                        <Wallet className="w-5 h-5" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold uppercase tracking-wider inline-block mb-1">
                        Instant TrxID Verification
                      </span>
                      <h4 className="text-sm font-extrabold text-slate-900 truncate">
                        {selectedMethodConfig.name} ({selectedMethodConfig.accountType})
                      </h4>
                      <p className="text-xs text-slate-600 font-mono mt-0.5">
                        Account: <strong className="text-blue-700 select-all">{selectedMethodConfig.accountNumber}</strong>
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => copyToClipboard(selectedMethodConfig.accountNumber)}
                    className="btn-tactile inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-xs font-bold cursor-pointer shrink-0"
                  >
                    {copiedNumber ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedNumber ? 'Copied' : 'Copy Number'}</span>
                  </button>
                </div>

                <div className="text-[11px] text-slate-700 space-y-1 leading-relaxed bg-white p-3 rounded-xl border border-slate-200">
                  <p className="font-bold text-slate-900">Quick TrxID Steps (No Screenshot Needed):</p>
                  <p>1. Send <strong className="text-emerald-700 tabular-nums">৳{finalPayable}</strong> to <strong className="font-mono text-slate-900">{selectedMethodConfig.accountNumber}</strong> via <strong>{selectedMethodConfig.name}</strong>.</p>
                  <p>2. Paste your exact <strong>Transaction ID (TrxID / UTR)</strong> below and submit.</p>
                  <p className="text-blue-700 font-semibold">3. Track live status in My Orders — key unlocks right after verification.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="checkout-trx-id" className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                      <Hash className="w-3.5 h-3.5 text-blue-600" />
                      <span>Transaction ID / TrxID <span className="text-rose-500">*</span></span>
                    </label>
                    <input
                      id="checkout-trx-id"
                      type="text"
                      required
                      minLength={4}
                      placeholder="e.g. BKH89A42C1 or UTR123456"
                      value={transactionReference}
                      onChange={(e) => setTransactionReference(e.target.value.toUpperCase())}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 font-mono text-xs uppercase placeholder-slate-400 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label htmlFor="checkout-sender-phone" className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Sender Number / UPI (Optional)</span>
                    </label>
                    <input
                      id="checkout-sender-phone"
                      type="text"
                      placeholder="e.g. 017XXXXXXXX"
                      value={senderPhone}
                      onChange={(e) => setSenderPhone(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 font-mono text-xs placeholder-slate-400 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>
            )}

            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2 font-medium">
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="text-[11px] text-slate-500 flex items-center gap-1.5 pt-1">
              <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>
                {isWallet
                  ? 'Wallet orders confirm atomically and deliver your license key immediately.'
                  : isBongoPayAuto
                  ? 'Redirects directly to FF YT / BongoPay hosted checkout (no TrxID box needed).'
                  : isPayhubInr
                  ? 'Redirects to hosted gateway and verifies status automatically on return.'
                  : 'Transaction ID is verified against duplicates before Admin key approval.'}
              </span>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || (isWallet && !hasSufficientWallet) || (isBongoPayAuto && !bongopayEnabled)}
              className="btn-tactile w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm sm:text-base tracking-wide uppercase shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <span>
                  {isWallet
                    ? 'Completing Wallet Order...'
                    : isBongoPayAuto
                    ? 'Opening BongoPay Checkout...'
                    : isPayhubInr
                    ? 'Redirecting to Hosted Gateway...'
                    : 'Submitting Transaction ID...'}
                </span>
              ) : isWallet ? (
                <span>Pay & Unlock Instant Key (৳{finalPayable})</span>
              ) : isBongoPayAuto ? (
                <span className="flex items-center gap-2">
                  <span>{bongopayEnabled ? `Pay ৳${finalPayable} via BongoPay` : 'Connect BONGOPAY_API_KEY in Secrets'}</span>
                  {bongopayEnabled && <ArrowRight className="w-4 h-4" />}
                </span>
              ) : isPayhubInr ? (
                <span>Proceed to Hosted Gateway (₹{activeInrDisplay})</span>
              ) : (
                <span>Verify TrxID & Place Order (৳{finalPayable})</span>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
