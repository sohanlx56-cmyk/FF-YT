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
  onExploreGames,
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
    { key: 'placed', label: 'Order Placed', labelBn: 'অর্ডার জমা হয়েছে', desc: 'Received in 2XESHOP system' },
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

    // Pending
    if (stepIndex === 0) return 'active';
    return 'pending';
  };

  if (!isAuthenticated || !user) {
    return (
      <div className="py-12 max-w-md mx-auto px-4 text-center">
        <div className="bg-[#101426] border border-cyan-500/30 rounded-3xl p-8 shadow-2xl space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-black text-white">Sign In to Track Orders</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            For customer privacy, order statuses and activation keys can only be viewed by the account owner.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="py-6 sm:py-10 max-w-3xl mx-auto px-4 sm:px-6">
      
      {/* Title */}
      <div className="text-center max-w-lg mx-auto mb-8">
        <span className="text-xs font-bold text-cyan-400 uppercase tracking-widest bg-cyan-950/40 border border-cyan-500/20 px-3 py-1 rounded-full">
          LIVE STATUS TRACKER
        </span>
        <h1 className="text-2xl sm:text-3xl font-black text-white mt-3">
          Track Your Order
        </h1>
        <p className="text-xs text-slate-400 mt-1.5">
          Enter your Order ID (e.g. #6832 or 6832) to check real-time progress.
        </p>

        {/* Search Bar */}
        <form onSubmit={handleSearch} className="mt-5 flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              required
              placeholder="Enter Order ID (e.g. #6832)"
              value={searchId}
              onChange={(e) => setSearchId(e.target.value)}
              className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[#101426] border border-slate-700 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-cyan-400 shadow-inner"
            />
          </div>

          <button
            type="submit"
            className="px-6 py-3 rounded-2xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-sm transition-all shadow-lg shadow-cyan-950/40 cursor-pointer"
          >
            Track
          </button>
        </form>
      </div>

      {/* Result Section */}
      {hasSearched && !trackedOrder && (
        <div className="bg-[#101426] border border-slate-800 rounded-3xl p-8 text-center animate-in fade-in">
          <div className="w-12 h-12 rounded-full bg-rose-950/60 text-rose-400 border border-rose-500/30 flex items-center justify-center mx-auto mb-3">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-white">Order Not Found</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
            We couldn't locate an order matching "{searchId}". Please check the ID or contact support with your payment SMS details.
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <button
              onClick={onOpenSupport}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
            >
              Contact Support
            </button>
          </div>
        </div>
      )}

      {trackedOrder && (
        <div className="bg-[#101426] border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6 animate-in fade-in">
          
          {/* Order Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-800 gap-3">
            <div>
              <span className="text-xs font-mono text-cyan-400 font-bold tracking-wider">
                ORDER REFERENCE
              </span>
              <h2 className="text-2xl font-black text-white mt-0.5">
                {trackedOrder.orderId}
              </h2>
              <p className="text-xs text-slate-400">
                Created: {new Date(trackedOrder.createdAt).toLocaleString()}
              </p>
            </div>

            <div className="flex flex-col sm:items-end">
              <span className="text-[11px] text-slate-400 uppercase tracking-wider">
                CURRENT STATUS
              </span>
              <span className={`text-xs font-black px-3 py-1 rounded-full mt-1 ${
                trackedOrder.orderStatus === 'Completed'
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                  : trackedOrder.orderStatus === 'Processing'
                  ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                  : 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
              }`}>
                {trackedOrder.orderStatus}
              </span>
            </div>
          </div>

          {/* Visual 4-Step Timeline */}
          <div className="py-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 relative">
              {timelineSteps.map((step, idx) => {
                const status = getStepStatus(idx, trackedOrder.orderStatus);

                return (
                  <div key={step.key} className="relative flex sm:flex-col items-center sm:text-center gap-3 sm:gap-2">
                    {/* Circle icon */}
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shrink-0 z-10 transition-colors ${
                      status === 'completed'
                        ? 'bg-emerald-500 text-[#080A12] shadow-[0_0_12px_rgba(16,185,129,0.4)]'
                        : status === 'active'
                        ? 'bg-cyan-500 text-white animate-pulse ring-4 ring-cyan-500/20 shadow-[0_0_12px_rgba(34,211,238,0.5)]'
                        : 'bg-slate-800 text-slate-500 border border-slate-700'
                    }`}>
                      {status === 'completed' ? (
                        <CheckCircle2 className="w-5 h-5" />
                      ) : (
                        <span>0{idx + 1}</span>
                      )}
                    </div>

                    <div className="sm:mt-2 text-left sm:text-center">
                      <h4 className={`text-xs font-bold leading-tight ${
                        status === 'completed' ? 'text-emerald-300' : status === 'active' ? 'text-cyan-300' : 'text-slate-500'
                      }`}>
                        {language === 'bn' ? step.labelBn : step.label}
                      </h4>
                      <p className="text-[10px] text-slate-400 mt-0.5 hidden sm:block">
                        {step.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Digital Code Reveal if available */}
          {trackedOrder.digitalCode && (
            <div className="p-5 bg-[#090d19] border border-cyan-500/40 rounded-2xl">
              <span className="text-[11px] font-bold text-cyan-300 uppercase tracking-wider block mb-2">
                YOUR ACTIVATION KEY / CODE
              </span>
              <div className="flex items-center justify-between bg-black/60 px-4 py-3 rounded-xl border border-slate-700 font-mono text-sm sm:text-base text-emerald-400 font-bold">
                <span>{trackedOrder.digitalCode}</span>
                <button
                  onClick={() => handleCopyCode(trackedOrder.digitalCode!)}
                  className="p-1.5 rounded text-slate-400 hover:text-white"
                >
                  {copiedCode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {/* Detailed Order Breakdown */}
          <div className="bg-[#0b0f20] border border-slate-800/90 rounded-2xl p-4 sm:p-5 text-xs space-y-2.5">
            <h4 className="font-bold text-white uppercase tracking-wider text-xs mb-1">
              Order Summary
            </h4>

            <div className="flex justify-between py-1 border-b border-slate-800">
              <span className="text-slate-400">Game / Service:</span>
              <span className="font-semibold text-white">{trackedOrder.gameName}</span>
            </div>

            <div className="flex justify-between py-1 border-b border-slate-800">
              <span className="text-slate-400">Package Details:</span>
              <span className="font-semibold text-white">{trackedOrder.packageName} (x{trackedOrder.quantity})</span>
            </div>

            {trackedOrder.playerId && (
              <div className="flex justify-between py-1 border-b border-slate-800">
                <span className="text-slate-400">Player ID (UID):</span>
                <span className="font-mono font-bold text-cyan-400">{trackedOrder.playerId}</span>
              </div>
            )}

            <div className="flex justify-between py-1 border-b border-slate-800">
              <span className="text-slate-400">Payment Gateway:</span>
              <span className="font-medium text-white capitalize">{trackedOrder.paymentMethod}</span>
            </div>

            {trackedOrder.transactionReference && (
              <div className="flex justify-between py-1 border-b border-slate-800">
                <span className="text-slate-400">Transaction ID (TrxID):</span>
                <span className="font-mono text-emerald-400">{trackedOrder.transactionReference}</span>
              </div>
            )}

            <div className="flex justify-between py-1">
              <span className="text-slate-400">Total BDT Paid:</span>
              <span className="text-base font-black text-emerald-400">৳{trackedOrder.totalPrice}</span>
            </div>
          </div>

          {/* Need help footer */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
            <span>Any issues or questions regarding this order?</span>
            <a
              href={`https://wa.me/8801799882211?text=Hello%202XESHOP,%20regarding%20Order%20${trackedOrder.orderId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Priority WhatsApp Inquiry</span>
            </a>
          </div>

        </div>
      )}

      {/* Recent Orders quick chips (strictly isolated to user.uid) */}
      {!hasSearched && myOrders.length > 0 && (
        <div className="mt-8 bg-[#101426] border border-slate-800 rounded-3xl p-5">
          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
            Your Recent Orders
          </h4>
          <div className="space-y-2">
            {myOrders.slice(0, 3).map(o => (
              <button
                key={o.id}
                onClick={() => {
                  setSearchId(o.orderId);
                  setTrackedOrder(o);
                  setHasSearched(true);
                }}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-[#0b0f20] hover:bg-[#12182f] border border-slate-800 transition-colors text-left"
              >
                <div>
                  <span className="font-mono font-bold text-white text-xs">{o.orderId}</span>
                  <span className="text-slate-400 text-xs ml-2">{o.gameName} — ৳{o.totalPrice}</span>
                </div>
                <span className="text-[11px] text-cyan-400 font-medium">Track Status →</span>
              </button>
            ))}
          </div>
        </div>
      )}

    </div>
  );
};
