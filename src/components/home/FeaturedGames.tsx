import React, { useMemo, useState } from 'react';
import { CategoryConfig, Game, GameCategory } from '../../types';
import {
  Shield,
  Flame,
  Laptop,
  Smartphone,
  Layers,
  PackageCheck,
  ShieldCheck,
  Heart,
  ArrowUpDown,
  Clock,
  X,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useOrder } from '../../context/OrderContext';
import { groupProductsByCategory, ProductCategorySection } from '../../utils/catalogGrouping';
import { getProductSoldCount } from '../../utils/marketplaceHelpers';
import { CatalogSortOption, filterAndSortCatalog } from '../../utils/gamingPlatformHelpers';
import { PanelProductCard } from '../common/PanelProductCard';

interface FeaturedGamesProps {
  games: Game[];
  onSelectGame: (gameId: string) => void;
  onQuickBuy?: (game: Game) => void;
  selectedCategory?: GameCategory;
  customCategories?: CategoryConfig[];
  onResetCategory?: () => void;
  favoriteIds?: string[];
  onToggleFavorite?: (gameId: string) => void;
  comparedIds?: string[];
  onToggleCompare?: (gameId: string) => void;
  recentlyViewedIds?: string[];
  onClearRecentlyViewed?: () => void;
}

const SECTION_ACCENT_STYLES: Record<
  ProductCategorySection['accent'],
  {
    iconWrap: string;
    bar: string;
    countText: string;
    Icon: React.ElementType;
  }
> = {
  cyan: {
    iconWrap: 'bg-rose-50 border-rose-200 text-red-600 shadow-[0_4px_12px_-4px_rgba(220,38,38,0.25)]',
    bar: 'from-red-600 via-amber-500 to-transparent',
    countText: 'text-red-700',
    Icon: Shield,
  },
  rose: {
    iconWrap: 'bg-rose-50 border-rose-200 text-rose-600 shadow-[0_4px_12px_-4px_rgba(225,29,72,0.25)]',
    bar: 'from-rose-600 via-red-500 to-transparent',
    countText: 'text-rose-700',
    Icon: Flame,
  },
  purple: {
    iconWrap: 'bg-slate-100 border-slate-300 text-slate-800 shadow-[0_4px_12px_-4px_rgba(15,23,42,0.18)]',
    bar: 'from-slate-800 via-red-500 to-transparent',
    countText: 'text-slate-700',
    Icon: Laptop,
  },
  emerald: {
    iconWrap: 'bg-amber-50 border-amber-200 text-amber-600 shadow-[0_4px_12px_-4px_rgba(245,158,11,0.25)]',
    bar: 'from-amber-500 via-red-500 to-transparent',
    countText: 'text-amber-700',
    Icon: Smartphone,
  },
  amber: {
    iconWrap: 'bg-amber-50 border-amber-200 text-amber-600 shadow-[0_4px_12px_-4px_rgba(245,158,11,0.25)]',
    bar: 'from-amber-500 via-orange-500 to-transparent',
    countText: 'text-amber-700',
    Icon: Layers,
  },
};

