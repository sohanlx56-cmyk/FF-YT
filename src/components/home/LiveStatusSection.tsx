import React, { useState } from 'react';
import { ShieldCheck, AlertTriangle, Wrench, Radio, ArrowRight, Key } from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { useLanguage } from '../../context/LanguageContext';
import { GAMES } from '../../data/mockData';
import { PanelStatusType } from '../../types';
import { SafeImage } from '../common/SafeImage';
import { getProductStockSummary } from '../../utils/marketplaceHelpers';

interface LiveStatusSectionProps {
  onSelectGame: (gameId: string) => void;
}

const STATUS_BADGE: Record<
  PanelStatusType,
  {
    label: string;
    labelBn: string;
    cardBorder: string;
    pillClass: string;
    icon: React.FC<{ className?: string }>;
  }
> = {
  safe: {
    label: 'SAFE',
    labelBn: 'সেফ',
    cardBorder: 'border-emerald-500/30 hover:border-emerald-400/75',
    pillClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    icon: ShieldCheck,
  },
  testing: {
    label: 'TESTING',
    labelBn: 'টেস্টিং',
    cardBorder: 'border-amber-500/30 hover:border-amber-400/75',
    pillClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    icon: AlertTriangle,
  },
  maintenance: {
    label: 'MAINT',
    labelBn: 'মেইনটেন্যান্স',
    cardBorder: 'border-rose-500/30 hover:border-rose-400/75',
    pillClass: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    icon: Wrench,
  },
};

export const LiveStatusSection: React.FC<LiveStatusSectionProps> = ({ onSelectGame }) => {
  const { products } = useAdmin();
  const { language } = useLanguage();
  const [filterMode, setFilterMode] = useState<'all' | 'safe' | 'instock'>('all');

  const catalog = products && products.length > 0 ? products : GAMES;
  if (!catalog || catalog.length === 0) return null;

  const filteredPanels = catalog.filter((p) => {
    if (filterMode === 'safe') return (p.panelStatus || 'safe') === 'safe';
    if (filterMode === 'instock') return !getProductStockSummary(p).isOutOfStock;
    return true;
  });

  const displayedPanels = filteredPanels.slice(0, 9);
  const safeCount = catalog.filter((p) => (p.panelStatus || 'safe') === 'safe').length;

  return (
    <div className="glass-floating rounded-2xl p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#18233F]">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-emerald-400 mb-0.5">
            <Radio className="w-3.5 h-3.5" />
            <span>REAL-TIME SECURITY & INVENTORY MONITOR</span>
          </div>
          <h3 className="font-display text-base sm:text-lg font-black text-white">
            {language === 'bn'
              ? `লাইভ প্যানেল স্ট্যাটাস (${safeCount}/${catalog.length} সেফ)`
              : `Live Panel Safety & Key Stock (${safeCount}/${catalog.length} Safe)`}
          </h3>
        </div>

        {/* Interactive Filter Tabs */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { id: 'all' as const, label: 'All Panels' },
            { id: 'safe' as const, label: 'Safe Only' },
            { id: 'instock' as const, label: 'Stock Ready' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                filterMode === tab.id
                  ? 'bg-[#00D8F5] text-[#04101E]'
                  : 'bg-[#070B16] border border-[#192440] text-slate-300 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {displayedPanels.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-400">
          No panels match the selected status filter right now.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {displayedPanels.map((panel) => {
            const status: PanelStatusType = panel.panelStatus || 'safe';
            const meta = STATUS_BADGE[status];
            const Icon = meta.icon;
            const stock = getProductStockSummary(panel);

            return (
              <button
                key={panel.id}
                type="button"
                onClick={() => onSelectGame(panel.id)}
                className={`text-left p-3 rounded-xl bg-[#070B16] border ${meta.cardBorder} transition-all flex items-center justify-between gap-2.5 group cursor-pointer`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-lg overflow-hidden border border-slate-700 shrink-0 bg-black">
                    <SafeImage
                      src={panel.image}
                      alt={panel.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold text-white truncate group-hover:text-[#00F0FF] transition-colors">
                      {panel.name}
                    </h4>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400 truncate mt-0.5 tabular-nums">
                      <Key className="w-2.5 h-2.5 text-cyan-400 shrink-0" />
                      <span className={stock.isOutOfStock ? 'text-rose-400' : 'text-emerald-300'}>
                        {stock.stockLabel}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-black uppercase border ${meta.pillClass}`}
                  >
                    <Icon className="w-2.5 h-2.5" />
                    <span>{language === 'bn' ? meta.labelBn : meta.label}</span>
                  </span>
                  <span className="text-[10px] text-slate-500 group-hover:text-[#00F0FF] flex items-center gap-0.5">
                    Open <ArrowRight className="w-2.5 h-2.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
