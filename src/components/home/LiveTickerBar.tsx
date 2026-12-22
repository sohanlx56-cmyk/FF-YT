import React from 'react';
import { Radio, ArrowRight, ShieldCheck } from 'lucide-react';
import { useOrder } from '../../context/OrderContext';
import { useAdmin } from '../../context/AdminContext';
import { mergeLiveTickerItems } from '../../utils/marketplaceHelpers';

interface LiveTickerBarProps {
  onClickOrder?: () => void;
}

export const LiveTickerBar: React.FC<LiveTickerBarProps> = ({ onClickOrder }) => {
  const { liveFeed } = useOrder();
  const { siteSettings } = useAdmin();

  const items = mergeLiveTickerItems(liveFeed, siteSettings.liveTicker);
  if (items.length === 0) return null;

  const loopedItems = [...items, ...items];

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 mt-2">
      <div
        onClick={onClickOrder}
        role={onClickOrder ? 'button' : undefined}
        tabIndex={onClickOrder ? 0 : undefined}
        onKeyDown={(e) => {
          if (onClickOrder && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onClickOrder();
          }
        }}
        className={`flex items-center gap-2.5 sm:gap-3 bg-white/95 backdrop-blur-md border border-blue-200/90 rounded-xl px-2.5 sm:px-3.5 py-2 shadow-[0_10px_28px_-8px_rgba(37,99,235,0.28),0_0_16px_-6px_rgba(16,185,129,0.24)] overflow-hidden ${
          onClickOrder ? 'cursor-pointer hover:border-cyan-400 hover:shadow-[0_12px_34px_-6px_rgba(37,99,235,0.42),0_0_24px_-4px_rgba(6,182,212,0.38)] transition-all' : ''
        }`}
      >
        {/* Pinned LIVE Pill */}
        <div className="glow-ring-emerald inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-700 text-[10px] font-black uppercase tracking-wider shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <Radio className="w-3 h-3 text-emerald-600" />
          <span>LIVE</span>
        </div>

        {/* Continuous Marquee Feed */}
        <div
          className="flex-1 overflow-hidden relative"
          style={{
            WebkitMaskImage:
              'linear-gradient(to right, transparent 0%, black 20px, black calc(100% - 20px), transparent 100%)',
            maskImage:
              'linear-gradient(to right, transparent 0%, black 20px, black calc(100% - 20px), transparent 100%)',
          }}
        >
          <div className="animate-ticker-scroll flex items-center gap-4 sm:gap-5 whitespace-nowrap pl-2">
            {loopedItems.map((item, idx) => (
              <div
                key={`${item.id}-${idx}`}
                className="inline-flex items-center gap-2 text-xs text-slate-600 shrink-0"
              >
                <span className="w-5 h-5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-600 inline-flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-3 h-3" />
                </span>
                <span className="font-bold text-slate-900 uppercase tracking-wide text-[11px] sm:text-xs">
                  {item.gameName}
                </span>
                {item.duration && (
                  <span className="text-slate-500 text-[10px] sm:text-[11px] uppercase font-medium">
                    {item.duration}
                  </span>
                )}
                <span className="px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-blue-700 font-mono-num font-bold text-[10px]">
                  {item.badgeText}
                </span>
                <span className="text-slate-300">|</span>
              </div>
            ))}
          </div>
        </div>

        {onClickOrder && (
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 shrink-0 whitespace-nowrap">
            <span>Track</span>
            <ArrowRight className="w-3 h-3" />
          </span>
        )}
      </div>
    </div>
  );
};
