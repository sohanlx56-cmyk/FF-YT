import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Loader2, AlertTriangle, X, ArrowRight } from 'lucide-react';

interface BongopayReturnModalProps {
  status: 'success' | 'cancel' | null;
  orderId: string | null;
  onDismiss: () => void;
  onOpenOrders: () => void;
}

export const BongopayReturnModal: React.FC<BongopayReturnModalProps> = ({
  status,
  orderId,
  onDismiss,
  onOpenOrders,
}) => {
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState<boolean | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!status) return;
    if (status === 'cancel') {
      setVerifying(false);
      setVerified(false);
      setMessage('পেমেন্ট বাতিল করা হয়েছে। আপনি চাইলে আবার চেষ্টা করতে পারেন।');
      return;
    }

    if (!orderId) {
      setVerifying(false);
      setVerified(false);
      setMessage('Order reference পাওয়া যায়নি।');
      return;
    }

    let active = true;
    setVerifying(true);
    setVerified(null);
    setMessage('');

    fetch('/api/bongopay/verify-payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order_id: orderId }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (res.ok && data?.verified) {
          setVerified(true);
          setMessage('BongoPay পেমেন্ট সফলভাবে নিশ্চিত হয়েছে!');
        } else {
          setVerified(false);
          setMessage(
            data?.error ||
              data?.message ||
              'পেমেন্ট এখনো ভেরিফাই হচ্ছে। কিছুক্ষণ পর Orders পেজে চেক করুন।'
          );
        }
      })
      .catch(() => {
        if (!active) return;
        setVerified(false);
        setMessage('সার্ভারের সাথে যোগাযোগ করা যায়নি। Orders পেজে স্ট্যাটাস দেখুন।');
      })
      .finally(() => {
        if (active) setVerifying(false);
      });

    return () => {
      active = false;
    };
  }, [status, orderId]);

  if (!status) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl max-w-md w-full p-6 space-y-4 relative">
        <button
          type="button"
          onClick={onDismiss}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        {verifying ? (
          <div className="text-center py-4 space-y-3">
            <Loader2 className="w-10 h-10 text-blue-600 animate-spin mx-auto" />
            <h3 className="text-lg font-black text-slate-900">BongoPay পেমেন্ট চেক হচ্ছে...</h3>
            <p className="text-xs text-slate-500 font-mono">{orderId}</p>
          </div>
        ) : verified ? (
          <div className="text-center py-2 space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-black text-slate-900">পেমেন্ট সফল হয়েছে!</h3>
            <p className="text-xs text-slate-600 leading-relaxed">{message}</p>
            {orderId && (
              <div className="text-xs font-mono font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2">
                Ref: {orderId}
              </div>
            )}
          </div>
        ) : status === 'cancel' ? (
          <div className="text-center py-2 space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
              <XCircle className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-black text-slate-900">পেমেন্ট বাতিল হয়েছে</h3>
            <p className="text-xs text-slate-600 leading-relaxed">{message}</p>
          </div>
        ) : (
          <div className="text-center py-2 space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-black text-slate-900">পেমেন্ট ভেরিফিকেশন চলছে</h3>
            <p className="text-xs text-slate-600 leading-relaxed">{message}</p>
            {orderId && (
              <div className="text-xs font-mono font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                Ref: {orderId}
              </div>
            )}
          </div>
        )}

        {!verifying && (
          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={onDismiss}
              className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                onDismiss();
                onOpenOrders();
              }}
              className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
            >
              <span>View Orders</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
