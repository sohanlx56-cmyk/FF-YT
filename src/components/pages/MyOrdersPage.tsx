import React, { useState, useEffect, useRef } from 'react';
import { useOrder } from '../../context/OrderContext';
import { useAuth } from '../../context/AuthContext';
import { useAdmin } from '../../context/AdminContext';
import {
  ShoppingBag,
  Clock,
  CheckCircle2,
  ChevronRight,
  Search,
  Wallet,
  XCircle,
  RefreshCw,
  Key,
  Copy,
  Check,
  Eye,
  EyeOff,
  ShieldCheck,
  FileText,
  ExternalLink,
  Download,
  Sparkles
} from 'lucide-react';
import { openAiSpecialist } from '../../services/aiAssistantClient';
import confetti from 'canvas-confetti';
import { isDepositApprovedStatus } from '../../utils/syncHelpers';
import { extractOrderKeys, resolveOrderDualStatus } from '../../utils/keyStockEngine';
import { computeOrderProgressSteps, formatOrderReceiptText } from '../../utils/gamingPlatformHelpers';
import { Order, DeliveryStatus, PaymentStatus } from '../../types';
import { OrderDetailModal } from '../modals/OrderDetailModal';
import { SafeImage } from '../common/SafeImage';

interface MyOrdersPageProps {
  onTrackOrder: (orderId: string) => void;
  onExploreGames: () => void;
  onOpenMyKeys?: () => void;
  initialFilter?: string;
}

interface UnifiedOrderEntry {
  kind: 'order' | 'deposit';
  id: string;
  refCode: string;
  title: string;
  subtitle: string;
  gameId?: string;
  imageUrl?: string;
  playerId?: string;
  transactionReference?: string;
  paymentMethod: string;
  amount: number;
  bonusAmount?: number;
  statusLabel: string;
  paymentBadge: PaymentStatus;
  deliveryBadge: DeliveryStatus;
  isManualPending: boolean;
  deliveredKeys: string[];
  searchableStatus: string;
  rejectionReason?: string;
  createdAt: string;
  rawOrder?: Order;
}

