import React, { useState } from 'react';
import {
  X,
  Copy,
  Check,
  Eye,
  EyeOff,
  Key,
  Clock,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Wallet,
  CreditCard,
  ExternalLink
} from 'lucide-react';
import { Order, Game } from '../../types';
import { extractOrderKeys, resolveOrderDualStatus } from '../../utils/keyStockEngine';
import { SafeImage } from '../common/SafeImage';

interface OrderDetailModalProps {
  order: Order | null;
  product?: Game;
  isOpen: boolean;
  onClose: () => void;
  onTrackOrder?: (orderId: string) => void;
  onOpenMyKeys?: () => void;
}

export const OrderDetailModal: React.FC<OrderDetailModalProps> = ({
  order,
  product,
  isOpen,
  onClose,
  onTrackOrder,
  onOpenMyKeys
}) => {
  const [revealKeys, setRevealKeys] = useState(true);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  if (!isOpen || !order) return null;

  const keys = extractOrderKeys(order);
  const { paymentBadge, deliveryBadge } = resolveOrderDualStatus(order);
  const isManualPending =
    order.paymentMethod !== 'wallet' &&
    (paymentBadge === 'VERIFICATION_PENDING' || order.orderStatus === 'Payment Verification' || order.orderStatus === 'Pending');

  const handleCopyKey = (code: string, idx: number) => {
    navigator.clipboard.writeText(code);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto bg-black/85 backdrop-blur-md animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={`Order details for ${order.orderId}`}
    >
      <div className="relative w-full max-w-xl bg-gradient-to-b from-[#131a38] via-[#0e142c] to-[#090d20] border border-cyan-500/35 rounded-3xl shadow-2xl overflow-hidden my-6">
        {/* Header */}
        <div className="px-5 py-4 sm:px-6 bg-[#0c1020] border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl overflow-hidden border border-slate-700 bg-black shrink-0">
              <SafeImage
                src={product?.image || ''}
                alt={order.gameName}
                fallbackLabel={order.gameName}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-white font-mono truncate">
                  Order {order.orderId}
                </h3>
                <span className="text-xs text-slate-400">·</span>
                <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap">
                  {new Date(order.createdAt).toLocaleString('en-GB', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </span>
              </div>
              <p className="text-xs text-cyan-300 font-semibold truncate">
                {order.gameName} — {order.packageName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close order details"
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5 text-xs max-h-[78vh] overflow-y-auto">
          {/* Separated Payment & Delivery Status Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-[#090d1c] border border-slate-800 space-y-1">
              <span className="text-[11px] font-semibold text-slate-400 block">Payment Status</span>
              <div className="flex items-center gap-1.5">
                {paymentBadge === 'PAID' ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold text-xs">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    PAID
                  </span>
                ) : paymentBadge === 'REJECTED' ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 font-bold text-xs">
                    <XCircle className="w-3.5 h-3.5" />
                    REJECTED
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 font-bold text-xs">
                    <Clock className="w-3.5 h-3.5" />
                    PENDING
                  </span>
                )}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#090d1c] border border-slate-800 space-y-1">
              <span className="text-[11px] font-semibold text-slate-400 block">Delivery Status</span>
              <div className="flex items-center gap-1.5">
                {deliveryBadge === 'DELIVERED' ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 font-bold text-xs">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    DELIVERED
                  </span>
                ) : deliveryBadge === 'REJECTED' ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 font-bold text-xs">
                    <XCircle className="w-3.5 h-3.5" />
                    REJECTED
                  </span>
                ) : deliveryBadge === 'CANCELLED' ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-700/40 border border-slate-600 text-slate-300 font-bold text-xs">
                    CANCELLED
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 font-bold text-xs">
                    <Clock className="w-3.5 h-3.5" />
                    PENDING
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Pending Payment Approval Notice for Manual QR Orders */}
          {isManualPending && (
            <div className="p-4 rounded-2xl bg-amber-950/35 border border-amber-500/40 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                  <Clock className="w-4 h-4" />
                  Waiting for Admin Approval
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold">
                  MANUAL VERIFICATION
                </span>
              </div>
              <p className="text-slate-300 leading-relaxed">
                Your payment screenshot & Transaction ID are queued for review. As soon as an Admin clicks Approve, your license key is automatically delivered here and in My Keys.
              </p>
            </div>
          )}

          {/* Delivered License Key(s) Section */}
          {keys.length > 0 && (
            <div className="p-4 rounded-2xl bg-[#08121e] border border-cyan-500/40 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                  <Key className="w-4 h-4" />
                  Delivered Product Key{keys.length > 1 ? `s (${keys.length})` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setRevealKeys((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer transition-colors"
                >
                  {revealKeys ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{revealKeys ? 'Hide Key' : 'Reveal Key'}</span>
                </button>
              </div>

              <div className="space-y-2">
                {keys.map((code, idx) => (
                  <div
                    key={`${code}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-black/70 border border-slate-700/90"
                  >
                    <span className="font-mono text-xs sm:text-sm font-bold text-emerald-400 break-all select-all">
                      {revealKeys ? code : '••••-••••-••••-••••'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyKey(code, idx)}
                      aria-label={`Copy key ${idx + 1}`}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                    >
                      {copiedIdx === idx ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Metadata Summary */}
          <div className="p-4 rounded-2xl bg-[#090d1c] border border-slate-800 space-y-2.5">
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Payment Method</span>
              <span className="text-white font-semibold capitalize flex items-center gap-1.5">
                {order.paymentMethod === 'wallet' ? (
                  <Wallet className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <CreditCard className="w-3.5 h-3.5 text-cyan-400" />
                )}
                {order.paymentMethod === 'wallet' ? '2XESHOP Wallet' : order.paymentMethod.toUpperCase()}
              </span>
            </div>
            {order.transactionReference && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Transaction ID / Ref</span>
                <span className="text-cyan-300 font-mono font-bold">{order.transactionReference}</span>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Quantity</span>
              <span className="text-white font-semibold tabular-nums">x{order.quantity || 1}</span>
            </div>
            {order.playerId && order.playerId !== 'UID-DIRECT' && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Player UID</span>
                <span className="text-white font-mono font-semibold">{order.playerId}</span>
              </div>
            )}
            <div className="flex justify-between gap-2 pt-2 border-t border-slate-800">
              <span className="text-slate-300 font-bold">Total Amount Paid</span>
              <span className="text-emerald-400 font-black text-base tabular-nums">৳{order.totalPrice}</span>
            </div>
          </div>

          {order.rejectionReason && (
            <div className="p-3.5 rounded-2xl bg-rose-950/50 border border-rose-500/40 text-rose-200">
              <strong>Rejection Reason:</strong> {order.rejectionReason}
            </div>
          )}

          {order.paymentScreenshot && (
            <div className="space-y-2">
              <span className="text-[11px] font-bold text-slate-400 block">Submitted Payment Proof</span>
              <img
                src={order.paymentScreenshot}
                alt="Submitted payment screenshot"
                className="max-h-52 rounded-2xl border border-slate-700 object-contain bg-black/50 p-2 mx-auto"
              />
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
            {onOpenMyKeys && keys.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMyKeys();
                }}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer transition-colors"
              >
                Open My Keys
              </button>
            )}
            {onTrackOrder && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onTrackOrder(order.orderId);
                }}
                className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs cursor-pointer transition-colors"
              >
                Track Timeline
              </button>
            )}
            <a
              href={`https://wa.me/8801799882211?text=${encodeURIComponent(`Hello 2XESHOP Support, inquiring about Order ${order.orderId}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs inline-flex items-center gap-1 transition-colors"
            >
              <span>Support</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
