import React from 'react';
import { Activity, CheckCircle2, Clock } from 'lucide-react';
import { useOrder } from '../../context/OrderContext';
import { useAdmin } from '../../context/AdminContext';
import { useLanguage } from '../../context/LanguageContext';

const formatRelativeTime = (iso: string): string => {
  try {
    const diffSec = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (diffSec < 60) return `${diffSec}s ago`;
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  } catch {
    return 'Just now';
  }
};

export const LiveFeedSection: React.FC = () => {
  const { liveFeed } = useOrder();
  const { siteSettings } = useAdmin();
  const { language } = useLanguage();

  if (!liveFeed || liveFeed.length === 0) return null;

  const heading =
    siteSettings.sections?.liveFeedTitle ||
    (language === 'bn' ? 'লাইভ অর্ডার ফিড' : 'Live Recent Purchases');

  return (
    <section
      id="live-feed-section"
      className="py-8 sm:py-12 bg-[#070a15] border-t border-slate-800/80"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
          <div>
            <div className="inline-flex items-center gap-2 text-emerald-400 text-[11px] font-black uppercase tracking-wider mb-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>REAL-TIME MARKETPLACE ACTIVITY</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
              <Activity className="w-5 h-5 text-cyan-400" />
              <span>{heading}</span>
            </h2>
          </div>

          <p className="text-xs text-slate-400">
            {language === 'bn'
              ? 'সাম্প্রতিক যাচাইকৃত ও প্রক্রিয়াধীন অর্ডারগুলো (গোপনীয়তা সুরক্ষিত)'
              : 'Latest verified & processing customer orders across Bangladesh'}
          </p>
        </div>

        <div className="bg-[#0d1226] border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#090d1c] border-b border-slate-800 text-slate-400 uppercase text-[10px] tracking-wider">
                  <th className="py-3.5 px-4 font-bold">Customer</th>
                  <th className="py-3.5 px-4 font-bold">Product / Panel</th>
                  <th className="py-3.5 px-4 font-bold">Duration</th>
                  <th className="py-3.5 px-4 font-bold">Amount</th>
                  <th className="py-3.5 px-4 font-bold">Gateway</th>
                  <th className="py-3.5 px-4 font-bold">Status</th>
                  <th className="py-3.5 px-4 font-bold text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {liveFeed.slice(0, 10).map((item) => {
                  const isDone =
                    item.status === 'Completed' ||
                    item.status === 'Approved' ||
                    item.status === 'Delivered';

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-[#121936]/70 transition-colors"
                    >
                      <td className="py-3 px-4 font-bold text-slate-200 whitespace-nowrap">
                        {item.maskedCustomer}
                      </td>
                      <td className="py-3 px-4 font-bold text-white whitespace-nowrap">
                        {item.gameName}
                      </td>
                      <td className="py-3 px-4 text-cyan-300 font-medium whitespace-nowrap">
                        {item.duration || item.packageName}
                      </td>
                      <td className="py-3 px-4 font-black text-emerald-400 whitespace-nowrap tabular-nums">
                        ৳{item.amount}
                      </td>
                      <td className="py-3 px-4 uppercase font-mono text-[11px] text-slate-300 whitespace-nowrap">
                        {item.paymentMethod}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                            isDone
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                          }`}
                        >
                          {isDone ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          <span>{item.status}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right text-slate-400 font-mono text-[11px] whitespace-nowrap">
                        {formatRelativeTime(item.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
};