export const MyOrdersPage: React.FC<MyOrdersPageProps> = ({
  onTrackOrder,
  onExploreGames,
  onOpenMyKeys,
  initialFilter = 'all'
}) => {
  const { orders, deposits, isLoadingData, refreshOrdersAndDeposits, showToast } = useOrder();
  const { user, isAuthenticated, refreshUserProfile } = useAuth();
  const { products, siteSettings } = useAdmin();

  const [filterStatus, setFilterStatus] = useState<string>(initialFilter || 'all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [hiddenKeyOrderIds, setHiddenKeyOrderIds] = useState<Record<string, boolean>>({});
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);

  // Track pending manual orders across real-time updates to celebrate live Admin approvals
  const prevPendingOrderIdsRef = useRef<Set<string>>(new Set());
  const hasInitializedTrackerRef = useRef<boolean>(false);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([refreshOrdersAndDeposits(), refreshUserProfile()]);
    setIsRefreshing(false);
  };

  useEffect(() => {
    if (initialFilter) {
      setFilterStatus(initialFilter);
    }
  }, [initialFilter]);

  useEffect(() => {
    if (!user?.uid) return;
    const myOrders = orders.filter(
      (o) =>
        o.userId === user.uid ||
        (!o.userId && !!user.email && (o.customerEmail || '').toLowerCase() === user.email.toLowerCase())
    );

    const nextPendingIds = new Set<string>();
    const newlyApproved: Order[] = [];

    for (const order of myOrders) {
      const { deliveryBadge, paymentBadge } = resolveOrderDualStatus(order);
      const isPendingManual =
        order.paymentMethod !== 'wallet' &&
        (paymentBadge === 'VERIFICATION_PENDING' ||
          order.orderStatus === 'Payment Verification' ||
          order.orderStatus === 'Pending');

      if (isPendingManual) {
        nextPendingIds.add(order.id);
      } else if (
        hasInitializedTrackerRef.current &&
        prevPendingOrderIdsRef.current.has(order.id) &&
        (deliveryBadge === 'DELIVERED' || order.orderStatus === 'Completed' || order.orderStatus === 'Approved')
      ) {
        newlyApproved.push(order);
      }
    }

    if (newlyApproved.length > 0) {
      try {
        confetti({
          particleCount: 55,
          spread: 60,
          origin: { y: 0.7 }
        });
      } catch {
        // ignore headless confetti fallback
      }
      const first = newlyApproved[0];
      showToast(
        'success',
        'Order Approved & Key Delivered!',
        `${first.orderId} (${first.gameName}) has been approved and your key is ready.`
      );
      refreshUserProfile().catch(() => {});
    }

    prevPendingOrderIdsRef.current = nextPendingIds;
    hasInitializedTrackerRef.current = true;
  }, [orders, user?.uid, user?.email]);

  if (!isAuthenticated || !user) {
    return (
      <div className="py-12 max-w-md mx-auto px-4 text-center">
        <div className="glass-floating rounded-3xl p-8 space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 flex items-center justify-center mx-auto">
            <ShoppingBag className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-black text-white">Sign In to View Your Orders</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Your order history, license keys, and deposit receipts are strictly private to your account. Please log in to view your purchases.
          </p>
        </div>
      </div>
    );
  }

  // Strictly enforce per-user UID isolation
  const myOrders = orders.filter(
    (order) =>
      order.userId === user.uid ||
      (!order.userId && !!user.email && (order.customerEmail || '').toLowerCase() === user.email.toLowerCase())
  );

  const myDeposits = deposits.filter((dep) => dep.userId === user.uid);

  const unifiedEntries: UnifiedOrderEntry[] = [
    ...myOrders.map((order): UnifiedOrderEntry => {
      const matchedProduct = products.find((p) => p.id === order.gameId);
      const { paymentBadge, deliveryBadge } = resolveOrderDualStatus(order);
      const isManualPending =
        order.paymentMethod !== 'wallet' &&
        (paymentBadge === 'VERIFICATION_PENDING' ||
          order.orderStatus === 'Payment Verification' ||
          order.orderStatus === 'Pending');
      const deliveredKeys = extractOrderKeys(order);

      return {
        kind: 'order',
        id: order.id,
        refCode: order.orderId,
        title: order.gameName,
        subtitle: `${order.packageName}${order.duration ? ` (${order.duration})` : ''} · Qty ${order.quantity || 1}`,
        gameId: order.gameId,
        imageUrl: matchedProduct?.image || '',
        playerId: order.playerId,
        transactionReference: order.transactionReference,
        paymentMethod: order.paymentMethod,
        amount: order.totalPrice,
        statusLabel: order.orderStatus || 'Payment Verification',
        paymentBadge,
        deliveryBadge,
        isManualPending,
        deliveredKeys,
        searchableStatus: `${order.orderStatus || ''} ${order.paymentStatus || ''} ${paymentBadge} ${deliveryBadge}`.toLowerCase(),
        rejectionReason: order.rejectionReason,
        createdAt: order.createdAt,
        rawOrder: order
      };
    }),
    ...myDeposits.map((dep): UnifiedOrderEntry => {
      const isApproved = isDepositApprovedStatus(dep.status);
      const isRejected = dep.status === 'REJECTED';
      const normalizedStatus = isApproved
        ? 'Completed'
        : isRejected
        ? 'Rejected'
        : 'Payment Verification';
      const paymentBadge: PaymentStatus = isApproved
        ? 'PAID'
        : isRejected
        ? 'REJECTED'
        : 'VERIFICATION_PENDING';
      const deliveryBadge: DeliveryStatus = isApproved
        ? 'DELIVERED'
        : isRejected
        ? 'REJECTED'
        : 'PENDING';

      const rawMethod = dep.paymentMethod || dep.method || 'bkash';
      const displayMethod = rawMethod === 'payhub' ? 'UPI / Paytm (INR)' : rawMethod.toUpperCase();
      return {
        kind: 'deposit',
        id: dep.id,
        refCode: dep.depositRef || dep.id,
        title: 'Wallet Add Money / Deposit',
        subtitle: `Wallet Balance Top-Up (${displayMethod}${typeof dep.amountInr === 'number' ? ` · ₹${dep.amountInr}` : ''})`,
        transactionReference: dep.transactionReference,
        paymentMethod: rawMethod === 'payhub' ? 'UPI / Paytm' : rawMethod,
        amount: dep.amount,
        bonusAmount: dep.bonusAmount,
        statusLabel: normalizedStatus,
        paymentBadge,
        deliveryBadge,
        isManualPending: !isApproved && !isRejected,
        deliveredKeys: [],
        searchableStatus: `${normalizedStatus} ${dep.status} deposit verification ${isApproved ? 'completed' : ''}`.toLowerCase(),
        rejectionReason: dep.rejectionReason,
        createdAt: dep.createdAt
      };
    })
  ].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

  // Manual QR orders or deposits waiting for Admin verification (never Wallet orders)
  const pendingApprovalEntries = unifiedEntries.filter((e) => e.isManualPending);

  const filteredEntries = unifiedEntries.filter((entry) => {
    const matchesFilter =
      filterStatus === 'all' ||
      (filterStatus === 'deposits'
        ? entry.kind === 'deposit'
        : filterStatus === 'completed'
        ? entry.deliveryBadge === 'DELIVERED' || entry.searchableStatus.includes('completed')
        : filterStatus === 'verification'
        ? entry.isManualPending || entry.searchableStatus.includes('verification')
        : entry.searchableStatus.includes(filterStatus.toLowerCase()));

    const term = (searchQuery || '').toLowerCase();
    const matchesSearch =
      !term ||
      (entry.refCode || '').toLowerCase().includes(term) ||
      (entry.title || '').toLowerCase().includes(term) ||
      (entry.subtitle || '').toLowerCase().includes(term) ||
      (entry.transactionReference && entry.transactionReference.toLowerCase().includes(term)) ||
      (entry.playerId && entry.playerId.toLowerCase().includes(term));
    return matchesFilter && matchesSearch;
  });

  const handleCopyKey = (keyId: string, code: string, label = 'License key') => {
    navigator.clipboard.writeText(code);
    setCopiedKeyId(keyId);
    showToast('success', `${label} Copied`, `${code} copied to clipboard.`);
    setTimeout(() => setCopiedKeyId(null), 1800);
  };

  const brandName = `${siteSettings.brandPrefix || '2XE'}${siteSettings.brandHighlight || 'SHOP'}`;

  const handleCopyReceipt = (order: Order) => {
    const text = formatOrderReceiptText(order, brandName);
    navigator.clipboard.writeText(text);
    showToast('success', 'Receipt Copied', `${order.orderId} receipt copied to clipboard.`);
  };

  const handleDownloadReceipt = (order: Order) => {
    const text = formatOrderReceiptText(order, brandName);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${order.orderId.replace(/[^a-zA-Z0-9_-]/g, '')}_receipt.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const renderPaymentBadge = (badge: PaymentStatus) => {
    if (badge === 'PAID') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3" />
          <span>Payment: PAID</span>
        </span>
      );
    }
    if (badge === 'REJECTED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-300 text-[11px] font-bold whitespace-nowrap">
          <XCircle className="w-3 h-3" />
          <span>Payment: REJECTED</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] font-bold whitespace-nowrap">
        <Clock className="w-3 h-3" />
        <span>Payment: PENDING</span>
      </span>
    );
  };

  const renderDeliveryBadge = (badge: DeliveryStatus, kind: 'order' | 'deposit') => {
    const labelPrefix = kind === 'deposit' ? 'Credit' : 'Delivery';
    if (badge === 'DELIVERED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 text-[11px] font-bold whitespace-nowrap">
          <ShieldCheck className="w-3 h-3" />
          <span>{labelPrefix}: {kind === 'deposit' ? 'CREDITED' : 'DELIVERED'}</span>
        </span>
      );
    }
    if (badge === 'REJECTED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-300 text-[11px] font-bold whitespace-nowrap">
          <XCircle className="w-3 h-3" />
          <span>{labelPrefix}: REJECTED</span>
        </span>
      );
    }
    if (badge === 'CANCELLED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-800 border border-slate-600 text-slate-300 text-[11px] font-bold whitespace-nowrap">
          <span>{labelPrefix}: CANCELLED</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] font-bold whitespace-nowrap">
        <Clock className="w-3 h-3" />
        <span>{labelPrefix}: PENDING</span>
      </span>
    );
  };

  const selectedModalProduct = selectedOrder
    ? products.find((p) => p.id === selectedOrder.gameId)
    : undefined;

  return (
    <div className="py-6 sm:py-10 max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
      {/* Header & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-white">
              My Orders & Deposits
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Track real-time payment verification, instant wallet deliveries, and purchased keys
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                openAiSpecialist({
                  topic: 'buying-keys',
                  prompt:
                    'Check my recent order/deposit status and help me if any payment verification or key delivery is pending.',
                  autoSend: true,
                })
              }
              className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0C2138] hover:bg-[#112D4D] border border-cyan-500/40 text-cyan-200 text-xs font-bold cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#00F0FF]" />
              <span>AI Order Help</span>
            </button>

            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#101426] hover:bg-slate-800 border border-slate-700 text-cyan-300 text-xs font-bold shrink-0 cursor-pointer disabled:opacity-60 transition-colors"
              title="Sync latest status from server"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Syncing' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: 'All' },
            {
              id: 'verification',
              label: `Pending${pendingApprovalEntries.length > 0 ? ` (${pendingApprovalEntries.length})` : ''}`,
            },
            { id: 'completed', label: 'Completed' },
            { id: 'rejected', label: 'Failed / Rejected' },
            { id: 'deposits', label: 'Deposits' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterStatus(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer backdrop-blur-md ${
                filterStatus === tab.id
                  ? 'bg-[#0C243D]/90 border border-[#00F0FF] text-white shadow-[0_0_14px_rgba(0,240,255,0.2)]'
                  : 'glass-panel text-slate-300 hover:text-white hover:border-cyan-500/40'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Real-Time Customer Activity Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="glass-panel rounded-2xl p-3 sm:p-3.5">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
            Wallet Balance
          </span>
          <span className="font-mono-num text-lg sm:text-xl font-black text-emerald-400">
            ৳{user.walletBalance ?? user.balance ?? 0}
          </span>
        </div>
        <div className="glass-panel rounded-2xl p-3 sm:p-3.5">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
            Completed Orders
          </span>
          <span className="font-mono-num text-lg sm:text-xl font-black text-white">
            {myOrders.filter((o) => resolveOrderDualStatus(o).deliveryBadge === 'DELIVERED').length}
          </span>
        </div>
        <div className="glass-panel rounded-2xl p-3 sm:p-3.5">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
            Keys Unlocked
          </span>
          <span className="font-mono-num text-lg sm:text-xl font-black text-[#00F0FF]">
            {myOrders.reduce((acc, o) => acc + extractOrderKeys(o).length, 0)}
          </span>
        </div>
        <div className="glass-panel rounded-2xl p-3 sm:p-3.5">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
            Pending Review
          </span>
          <span className={`font-mono-num text-lg sm:text-xl font-black ${pendingApprovalEntries.length > 0 ? 'text-amber-400' : 'text-slate-300'}`}>
            {pendingApprovalEntries.length}
          </span>
        </div>
      </div>

      {/* Pending Payment Approval Banner (ONLY for manual QR orders / deposits) */}
      {pendingApprovalEntries.length > 0 && (
        <section
          aria-label="Pending Payment Approvals"
          className="rounded-2xl sm:rounded-3xl bg-amber-950/35 backdrop-blur-xl border border-amber-500/45 p-4 sm:p-5 space-y-3 shadow-lg"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-black text-amber-200">
                  Pending Payment Verification ({pendingApprovalEntries.length})
                </h2>
                <p className="text-[11px] text-amber-300/80">
                  Manual QR payments are verified by Admin before key delivery or wallet credit. Updates automatically in real time.
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-black uppercase tracking-wider whitespace-nowrap">
              WAITING FOR ADMIN APPROVAL
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {pendingApprovalEntries.slice(0, 4).map((pending) => (
              <div
                key={`pending-${pending.kind}-${pending.id}`}
                className="p-3 rounded-2xl bg-[#0b1020]/90 border border-amber-500/30 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-black text-white">{pending.refCode}</span>
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300">
                      {pending.paymentMethod}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 truncate">{pending.title}</p>
                  <p className="text-[10px] text-slate-400 font-mono truncate">
                    TrxID: <strong className="text-amber-300">{pending.transactionReference || 'Proof Attached'}</strong>
                  </p>
                  <p className="text-[10px] text-slate-500 tabular-nums">
                    Submitted: {new Date(pending.createdAt).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>

                <div className="text-right shrink-0 space-y-1">
                  <span className="block font-black text-emerald-400 tabular-nums">৳{pending.amount}</span>
                  {pending.rawOrder && (
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(pending.rawOrder!)}
                      className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-[10px] font-bold cursor-pointer transition-colors"
                    >
                      View Details
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Search Input */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-cyan-400" />
        <input
          type="text"
          placeholder="Search by Order/Deposit ID (e.g. #6832), Transaction ID, or Game Name..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-10 pr-4 py-3 rounded-2xl glass-panel text-white placeholder-slate-500 text-xs sm:text-sm focus:outline-none focus:border-[#00F0FF]"
        />
      </div>

      {isLoadingData && filteredEntries.length === 0 ? (
        <div className="glass-floating rounded-3xl p-10 text-center space-y-3">
          <div className="w-10 h-10 rounded-full border-2 border-cyan-500/30 border-t-cyan-400 animate-spin mx-auto" />
          <p className="text-xs text-slate-400 font-medium">Loading your private orders & deposits...</p>
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="glass-floating rounded-3xl p-10 text-center">
          <div className="w-14 h-14 rounded-2xl bg-slate-800/80 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <ShoppingBag className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-white">No Orders Found</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto mb-4">
            You don't have any orders or deposits matching your criteria. Start topping up or purchasing digital panels now!
          </p>
          <button
            type="button"
            onClick={onExploreGames}
            className="px-5 py-2.5 rounded-xl bg-[#00C4E2] hover:bg-[#22E4FF] text-[#03121E] font-black text-xs uppercase tracking-wider shadow-lg transition-colors cursor-pointer"
          >
            Explore Games & Products
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredEntries.map((entry) => {
            const isKeysHidden = Boolean(hiddenKeyOrderIds[entry.id]);
            const refCopyToken = `ref-${entry.id}`;
            const trxCopyToken = `trx-${entry.id}`;

            return (
              <div
                key={`${entry.kind}-${entry.id}`}
                className="glass-floating hover:border-cyan-500/45 rounded-2xl sm:rounded-3xl p-4 sm:p-6 transition-all space-y-4"
              >
                {/* Header Row: ID, Timestamp, Separated Payment & Delivery Badges */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-800/80 gap-2.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-base font-black text-white">
                      {entry.refCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyKey(refCopyToken, entry.refCode, 'Reference ID')}
                      aria-label={`Copy reference ${entry.refCode}`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-[10px] font-bold text-cyan-300 cursor-pointer transition-colors"
                    >
                      {copiedKeyId === refCopyToken ? (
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
                    {entry.kind === 'deposit' ? (
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold flex items-center gap-1">
                        <Wallet className="w-3 h-3" />
                        WALLET DEPOSIT
                      </span>
                    ) : entry.paymentMethod === 'wallet' ? (
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold flex items-center gap-1">
                        <Wallet className="w-3 h-3" />
                        WALLET INSTANT
                      </span>
                    ) : null}
                    <span className="text-xs text-slate-400 tabular-nums">
                      {new Date(entry.createdAt).toLocaleString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {renderPaymentBadge(entry.paymentBadge)}
                    {renderDeliveryBadge(entry.deliveryBadge, entry.kind)}
                  </div>
                </div>

                {/* Body: Thumbnail + Product Meta + Amount */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-xl overflow-hidden border border-slate-700 bg-black shrink-0 flex items-center justify-center">
                      {entry.kind === 'deposit' ? (
                        <Wallet className="w-6 h-6 text-emerald-400" />
                      ) : (
                        <SafeImage
                          src={entry.imageUrl || ''}
                          alt={entry.title}
                          fallbackLabel={entry.title}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>

                    <div className="space-y-1 min-w-0">
                      <h4 className="font-bold text-white text-sm sm:text-base truncate">
                        {entry.title}
                      </h4>
                      <p className="text-xs text-cyan-300 font-medium">
                        {entry.subtitle}
                      </p>
                      {entry.playerId && entry.playerId !== 'UID-DIRECT' && (
                        <p className="text-xs text-slate-400 font-mono">
                          UID / Player: <strong className="text-slate-200">{entry.playerId}</strong>
                        </p>
                      )}
                      {entry.transactionReference && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 font-mono">
                          <span>
                            TrxID: <strong className="text-slate-200">{entry.transactionReference}</strong> ({entry.paymentMethod.toUpperCase()})
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyKey(trxCopyToken, entry.transactionReference!, 'Transaction ID')}
                            aria-label={`Copy transaction reference ${entry.transactionReference}`}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800/80 hover:bg-slate-700 text-[10px] font-sans font-bold text-cyan-300 cursor-pointer"
                          >
                            {copiedKeyId === trxCopyToken ? (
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
                        </div>
                      )}
                      {entry.isManualPending && (
                        <p className="text-[11px] text-amber-300 font-semibold">
                          Status: Waiting for Admin Approval
                        </p>
                      )}
                      {entry.rejectionReason && (
                        <p className="text-[11px] text-rose-400">Reason: {entry.rejectionReason}</p>
                      )}
                    </div>
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <span className="text-[11px] text-slate-400 block">Total Amount</span>
                    <div className="text-xl font-black text-emerald-400 tabular-nums">
                      ৳{entry.amount}
                    </div>
                    {entry.bonusAmount && entry.bonusAmount > 0 ? (
                      <span className="text-[11px] font-bold text-cyan-300 tabular-nums">
                        (+৳{entry.bonusAmount} bonus)
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Live Visual Progress Strip (Orders: 4-step, Deposits: 3-step) */}
                {entry.kind === 'order' && entry.rawOrder ? (
                  <div className="grid grid-cols-4 gap-1.5 px-3 py-2 rounded-xl bg-[#070B16] border border-[#17213B]">
                    {computeOrderProgressSteps(entry.rawOrder).map((st) => (
                      <div key={st.key} className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            st.state === 'completed'
                              ? 'bg-emerald-400'
                              : st.state === 'active'
                              ? 'bg-[#00F0FF] animate-pulse'
                              : st.state === 'error'
                              ? 'bg-rose-500'
                              : 'bg-slate-700'
                          }`}
                        />
                        <span
                          className={`text-[10px] font-bold truncate ${
                            st.state === 'completed'
                              ? 'text-emerald-300'
                              : st.state === 'active'
                              ? 'text-[#00F0FF]'
                              : st.state === 'error'
                              ? 'text-rose-300'
                              : 'text-slate-500'
                          }`}
                        >
                          {st.label}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : entry.kind === 'deposit' ? (
                  <div className="grid grid-cols-3 gap-1.5 px-3 py-2 rounded-xl bg-[#070B16] border border-[#17213B]">
                    {[
                      { label: 'Submitted', state: 'completed' },
                      {
                        label: entry.paymentBadge === 'REJECTED' ? 'Rejected' : 'Verification',
                        state: entry.paymentBadge === 'PAID' ? 'completed' : entry.paymentBadge === 'REJECTED' ? 'error' : 'active',
                      },
                      {
                        label: 'Wallet Credited',
                        state: entry.deliveryBadge === 'DELIVERED' ? 'completed' : entry.deliveryBadge === 'REJECTED' ? 'error' : 'pending',
                      },
                    ].map((st) => (
                      <div key={st.label} className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            st.state === 'completed'
                              ? 'bg-emerald-400'
                              : st.state === 'active'
                              ? 'bg-[#00F0FF] animate-pulse'
                              : st.state === 'error'
                              ? 'bg-rose-500'
                              : 'bg-slate-700'
                          }`}
                        />
                        <span
                          className={`text-[10px] font-bold truncate ${
                            st.state === 'completed'
                              ? 'text-emerald-300'
                              : st.state === 'active'
                              ? 'text-[#00F0FF]'
                              : st.state === 'error'
                              ? 'text-rose-300'
                              : 'text-slate-500'
                          }`}
                        >
                          {st.label}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}

                {/* Inline Delivered Product Key Viewer (Instant Wallet & Approved Orders) */}
                {entry.deliveredKeys.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-[#08121f] border border-cyan-500/35 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                        <Key className="w-3.5 h-3.5" />
                        <span>
                          Delivered Product Key{entry.deliveredKeys.length > 1 ? `s (${entry.deliveredKeys.length})` : ''}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setHiddenKeyOrderIds((prev) => ({
                            ...prev,
                            [entry.id]: !prev[entry.id]
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer transition-colors"
                      >
                        {isKeysHidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        <span>{isKeysHidden ? 'Reveal Key' : 'Hide Key'}</span>
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      {entry.deliveredKeys.map((code, idx) => {
                        const copyToken = `${entry.id}-${idx}`;
                        const isCopied = copiedKeyId === copyToken;
                        return (
                          <div
                            key={copyToken}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/70 border border-slate-700"
                          >
                            <span className="font-mono text-xs sm:text-sm font-bold text-emerald-400 break-all select-all">
                              {isKeysHidden ? '••••-••••-••••-••••' : code}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyKey(copyToken, code)}
                              aria-label={`Copy key ${idx + 1} for ${entry.refCode}`}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Footer Actions */}
                <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] text-slate-400">
                    Method: <strong className="text-white uppercase">{entry.paymentMethod}</strong>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {entry.rawOrder && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleCopyReceipt(entry.rawOrder!)}
                          title="Copy order receipt"
                          className="px-2.5 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Copy Receipt</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadReceipt(entry.rawOrder!)}
                          title="Download text receipt"
                          className="px-2.5 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-[#00F0FF]" />
                          <span className="hidden sm:inline">.txt</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedOrder(entry.rawOrder!)}
                          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Details</span>
                        </button>
                      </>
                    )}

                    {entry.kind === 'order' && (
                      <button
                        type="button"
                        onClick={() => onTrackOrder(entry.refCode)}
                        className="px-3 py-1.5 rounded-xl bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-500/40 text-cyan-300 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <span>Track Status</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <a
                      href={`https://wa.me/8801799882211?text=${encodeURIComponent(`Hello 2XESHOP, inquiring about ${entry.refCode}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                    >
                      <span>Support</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Order Details Modal */}
      <OrderDetailModal
        order={selectedOrder}
        product={selectedModalProduct}
        isOpen={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        onTrackOrder={onTrackOrder}
        onOpenMyKeys={onOpenMyKeys}
      />
    </div>
  );
};
