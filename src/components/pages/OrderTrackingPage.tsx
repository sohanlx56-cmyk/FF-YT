import React, { useState, useEffect } from 'react';
import { useOrder } from '../../context/OrderContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  Search,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Send,
  Lock
} from 'lucide-react';
import { Order } from '../../types';

interface OrderTrackingPageProps {
  initialOrderId?: string;
  onExploreGames: () => void;
  onOpenSupport: () => void;
}

export const OrderTrackingPage: React.FC<OrderTrackingPageProps> = ({
  initialOrderId,
  onOpenSupport
}) => {
  const { getOrderById, orders } = useOrder();
  const { user, isAuthenticated } = useAuth();
  const { language } = useLanguage();
  const [searchId, setSearchId] = useState(initialOrderId || '');
  const [trackedOrder, setTrackedOrder] = useState<Order | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const myOrders = user?.uid ? orders.filter(o => o.userId === user.uid) : [];

  useEffect(() => {
    if (initialOrderId && user?.uid) {
      const found = getOrderById(initialOrderId);
      if (found) {
        setTrackedOrder(found);
        setHasSearched(true);
      }
    }
  }, [initialOrderId, user?.uid]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchId.trim()) return;
    const found = getOrderById(searchId.trim());
    setTrackedOrder(found || null);
    setHasSearched(true);
  };

  const handleCopyCode = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const timelineSteps = [
    { key: 'placed', label: 'Order Placed', labelBn: 'অর্ডার জমা হয়েছে', desc: 'Received in FF YT SHOP system' },
    { key: 'verification', label: 'Payment Verification', labelBn: 'পেমেন্ট যাচাইকরণ', desc: 'TrxID & Gateway check' },
    { key: 'processing', label: 'Processing Top-Up', labelBn: 'টপ-আপ প্রসেসিং', desc: 'UID dispatch initiated' },
    { key: 'completed', label: 'Completed & Delivered', labelBn: 'ডেলিভারি সম্পন্ন', desc: 'In-game mail / license ready' }
  ];

  const getStepStatus = (stepIndex: number, currentStatus: string) => {
    if (currentStatus === 'Completed') return 'completed';
    if (currentStatus === 'Rejected' || currentStatus === 'Cancelled') {
      return stepIndex === 0 ? 'completed' : 'error';
    }
    if (currentStatus === 'Processing') {
      if (stepIndex <= 1) return 'completed';
      if (stepIndex === 2) return 'active';
      return 'pending';
    }
    if (currentStatus === 'Payment Verification') {
      if (stepIndex === 0) return 'completed';
      if (stepIndex === 1) return 'active';
      return 'pending';
    }
    if (stepIndex === 0) return 'active';
    return 'pending';
  };

  if (!isAuthenticated || !user) {
    return (
      <div className="py-12 max-w-md mx-auto px-4 text-center">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 shadow-sm space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-black text-slate-900">Sign In to Track Orders</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            For customer privacy, order statuses and activation keys can only be viewed by the account owner.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="py-6 sm:py-10 max-w-3xl mx-auto px-4 sm:px-6">
      <div className="text-center max-w-lg mx-auto mb-8">
        <span className="text-xs font-bold text-blue-700 uppercase tracking-widest bg-blue-50 border border-blue-200 px-3 py-1 rounded-full">
          LIVE STATUS TRACKER
        </span>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-3">
          Track Your Order
        </h1>
        <p className="text-xs text-slate-500 mt-1.5">
          Enter your Order ID (e.g. #6832 or 6832) to check real-time progress.
        </p>

        <form onSubmit={handleSearch} className="mt-5 flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              required
              placeholder="Enter Order ID (e.g. #6832)"
              value={searchId}
              onChange={(e) => setSearchId(e.target.value)}
              className="w-full pl-10 pr-4 py-3 rounded-2xl bg-white border border-slate-300 text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:border-blue-500 shadow-xs"
            />
          </div>

          <button
            type="submit"
            className="px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition-all shadow-xs cursor-pointer"
          >
            Track
          </button>
        </form>
      </div>

      {hasSearched && !trackedOrder && (
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center shadow-xs animate-in fade-in">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center mx-auto mb-3">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">Order Not Found</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            We couldn't locate an order matching "{searchId}". Please check the ID or contact support.
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <button
              onClick={onOpenSupport}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
            >
              Contact Support
            </button>
          </div>
        </div>
      )}

      {trackedOrder && (
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6 animate-in fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-3">
            <div>
              <span className="text-xs font-mono text-blue-600 font-bold tracking-wider">ORDER REFERENCE</span>
              <h2 className="text-2xl font-black text-slate-900 mt-0.5">{trackedOrder.orderId}</h2>
              <p className="text-xs text-slate-500">Created: {new Date(trackedOrder.createdAt).toLocaleString()}</p>
            </div>

            <div className="flex flex-col sm:items-end">
              <span className="text-[11px] text-slate-500 uppercase tracking-wider">CURRENT STATUS</span>
              <span className={`text-xs font-black px-3 py-1 rounded-full mt-1 border ${
                trackedOrder.orderStatus === 'Completed'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : trackedOrder.orderStatus === 'Processing'
                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                  : 'bg-blue-50 text-blue-700 border-blue-200'
              }`}>
                {trackedOrder.orderStatus}
              </span>
            </div>
          </div>

          <div className="py-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 relative">
              {timelineSteps.map((step, idx) => {
                const status = getStepStatus(idx, trackedOrder.orderStatus);
                return (
                  <div key={step.key} className="relative flex sm:flex-col items-center sm:text-center gap-3 sm:gap-2">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shrink-0 z-10 transition-colors ${
                      status === 'completed'
                        ? 'bg-emerald-600 text-white'
                        : status === 'active'
                        ? 'bg-blue-600 text-white animate-pulse ring-4 ring-blue-100'
                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                    }`}>
                      {status === 'completed' ? <CheckCircle2 className="w-5 h-5" /> : <span>0{idx + 1}</span>}
                    </div>
                    <div className="sm:mt-2 text-left sm:text-center">
                      <h4 className={`text-xs font-bold leading-tight ${
                        status === 'completed' ? 'text-emerald-700' : status === 'active' ? 'text-blue-700' : 'text-slate-500'
                      }`}>
                        {language === 'bn' ? step.labelBn : step.label}
                      </h4>
                      <p className="text-[10px] text-slate-500 mt-0.5 hidden sm:block">{step.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {trackedOrder.digitalCode && (
            <div className="p-5 bg-emerald-50/60 border border-emerald-200 rounded-2xl">
              <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider block mb-2">
                YOUR ACTIVATION KEY / CODE
              </span>
              <div className="flex items-center justify-between bg-white px-4 py-3 rounded-xl border border-emerald-200 font-mono text-sm sm:text-base text-emerald-700 font-bold">
                <span>{trackedOrder.digitalCode}</span>
                <button
                  onClick={() => handleCopyCode(trackedOrder.digitalCode!)}
                  className="p-1.5 rounded text-slate-400 hover:text-emerald-700 cursor-pointer"
                >
                  {copiedCode ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 text-xs space-y-2.5">
            <h4 className="font-bold text-slate-900 uppercase tracking-wider text-xs mb-1">Order Summary</h4>
            <div className="flex justify-between py-1 border-b border-slate-200">
              <span className="text-slate-500">Game / Service:</span>
              <span className="font-semibold text-slate-900">{trackedOrder.gameName}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200">
              <span className="text-slate-500">Package Details:</span>
              <span className="font-semibold text-slate-900">{trackedOrder.packageName} (x{trackedOrder.quantity})</span>
            </div>
            {trackedOrder.playerId && (
              <div className="flex justify-between py-1 border-b border-slate-200">
                <span className="text-slate-500">Player ID (UID):</span>
                <span className="font-mono font-bold text-blue-700">{trackedOrder.playerId}</span>
              </div>
            )}
            <div className="flex justify-between py-1 border-b border-slate-200">
              <span className="text-slate-500">Payment Gateway:</span>
              <span className="font-medium text-slate-900 capitalize">{trackedOrder.paymentMethod}</span>
            </div>
            {trackedOrder.transactionReference && (
              <div className="flex justify-between py-1 border-b border-slate-200">
                <span className="text-slate-500">Transaction ID (TrxID):</span>
                <span className="font-mono text-emerald-700 font-bold">{trackedOrder.transactionReference}</span>
              </div>
            )}
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Total BDT Paid:</span>
              <span className="text-base font-black text-emerald-700">৳{trackedOrder.totalPrice}</span>
            </div>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <span>Any issues or questions regarding this order?</span>
            <a
              href={`https://wa.me/8801799882211?text=Hello%20FF%20YT%20SHOP,%20regarding%20Order%20${trackedOrder.orderId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Priority WhatsApp Inquiry</span>
            </a>
          </div>
        </div>
      )}

      {!hasSearched && myOrders.length > 0 && (
        <div className="mt-8 bg-white border border-slate-200 shadow-xs rounded-3xl p-5">
          <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">Your Recent Orders</h4>
          <div className="space-y-2">
            {myOrders.slice(0, 3).map(o => (
              <button
                key={o.id}
                onClick={() => {
                  setSearchId(o.orderId);
                  setTrackedOrder(o);
                  setHasSearched(true);
                }}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 transition-colors text-left cursor-pointer"
              >
                <div>
                  <span className="font-mono font-bold text-slate-900 text-xs">{o.orderId}</span>
                  <span className="text-slate-600 text-xs ml-2">{o.gameName} — ৳{o.totalPrice}</span>
                </div>
                <span className="text-[11px] text-blue-600 font-bold">Track →</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
