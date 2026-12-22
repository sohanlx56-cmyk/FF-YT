import React, { useEffect, useState, useCallback } from 'react';
import {
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  Key,
  Wallet,
  ShoppingBag,
  Copy,
  Check,
  X,
  ShieldCheck,
  Loader2
} from 'lucide-react';
import { useOrder, PayhubVerifyResult } from '../../context/OrderContext';
import { useAuth } from '../../context/AuthContext';

interface PayhubReturnModalProps {
  payhubOrderId: string | null;
  onDismiss: () => void;
  onOpenMyOrders: (filter?: string) => void;
  onOpenMyKeys: () => void;
  onOpenWallet: () => void;
  onOpenAuth?: () => void;
}

export const PayhubReturnModal: React.FC<PayhubReturnModalProps> = ({
  payhubOrderId,
  onDismiss,
  onOpenMyOrders,
  onOpenMyKeys,
  onOpenWallet,
  onOpenAuth
}) => {
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const { verifyPayhubPayment, reopenPayhubPayment, showToast } = useOrder();

  const [isChecking, setIsChecking] = useState<boolean>(false);
  const [isReopening, setIsReopening] = useState<boolean>(false);
  const [result, setResult] = useState<PayhubVerifyResult | null>(null);
  const [copiedKeyIdx, setCopiedKeyIdx] = useState<number | null>(null);
  const [reopenError, setReopenError] = useState<string>('');

  const runVerification = useCallback(async (orderId: string) => {
    setIsChecking(true);
    setReopenError('');
    try {
      const res = await verifyPayhubPayment(orderId);
      setResult(res);
    } finally {
      setIsChecking(false);
    }
  }, [verifyPayhubPayment]);

  useEffect(() => {
    if (!payhubOrderId) {
      setResult(null);
      return;
    }
    if (isAuthLoading) return;
    if (!isAuthenticated || !user?.uid) {
      setResult({
        status: false,
        order_id: payhubOrderId,
        txnStatus: 'UNKNOWN',
        verified: false,
        alreadyFulfilled: false,
        serverFulfilled: false,
        message: 'Please sign in to verify and claim your UPI / Paytm payment.'
      });
      return;
    }
    runVerification(payhubOrderId);
  }, [payhubOrderId, isAuthLoading, isAuthenticated, user?.uid, runVerification]);

  if (!payhubOrderId) return null;

  const txnStatus = result?.txnStatus || 'UNKNOWN';
  const isSuccess = txnStatus === 'SUCCESS' && result?.verified;
  const isPending = txnStatus === 'PENDING';
  const isExpired = txnStatus === 'EXPIRED';
  const isFailed = txnStatus === 'FAILED';

  const handleCopyKey = (keyStr: string, idx: number) => {
    navigator.clipboard.writeText(keyStr);
    setCopiedKeyIdx(idx);
    setTimeout(() => setCopiedKeyIdx(null), 1800);
  };

  const handleReopenExpired = async () => {
    if (!payhubOrderId || isReopening) return;
    setReopenError('');
    const fallbackAmount = result?.amountInr;
    if (!fallbackAmount || fallbackAmount <= 0) {
      setReopenError('Original INR amount could not be resolved for this expired order. Start a fresh payment from Add Funds or Checkout.');
      return;
    }

    setIsReopening(true);
    try {
      const res = await reopenPayhubPayment({
        orderId: payhubOrderId,
        amountInr: fallbackAmount,
        kind: result?.kind || 'deposit'
      });
      if (res.success && res.payment_url) {
        showToast('info', 'Re-opening PayHub Checkout...', `Resuming ₹${fallbackAmount} INR payment.`);
        window.location.assign(res.payment_url);
        return;
      }
      setReopenError(res.error || 'Could not re-open expired payment link.');
    } finally {
      setIsReopening(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-sm animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payhub-return-title"
    >
      <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5 text-xs">
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close payment verification modal"
          className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 absolute right-4 top-4 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Loading Initial Check */}
        {isChecking && !result ? (
          <div className="py-8 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center mx-auto">
              <Loader2 className="w-8 h-8 animate-spin" />
            </div>
            <div>
              <h3 id="payhub-return-title" className="text-lg font-black text-slate-900">
                Verifying UPI / Paytm Payment...
              </h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Checking official payment confirmation with PayHub for{' '}
                <strong className="font-mono text-blue-700">{payhubOrderId}</strong>.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Status Header */}
            <div className="text-center space-y-2.5 pt-1">
              <div
                className={`w-16 h-16 rounded-2xl border flex items-center justify-center mx-auto shadow-sm ${
                  isSuccess
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                    : isPending
                    ? 'bg-amber-50 border-amber-200 text-amber-600'
                    : isExpired
                    ? 'bg-orange-50 border-orange-200 text-orange-600'
                    : 'bg-rose-50 border-rose-200 text-rose-600'
                }`}
              >
                {isSuccess ? (
                  <CheckCircle2 className="w-9 h-9" />
                ) : isPending ? (
                  <Clock className="w-9 h-9" />
                ) : isExpired ? (
                  <AlertTriangle className="w-9 h-9" />
                ) : (
                  <XCircle className="w-9 h-9" />
                )}
              </div>

              <div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border mb-1.5 ${
                    isSuccess
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : isPending
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : isExpired
                      ? 'bg-orange-50 text-orange-700 border-orange-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span>Gateway Status: {txnStatus}</span>
                </span>

                <h3 id="payhub-return-title" className="text-lg sm:text-xl font-black text-slate-900">
                  {isSuccess
                    ? 'UPI / Paytm Payment Confirmed!'
                    : isPending
                    ? 'Payment Pending Confirmation'
                    : isExpired
                    ? 'Payment Link Expired'
                    : isFailed
                    ? 'Payment Failed / Cancelled'
                    : 'Unable to Verify Payment Yet'}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {result?.message || 'Check your payment status below.'}
                </p>
              </div>
            </div>

            {/* Transaction Summary Box */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">PayHub Order ID</span>
                <span className="font-mono font-bold text-blue-700">{payhubOrderId}</span>
              </div>

              {typeof result?.amountInr === 'number' && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Amount (INR)</span>
                  <span className="font-mono font-bold text-slate-900">₹{result.amountInr} INR</span>
                </div>
              )}

              {typeof result?.amountBdt === 'number' && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Store Credit / Value</span>
                  <span className="font-mono font-bold text-emerald-600">৳{result.amountBdt} BDT</span>
                </div>
              )}

              {typeof result?.newWalletBalance === 'number' && (
                <div className="flex items-center justify-between pt-1.5 border-t border-slate-200">
                  <span className="text-slate-600 font-bold">Updated Wallet Balance</span>
                  <span className="font-mono font-black text-emerald-600">৳{result.newWalletBalance}</span>
                </div>
              )}

              {result?.alreadyFulfilled && (
                <p className="text-[11px] text-blue-700 pt-1">
                  Already verified previously — single-fulfillment guard prevented duplicate credits.
                </p>
              )}
            </div>

            {/* Delivered Keys Box when order was auto-fulfilled on server */}
            {isSuccess && Array.isArray(result?.deliveredKeys) && result.deliveredKeys.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                  <Key className="w-4 h-4 text-emerald-600" />
                  <span>Unlocked License Key{result.deliveredKeys.length > 1 ? 's' : ''}</span>
                </div>
                <div className="space-y-1.5">
                  {result.deliveredKeys.map((k, idx) => (
                    <div
                      key={`${k}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-emerald-200 shadow-sm"
                    >
                      <code className="font-mono text-emerald-700 font-bold break-all select-all">{k}</code>
                      <button
                        type="button"
                        onClick={() => handleCopyKey(k, idx)}
                        className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        {copiedKeyIdx === idx ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedKeyIdx === idx ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Notice when verified SUCCESS via PayHub API without server-side Firestore Admin key */}
            {isSuccess && !result?.serverFulfilled && (
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-[11px] leading-relaxed">
                Payment is confirmed <strong>SUCCESS</strong> by PayHub and flagged as verified on your order/deposit record. If instant balance/key release is not enabled via <code className="font-mono bg-white px-1 rounded border border-blue-200">FIREBASE_SERVICE_ACCOUNT_JSON</code>, Admin will approve it directly from the PayHub Verified queue.
              </div>
            )}

            {reopenError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-medium">
                {reopenError}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              {isSuccess ? (
                <>
                  {result?.kind === 'order' ? (
                    <button
                      type="button"
                      onClick={() => {
                        onDismiss();
                        if (result.deliveredKeys && result.deliveredKeys.length > 0) {
                          onOpenMyKeys();
                        } else {
                          onOpenMyOrders('all');
                        }
                      }}
                      className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                    >
                      {result.deliveredKeys && result.deliveredKeys.length > 0 ? (
                        <>
                          <Key className="w-4 h-4" />
                          <span>Open My Keys</span>
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="w-4 h-4" />
                          <span>View My Orders</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onDismiss();
                        onOpenWallet();
                      }}
                      className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                    >
                      <Wallet className="w-4 h-4" />
                      <span>Back to Wallet</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onDismiss}
                    className="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                  >
                    Done
                  </button>
                </>
              ) : (
                <>
                  {!isAuthenticated && onOpenAuth ? (
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Sign In to Verify</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isChecking || isReopening}
                      onClick={() => runVerification(payhubOrderId)}
                      className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 shadow-sm"
                    >
                      <RefreshCw className={`w-4 h-4 ${isChecking ? 'animate-spin' : ''}`} />
                      <span>{isChecking ? 'Checking...' : 'Re-Check Status'}</span>
                    </button>
                  )}

                  {isExpired && (
                    <button
                      type="button"
                      disabled={isReopening || isChecking}
                      onClick={handleReopenExpired}
                      className="flex-1 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 shadow-sm"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>{isReopening ? 'Opening...' : 'Re-open Checkout'}</span>
                    </button>
                  )}

                  {isPending && result?.paymentUrl && (
                    <a
                      href={result.paymentUrl}
                      className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Open PayHub Link</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={onDismiss}
                    className="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                  >
                    Close
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
