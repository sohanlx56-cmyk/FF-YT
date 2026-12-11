import React, { useState } from 'react';
import { 
  Wallet, 
  CreditCard, 
  Copy, 
  Check, 
  ShieldCheck, 
  PlusCircle, 
  AlertCircle, 
  ArrowRight,
  Clock,
  CheckCircle2,
  Upload,
  Image as ImageIcon,
  Eye,
  XCircle,
  Sparkles
} from 'lucide-react';
import { PAYMENT_METHODS } from '../../data/mockData';
import { PaymentMethodType, Deposit } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useOrder } from '../../context/OrderContext';
import { useLanguage } from '../../context/LanguageContext';
import { useAdmin } from '../../context/AdminContext';
import { compressImage } from '../../utils/imageCompressor';
import { isDepositApprovedStatus } from '../../utils/syncHelpers';
import { PaymentRailGraphic } from '../common/CyberTrustSeal';
import { openAiSpecialist } from '../../services/aiAssistantClient';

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
  const [screenshotData, setScreenshotData] = useState<string | null>(null);
  const [screenshotFileName, setScreenshotFileName] = useState<string>('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedDepositId, setCopiedDepositId] = useState<string | null>(null);
  const [showPayInstructions, setShowPayInstructions] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  React.useEffect(() => {
    if (initialAmount && initialAmount > 0) {
      setAmount(String(Math.ceil(initialAmount)));
      setShowPayInstructions(false);
    }
  }, [initialAmount]);

  if (!isAuthenticated || !user) {
    return (
      <div className="py-12 max-w-md mx-auto px-4 text-center">
        <div className="glass-floating rounded-3xl p-8 space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center mx-auto">
            <Wallet className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-black text-white">Sign In to Add Money</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Your wallet balance and deposit history are strictly private to your account. Please log in to add funds.
          </p>
        </div>
      </div>
    );
  }

  // Strictly isolate deposit history to authenticated customer's UID
  const myDeposits = deposits.filter(d => d.userId === user.uid);

  // Active gateway config from admin or default
  const activeMethods = paymentMethods.length > 0 ? paymentMethods : PAYMENT_METHODS;
  const gatewayConfig = activeMethods.find(m => m.id === selectedGateway) || activeMethods[1] || PAYMENT_METHODS[1];
  const isPayhubInr = selectedGateway === 'payhub';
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
    { id: 'bkash' as PaymentMethodType, name: 'bKash QR', badge: 'BDT' },
    { id: 'nagad' as PaymentMethodType, name: 'Nagad QR', badge: 'BDT' },
    { id: 'payhub' as PaymentMethodType, name: 'UPI / Paytm (INR)', badge: 'INR Instant' },
    { id: 'upi' as PaymentMethodType, name: 'India UPI QR', badge: 'Manual QR' }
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
    setErrorMsg('');
    setShowPayInstructions(true);
    showToast('info', 'Payment Instructions Ready', `Scan the QR code and transfer ৳${parsed} via ${gatewayConfig.name}`);
  };

  const handleScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      const err = 'Please select a valid image file (JPG, PNG, WebP).';
      setErrorMsg(err);
      showToast('warning', 'Invalid File Type!', err);
      return;
    }

    setScreenshotFile(file);
    setScreenshotFileName(file.name);
    setErrorMsg('');
    setIsCompressing(true);

    try {
      const compressed = await compressImage(file, 760, 760, 0.68);
      setScreenshotData(compressed);
      showToast('info', 'Screenshot Attached', 'Your payment receipt is compressed and ready to submit.');
    } catch (err: any) {
      const errTxt = err?.message || 'Could not process screenshot image. Please choose another image.';
      setErrorMsg(errTxt);
      setScreenshotData(null);
      setScreenshotFile(null);
      showToast('error', 'Image Error', errTxt);
    } finally {
      setIsCompressing(false);
    }
  };

  const handleConfirmDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isCompressing) return;

    if (!screenshotData && !screenshotFile) {
      const err = 'Please upload your payment screenshot before submitting!';
      setErrorMsg(err);
      showToast('warning', 'Please Upload a Payment Screenshot!', 'Attach your transaction screenshot to proceed.');
      return;
    }

    setErrorMsg('');
    setIsSubmitting(true);
    const parsed = parseInt(amount, 10);

    try {
      let finalProofUrl = screenshotData || '';

      // Ensure compressed payload well under Firestore's 1MB doc limit (avoiding hanging Storage calls)
      if (screenshotFile && (!finalProofUrl || finalProofUrl.length > 280_000)) {
        finalProofUrl = await compressImage(screenshotFile, 720, 720, 0.62);
      }

      if (!finalProofUrl) {
        throw new Error('Could not read payment screenshot. Please attach your image again.');
      }

      const depositPromise = addDeposit(
        parsed,
        selectedGateway,
        user?.whatsapp || user?.phone || 'Customer',
        `PROOF-${Date.now().toString().slice(-6)}`,
        finalProofUrl
      );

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
          'New Wallet Deposit Request!',
          `Customer ${user?.name || 'Customer'} submitted a deposit proof screenshot of ৳${parsed} via ${gatewayConfig.name}. Please open Admin Panel to verify and approve.`
        );

        setScreenshotData(null);
        setScreenshotFile(null);
        setScreenshotFileName('');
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
      const errTxt = err?.message || 'Unexpected error submitting deposit proof. Please try again.';
      setErrorMsg(errTxt);
      showToast('error', 'Deposit Failed', errTxt);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="py-6 sm:py-10 max-w-3xl mx-auto px-3 sm:px-6 animate-in fade-in duration-200">
      
      {/* Current Balance Banner */}
      <div className="relative rounded-3xl overflow-hidden glass-floating border-cyan-400/35 p-6 sm:p-7 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_12px_rgba(0,240,255,0.8)]" />
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-cyan-500 to-blue-600 text-white flex items-center justify-center shadow-[0_0_15px_rgba(0,240,255,0.4)]">
            <Wallet className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs text-cyan-300 uppercase tracking-wider font-semibold">
              Available Wallet Balance
            </span>
            <div className="text-3xl font-black text-white font-mono-num">
              ৳ <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-cyan-400">{userBalance}</span>
            </div>
          </div>
        </div>

        <div className="text-xs text-gray-300 max-w-xs">
          {language === 'bn' 
            ? 'টাকা যোগ করে রাখুন এবং প্রতিটি অর্ডারে স্ক্রিনশট বা কোনো প্রকার ট্রানজেকশন আইডি ছাড়াই ১-ক্লিকে ইনস্ট্যান্ট কেনাকাটা করুন।'
            : 'Preload your balance for 1-click instant orders with zero payment delays.'}
        </div>
      </div>

      {/* Auto Deposit Bonus Banner if enabled by Admin */}
      {depositBonus?.enabled && depositBonus.bonusPercent > 0 && (
        <div className="mb-6 p-4 rounded-2xl bg-gradient-to-r from-emerald-950/70 via-cyan-950/50 to-purple-950/60 border border-emerald-400/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs shadow-lg">
          <div className="flex items-center gap-2 text-emerald-300 font-bold">
            <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-[10px] font-black uppercase">
              +{depositBonus.bonusPercent}% BONUS
            </span>
            <span>{depositBonus.labelText || `Get ${depositBonus.bonusPercent}% extra wallet credit on deposits ৳${depositBonus.minAmount}+`}</span>
          </div>
          {estimatedBonus > 0 && (
            <span className="text-emerald-300 font-black">
              You receive: ৳{parsedAmountNum + estimatedBonus} (+৳{estimatedBonus} bonus)
            </span>
          )}
        </div>
      )}

      {/* Add Money Form */}
      <div className="glass-floating rounded-3xl p-5 sm:p-7 mb-8">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
          <h2 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
            <PlusCircle className="w-6 h-6 text-emerald-400" />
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
            className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0C2138] hover:bg-[#112D4D] border border-cyan-500/40 text-cyan-200 text-xs font-bold cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#00F0FF]" />
            <span>Payment / TrxID AI Help</span>
          </button>
        </div>

        {!showPayInstructions ? (
          <form onSubmit={handleProceed} className="space-y-5">
            {/* Payment Gateway Select */}
            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-2">
                Payment Gateway
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {availableGateways.map(gw => (
                  <button
                    key={gw.id}
                    type="button"
                    onClick={() => {
                      setSelectedGateway(gw.id);
                      setErrorMsg('');
                    }}
                    className={`btn-tactile p-3 rounded-2xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1.5 ${
                      selectedGateway === gw.id
                        ? 'bg-[#12203E] border-cyan-400 shadow-[0_0_16px_rgba(0,240,255,0.24)] text-white'
                        : 'bg-[#080a12]/90 border-gray-800 text-gray-400 hover:text-white hover:border-slate-700'
                    }`}
                  >
                    <PaymentRailGraphic
                      method={gw.id === 'bkash' || gw.id === 'nagad' || gw.id === 'payhub' || gw.id === 'upi' ? gw.id : 'wallet'}
                      className="w-8 h-8"
                    />
                    <span className="text-xs font-bold block leading-tight">{gw.name}</span>
                    <span className="text-[10px] text-cyan-400/90 font-semibold block">{gw.badge}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Amount input */}
            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-2">
                {isPayhubInr
                  ? 'Amount in INR (e.g. 100 or 100.50 — Min: ₹1)'
                  : 'Amount (Min: 1 ৳ - Max: 50000 ৳)'}
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-gray-400">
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
                  className="w-full pl-9 pr-4 py-3.5 rounded-2xl bg-[#080a12] border border-gray-700 text-white font-bold text-lg focus:outline-none focus:border-cyan-400 shadow-inner font-mono"
                />
              </div>

              {/* Quick Amount Pills */}
              <div className="flex flex-wrap gap-2 mt-2.5">
                {quickAmounts.map(amt => {
                  const valStr = Number.isInteger(amt) ? String(amt) : amt.toFixed(2);
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setAmount(valStr)}
                      className={`px-3 py-1 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                        amount === valStr
                          ? 'bg-purple-600/30 border-purple-400 text-purple-200'
                          : 'bg-gray-900 border-gray-800 text-gray-400 hover:text-white'
                      }`}
                    >
                      +{isPayhubInr ? '₹' : '৳'}{valStr}
                    </button>
                  );
                })}
              </div>

              {isPayhubInr && (
                <div className="mt-3 p-3.5 rounded-2xl bg-[#091224] border border-cyan-500/30 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Wallet Credit (1 INR = ৳{inrToBdtRate})</span>
                    <span className="font-mono font-black text-emerald-400">৳{effectiveBdtCredit}</span>
                  </div>
                  <p className="text-[11px] text-cyan-200/80">
                    Pay with Google Pay, PhonePe, Paytm, or any UPI app. Balance credits after backend verification of <code className="font-mono text-cyan-300">SUCCESS</code>.
                  </p>
                </div>
              )}
            </div>

            {errorMsg && (
              <p className="text-xs text-red-400 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                {errorMsg}
              </p>
            )}

            {parsedAmountNum > 0 && (
              <div className="p-3 rounded-2xl bg-[#070B16]/90 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">Projected Balance After Top-Up</span>
                <div className="font-mono-num font-black flex items-center gap-2">
                  <span className="text-slate-400">৳{userBalance}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="text-emerald-400">
                    ৳{Math.round((userBalance + parsedAmountNum + estimatedBonus) * 100) / 100}
                  </span>
                </div>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-tactile w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-black text-sm sm:text-base tracking-wide uppercase shadow-lg shadow-emerald-950/50 hover:shadow-emerald-900/60 flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>
                {isPayhubInr
                  ? isSubmitting
                    ? 'Creating PayHub Order...'
                    : `Pay ₹${amount || '0'} via UPI / Paytm (INR)`
                  : 'Click Here To Add Money'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          /* Step 2: Display QR Scanner & Upload Screenshot Only (Requirement 6) */
          <form onSubmit={handleConfirmDeposit} className="space-y-5 animate-in fade-in">
            <div className="p-4 rounded-2xl bg-[#090e1c] border border-cyan-500/40 text-xs space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-gray-800">
                <span className="font-bold text-cyan-300">
                  Scan & Pay via {gatewayConfig.name}
                </span>
                <span className="text-sm font-black text-emerald-400">৳{amount}</span>
              </div>

              {/* QR Scanner Display */}
              <div className="flex flex-col items-center justify-center p-3 bg-black/60 rounded-2xl border border-gray-800">
                <img
                  src={gatewayConfig.qrImage || 'https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=01799882211'}
                  alt={`${gatewayConfig.name} QR Code`}
                  className="w-48 h-48 rounded-xl object-contain bg-white p-2 border-2 border-cyan-400/50 shadow-lg"
                />
                <div className="mt-2.5 flex items-center gap-2">
                  <span className="text-[11px] text-gray-400 font-mono">
                    Number: <strong className="text-white">{gatewayConfig.accountNumber}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(gatewayConfig.accountNumber)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-[10px] font-bold cursor-pointer transition-colors"
                  >
                    {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              {/* Instructions */}
              <div className="text-[11px] text-gray-300 space-y-1 bg-gray-900/60 p-3 rounded-xl border border-gray-800">
                <p>1. Open your <strong>{gatewayConfig.name}</strong> app and scan the QR code above.</p>
                <p>2. Send the exact amount: <strong className="text-emerald-400">৳{amount}</strong></p>
                <p>3. Take a screenshot of the payment receipt screen and upload it below.</p>
                <p className="text-cyan-400 font-semibold">• No transaction ID or phone number needed — upload only the screenshot!</p>
              </div>
            </div>

            {/* SCREENSHOT UPLOAD FIELD */}
            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                Upload Payment Screenshot <span className="text-red-400">*</span>
              </label>

              <div className="relative border-2 border-dashed border-gray-700 hover:border-cyan-400 rounded-2xl p-4 text-center bg-[#080a12] transition-colors">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleScreenshotUpload}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />

                {screenshotData ? (
                  <div className="space-y-2">
                    <img
                      src={screenshotData}
                      alt="Uploaded payment proof"
                      className="max-h-40 mx-auto rounded-lg border border-cyan-500/40 object-contain shadow-md"
                    />
                    <p className="text-xs text-emerald-400 font-semibold flex items-center justify-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {screenshotFileName || 'Screenshot attached successfully'}
                    </p>
                    <span className="text-[10px] text-gray-400 underline">Tap to change image</span>
                  </div>
                ) : (
                  <div className="py-4 space-y-2">
                    <div className="w-10 h-10 rounded-full bg-cyan-950/80 text-cyan-400 border border-cyan-500/30 flex items-center justify-center mx-auto">
                      <Upload className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white">Choose from Phone Gallery or Files</p>
                      <p className="text-[10px] text-gray-400 mt-0.5">PNG, JPG, or WebP up to 5MB</p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {errorMsg && (
              <p className="text-xs text-red-400 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                {errorMsg}
              </p>
            )}

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowPayInstructions(false)}
                className="w-1/3 py-3.5 rounded-2xl bg-gray-800 hover:bg-gray-700 text-gray-300 font-bold text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || isCompressing}
                className="w-2/3 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs tracking-wide uppercase shadow-lg shadow-emerald-950/50 disabled:opacity-50 cursor-pointer"
              >
                {isCompressing ? 'Compressing Image...' : isSubmitting ? 'Submitting...' : 'Submit Payment Proof'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* My Deposits List (Strictly Isolated to user.uid) */}
      <div id="my-deposits-section" className="space-y-4">
        <h3 className="text-lg font-bold text-white">My Deposits</h3>

        {myDeposits.length === 0 ? (
          <div className="glass-panel rounded-2xl p-6 text-center text-xs text-gray-400">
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
                  className="glass-floating rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-gray-400 font-mono">
                      <span className="text-cyan-400 font-bold">{dep.depositRef}</span>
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
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800/80 hover:bg-slate-700 text-[10px] font-sans font-bold text-cyan-300 cursor-pointer"
                      >
                        {copiedDepositId === dep.id ? (
                          <>
                            <Check className="w-2.5 h-2.5 text-emerald-400" />
                            <span className="text-emerald-300">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-2.5 h-2.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      <span>•</span>
                      <span className="uppercase">{dep.paymentMethod === 'payhub' ? 'UPI / Paytm (INR)' : dep.paymentMethod}</span>
                      <span>•</span>
                      <span className="tabular-nums">{new Date(dep.createdAt).toLocaleString('en-GB')}</span>
                    </div>
                    <div className="text-base font-extrabold text-white mt-0.5 flex items-center gap-2 font-mono-num">
                      <span>৳{dep.amount}</span>
                      {dep.bonusAmount && dep.bonusAmount > 0 ? (
                        <span className="text-[11px] font-bold text-emerald-400">
                          (+৳{dep.bonusAmount} bonus)
                        </span>
                      ) : null}
                    </div>
                    {isRejected && dep.rejectionReason && (
                      <p className="text-[11px] text-rose-400 mt-0.5">Reason: {dep.rejectionReason}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {isCompleted && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/40">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>COMPLETED</span>
                      </span>
                    )}

                    {isRejected && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-rose-500/15 text-rose-300 border border-rose-500/40">
                        <XCircle className="w-3.5 h-3.5" />
                        <span>FAILED / REJECTED</span>
                      </span>
                    )}

                    {isUnpaid && (
                      <>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/40 uppercase mr-1">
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
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition-colors cursor-pointer"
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
