import React from 'react';
import { CheckCircle2, Clock } from 'lucide-react';
import { useOrder } from '../../context/OrderContext';
import { useLanguage } from '../../context/LanguageContext';
import { DEFAULT_LIVE_FEED } from '../../config/storeCatalog';

interface RecentOrderRow {
  id: string;
  customerName: string;
  gameName: string;
  durationLabel: string;
  amount: number;
  status: 'Completed' | 'Payment Verification' | 'Processing';
  avatarBg: string;
}

const AVATAR_COLORS = [
  'bg-rose-500',
  'bg-blue-600',
  'bg-emerald-600',
  'bg-amber-500',
  'bg-indigo-600',
  'bg-teal-600',
];

const formatAmount = (amount: number): string => {
  const num = Number(amount || 0);
  return num.toFixed(2);
};

export const RecentOrdersLeaderboard: React.FC = () => {
  const { liveFeed, orders } = useOrder();
  const { language } = useLanguage();

  const rows: RecentOrderRow[] = React.useMemo(() => {
    const completedOrders = (orders || [])
      .filter((o) => o.orderStatus === 'Completed' || o.orderStatus === 'Delivered' || o.orderStatus === 'Approved')
      .slice(0, 8)
      .map((o, idx) => ({
        id: o.id || `ord-${idx}`,
        customerName: (o.customerName || 'Verified Buyer').trim(),
        gameName: (o.gameName || '').replace(/\s+/g, ' ').trim(),
        durationLabel: (o.duration || o.packageName || 'PANEL KEY').toUpperCase(),
        amount: Number(o.totalPrice || 0),
        status: 'Completed' as const,
        avatarBg: AVATAR_COLORS[idx % AVATAR_COLORS.length],
      }));

    if (completedOrders.length >= 6) {
      return completedOrders.slice(0, 8);
    }

    const sourceFeed = liveFeed && liveFeed.length > 0 ? liveFeed : DEFAULT_LIVE_FEED;
    const mappedFeed = sourceFeed.slice(0, 8).map((item, idx) => {
      const done =
        item.status === 'Completed' ||
        item.status === 'Approved' ||
        item.status === 'Delivered';
      const pendingVerify =
        item.status === 'Payment Verification' ||
        item.status === 'Pending';
      return {
        id: item.id || `feed-${idx}`,
        customerName: (item.maskedCustomer || 'Verified Buyer').trim(),
        gameName: (item.gameName || '').replace(/\s+/g, ' ').trim(),
        durationLabel: (item.duration || item.packageName || 'PANEL KEY').toUpperCase(),
        amount: Number(item.amount || 0),
        status: done
          ? ('Completed' as const)
          : pendingVerify
          ? ('Payment Verification' as const)
          : ('Processing' as const),
        avatarBg: AVATAR_COLORS[idx % AVATAR_COLORS.length],
      };
    });

    const combined: RecentOrderRow[] = [...completedOrders];
    mappedFeed.forEach((f) => {
      if (combined.length < 8 && !combined.some((c) => c.id === f.id)) {
        combined.push(f);
      }
    });
    return combined;
  }, [liveFeed, orders]);

  if (rows.length === 0) return null;

  return (
    <section id="recent-orders-section" className="py-8 sm:py-12">
      <div className="max-w-4xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="bg-white border border-rose-200/90 rounded-3xl shadow-[0_18px_48px_-14px_rgba(220,38,38,0.18),0_4px_12px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="h-[3px] w-full glow-top-bar" />
          {/* Header Row */}
          <div className="px-5 sm:px-7 py-5 border-b border-slate-100 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0 glow-ring-emerald" />
              <h2 className="font-display text-lg sm:text-2xl font-extrabold text-slate-900 tracking-tight truncate">
                {language === 'bn' ? 'সাম্প্রতিক অর্ডারসমূহ' : 'Recent Orders'}
              </h2>
            </div>

            <span className="glow-ring-emerald inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-700 text-[11px] font-bold uppercase tracking-wider shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>LIVE</span>
            </span>
          </div>

          {/* Column Titles */}
          <div className="px-5 sm:px-7 py-3 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            <span>{language === 'bn' ? 'কাস্টমার ও প্যানেল' : 'CUSTOMER & PANEL'}</span>
            <span>{language === 'bn' ? 'স্ট্যাটাস' : 'STATUS'}</span>
          </div>

          {/* Leaderboard Rows */}
          <div className="divide-y divide-slate-100">
            {rows.map((row) => {
              const initial = (row.customerName.charAt(0) || 'C').toUpperCase();
              const isCompleted = row.status === 'Completed';
              const statusLabel = isCompleted
                ? language === 'bn' ? 'সম্পন্ন' : 'Completed'
                : row.status === 'Payment Verification'
                ? language === 'bn' ? 'পেমেন্ট যাচাই' : 'Pending Verify'
                : language === 'bn' ? 'প্রসেসিং' : 'Processing';

              return (
                <div
                  key={row.id}
                  className="px-5 sm:px-7 py-4 flex items-center justify-between gap-3 hover:bg-slate-50/90 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full ${row.avatarBg} text-white font-bold text-sm sm:text-base flex items-center justify-center shrink-0 shadow-sm`}
                    >
                      {initial}
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm sm:text-[15px] font-bold text-slate-900 truncate">
                        {row.customerName}
                      </p>
                      <p className="text-xs text-slate-500 font-medium tabular-nums truncate mt-0.5">
                        {row.gameName ? (
                          <span className="text-red-600 font-semibold">{row.gameName} · </span>
                        ) : null}
                        {row.durationLabel} - <span className="text-slate-700 font-semibold">৳{formatAmount(row.amount)}</span>
                      </p>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border shrink-0 whitespace-nowrap ${
                      isCompleted
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-700 shadow-[0_0_12px_rgba(16,185,129,0.20)]'
                        : 'bg-amber-50 border-amber-300 text-amber-700 shadow-[0_0_12px_rgba(245,158,11,0.18)]'
                    }`}
                  >
                    {isCompleted ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    )}
                    <span>{statusLabel}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
