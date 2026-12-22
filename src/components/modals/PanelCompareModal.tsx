import React, { useEffect } from 'react';
import { X, GitCompare, ShieldCheck, ArrowRight, Trash2 } from 'lucide-react';
import { Game } from '../../types';
import { buildComparisonSpecs } from '../../utils/gamingPlatformHelpers';
import { SafeImage } from '../common/SafeImage';

interface PanelCompareModalProps {
  games: Game[];
  isOpen: boolean;
  onClose: () => void;
  onRemoveGame: (gameId: string) => void;
  onSelectGame: (gameId: string) => void;
}

export const PanelCompareModal: React.FC<PanelCompareModalProps> = ({
  games,
  isOpen,
  onClose,
  onRemoveGame,
  onSelectGame,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [isOpen, onClose]);

  if (!isOpen || games.length === 0) return null;

  const rows = buildComparisonSpecs(games);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/55 backdrop-blur-sm animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Compare Free Fire Panels"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[88dvh] flex flex-col bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden animate-gaming-enter"
      >
        <div className="h-[3px] bg-gradient-to-r from-blue-600 via-sky-500 to-emerald-500 shrink-0" />

        {/* Header */}
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center">
              <GitCompare className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display text-base sm:text-lg font-black text-slate-900">
                Side-by-Side Panel Comparison
              </h3>
              <p className="text-[11px] text-slate-500">
                Compare requirements, live key availability, pricing, and delivery speed
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="w-9 h-9 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Comparison Table */}
        <div className="p-4 sm:p-6 overflow-auto flex-1 bg-white">
          <div className="min-w-[520px]">
            {/* Top Product Cards Row */}
            <div
              className="grid gap-3 pb-4 border-b border-slate-200"
              style={{ gridTemplateColumns: `160px repeat(${games.length}, minmax(0, 1fr))` }}
            >
              <div className="flex items-end pb-2 text-[11px] font-black uppercase tracking-wider text-slate-500">
                Specification
              </div>

              {games.map((g) => (
                <div
                  key={g.id}
                  className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl overflow-hidden border border-slate-200 bg-white shrink-0">
                        <SafeImage src={g.image} alt={g.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-display text-xs sm:text-sm font-black text-slate-900 truncate">
                          {g.name}
                        </h4>
                        <span className="text-[10px] text-blue-600 font-bold block truncate">
                          {g.categoryLabel}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveGame(g.id)}
                      aria-label={`Remove ${g.name} from comparison`}
                      className="text-slate-400 hover:text-rose-600 p-1 rounded cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectGame(g.id);
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer transition-colors"
                  >
                    <span>Select Plan</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Spec Rows */}
            <div className="divide-y divide-slate-100">
              {rows.map((row) => (
                <div
                  key={row.label}
                  className="grid gap-3 py-3 text-xs items-center"
                  style={{ gridTemplateColumns: `160px repeat(${games.length}, minmax(0, 1fr))` }}
                >
                  <div className="font-bold text-slate-600 pr-2">{row.label}</div>
                  {row.values.map((val, idx) => (
                    <div
                      key={`${row.label}-${idx}`}
                      className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 font-semibold flex items-center gap-1.5"
                    >
                      {row.label === 'Safety Status' && val.includes('Safe') && (
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      )}
                      <span className="truncate">{val}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
