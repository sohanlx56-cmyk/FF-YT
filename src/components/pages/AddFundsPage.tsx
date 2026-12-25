import React, { useState } from 'react';
import {
  Wallet,
  Copy,
  Check,
  PlusCircle,
  AlertCircle,
  ArrowRight,
  Clock,
  CheckCircle2,
  XCircle,
  Sparkles,
  Hash,
  Phone,
  ExternalLink
} from 'lucide-react';
import { PAYMENT_METHODS } from '../../config/storeCatalog';
import { PaymentMethodType, Deposit } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useOrder } from '../../context/OrderContext';
import { useLanguage } from '../../context/LanguageContext';
import { useAdmin } from '../../context/AdminContext';
import { isDepositApprovedStatus } from '../../utils/syncHelpers';
import { getOfficialPaymentLogo } from '../../utils/paymentLogos';
import { openAiSpecialist } from '../../services/aiAssistantClient';
import { auth } from '../../config/firebase';

interface AddFundsPageProps {
  onDepositSubmitted?: (deposit: Deposit) => void;
  initialAmount?: number;
}

export const AddFundsPage: React.FC<AddFundsPageProps> = ({ onDepositSubmitted, initialAmount }) => {
  const { user, isAuthenticated } = useAuth();
  const { deposits, addDeposit, initiatePayhubDeposit, showToast } = useOrder();
  const { paymentMethods, sendTelegramNotification, siteSettings } = useAdmin();
  const { language } = useLanguage();

  const [amount, setAmount] = useState<string>(() =>
    initialAmount && initialAmount > 0 ? String(Math.ceil(initialAmount)) : '100'
  );
  const [selectedGateway, setSelectedGateway] = useState<PaymentMethodType>('bkash');
  const [transactionReference, setTransactionReference] = useState<string>('');
  const [senderPhone, setSenderPhone] = useState<string>(user?.whatsapp || user?.phone || '');
  const [copied, setCopied] = useState(false);
  const [copiedDepositId, setCopiedDepositId] = useState<string | null>(null);
  const [showPayInstructions, setShowPayInstructions] = useState(false);
  const [useManualTrx, setUseManualTrx] = useState(false);
  const [bongopayEnabled, setBongopayEnabled] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  React.useEffect(() => {
    let active = true;
    fetch('/api/bongopay/config')
      .then((r) => (r.ok ? r.json() : { enabled: false }))
      .then((d) => {
        if (active) setBongopayEnabled(Boolean(d?.enabled));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    if (initialAmount && initialAmount > 0) {
      setAmount(String(Math.ceil(initialAmount)));
      setShowPayInstructions(false);
    }
  }, [initialAmount]);

  React.useEffect(() => {
    if (!senderPhone && (user?.whatsapp || user?.phone)) {
      setSenderPhone(user.whatsapp || user.phone || '');
    }
  }, [user?.whatsapp, user?.phone]);

  if (!isAuthenticated || !user) {
    return (
      <div className="py-12 max-w-md mx-auto px-4 text-center">
        <div className="bg-white border border-slate-200 shadow-sm rounded-3xl p-8 space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto">
            <Wallet className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-black text-slate-900">Sign In to Add Money</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            Your wallet balance and deposit history are strictly private to your account. Please log in to add funds.
          </p>
        </div>
      </div>
    );
  }

  const myDeposits = deposits.filter(d => d.userId === user.uid);
  const activeMethods = paymentMethods.length > 0 ? paymentMethods : PAYMENT_METHODS;
  const gatewayConfig = activeMethods.find(m => m.id === selectedGateway) || activeMethods[1] || PAYMENT_METHODS[1];
  const isPayhubInr = selectedGateway === 'payhub';
  const isBongoPayAuto =
    bongopayEnabled &&
    !useManualTrx &&
    (selectedGateway === 'bkash' || selectedGateway === 'nagad');
  const inrToBdtRate = gatewayConfig?.inrToBdtRate && gatewayConfig.inrToBdtRate > 0 ? gatewayConfig.inrToBdtRate : 1.4;
  const userBalance = user?.walletBalance ?? user?.balance ?? 0;

  const depositBonus = siteSettings.depositBonus;
  const parsedBdtOrInr = Number(amount) || 0;
  const effectiveBdtCredit = isPayhubInr
    ? Math.round(parsedBdtOrInr * inrToBdtRate * 100) / 100
    : Math.floor(parsedBdtOrInr);
  const parsedAmountNum = isPayhubInr ? effectiveBdtCredit : parseInt(amount, 10) || 0;
  const estimatedBonus =
    depositBonus?.enabled && depositBonus.bonusPercent > 0 && parsedAmountNum >= (depositBonus.minAmount || 0)
      ? Math.floor((parsedAmountNum * depositBonus.bonusPercent) / 100)
      : 0;

  const quickAmounts = isPayhubInr ? [50, 100, 100.5, 200, 500, 1000] : [50, 100, 200, 500, 1000, 2000];

  const availableGateways = [
    { id: 'bkash' as PaymentMethodType, name: 'bKash', badge: bongopayEnabled ? 'BongoPay Auto' : 'TrxID Verify' },
    { id: 'nagad' as PaymentMethodType, name: 'Nagad', badge: bongopayEnabled ? 'BongoPay Auto' : 'TrxID Verify' },
    { id: 'payhub' as PaymentMethodType, name: 'UPI / Paytm', badge: 'Auto INR' },
    { id: 'upi' as PaymentMethodType, name: 'Direct UPI', badge: 'UTR Verify' }
  ].filter((gw) => {
    const cfg = activeMethods.find((m) => m.id === gw.id);
    return cfg ? cfg.enabled !== false : true;
  });

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleProceed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (isPayhubInr) {
      const cleanStr = amount.trim();
      if (!/^\d+(\.\d{1,2})?$/.test(cleanStr) || Number(cleanStr) < 1 || Number(cleanStr) > 100000) {
        const err = 'Enter a valid INR amount between ₹1 and ₹100,000 (e.g. 100 or 100.50).';
        setErrorMsg(err);
        showToast('warning', 'Invalid INR Amount', err);
        return;
      }

      setErrorMsg('');
      setIsSubmitting(true);
      try {
        const res = await initiatePayhubDeposit({
          amountInr: cleanStr,
          inrToBdtRate
        });

        if (res.success && res.payment_url) {
          showToast('info', 'Redirecting to PayHub UPI / Paytm...', `Completing ₹${cleanStr} INR deposit.`);
          window.location.assign(res.payment_url);
          return;
        }
        setErrorMsg(res.error || 'Could not start UPI / Paytm payment.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const parsed = parseInt(amount, 10);
    if (isNaN(parsed) || parsed < 1 || parsed > 50000) {
      const err = 'Amount must be between ৳1 and ৳50,000';
      setErrorMsg(err);
      showToast('warning', 'Invalid Amount!', err);
      return;
    }

    if (isBongoPayAuto) {
      setErrorMsg('');
      setIsSubmitting(true);
      try {
        const orderRef = `DEP-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        const idToken = await auth?.currentUser?.getIdToken().catch(() => '');
        if (idToken) {
          headers.Authorization = `Bearer ${idToken}`;
        }
        const res = await fetch('/api/bongopay/create-payment', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            amount: parsed,
            currency: 'BDT',
            kind: 'deposit',
            depositId: `dep-bp-${orderRef}`,
            order_id: orderRef,
            customerName: user?.name || user?.email || 'Customer',
            description: `FF YT Wallet Add Fund (৳${parsed})`,
            paymentMethod: selectedGateway,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          checkout_url?: string;
          message?: string;
        };
        if (res.ok && data.ok && data.checkout_url) {
          showToast('info', 'Opening BongoPay Checkout...', `Complete ৳${parsed} payment securely.`);
          window.location.assign(data.checkout_url);
          return;
        }
        setErrorMsg(data.message || 'BongoPay checkout unavailable right now. Try manual TrxID below.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    setErrorMsg('');
    setShowPayInstructions(true);
    showToast('info', 'Payment Instructions Ready', `Send ৳${parsed} via ${gatewayConfig.name} and enter your TrxID.`);
  };

  const handleConfirmDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const cleanTrxId = transactionReference.trim().toUpperCase();
    if (!cleanTrxId || cleanTrxId.length < 4) {
      const err = 'Please enter a valid Transaction ID (TrxID / UTR) from your payment receipt (minimum 4 characters).';
      setErrorMsg(err);
      showToast('warning', 'Transaction ID Required', err);
      return;
    }

    setErrorMsg('');
    setIsSubmitting(true);
    const parsed = parseInt(amount, 10);
    const cleanSender = senderPhone.trim() || user?.whatsapp || user?.phone || 'Customer';

    try {
      const depositPromise = addDeposit(parsed, selectedGateway, cleanSender, cleanTrxId);

      const timeoutPromise = new Promise<{ success: boolean; error?: string }>((resolve) =>
        setTimeout(() => resolve({ success: false, error: 'Request timed out. Please check your connection and try again.' }), 9000)
      );

      const res = (await Promise.race([depositPromise, timeoutPromise])) as {
        success: boolean;
        deposit?: Deposit;
        error?: string;
      };

      if (res.success && res.deposit) {
        sendTelegramNotification(
          'New Wallet Deposit TrxID!',
          `Customer ${user?.name || 'Customer'} submitted a deposit of ৳${parsed} via ${gatewayConfig.name} (TrxID: ${cleanTrxId}). Please open Admin Panel to verify and approve.`
        );

        setTransactionReference('');
        setShowPayInstructions(false);

        if (onDepositSubmitted) {
          onDepositSubmitted(res.deposit);
        } else {
          setTimeout(() => {
            document.getElementById('my-deposits-section')?.scrollIntoView({ behavior: 'smooth' });
          }, 120);
        }
      } else {
        const err = res.error || 'Failed to save deposit request. Please try again.';
        setErrorMsg(err);
        showToast('error', 'Deposit Failed', err);
      }
    } catch (err: any) {
      console.error('[Confirm Deposit Error]:', err);
      const errTxt = err?.message || 'Unexpected error submitting deposit TrxID. Please try again.';
      setErrorMsg(errTxt);
      showToast('error', 'Deposit Failed', errTxt);
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeGatewayLogo = getOfficialPaymentLogo(gatewayConfig.id);

  return (
    <div className="py-6 sm:py-10 max-w-3xl mx-auto px-3 sm:px-6 animate-in fade-in duration-200">
      {/* Current Balance Banner */}
      <div className="relative rounded-3xl overflow-hidden bg-white border border-slate-200 shadow-sm p-6 sm:p-7 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-600 via-sky-500 to-emerald-500" />
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center">
            <Wallet className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs text-slate-500 uppercase tracking-wider font-bold">
              Available Wallet Balance
            </span>
            <div className="text-3xl font-black text-slate-900 font-mono-num">
              ৳ <span className="text-emerald-700">{userBalance}</span>
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-600 max-w-xs leading-relaxed">
          {language === 'bn'
            ? 'টাকা যোগ করে রাখুন এবং প্রতিটি অর্ডারে কোনো ঝামেলা ছাড়াই ১-ক্লিকে ইনস্ট্যান্ট কেনাকাটা করুন।'
            : 'Preload your wallet via TrxID or Hosted Gateway for 1-click instant orders.'}
        </div>
      </div>

      {/* Auto Deposit Bonus Banner */}
      {depositBonus?.enabled && depositBonus.bonusPercent > 0 && (
        <div className="mb-6 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs shadow-xs">
          <div className="flex items-center gap-2 text-emerald-800 font-bold">
            <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase">
              +{depositBonus.bonusPercent}% BONUS
            </span>
            <span>{depositBonus.labelText || `Get ${depositBonus.bonusPercent}% extra wallet credit on deposits ৳${depositBonus.minAmount}+`}</span>
          </div>
          {estimatedBonus > 0 && (
            <span className="text-emerald-700 font-black">
              You receive: ৳{parsedAmountNum + estimatedBonus} (+৳{estimatedBonus} bonus)
            </span>
          )}
        </div>
      )}

      {/* Add Money Form */}
      <div className="bg-white border border-slate-200 shadow-sm rounded-3xl p-5 sm:p-7 mb-8">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <PlusCircle className="w-6 h-6 text-emerald-600" />
            <span>Add Money</span>
          </h2>
          <button
            type="button"
            onClick={() =>
              openAiSpecialist({
                topic: 'buying-keys',
                prompt:
                  'Explain how bKash, Nagad, and UPI/Paytm (INR) PayHub deposits work, how long approval takes, and what to do if a payment stays pending.',
                autoSend: true,
              })
            }
            className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-xs font-bold cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            <span>Payment Help</span>
          </button>
        </div>

        {!showPayInstructions ? (
          <form onSubmit={handleProceed} className="space-y-5">
            {/* Payment Gateway Select with Official Logos */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2">
                Select Payment Gateway
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {availableGateways.map(gw => {
                  const logoUrl = getOfficialPaymentLogo(gw.id);
                  const isSelected = selectedGateway === gw.id;
                  return (
                    <button
                      key={gw.id}
                      type="button"
                      onClick={() => {
                        setSelectedGateway(gw.id);
                        setErrorMsg('');
                      }}
                      className={`btn-tactile p-3 rounded-2xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1.5 ${
                        isSelected
                          ? 'bg-blue-50 border-blue-600 ring-2 ring-blue-500/20 text-blue-900'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white hover:border-slate-300'
                      }`}
                    >
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt={gw.name}
                          className="w-10 h-10 rounded-xl object-cover border border-slate-200 bg-white shadow-xs"
                        />
                      ) : (
                        <Wallet className="w-8 h-8 text-emerald-600" />
                      )}
                      <span className="text-xs font-extrabold block leading-tight">{gw.name}</span>
                      <span className={`text-[10px] font-semibold block ${isSelected ? 'text-blue-700' : 'text-slate-500'}`}>
                        {gw.badge}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Amount input */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2">
                {isPayhubInr
                  ? 'Amount in INR (e.g. 100 or 100.50 — Min: ₹1)'
                  : 'Amount (Min: 1 ৳ - Max: 50000 ৳)'}
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-slate-500">
                  {isPayhubInr ? '₹' : '৳'}
                </span>
                <input
                  type="number"
                  step={isPayhubInr ? '0.01' : '1'}
                  min="1"
                  max={isPayhubInr ? '100000' : '50000'}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={isPayhubInr ? 'e.g. 100 or 100.50' : 'Enter Amount'}
                  className="w-full pl-9 pr-4 py-3.5 rounded-2xl bg-slate-50 border border-slate-300 text-slate-900 font-bold text-lg focus:outline-none focus:bg-white focus:border-blue-600 font-mono"
                />
              </div>

              <div className="flex flex-wrap gap-2 mt-2.5">
                {quickAmounts.map(amt => {
                  const valStr = Number.isInteger(amt) ? String(amt) : amt.toFixed(2);
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setAmount(valStr)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        amount === valStr
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      +{isPayhubInr ? '₹' : '৳'}{valStr}
                    </button>
                  );
                })}
              </div>

              {isPayhubInr && (
                <div className="mt-3 p-3.5 rounded-2xl bg-blue-50 border border-blue-200 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-700 flex items-center gap-1.5 font-medium">
                      <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
                      <span>Hosted Gateway Credit (1 INR = ৳{inrToBdtRate})</span>
                    </span>
                    <span className="font-mono font-black text-emerald-700">৳{effectiveBdtCredit}</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Redirects to the secure hosted gateway (Google Pay, PhonePe, Paytm, or any UPI app) and verifies automatically upon return.
                  </p>
                </div>
              )}
            </div>

            {errorMsg && (
              <p className="text-xs text-rose-600 font-medium flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                {errorMsg}
              </p>
            )}

            {parsedAmountNum > 0 && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 font-medium">Projected Balance After Top-Up</span>
                <div className="font-mono-num font-black flex items-center gap-2">
                  <span className="text-slate-500">৳{userBalance}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-blue-600" />
                  <span className="text-emerald-700">
                    ৳{Math.round((userBalance + parsedAmountNum + estimatedBonus) * 100) / 100}
                  </span>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-tactile w-full py-4 rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-extrabold text-sm sm:text-base tracking-wide uppercase shadow-md shadow-blue-600/20 flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>
                {isPayhubInr
                  ? isSubmitting
                    ? 'Redirecting to Hosted Gateway...'
                    : `Proceed to Hosted Gateway (₹${amount || '0'})`
                  : isBongoPayAuto
                  ? isSubmitting
                    ? 'Opening BongoPay...'
                    : `Pay ৳${amount || '0'} via BongoPay (${gatewayConfig.name})`
                  : `Continue with ${gatewayConfig.name}`}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {bongopayEnabled && (selectedGateway === 'bkash' || selectedGateway === 'nagad') && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setUseManualTrx((prev) => !prev)}
                  className="text-[11px] font-bold text-slate-500 hover:text-blue-600 underline cursor-pointer"
                >
                  {useManualTrx
                    ? '← BongoPay অটো পেমেন্টে ফিরে যান'
                    : 'অথবা ম্যানুয়ালি Send Money / TrxID দিয়ে জমা দিন'}
                </button>
              </div>
            )}
          </form>
        ) : (
          <form onSubmit={handleConfirmDeposit} className="space-y-5 animate-in fade-in">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-4">
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-200">
                <span className="font-bold text-slate-900">
                  Send & Verify TrxID via {gatewayConfig.name}
                </span>
                <span className="text-sm font-black text-emerald-700 font-mono-num">৳{amount}</span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-white rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center gap-3 min-w-0">
                  {activeGatewayLogo ? (
                    <img
                      src={activeGatewayLogo}
                      alt={gatewayConfig.name}
                      className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <Wallet className="w-8 h-8 text-emerald-600 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
                      {gatewayConfig.accountType} Account
                    </span>
                    <span className="text-sm font-black text-slate-900 font-mono select-all block truncate">
                      {gatewayConfig.accountNumber}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleCopy(gatewayConfig.accountNumber)}
                  className="btn-tactile inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-xs font-bold cursor-pointer shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied Number' : 'Copy Number'}</span>
                </button>
              </div>

              <div className="text-[11px] text-slate-700 space-y-1 bg-white p-3 rounded-xl border border-slate-200">
                <p>1. Open your <strong>{gatewayConfig.name}</strong> app and send exact amount: <strong className="text-emerald-700">৳{amount}</strong></p>
                <p>2. Copy the <strong>Transaction ID (TrxID / UTR)</strong> from your payment confirmation.</p>
                <p className="text-blue-700 font-semibold">• No screenshot upload needed — enter your exact TrxID below for Admin verification!</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="deposit-trx-id" className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                  <Hash className="w-3.5 h-3.5 text-blue-600" />
                  <span>Transaction ID / TrxID <span className="text-rose-500">*</span></span>
                </label>
                <input
                  id="deposit-trx-id"
                  type="text"
                  required
                  minLength={4}
                  value={transactionReference}
                  onChange={(e) => setTransactionReference(e.target.value.toUpperCase())}
                  placeholder="e.g. BKH92X71Q or UTR123456"
                  className="w-full px-3.5 py-3 rounded-2xl bg-slate-50 border border-slate-300 text-slate-900 font-mono text-xs uppercase placeholder-slate-400 focus:outline-none focus:bg-white focus:border-blue-500"
                />
              </div>

              <div>
                <label htmlFor="deposit-sender-phone" className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Sender Number / UPI (Optional)</span>
                </label>
                <input
                  id="deposit-sender-phone"
                  type="text"
                  value={senderPhone}
                  onChange={(e) => setSenderPhone(e.target.value)}
                  placeholder="e.g. 017XXXXXXXX"
                  className="w-full px-3.5 py-3 rounded-2xl bg-slate-50 border border-slate-300 text-slate-900 font-mono text-xs placeholder-slate-400 focus:outline-none focus:bg-white focus:border-emerald-500"
                />
              </div>
            </div>

            {errorMsg && (
              <p className="text-xs text-rose-600 font-medium flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                {errorMsg}
              </p>
            )}

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowPayInstructions(false)}
                className="btn-tactile w-1/3 py-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-tactile w-2/3 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs tracking-wide uppercase shadow-md shadow-emerald-600/20 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? 'Submitting TrxID...' : 'Submit Deposit TrxID'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* My Deposits List */}
      <div id="my-deposits-section" className="space-y-4">
        <h3 className="text-lg font-extrabold text-slate-900">My Deposits</h3>

        {myDeposits.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
            No deposits made yet on this account. Add funds to see your personal transaction history.
          </div>
        ) : (
          <div className="space-y-3">
            {myDeposits.map(dep => {
              const isUnpaid = dep.status === 'UNPAID' || dep.status === 'VERIFICATION_PENDING';
              const isCompleted = isDepositApprovedStatus(dep.status);
              const isRejected = dep.status === 'REJECTED';

              return (
                <div
                  key={dep.id}
                  className="bg-white border border-slate-200 shadow-xs rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 font-mono">
                      <span className="text-blue-700 font-bold">{dep.depositRef}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const val = dep.depositRef || dep.id;
                          navigator.clipboard.writeText(val);
                          setCopiedDepositId(dep.id);
                          showToast('success', 'Deposit Ref Copied', `${val} copied to clipboard.`);
                          setTimeout(() => setCopiedDepositId(null), 1800);
                        }}
                        aria-label={`Copy deposit reference ${dep.depositRef}`}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[10px] font-sans font-bold text-slate-700 cursor-pointer"
                      >
                        {copiedDepositId === dep.id ? (
                          <>
                            <Check className="w-2.5 h-2.5 text-emerald-600" />
                            <span className="text-emerald-700">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-2.5 h-2.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      <span>•</span>
                      <span className="uppercase font-semibold">{dep.paymentMethod === 'payhub' ? 'UPI / Paytm (INR)' : dep.paymentMethod}</span>
                      <span>•</span>
                      <span className="tabular-nums">{new Date(dep.createdAt).toLocaleString('en-GB')}</span>
                    </div>
                    <div className="text-base font-black text-slate-900 mt-0.5 flex flex-wrap items-center gap-2 font-mono-num">
                      <span>৳{dep.amount}</span>
                      {dep.transactionReference && (
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[10px] font-mono text-blue-700">
                          TrxID: {dep.transactionReference}
                        </span>
                      )}
                      {dep.bonusAmount && dep.bonusAmount > 0 ? (
                        <span className="text-[11px] font-bold text-emerald-700">
                          (+৳{dep.bonusAmount} bonus)
                        </span>
                      ) : null}
                    </div>
                    {isRejected && dep.rejectionReason && (
                      <p className="text-[11px] text-rose-600 mt-0.5">Reason: {dep.rejectionReason}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {isCompleted && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>COMPLETED</span>
                      </span>
                    )}

                    {isRejected && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                        <XCircle className="w-3.5 h-3.5" />
                        <span>REJECTED</span>
                      </span>
                    )}

                    {isUnpaid && (
                      <>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200 uppercase mr-1">
                          <Clock className="w-3 h-3" />
                          <span>{dep.status === 'VERIFICATION_PENDING' ? 'PENDING REVIEW' : 'PENDING'}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setAmount(dep.amount.toString());
                            setSelectedGateway(dep.paymentMethod);
                            setShowPayInstructions(true);
                            window.scrollTo({ top: 100, behavior: 'smooth' });
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
                        >
                          Pay Now
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
