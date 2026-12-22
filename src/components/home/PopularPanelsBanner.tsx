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
    <section className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-4 pb-1">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-display text-sm sm:text-lg font-extrabold text-slate-900 flex items-center gap-2 tracking-tight">
          <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shadow-[0_6px_16px_-2px_rgba(249,115,22,0.55)]">
            <Flame className="w-4 h-4" />
          </span>
          <span>{language === 'bn' ? 'জনপ্রিয় প্যানেলসমূহ' : 'Popular Panels'}</span>
        </h2>

        <span className="text-[11px] text-red-700 font-semibold hidden sm:inline">
          Top-rated instant key builds
        </span>
      </div>

      <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 pb-1 no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible">
        {popularItems.map((game) => {
          const priceSummary = getProductPriceSummary(game);
          const stockSummary = getProductStockSummary(game);

          return (
            <button
              key={game.id}
              type="button"
              onClick={() => onSelectGame(game.id)}
              className="btn-tactile group relative w-[78vw] max-w-[290px] sm:w-auto sm:max-w-none shrink-0 snap-start h-28 sm:h-32 rounded-2xl overflow-hidden bg-white border border-rose-200/90 hover:border-red-500 hover:-translate-y-1 text-left cursor-pointer shadow-[0_12px_28px_-10px_rgba(220,38,38,0.22)] hover:shadow-[0_18px_40px_-8px_rgba(220,38,38,0.38),0_0_24px_-4px_rgba(245,158,11,0.28)] transition-all"
            >
              <SafeImage
                src={game.bannerImage || game.image}
                alt={game.name}
                fallbackLabel={game.name}
                eager
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />

              {/* Clean contrast scrim for white overlay text over product art */}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/45 to-slate-900/15 pointer-events-none" />

              <div className="absolute top-2.5 left-3 flex items-center gap-1.5 text-[10px] font-bold">
                <span
                  className={`px-2 py-0.5 rounded-full backdrop-blur-sm ${
                    stockSummary.isOutOfStock
                      ? 'bg-rose-600/90 text-white'
                      : 'bg-emerald-600/90 text-white'
                  }`}
                >
                  {stockSummary.isOutOfStock ? 'Paused' : 'Instant Auto API'}
                </span>
                {!stockSummary.isOutOfStock && <Zap className="w-3 h-3 text-emerald-300" />}
              </div>

              <div className="absolute inset-x-3.5 bottom-2.5 sm:bottom-3 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-amber-300 uppercase tracking-wider truncate">
                    {game.categoryLabel}
                  </div>
                  <h3 className="font-display text-sm sm:text-base font-black text-white uppercase tracking-wide truncate">
                    {game.name}
                  </h3>
                </div>

                <div className="shrink-0 flex items-center gap-1.5">
                  <span className="font-mono-num text-xs sm:text-sm font-black text-slate-900 bg-white px-2.5 py-1 rounded-lg shadow-xs">
                    ৳{priceSummary.minPrice}
                  </span>
                  <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-red-500 to-rose-700 text-white flex items-center justify-center group-hover:brightness-110 transition-all shadow-xs">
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
