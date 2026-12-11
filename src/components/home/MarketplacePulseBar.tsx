import React, { useState } from 'react';
import { ShieldCheck, Key, Star, CheckCircle2, ChevronDown, ChevronUp, Radio, Zap } from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { useOrder } from '../../context/OrderContext';
import { useLanguage } from '../../context/LanguageContext';
import { GAMES } from '../../data/mockData';
import { computeRealMarketplaceSnapshot } from '../../utils/gamingPlatformHelpers';
import { LiveStatusSection } from './LiveStatusSection';
import { CyberShieldCrest } from '../common/CyberTrustSeal';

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
      <div className="rounded-2xl glass-floating cyber-rim-glow px-3 py-2.5 sm:px-4 sm:py-3 flex flex-wrap items-center justify-between gap-2.5">
        {/* Custom Cyber Shield Crest + Real-Time Marketplace Metrics */}
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] sm:text-xs">
          <div className="hidden sm:flex items-center gap-2 pr-1">
            <CyberShieldCrest className="w-7 h-7 shrink-0" />
            <div className="leading-tight">
              <span className="text-[11px] font-black text-white uppercase tracking-wider block">
                {language === 'bn' ? 'অটো কি ভল্ট' : 'Auto Key Vault'}
              </span>
              <span className="text-[10px] text-cyan-300/90 font-semibold flex items-center gap-1">
                <Zap className="w-2.5 h-2.5 text-[#00F0FF]" />
                {language === 'bn' ? 'ইনস্ট্যান্ট ডেলিভারি' : 'Instant Delivery'}
              </span>
            </div>
          </div>

          <span className="text-slate-700 hidden sm:inline">|</span>

          <div className="inline-flex items-center gap-1.5 text-emerald-300 font-bold tabular-nums">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>
              {snapshot.safePanelsCount}/{snapshot.activePanelsCount} {language === 'bn' ? 'সেফ অনলাইন' : 'Panels Safe'}
            </span>
          </div>

          <span className="text-slate-700 hidden sm:inline">·</span>

          <div className="inline-flex items-center gap-1.5 text-[#00F0FF] font-bold tabular-nums">
            <Key className="w-3.5 h-3.5 shrink-0" />
            <span>
              {snapshot.totalAvailableKeys} {language === 'bn' ? 'কি রেডি স্টক' : 'Keys Ready'}
            </span>
          </div>

          {snapshot.avgVerifiedRating !== null && snapshot.verifiedReviewCount > 0 && (
            <>
              <span className="text-slate-700 hidden md:inline">·</span>
              <div className="inline-flex items-center gap-1.5 text-amber-300 font-bold tabular-nums">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                <span>
                  {snapshot.avgVerifiedRating}/5 ({snapshot.verifiedReviewCount})
                </span>
              </div>
            </>
          )}

          {snapshot.totalCompletedOrders > 0 && (
            <>
              <span className="text-slate-700 hidden lg:inline">·</span>
              <div className="hidden lg:inline-flex items-center gap-1.5 text-slate-300 font-semibold tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>{snapshot.totalCompletedOrders} Verified Orders</span>
              </div>
            </>
          )}
        </div>

        {/* Toggle Live Security Matrix */}
        <button
          type="button"
          onClick={() => setShowStatusBoard((v) => !v)}
          className={`btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold uppercase tracking-wider border cursor-pointer shrink-0 ${
            showStatusBoard
              ? 'bg-[#0C2138] border-[#00F0FF] text-white shadow-[0_0_14px_rgba(0,240,255,0.2)]'
              : 'bg-[#0D1529] hover:bg-[#131E3A] border-[#1F2D52] text-[#00F0FF]'
          }`}
        >
          <Radio className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{language === 'bn' ? 'লাইভ স্ট্যাটাস চেকার' : 'Live Panel Status'}</span>
          {showStatusBoard ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Expandable Interactive Real-Time Panel Status Matrix */}
      {showStatusBoard && (
        <div className="mt-2 animate-tab-panel">
          <LiveStatusSection onSelectGame={onSelectGame} />
        </div>
      )}
    </section>
  );
};
