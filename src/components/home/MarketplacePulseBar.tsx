import React, { useState } from 'react';
import { ShieldCheck, Key, Star, CheckCircle2, ChevronDown, ChevronUp, Radio, Zap } from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { useOrder } from '../../context/OrderContext';
import { useLanguage } from '../../context/LanguageContext';
import { GAMES } from '../../config/storeCatalog';
import { computeRealMarketplaceSnapshot } from '../../utils/gamingPlatformHelpers';
import { LiveStatusSection } from './LiveStatusSection';

interface MarketplacePulseBarProps {
  onSelectGame: (gameId: string) => void;
}

export const MarketplacePulseBar: React.FC<MarketplacePulseBarProps> = ({ onSelectGame }) => {
  const { products, keySlots, reviews } = useAdmin();
  const { orders } = useOrder();
  const { language } = useLanguage();
  const [showStatusBoard, setShowStatusBoard] = useState(false);

  const catalog = products && products.length > 0 ? products : GAMES;
  const snapshot = computeRealMarketplaceSnapshot(catalog, keySlots, orders, reviews);

  return (
    <section className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-2.5 pb-1">
      <div className="rounded-2xl bg-white border border-rose-200/90 shadow-[0_10px_28px_-12px_rgba(220,38,38,0.18)] px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] sm:text-xs">
          <div className="hidden sm:flex items-center gap-2 pr-1">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-red-600 via-rose-600 to-amber-500 text-white flex items-center justify-center shrink-0 shadow-[0_8px_20px_-3px_rgba(220,38,38,0.48)]">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <div className="leading-tight">
              <span className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wide block">
                {language === 'bn' ? 'অটো কি ভল্ট' : 'Auto Key Vault'}
              </span>
              <span className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1">
                <Zap className="w-2.5 h-2.5 text-emerald-600" />
                {language === 'bn' ? 'ইনস্ট্যান্ট ডেলিভারি' : 'Instant Delivery'}
              </span>
            </div>
          </div>

          <span className="text-slate-200 hidden sm:inline">|</span>

          <div className="inline-flex items-center gap-1.5 text-emerald-700 font-bold tabular-nums">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>
              {snapshot.safePanelsCount}/{snapshot.activePanelsCount} {language === 'bn' ? 'সেফ অনলাইন' : 'Panels Safe'}
            </span>
          </div>

          <span className="text-slate-300 hidden sm:inline">·</span>

          <div className="inline-flex items-center gap-1.5 text-red-700 font-bold tabular-nums">
            <Key className="w-3.5 h-3.5 shrink-0" />
            <span>
              {language === 'bn' ? 'লাইভ অটো এপিআই ডেলিভারি' : 'Live Auto API Delivery'}
            </span>
          </div>

          {snapshot.avgVerifiedRating !== null && snapshot.verifiedReviewCount > 0 && (
            <>
              <span className="text-slate-300 hidden md:inline">·</span>
              <div className="inline-flex items-center gap-1.5 text-amber-600 font-bold tabular-nums">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                <span>
                  {snapshot.avgVerifiedRating}/5 ({snapshot.verifiedReviewCount})
                </span>
              </div>
            </>
          )}

          {snapshot.totalCompletedOrders > 0 && (
            <>
              <span className="text-slate-300 hidden lg:inline">·</span>
              <div className="hidden lg:inline-flex items-center gap-1.5 text-slate-700 font-semibold tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5 text-red-600 shrink-0" />
                <span>{snapshot.totalCompletedOrders} Verified Orders</span>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowStatusBoard((v) => !v)}
          className={`btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[11px] font-bold uppercase tracking-wide border cursor-pointer shrink-0 transition-all ${
            showStatusBoard
              ? 'glow-btn-crimson border-transparent text-white'
              : 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-red-700 shadow-[0_4px_14px_-4px_rgba(220,38,38,0.18)]'
          }`}
        >
          <Radio className={`w-3.5 h-3.5 shrink-0 ${showStatusBoard ? 'text-white' : 'text-emerald-600'}`} />
          <span>{language === 'bn' ? 'লাইভ স্ট্যাটাস চেকার' : 'Live Status'}</span>
          {showStatusBoard ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {showStatusBoard && (
        <div className="mt-2.5 animate-tab-panel">
          <LiveStatusSection onSelectGame={onSelectGame} />
        </div>
      )}
    </section>
  );
};
