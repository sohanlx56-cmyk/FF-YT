import React, { useState } from 'react';
import { useAdmin } from '../../context/AdminContext';
import { useOrder } from '../../context/OrderContext';
import {
  ShoppingBag,
  Search,
  Eye,
  Check,
  X,
  Clock,
  CheckCircle2,
  Wallet,
  ShieldCheck,
  Copy,
  Webhook
} from 'lucide-react';
import { toast } from 'sonner';
import { Order } from '../../types';
import { extractOrderKeys, resolveOrderDualStatus } from '../../utils/keyStockEngine';

const safeStr = (v: any) => (typeof v === 'string' ? v : v ? String(v) : '');
const safeDate = (v: any) => {
  if (!v) return 'Just now';
  try {
    const d = new Date(v);
    if (isNaN(d.getTime())) return String(v);
    return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  } catch {
    return String(v);
  }
};

interface AdminOrderManagerProps {
  onPreviewScreenshot: (imgUrl: string, orderId: string) => void;
}

export const AdminOrderManager: React.FC<AdminOrderManagerProps> = ({
  onPreviewScreenshot
}) => {
  const { approveOrder, rejectOrder, fulfillOrderViaSupplierApi, products } = useAdmin();
  const { orders } = useOrder();

  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [approveModalOrder, setApproveModalOrder] = useState<Order | null>(null);
  const [rejectModalOrder, setRejectModalOrder] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState(
    'Transaction ID could not be verified or amount mismatch.'
  );
  const [processingOrderId, setProcessingOrderId] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const handleCopyValue = (token: string, val: string, label: string) => {
    navigator.clipboard.writeText(val);
    setCopiedToken(token);
    toast.success(`${label} Copied`, { description: `${val} copied to clipboard.` });
    setTimeout(() => setCopiedToken(null), 1600);
  };

  const pendingCount = orders.filter(
    (o) => o.orderStatus === 'Payment Verification' || o.orderStatus === 'Pending'
  ).length;
  const completedOrders = orders.filter(
    (o) => o.orderStatus === 'Completed' || o.orderStatus === 'Approved' || o.orderStatus === 'Delivered'
  );
  const completedRevenue = completedOrders.reduce((sum, o) => sum + (o.totalPrice || 0), 0);
  const walletOrdersCount = orders.filter((o) => o.paymentMethod === 'wallet').length;

  const filteredOrders = orders.filter((order) => {
    const statusStr = safeStr(order.orderStatus);
    const matchesStatus =
      filterStatus === 'ALL' ||
      (filterStatus === 'PENDING' &&
        (statusStr === 'Payment Verification' || statusStr === 'Pending')) ||
      (filterStatus === 'APPROVED' &&
        (statusStr === 'Completed' || statusStr === 'Approved' || statusStr === 'Delivered')) ||
      (filterStatus === 'REJECTED' && statusStr === 'Rejected');

    const matchesMethod =
      paymentMethodFilter === 'ALL' ||
      safeStr(order.paymentMethod).toLowerCase() === paymentMethodFilter;

    const term = safeStr(searchQuery).toLowerCase();
    const matchesSearch =
      !term ||
      safeStr(order.orderId).toLowerCase().includes(term) ||
      safeStr(order.customerName).toLowerCase().includes(term) ||
      safeStr(order.customerEmail).toLowerCase().includes(term) ||
      safeStr(order.gameName).toLowerCase().includes(term) ||
      safeStr(order.transactionReference).toLowerCase().includes(term) ||
      (order.playerId && safeStr(order.playerId).toLowerCase().includes(term));

    return matchesStatus && matchesMethod && matchesSearch;
  });

  const handleApprove = async (orderId: string) => {
    if (processingOrderId) return;
    setProcessingOrderId(orderId);
    try {
      await approveOrder(orderId);
    } finally {
      setProcessingOrderId(null);
    }
  };

  const handleConfirmReject = () => {
    if (!rejectModalOrder) return;
    rejectOrder(rejectModalOrder.orderId, rejectReason);
    setRejectModalOrder(null);
  };

  const getStatusBadge = (order: Order) => {
    const { paymentBadge, deliveryBadge } = resolveOrderDualStatus(order);
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
            paymentBadge === 'PAID'
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
              : paymentBadge === 'REJECTED'
              ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
              : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
          }`}
        >
          Pay: {paymentBadge === 'VERIFICATION_PENDING' ? 'PENDING' : paymentBadge}
        </span>
        <span
          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 ${
            deliveryBadge === 'DELIVERED'
              ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
              : deliveryBadge === 'REJECTED'
              ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
              : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
          }`}
        >
          {deliveryBadge === 'DELIVERED' ? (
            <ShieldCheck className="w-3 h-3" />
          ) : (
            <Clock className="w-3 h-3" />
          )}
          <span>{deliveryBadge}</span>
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
            <ShoppingBag className="w-6 h-6 text-blue-400" />
            <span>Customer Orders & Verification</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Verify Transaction IDs & payment proofs, approve orders with atomic key dispatch, or reject.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400 tabular-nums">
            Total: {orders.length} orders
          </span>
        </div>
      </div>

      {/* 4-Card Order Overview KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="glass-floating cyber-rim-glow rounded-2xl p-3.5">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Orders</span>
          <span className="font-mono-num text-xl sm:text-2xl font-black text-white">{orders.length}</span>
        </div>
        <div className="glass-floating cyber-rim-glow border-amber-500/35 rounded-2xl p-3.5">
          <span className="text-[10px] font-bold text-amber-300 uppercase tracking-wider block">Pending Review</span>
          <span className="font-mono-num text-xl sm:text-2xl font-black text-amber-400">{pendingCount}</span>
        </div>
        <div className="glass-floating cyber-rim-glow border-emerald-500/35 rounded-2xl p-3.5">
          <span className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider block">Completed Revenue</span>
          <span className="font-mono-num text-xl sm:text-2xl font-black text-emerald-400">৳{completedRevenue}</span>
        </div>
        <div className="glass-floating cyber-rim-glow rounded-2xl p-3.5">
          <span className="text-[10px] font-bold text-cyan-300 uppercase tracking-wider block">Wallet Auto-Orders</span>
          <span className="font-mono-num text-xl sm:text-2xl font-black text-[#00F0FF]">{walletOrdersCount}</span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="glass-floating rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-cyan-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by Order ID (#6832), TrxID, customer email, product, or UID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-[#070B16]/85 border border-slate-700 text-white placeholder-slate-500 text-xs sm:text-sm focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterStatus(tab)}
                className={`btn-tactile px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                  filterStatus === tab
                    ? 'bg-[#00C4E2] text-[#03121E] font-black shadow-md'
                    : 'bg-[#070B16]/80 border border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {/* Payment Method Sub-Filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mr-1 shrink-0">Gateway:</span>
          {[
            { id: 'ALL', label: 'All Methods' },
            { id: 'wallet', label: 'Wallet' },
            { id: 'bkash', label: 'bKash' },
            { id: 'nagad', label: 'Nagad' },
            { id: 'payhub', label: 'UPI / Paytm (INR)' },
          ].map((pm) => (
            <button
              key={pm.id}
              type="button"
              onClick={() => setPaymentMethodFilter(pm.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                paymentMethodFilter === pm.id
                  ? 'bg-cyan-500/20 border border-cyan-400/50 text-cyan-200'
                  : 'bg-[#070B16]/60 border border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {pm.label}
            </button>
          ))}
        </div>
      </div>

      {/* Orders List */}
      <div className="space-y-4">
        {filteredOrders.length === 0 ? (
          <div className="glass-floating rounded-3xl p-12 text-center text-xs text-slate-400">
            No orders found matching your filters.
          </div>
        ) : (
          filteredOrders.map((order) => {
            const isPending =
              order.orderStatus === 'Payment Verification' ||
              order.orderStatus === 'Pending';
            const isWalletOrder = order.paymentMethod === 'wallet';
            const deliveredKeys = extractOrderKeys(order);

            return (
              <div
                key={order.id}
                className="glass-floating hover:border-cyan-500/40 rounded-2xl sm:rounded-3xl p-5 transition-all space-y-4"
              >
                {/* Header row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-800/80 gap-2">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-mono text-base font-black text-white">
                      {order.orderId}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyValue(`ord-${order.id}`, order.orderId, 'Order ID')}
                      aria-label={`Copy Order ID ${order.orderId}`}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800/80 hover:bg-slate-700 text-[10px] font-bold text-cyan-300 cursor-pointer"
                    >
                      {copiedToken === `ord-${order.id}` ? <Check className="w-2.5 h-2.5 text-emerald-400" /> : <Copy className="w-2.5 h-2.5" />}
                      <span>{copiedToken === `ord-${order.id}` ? 'Copied' : 'Copy'}</span>
                    </button>
                    <span className="text-xs text-slate-400 tabular-nums">
                      {safeDate(order.createdAt)}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 text-[10px] font-bold uppercase inline-flex items-center gap-1">
                      {isWalletOrder && <Wallet className="w-3 h-3 text-emerald-400" />}
                      {order.paymentMethod}
                    </span>
                  </div>

                  {getStatusBadge(order)}
                </div>

                {/* Details grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  {/* Column 1: Product & Customer */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                      Product & Customer
                    </span>
                    <h4 className="font-bold text-white text-sm">{order.gameName}</h4>
                    <p className="text-cyan-300 font-semibold">
                      {order.packageName} {order.duration ? `(${order.duration})` : ''} (x{order.quantity})
                    </p>
                    <p className="text-slate-400">
                      Customer: <strong className="text-slate-200">{order.customerName}</strong>
                    </p>
                    <p className="text-slate-400">
                      Email: <span className="text-slate-300">{order.customerEmail}</span>
                    </p>
                    {order.playerId && order.playerId !== 'UID-DIRECT' && (
                      <p className="text-slate-400 font-mono">
                        UID: <strong className="text-cyan-400">{order.playerId}</strong>
                      </p>
                    )}
                  </div>

                  {/* Column 2: Transaction ID, Sender & Gateway Status */}
                  <div className="space-y-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                      Transaction Verification
                    </span>

                    {order.transactionReference && (
                      <div className="px-2.5 py-1.5 rounded-lg bg-[#090c16] border border-cyan-500/35 font-mono text-[11px] flex items-center justify-between gap-2">
                        <span className="text-slate-400">TrxID:</span>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <strong className="text-cyan-300 select-all truncate">
                            {order.transactionReference}
                          </strong>
                          <button
                            type="button"
                            onClick={() => handleCopyValue(`trx-${order.id}`, order.transactionReference!, 'TrxID')}
                            className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
                            title="Copy TrxID"
                          >
                            {copiedToken === `trx-${order.id}` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          </button>
                        </div>
                      </div>
                    )}

                    {order.senderPhone && (
                      <div className="px-2.5 py-1 rounded-lg bg-[#090c16]/80 border border-slate-800 font-mono text-[10px] flex items-center justify-between gap-2">
                        <span className="text-slate-400">Sender:</span>
                        <strong className="text-slate-200 select-all">{order.senderPhone}</strong>
                      </div>
                    )}

                    {isWalletOrder ? (
                      <div className="p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-emerald-300 text-[11px] font-semibold flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Instant Wallet Auto-Paid & Fulfilled</span>
                      </div>
                    ) : order.paymentMethod === 'payhub' ? (
                      <div
                        className={`p-2.5 rounded-xl border text-[11px] font-semibold space-y-1 ${
                          order.payhubTxnStatus === 'SUCCESS'
                            ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-300'
                            : 'bg-cyan-950/30 border-cyan-500/30 text-cyan-200'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Hosted Gateway ({order.payhubTxnStatus || 'PENDING'})
                          </span>
                        </div>
                        {typeof order.amountInr === 'number' && (
                          <p className="text-[10px] text-slate-300 font-mono">
                            Charged: ₹{order.amountInr} INR → ৳{order.totalPrice} BDT
                          </p>
                        )}
                      </div>
                    ) : order.paymentScreenshot ? (
                      <button
                        type="button"
                        onClick={() => onPreviewScreenshot(order.paymentScreenshot!, order.orderId)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-cyan-300 font-semibold cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>View Legacy Attachment</span>
                      </button>
                    ) : !order.transactionReference ? (
                      <p className="text-xs text-slate-500 pt-1">Awaiting Transaction ID.</p>
                    ) : null}

                    {order.rejectionReason && (
                      <p className="text-[11px] text-rose-400 bg-rose-950/40 p-2 rounded-lg border border-rose-500/30 mt-2">
                        <strong>Rejection Reason:</strong> {order.rejectionReason}
                      </p>
                    )}
                  </div>

                  {/* Column 3: Delivered Key & Actions */}
                  <div className="space-y-2 flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                        Delivered License Key{deliveredKeys.length > 1 ? `s (${deliveredKeys.length})` : ''}
                      </span>

                      {deliveredKeys.length > 0 ? (
                        <div className="p-2.5 rounded-xl bg-black/60 border border-slate-700 font-mono text-xs text-emerald-400 font-bold break-all whitespace-pre-line">
                          {deliveredKeys.join('\n')}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 italic">
                          Key not yet assigned. Will auto-dispatch from stock upon approval.
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Total BDT</span>
                        <span className="text-lg font-black text-emerald-400 tabular-nums">
                          ৳{order.totalPrice}
                        </span>
                      </div>

                      {(isPending || (deliveredKeys.length === 0 && order.fulfillmentMode === 'supplier_api')) && (
                        <div className="flex flex-wrap items-center gap-2 justify-end">
                          {(() => {
                            const prod = products.find((p) => p.id === order.gameId);
                            const pkg = prod?.packages?.find((pk) => pk.id === order.packageId);
                            const hasApiLink =
                              order.fulfillmentMode === 'supplier_api' ||
                              (pkg?.fulfillmentMode === 'supplier_api' && Boolean(pkg?.supplierApiId));
                            if (!hasApiLink || deliveredKeys.length > 0) return null;
                            return (
                              <button
                                type="button"
                                disabled={processingOrderId === order.orderId}
                                onClick={async () => {
                                  if (processingOrderId) return;
                                  setProcessingOrderId(order.orderId);
                                  try {
                                    await fulfillOrderViaSupplierApi(order.orderId);
                                  } finally {
                                    setProcessingOrderId(null);
                                  }
                                }}
                                className="btn-tactile px-3 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center gap-1 shadow-md cursor-pointer disabled:opacity-50"
                              >
                                <Webhook className="w-3.5 h-3.5" />
                                <span>
                                  {processingOrderId === order.orderId
                                    ? 'Calling API...'
                                    : order.supplierStatus === 'FAILED'
                                    ? 'Retry API Buy'
                                    : 'Auto-Buy API'}
                                </span>
                              </button>
                            );
                          })()}

                          {isPending && (
                            <>
                              <button
                                type="button"
                                disabled={processingOrderId === order.orderId}
                                onClick={() => setApproveModalOrder(order)}
                                className="btn-tactile px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1 shadow-md shadow-emerald-950/40 cursor-pointer disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>
                                  {processingOrderId === order.orderId ? 'Approving...' : 'Accept'}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setRejectModalOrder(order)}
                                className="btn-tactile px-3 py-2 rounded-xl bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/40 text-rose-300 font-bold text-xs flex items-center gap-1 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Approve Confirmation Modal (Prevents Accidental Order Approval) */}
      {approveModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="glass-floating border-emerald-500/50 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-modal-pop">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              <span>Approve Order {approveModalOrder.orderId}?</span>
            </h3>
            <div className="p-3.5 rounded-2xl bg-[#070B16] border border-slate-800 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-400">Product</span>
                <span className="font-bold text-white">{approveModalOrder.gameName} ({approveModalOrder.duration || approveModalOrder.packageName})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Customer</span>
                <span className="font-semibold text-cyan-300">{approveModalOrder.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Amount Verified</span>
                <span className="font-mono-num font-black text-emerald-400">৳{approveModalOrder.totalPrice}</span>
              </div>
            </div>
            <p className="text-[11px] text-slate-400">
              Confirming will mark payment as verified and automatically dispatch an unused license key from stock.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setApproveModalOrder(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processingOrderId === approveModalOrder.orderId}
                onClick={async () => {
                  const ordId = approveModalOrder.orderId;
                  setApproveModalOrder(null);
                  await handleApprove(ordId);
                }}
                className="btn-tactile px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer"
              >
                Confirm &amp; Dispatch Key
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#101426] border border-rose-500/50 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-modal-pop">
            <h3 className="text-base font-bold text-white">
              Reject Order {rejectModalOrder.orderId}
            </h3>
            <p className="text-xs text-slate-300">
              Please enter the reason for rejecting this order (visible to customer):
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="w-full p-3 rounded-xl bg-[#090c16] border border-slate-700 text-white text-xs focus:outline-none focus:border-rose-400"
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectModalOrder(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
