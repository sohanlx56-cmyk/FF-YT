import React from 'react';
import { Flame, ArrowUpRight, Zap } from 'lucide-react';
import { Game } from '../../types';
import { SafeImage } from '../common/SafeImage';
import { selectPopularProducts, getProductPriceSummary, getProductStockSummary } from '../../utils/marketplaceHelpers';
import { useLanguage } from '../../context/LanguageContext';

interface PopularPanelsBannerProps {
  products: Game[];
  onSelectGame: (gameId: string) => void;
}

export const PopularPanelsBanner: React.FC<PopularPanelsBannerProps> = ({
  products,
  onSelectGame,
}) => {
  const { language } = useLanguage();
  const popularItems = selectPopularProducts(products, 3);

  if (popularItems.length === 0) return null;

  return (
    <section className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-3.5 pb-1">
      <div className="flex items-center justify-between mb-2.5">
        <h2 className="font-display text-sm sm:text-lg font-extrabold text-white flex items-center gap-2 tracking-tight">
          <span className="w-6 h-6 rounded-lg bg-orange-500/15 border border-orange-500/35 text-orange-400 flex items-center justify-center">
            <Flame className="w-3.5 h-3.5" />
          </span>
          <span>{language === 'bn' ? 'জনপ্রিয় প্যানেলসমূহ' : 'Popular Panels'}</span>
        </h2>

        <span className="text-[11px] text-slate-400 font-semibold hidden sm:inline">
          Top-rated instant key builds
        </span>
      </div>

      {/* Horizontal snap strip on phones, clean 3-column showcase on tablet/desktop */}
      <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 pb-1 no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible">
        {popularItems.map((game) => {
          const priceSummary = getProductPriceSummary(game);
          const stockSummary = getProductStockSummary(game);

          return (
            <button
              key={game.id}
              type="button"
              onClick={() => onSelectGame(game.id)}
              className="cyber-rim-glow btn-tactile group relative w-[78vw] max-w-[290px] sm:w-auto sm:max-w-none shrink-0 snap-start h-28 sm:h-32 rounded-2xl overflow-hidden bg-[#0B1122]/85 backdrop-blur-md border border-cyan-500/25 hover:border-cyan-400/85 hover:-translate-y-0.5 text-left cursor-pointer shadow-[0_14px_30px_rgba(0,0,0,0.65)] hover:shadow-[0_18px_36px_rgba(0,0,0,0.85),0_0_24px_rgba(0,240,255,0.2)]"
            >
              <SafeImage
                src={game.bannerImage || game.image}
                alt={game.name}
                fallbackLabel={game.name}
                eager
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />

              {/* Rich Dark Scrim for crisp text contrast */}
              <div className="absolute inset-0 bg-gradient-to-t from-[#050914] via-[#050914]/55 to-black/25 pointer-events-none" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#050914]/90 via-[#050914]/40 to-transparent pointer-events-none" />

              {/* Top-left Instant Stock Cue */}
              <div className="absolute top-2.5 left-3 flex items-center gap-1.5 text-[10px] font-bold">
                <span className={stockSummary.isOutOfStock ? 'text-rose-300' : 'text-emerald-300'}>
                  {stockSummary.isOutOfStock ? 'Restocking' : `${stockSummary.totalAvailableKeys} Keys Ready`}
                </span>
                {!stockSummary.isOutOfStock && <Zap className="w-2.5 h-2.5 text-[#00F0FF]" />}
              </div>

              {/* Bottom Overlay Copy */}
              <div className="absolute inset-x-3.5 bottom-2.5 sm:bottom-3 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-[#00F0FF] uppercase tracking-wider truncate">
                    {game.categoryLabel}
                  </div>
                  <h3 className="font-display text-sm sm:text-base font-black text-white uppercase tracking-wide truncate group-hover:text-[#00F0FF] transition-colors">
                    {game.name}
                  </h3>
                </div>

                <div className="shrink-0 flex items-center gap-1.5">
                  <span className="font-mono-num text-xs sm:text-sm font-black text-white bg-[#060A15]/88 border border-cyan-500/35 px-2.5 py-1 rounded-lg">
                    ৳{priceSummary.minPrice}
                  </span>
                  <span className="w-7 h-7 rounded-lg bg-[#00D8F5] text-[#04101E] flex items-center justify-center group-hover:bg-[#3CE9FF] transition-colors">
                    <ArrowUpRight className="w-4 h-4" />
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