export const FeaturedGames: React.FC<FeaturedGamesProps> = React.memo(({
  games,
  onSelectGame,
  onQuickBuy,
  selectedCategory = 'all',
  customCategories,
  onResetCategory,
  favoriteIds = [],
  onToggleFavorite,
  comparedIds = [],
  onToggleCompare,
  recentlyViewedIds = [],
  onClearRecentlyViewed,
}) => {
  const { language } = useLanguage();
  const { orders } = useOrder();

  const [onlyInStock, setOnlyInStock] = useState(false);
  const [onlySafe, setOnlySafe] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sortBy, setSortBy] = useState<CatalogSortOption>('default');

  const filteredGames = useMemo(
    () =>
      filterAndSortCatalog(games, {
        onlyInStock,
        onlySafe,
        favoritesOnly,
        favoriteIds,
        sortBy,
        orders,
      }),
    [games, onlyInStock, onlySafe, favoritesOnly, favoriteIds, sortBy, orders]
  );

  const sections = useMemo(
    () => groupProductsByCategory(filteredGames, selectedCategory, customCategories),
    [filteredGames, selectedCategory, customCategories]
  );

  const recentGames = useMemo(() => {
    if (!recentlyViewedIds || recentlyViewedIds.length === 0) return [];
    const byId = new Map(games.map((g) => [g.id, g]));
    return recentlyViewedIds
      .map((id) => byId.get(id))
      .filter((g): g is Game => Boolean(g))
      .slice(0, 6);
  }, [games, recentlyViewedIds]);

  const favSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const compareSet = useMemo(() => new Set(comparedIds), [comparedIds]);
  const hasActiveToolbarFilters = onlyInStock || onlySafe || favoritesOnly || sortBy !== 'default';

  return (
    <section className="py-4 sm:py-7 relative">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 relative z-10 space-y-6 sm:space-y-9">
        {/* Clean White Catalog Filter & Sort Toolbar */}
        <div className="flex items-center justify-between gap-2 bg-white border border-rose-200/85 shadow-[0_8px_24px_-12px_rgba(220,38,38,0.18)] rounded-2xl px-2.5 py-2 sm:px-4">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setOnlyInStock((v) => !v)}
              className={`btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border whitespace-nowrap cursor-pointer ${
                onlyInStock
                  ? 'glow-btn-emerald border-transparent text-white'
                  : 'bg-white border-emerald-200 text-emerald-700 hover:border-emerald-400 shadow-[0_4px_12px_-5px_rgba(16,185,129,0.25)]'
              }`}
            >
              <PackageCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{language === 'bn' ? 'স্টক রেডি' : 'In Stock'}</span>
            </button>

            <button
              type="button"
              onClick={() => setOnlySafe((v) => !v)}
              className={`btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border whitespace-nowrap cursor-pointer ${
                onlySafe
                  ? 'glow-btn-crimson border-transparent text-white'
                  : 'bg-white border-rose-200 text-red-700 hover:border-red-400 shadow-[0_4px_12px_-5px_rgba(220,38,38,0.2)]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{language === 'bn' ? 'সেফ' : 'Safe'}</span>
            </button>

            {favoriteIds.length > 0 && (
              <button
                type="button"
                onClick={() => setFavoritesOnly((v) => !v)}
                className={`btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border whitespace-nowrap cursor-pointer ${
                  favoritesOnly
                    ? 'glow-btn-crimson border-transparent text-white'
                    : 'bg-white border-rose-200 text-rose-700 hover:border-rose-400'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 shrink-0 ${favoritesOnly ? 'fill-white text-white' : 'text-rose-500'}`} />
                <span>Saved ({favoriteIds.length})</span>
              </button>
            )}

            {hasActiveToolbarFilters && (
              <button
                type="button"
                onClick={() => {
                  setOnlyInStock(false);
                  setOnlySafe(false);
                  setFavoritesOnly(false);
                  setSortBy('default');
                }}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-[11px] font-bold text-slate-500 hover:text-red-700 cursor-pointer whitespace-nowrap"
              >
                <X className="w-3 h-3" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ArrowUpDown className="w-3.5 h-3.5 text-red-600 shrink-0 hidden sm:block" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as CatalogSortOption)}
              aria-label="Sort catalog panels"
              className="px-2.5 py-1.5 rounded-xl bg-rose-50/50 border border-rose-200 text-slate-800 text-[11px] font-bold focus:outline-none focus:border-red-500 cursor-pointer max-w-[125px] sm:max-w-none"
            >
              <option value="default">Featured</option>
              <option value="popular">Popular</option>
              <option value="most-stock">Most Stock</option>
              <option value="most-sold">Most Sold</option>
              <option value="price-asc">Price: Low</option>
              <option value="price-desc">Price: High</option>
              <option value="name">Name A-Z</option>
            </select>
          </div>
        </div>

        {/* Catalog Sections or Empty State */}
        {sections.length === 0 ? (
          <div className="bg-white border border-slate-200 shadow-xs rounded-2xl p-10 text-center space-y-3">
            <p className="text-slate-700 text-sm font-bold">
              No panels match the active filters.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {hasActiveToolbarFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setOnlyInStock(false);
                    setOnlySafe(false);
                    setFavoritesOnly(false);
                    setSortBy('default');
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-bold uppercase tracking-wide transition-colors cursor-pointer"
                >
                  Clear Quick Filters
                </button>
              )}
              {onResetCategory && (
                <button
                  type="button"
                  onClick={onResetCategory}
                  className="glow-btn-crimson btn-tactile px-4 py-2 rounded-xl text-white text-xs font-bold uppercase tracking-wide cursor-pointer"
                >
                  Show All Panels
                </button>
              )}
            </div>
          </div>
        ) : (
          sections.map((section, sectionIdx) => {
            const style = SECTION_ACCENT_STYLES[section.accent] || SECTION_ACCENT_STYLES.cyan;
            const SectionIcon = style.Icon;
            const displayTitle = language === 'bn' && section.titleBn ? section.titleBn : section.title;

            return (
              <div key={section.id} id={`catalog-section-${section.id}`} className="space-y-4 sm:space-y-5">
                <div className="relative pb-3 border-b border-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center shrink-0 ${style.iconWrap}`}
                      >
                        <SectionIcon className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="font-display text-base sm:text-xl font-extrabold tracking-tight uppercase text-slate-900 leading-tight">
                          {displayTitle}
                        </h2>
                        <p className="text-[11px] sm:text-xs text-slate-500 font-medium truncate">
                          {section.subtitle}
                        </p>
                      </div>
                    </div>

                    <span className={`font-mono-num text-xs font-bold whitespace-nowrap shrink-0 ${style.countText}`}>
                      {section.items.length} {section.items.length === 1 ? 'Panel' : 'Panels'}
                    </span>
                  </div>

                  <div
                    className={`absolute left-0 bottom-0 h-[2px] w-28 sm:w-44 bg-gradient-to-r ${style.bar} rounded-full`}
                  />
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-5">
                  {section.items.map((game, idx) => (
                    <PanelProductCard
                      key={game.id}
                      game={game}
                      soldCount={getProductSoldCount(game, orders)}
                      onSelectGame={onSelectGame}
                      onQuickBuy={onQuickBuy}
                      isFavorite={favSet.has(game.id)}
                      onToggleFavorite={onToggleFavorite}
                      isCompared={compareSet.has(game.id)}
                      onToggleCompare={onToggleCompare}
                      eager={sectionIdx === 0 && idx < 4}
                    />
                  ))}
                </div>
              </div>
            );
          })
        )}

        {/* Recently Viewed Compact Strip */}
        {recentGames.length > 0 && (
          <div className="pt-2">
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-700">
                <Clock className="w-3.5 h-3.5 text-red-600" />
                <span>{language === 'bn' ? 'সম্প্রতি দেখা প্যানেল' : 'Recently Viewed'}</span>
              </div>
              {onClearRecentlyViewed && (
                <button
                  type="button"
                  onClick={onClearRecentlyViewed}
                  className="text-[11px] text-slate-500 hover:text-red-700 font-semibold cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
              {recentGames.map((rg) => (
                <button
                  key={`recent-${rg.id}`}
                  type="button"
                  onClick={() => onSelectGame(rg.id)}
                  className="btn-tactile shrink-0 flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white border border-rose-200/80 hover:border-red-400 shadow-xs cursor-pointer"
                >
                  <img
                    src={rg.image}
                    alt={rg.name}
                    className="w-8 h-8 rounded-lg object-cover border border-rose-100 shrink-0"
                  />
                  <div className="text-left">
                    <span className="text-xs font-bold text-slate-900 block max-w-[130px] truncate">{rg.name}</span>
                    <span className="text-[10px] text-red-600 font-mono-num font-bold">
                      {rg.categoryLabel}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
});

FeaturedGames.displayName = 'FeaturedGames';
