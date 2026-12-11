import React, { useState, useRef } from 'react';
import { Game, TopUpPackage, PaymentMethodType, Order, CouponItem } from '../../types';
import { PAYMENT_METHODS } from '../../data/mockData';
import { 
  X, 
  Copy, 
  Check, 
  ShieldCheck, 
  AlertTriangle, 
  CheckCircle2, 
  Wallet, 
  Upload, 
  Lock,
  ArrowRight,
  QrCode,
  Tag,
  Key,
  Hash
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useOrder } from '../../context/OrderContext';
import { useAdmin } from '../../context/AdminContext';
import { compressImage } from '../../utils/imageCompressor';
import { checkPackagePurchaseEligibility } from '../../utils/pricingAndStock';
import { extractOrderKeys } from '../../utils/keyStockEngine';
import { convertBdtToInr, parseAndFormatInrAmount } from '../../utils/payhub';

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
  const [paymentScreenshot, setPaymentScreenshot] = useState<string>('');
  const [screenshotFileName, setScreenshotFileName] = useState<string>('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [copiedNumber, setCopiedNumber] = useState(false);
  const [copiedKeyIdx, setCopiedKeyIdx] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [inrAmountInput, setInrAmountInput] = useState<string>('');

  // Synchronous double-click lock + stable per-checkout idempotency token
  const submittingLockRef = useRef(false);
  const clientRequestIdRef = useRef<string>('');

  // Coupon state
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponItem | null>(null);
  const [couponError, setCouponError] = useState('');

  React.useEffect(() => {
    if (isOpen) {
      setPaymentMethod(initialPaymentMethod);
      setErrorMessage('');
      setTransactionReference('');
      setPaymentScreenshot('');
      setScreenshotFileName('');
      setScreenshotFile(null);
      setIsCompressing(false);
      setIsSubmitting(false);
      setCompletedOrder(null);
      setCouponInput('');
      setAppliedCoupon(null);
      setCouponError('');
      setInrAmountInput('');
      submittingLockRef.current = false;
      clientRequestIdRef.current = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    }
  }, [initialPaymentMethod, isOpen]);

  // Calculate discount from applied coupon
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
  const isPayhubInr = paymentMethod === 'payhub';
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

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      const err = 'Please select a valid image file (PNG, JPG, or WEBP).';
      setErrorMessage(err);
      showToast('warning', 'Invalid File Type!', err);
      return;
    }

    setScreenshotFile(file);
    setScreenshotFileName(file.name);
    setErrorMessage('');
    setIsCompressing(true);

    try {
      const compressed = await compressImage(file, 760, 760, 0.68);
      setPaymentScreenshot(compressed);
      showToast('info', 'Screenshot Attached', 'Your payment receipt is compressed and ready to submit.');
    } catch (err: any) {
      const errMsg = err?.message || 'Could not process this image. Please try another screenshot.';
      setErrorMessage(errMsg);
      setPaymentScreenshot('');
      setScreenshotFile(null);
      showToast('error', 'Image Error', errMsg);
    } finally {
      setIsCompressing(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingLockRef.current || isSubmitting || isCompressing) return;
    setErrorMessage('');

    if (!user?.uid) {
      const err = 'Please log in or register first so your order and license keys are securely tied to your account.';
      setErrorMessage(err);
      showToast('warning', 'Login Required', err);
      return;
    }

    // Validate live package stock before processing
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
        const err = `Insufficient wallet balance! Available: ৳${userBalance}, Required: ৳${finalPayable}. Top up your wallet or select bKash/Nagad QR.`;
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
    } else {
      const cleanTrx = transactionReference.trim();
      if (!cleanTrx || cleanTrx.length < 4) {
        const err = 'Please enter a valid Transaction ID (TrxID / UTR) from your payment receipt.';
        setErrorMessage(err);
        showToast('warning', 'Transaction ID Required', err);
        return;
      }
      if (!paymentScreenshot && !screenshotFile) {
        const err = 'Please upload a payment screenshot before submitting!';
        setErrorMessage(err);
        showToast('warning', 'Please Upload a Payment Screenshot!', 'Attach your transaction screenshot to proceed.');
        return;
      }
    }

    submittingLockRef.current = true;
    setIsSubmitting(true);

    try {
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

      let finalScreenshotPayload = paymentScreenshot;

      if (!isWallet && screenshotFile && (!finalScreenshotPayload || finalScreenshotPayload.length > 280_000)) {
        finalScreenshotPayload = await compressImage(screenshotFile, 720, 720, 0.62);
      }

      if (!isWallet && !finalScreenshotPayload) {
        throw new Error('Could not read payment screenshot. Please select the image again.');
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
        transactionReference: isWallet ? undefined : transactionReference.trim().toUpperCase(),
        paymentScreenshot: isWallet ? undefined : finalScreenshotPayload,
        screenshotName: isWallet ? undefined : screenshotFileName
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

        // Rotate clientRequestId so any future purchase gets a fresh ID
        clientRequestIdRef.current = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;

        if (res.order.paymentMethod === 'wallet' || res.order.orderStatus === 'Completed') {
          // Instant wallet order: show immediate delivered key(s) & completed receipt
          setCompletedOrder(res.order);
        } else {
          // Manual QR / verification order: close & open My Orders -> Verification tab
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Checkout"
    >
      <div className="relative w-full max-w-xl max-h-[92dvh] flex flex-col bg-gradient-to-b from-[#131a38] via-[#0e142c] to-[#090d20] border-2 border-cyan-500/30 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.8),0_0_35px_rgba(0,240,255,0.15)] overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_12px_rgba(0,240,255,0.8)] z-10" />
        
        {/* Header */}
        <div className="px-5 py-4 sm:px-6 bg-[#0c1020] border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-600/20 text-cyan-400 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                {completedOrder ? 'Wallet Order Completed' : 'Complete Payment & Order'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {brandName} Secure Checkout • BDT (৳)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        {completedOrder ? (
          /* Instant Wallet Order Confirmation View */
          <div className="p-5 sm:p-7 space-y-5 text-center overflow-y-auto flex-1">
            <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div>
              <div className="flex items-center justify-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold">
                  PAID
                </span>
                <span className="px-2.5 py-0.5 rounded-lg bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 text-[11px] font-bold">
                  DELIVERED
                </span>
              </div>
              <h2 className="text-2xl font-black text-white mt-1 font-mono">
                Order {completedOrder.orderId}
              </h2>
              <p className="text-xs text-slate-300 mt-1.5 max-w-md mx-auto leading-relaxed">
                Paid instantly from your Wallet Balance. Your license key{completedKeys.length > 1 ? 's are' : ' is'} delivered immediately!
              </p>
            </div>

            {completedKeys.length > 0 && (
              <div className="p-4 bg-[#090d1a] border border-cyan-500/40 rounded-2xl text-left space-y-2.5">
                <span className="text-[11px] font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5" />
                  <span>Your Delivered License Key{completedKeys.length > 1 ? `s (${completedKeys.length})` : ''}</span>
                </span>
                <div className="space-y-2">
                  {completedKeys.map((code, idx) => (
                    <div
                      key={`${code}-${idx}`}
                      className="flex items-center justify-between gap-2 bg-black/60 px-3.5 py-2.5 rounded-xl border border-slate-700 font-mono text-sm text-emerald-400 font-bold"
                    >
                      <span className="break-all select-all">{code}</span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(code, idx)}
                        aria-label={`Copy license key ${idx + 1}`}
                        className="p-1.5 text-slate-400 hover:text-white rounded transition-colors cursor-pointer shrink-0"
                      >
                        {copiedKeyIdx === idx ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400">
                  Saved permanently inside <strong>My Orders</strong> and <strong>My Keys</strong>.
                </p>
              </div>
            )}

            <div className="bg-[#090d1a] border border-slate-800 rounded-2xl p-4 text-left text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-400">Product</span>
                <span className="text-white font-semibold">{completedOrder.gameName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Package</span>
                <span className="text-white font-semibold">{completedOrder.packageName} (x{completedOrder.quantity})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Total Deducted</span>
                <span className="text-emerald-400 font-black text-sm tabular-nums">৳{completedOrder.totalPrice}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Order Status</span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold text-[11px]">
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
                className="py-3 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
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
                className="py-3 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors cursor-pointer"
              >
                Open My Keys
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTrackOrder(completedOrder.orderId);
                }}
                className="py-3 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition-colors cursor-pointer"
              >
                Receipt / Track
              </button>
            </div>
          </div>
        ) : (
          /* Checkout Submission Form */
          <form onSubmit={handleSubmitOrder} className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
            
            {/* Order Brief Box */}
            <div className="bg-[#090d1a] border border-slate-800 rounded-2xl p-4 flex items-center justify-between text-xs">
              <div>
                <p className="text-slate-400 text-[11px]">Selected Item</p>
                <h4 className="font-bold text-white text-sm">{game.name}</h4>
                <p className="text-cyan-300 font-medium">
                  {selectedPackage.name} {selectedPackage.duration ? `(${selectedPackage.duration})` : ''} (x{quantity})
                </p>
              </div>
              <div className="text-right">
                <p className="text-slate-400 text-[11px]">Total Payable (BDT)</p>
                {discountAmount > 0 && (
                  <span className="text-[11px] text-slate-500 line-through mr-1.5 tabular-nums">৳{totalPrice}</span>
                )}
                <div className="text-xl font-black text-emerald-400 tabular-nums">৳{finalPayable}</div>
              </div>
            </div>

            {/* Promo Coupon Code Box */}
            {coupons.some(c => c.active) && (
              <div className="bg-[#090d1a] border border-slate-800 rounded-2xl p-3 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-amber-400" />
                    <span>Have a Promo / Coupon Code?</span>
                  </span>
                  {appliedCoupon && (
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedCoupon(null);
                        setCouponInput('');
                      }}
                      className="text-[10px] text-rose-400 hover:underline font-semibold cursor-pointer"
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
                    className="flex-1 px-3 py-2 rounded-xl bg-[#0e142c] border border-slate-700 text-white font-mono text-xs uppercase focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    className="px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 font-bold text-xs whitespace-nowrap transition-colors cursor-pointer"
                  >
                    Apply Code
                  </button>
                </div>

                {couponError && <p className="text-[11px] text-rose-400">{couponError}</p>}
                {!appliedCoupon && coupons.some((c) => c.active && (!c.minOrderAmount || totalPrice >= c.minOrderAmount)) && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[10px] text-slate-400">Available:</span>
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
                          className="px-2 py-0.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 font-mono text-[10px] font-bold cursor-pointer transition-colors"
                        >
                          {c.code} (-{c.discountPercent}%)
                        </button>
                      ))}
                  </div>
                )}
                {appliedCoupon && (
                  <p className="text-[11px] text-emerald-400 font-semibold">
                    ✓ {appliedCoupon.code} applied ({appliedCoupon.discountPercent}% OFF) — You saved ৳{discountAmount}!
                  </p>
                )}
              </div>
            )}

            {/* Payment Method Selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-2">
                Select Payment Method
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {activeMethods.filter((m) => m.enabled !== false).map((method) => (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(method.id);
                      setErrorMessage('');
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-all text-xs font-semibold flex items-center justify-between gap-1 cursor-pointer ${
                      paymentMethod === method.id
                        ? 'bg-purple-900/40 border-cyan-400 text-cyan-300 ring-1 ring-cyan-400/50'
                        : 'bg-[#0b0f20] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span className="truncate">
                      {method.id === 'wallet'
                        ? 'Wallet'
                        : method.id === 'payhub'
                        ? 'UPI / Paytm (INR)'
                        : method.id === 'upi'
                        ? 'India UPI QR'
                        : method.name.split(' ')[0]}
                    </span>
                    {method.id === 'wallet' && (
                      <span className="text-[10px] text-emerald-400 font-bold tabular-nums">৳{userBalance}</span>
                    )}
                    {method.id === 'payhub' && (
                      <span className="text-[10px] text-cyan-300 font-bold tabular-nums">₹{requiredInr.formatted}</span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {isWallet ? (
              <div
                className={`p-4 rounded-2xl border text-xs space-y-2 ${
                  hasSufficientWallet
                    ? 'bg-[#0b1424] border-emerald-500/40'
                    : 'bg-rose-950/30 border-rose-500/40'
                }`}
              >
                <div className={`flex items-center gap-2 font-bold ${hasSufficientWallet ? 'text-emerald-400' : 'text-rose-300'}`}>
                  <Wallet className="w-4 h-4" />
                  <span>{hasSufficientWallet ? 'Instant Wallet Pay & Auto Delivery' : 'Insufficient Wallet Balance'}</span>
                </div>
                <p className="text-slate-300 leading-relaxed">
                  {hasSufficientWallet ? (
                    <>
                      Total of <strong className="text-emerald-400 tabular-nums">৳{finalPayable}</strong> will be deducted from your wallet (<strong className="text-white tabular-nums">৳{userBalance}</strong>) and your license key will be delivered instantly with zero waiting.
                    </>
                  ) : (
                    <>
                      Your wallet balance is <strong className="text-rose-300 tabular-nums">৳{userBalance}</strong>, which is short by <strong className="text-white tabular-nums">৳{finalPayable - userBalance}</strong>. Add funds or choose bKash / Nagad / UPI / Paytm above.
                    </>
                  )}
                </p>
              </div>
            ) : isPayhubInr ? (
              <div className="p-4 sm:p-5 rounded-2xl bg-[#0b1222] border border-cyan-500/40 text-xs space-y-4">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
                  <div>
                    <span className="px-2 py-0.5 rounded-lg bg-cyan-500/20 text-cyan-300 text-[10px] font-bold uppercase tracking-wider inline-block mb-1">
                      Automated Indian UPI Gateway
                    </span>
                    <h4 className="text-sm font-bold text-white">UPI / Paytm (INR)</h4>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-400 block">Rate: 1 INR = ৳{inrToBdtRate}</span>
                    <span className="text-base font-black text-emerald-400 font-mono">₹{activeInrDisplay}</span>
                  </div>
                </div>

                <div>
                  <label htmlFor="checkout-inr-amount" className="block text-xs font-bold text-white mb-1.5">
                    Payable Amount in INR (e.g. {requiredInr.formatted})
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-black text-cyan-300">₹</span>
                    <input
                      id="checkout-inr-amount"
                      type="number"
                      step="0.01"
                      min={requiredInr.numeric}
                      max="100000"
                      value={inrAmountInput === '' ? requiredInr.formatted : inrAmountInput}
                      onChange={(e) => setInrAmountInput(e.target.value)}
                      className="w-full pl-8 pr-4 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white font-mono text-sm font-bold focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    No manual screenshot or TrxID needed — pay with GPay, PhonePe, Paytm, or any UPI app and return automatically.
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-4 sm:p-5 rounded-2xl bg-[#0b1222] border border-cyan-500/40 text-xs space-y-4">
                
                {/* Method Name & QR Image */}
                <div className="flex flex-col sm:flex-row items-center gap-4 bg-black/60 p-4 rounded-2xl border border-slate-800">
                  <div className="w-32 h-32 sm:w-36 sm:h-36 bg-white p-2 rounded-2xl shadow-lg shrink-0 flex items-center justify-center">
                    {selectedMethodConfig.qrImage ? (
                      <img
                        src={selectedMethodConfig.qrImage}
                        alt={`${selectedMethodConfig.name} QR Scanner`}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <QrCode className="w-24 h-24 text-slate-800" />
                    )}
                  </div>

                  <div className="flex-1 text-center sm:text-left space-y-1.5">
                    <span className="px-2 py-0.5 rounded-lg bg-cyan-500/20 text-cyan-300 text-[10px] font-bold uppercase tracking-wider inline-block">
                      Manual QR Verification
                    </span>
                    <h4 className="text-sm font-bold text-white">
                      {selectedMethodConfig.name}
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Account / UPI: <strong className="text-white font-mono">{selectedMethodConfig.accountNumber}</strong>
                    </p>

                    <button
                      type="button"
                      onClick={() => copyToClipboard(selectedMethodConfig.accountNumber)}
                      className="mt-1 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {copiedNumber ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedNumber ? 'Copied Number' : 'Copy Number / UPI'}</span>
                    </button>
                  </div>
                </div>

                <div className="text-[11px] text-slate-300 space-y-1 leading-relaxed">
                  <p className="font-bold text-cyan-300">Payment Steps:</p>
                  <p>1. Scan the QR code or send <strong className="tabular-nums">৳{finalPayable}</strong> to the number above.</p>
                  <p>2. Enter your <strong>Transaction ID (TrxID / UTR)</strong> and upload the payment receipt screenshot below.</p>
                  <p className="text-amber-300 font-semibold">3. Admin verifies your proof & unlocks your key automatically in My Orders.</p>
                </div>

                {/* Transaction ID Input */}
                <div>
                  <label htmlFor="checkout-trx-id" className="block text-xs font-bold text-white mb-1.5 flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Transaction ID / TrxID <span className="text-rose-400">*</span></span>
                  </label>
                  <input
                    id="checkout-trx-id"
                    type="text"
                    required
                    minLength={4}
                    placeholder="e.g. BKH89A42C1 or UTR123456"
                    value={transactionReference}
                    onChange={(e) => setTransactionReference(e.target.value.toUpperCase())}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white font-mono text-xs uppercase placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                {/* Payment Screenshot Upload */}
                <div className="pt-1">
                  <label className="block text-xs font-bold text-white mb-2 flex items-center justify-between">
                    <span>Upload Payment Screenshot <span className="text-rose-400">*</span></span>
                    {paymentScreenshot && (
                      <span className="text-[10px] text-emerald-400 font-medium">Ready to submit</span>
                    )}
                  </label>

                  {paymentScreenshot ? (
                    <div className="relative rounded-2xl overflow-hidden border border-emerald-500/50 bg-black/60 p-3 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <img
                          src={paymentScreenshot}
                          alt="Uploaded payment screenshot"
                          className="w-14 h-14 rounded-xl object-cover border border-slate-700"
                        />
                        <div>
                          <p className="text-xs font-bold text-white truncate max-w-[200px]">
                            {screenshotFileName || 'payment_screenshot.jpg'}
                          </p>
                          <p className="text-[10px] text-emerald-400">Screenshot Attached</p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setPaymentScreenshot('');
                          setScreenshotFileName('');
                          setScreenshotFile(null);
                        }}
                        className="px-2.5 py-1 text-xs text-rose-400 hover:text-white bg-rose-950/60 rounded-lg hover:bg-rose-900 transition-colors cursor-pointer"
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <label className="border-2 border-dashed border-cyan-500/40 hover:border-cyan-400 rounded-2xl p-6 flex flex-col items-center justify-center cursor-pointer bg-[#090c16] hover:bg-[#0c1224] transition-all group text-center">
                      <div className="w-12 h-12 rounded-full bg-cyan-500/10 text-cyan-400 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                        <Upload className="w-6 h-6" />
                      </div>
                      <span className="text-xs font-bold text-white group-hover:text-cyan-300">
                        Click or Tap to Upload Screenshot
                      </span>
                      <span className="text-[10px] text-slate-400 mt-0.5">
                        Choose photo from Phone Gallery or Camera (PNG, JPG)
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

              </div>
            )}

            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="text-[11px] text-slate-400 flex items-center gap-1.5 pt-1">
              <Lock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>
                {isWallet
                  ? 'Wallet orders confirm atomically and deliver your license key immediately.'
                  : isPayhubInr
                  ? 'Verified via PayHub check-order-status API upon return before order completion.'
                  : 'Manual QR payments remain Pending Verification until reviewed by an Admin.'}
              </span>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || isCompressing || (isWallet && !hasSufficientWallet)}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-cyan-500 via-blue-600 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-white font-black text-sm sm:text-base tracking-wide uppercase shadow-xl shadow-cyan-950/50 active:scale-98 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isCompressing ? (
                <span>Compressing Screenshot...</span>
              ) : isSubmitting ? (
                <span>
                  {isWallet
                    ? 'Completing Wallet Order...'
                    : isPayhubInr
                    ? 'Connecting to PayHub UPI...'
                    : 'Submitting Verification...'}
                </span>
              ) : isWallet ? (
                <span>Pay & Unlock Instant Key (৳{finalPayable})</span>
              ) : isPayhubInr ? (
                <span>Pay ₹{activeInrDisplay} via UPI / Paytm (INR)</span>
              ) : (
                <span>Submit Payment Proof (৳{finalPayable})</span>
              )}
            </button>
          </form>
        )}

      </div>
    </div>
  );
};

