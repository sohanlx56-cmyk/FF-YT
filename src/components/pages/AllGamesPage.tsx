import React, { useState, useMemo } from 'react';
import { Game, GameCategory } from '../../types';
import { GAMES } from '../../data/mockData';
import { useAdmin } from '../../context/AdminContext';
import {
  Search,
  Shield,
  Flame,
  Laptop,
  Smartphone,
  Layers,
  PackageCheck,
  ShieldCheck,
  Heart,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useOrder } from '../../context/OrderContext';
import { groupProductsByCategory, ProductCategorySection } from '../../utils/catalogGrouping';
import { getCategoryCounts, getProductSoldCount } from '../../utils/marketplaceHelpers';
import { CatalogSortOption, filterAndSortCatalog } from '../../utils/gamingPlatformHelpers';
import { PanelProductCard } from '../common/PanelProductCard';

interface AllGamesPageProps {
  onSelectGame: (gameId: string) => void;
  onQuickBuy?: (game: Game) => void;
  initialCategory?: GameCategory;
  favoriteIds?: string[];
  onToggleFavorite?: (gameId: string) => void;
  comparedIds?: string[];
  onToggleCompare?: (gameId: string) => void;
}

const SECTION_ACCENTS: Record<
  ProductCategorySection['accent'],
  { iconBg: string; bar: string; Icon: React.ElementType }
> = {
  cyan: { iconBg: 'bg-cyan-500/15 border-cyan-400/40 text-[#00F0FF]', bar: 'from-[#00F0FF] via-blue-500 to-transparent', Icon: Shield },
  rose: { iconBg: 'bg-rose-500/15 border-rose-400/40 text-rose-400', bar: 'from-rose-500 via-orange-400 to-transparent', Icon: Flame },
  purple: { iconBg: 'bg-indigo-500/15 border-indigo-400/40 text-indigo-300', bar: 'from-indigo-400 via-cyan-400 to-transparent', Icon: Laptop },
  emerald: { iconBg: 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300', bar: 'from-emerald-400 via-cyan-400 to-transparent', Icon: Smartphone },
  amber: { iconBg: 'bg-amber-500/15 border-amber-400/40 text-amber-300', bar: 'from-amber-400 via-orange-400 to-transparent', Icon: Layers },
};

export const AllGamesPage: React.FC<AllGamesPageProps> = ({
  onSelectGame,
  onQuickBuy,
  initialCategory = 'all',
  favoriteIds = [],
  onToggleFavorite,
  comparedIds = [],
  onToggleCompare,
}) => {
  const { language } = useLanguage();
  const { products, siteSettings } = useAdmin();
  const { orders } = useOrder();
  const [selectedCategory, setSelectedCategory] = useState<GameCategory>(initialCategory);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<CatalogSortOption>('popular');
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [onlySafe, setOnlySafe] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const catalog = products && products.length > 0 ? products : GAMES;

  const categories = useMemo(() => {
    if (siteSettings.categories && siteSettings.categories.length > 0) {
      return [...siteSettings.categories]
        .filter((c) => c.visible !== false)
        .sort((a, b) => (a.order || 0) - (b.order || 0));
    }
    return [
      { id: 'all', label: 'All Panels', labelBn: 'সকল প্যানেল', icon: 'sparkles' as const, visible: true, order: 1 },
      { id: 'non_root', label: 'Non Root Panels', labelBn: 'নন রুট প্যানেল', icon: 'shield' as const, visible: true, order: 2 },
      { id: 'root', label: 'Root Panels', labelBn: 'রুট প্যানেল', icon: 'flame' as const, visible: true, order: 3 },
      { id: 'pc', label: 'PC Software & Panels', labelBn: 'পিসি সফটওয়্যার', icon: 'laptop' as const, visible: true, order: 4 },
      { id: 'ios', label: 'iPhone & iOS', labelBn: 'আইফোন ও আইওএস', icon: 'apple' as const, visible: true, order: 5 },
      { id: 'services', label: 'Gaming Services', labelBn: 'গেমিং সার্ভিসেস', icon: 'zap' as const, visible: true, order: 6 },
    ];
  }, [siteSettings.categories]);

  const counts = useMemo(() => getCategoryCounts(catalog, categories), [catalog, categories]);

  const filteredAndSortedGames = useMemo(
    () =>
      filterAndSortCatalog(catalog, {
        query: searchQuery,
        onlyInStock,
        onlySafe,
        favoritesOnly,
        favoriteIds,
        sortBy,
        orders,
      }),
    [catalog, searchQuery, onlyInStock, onlySafe, favoritesOnly, favoriteIds, sortBy, orders]
  );

  const groupedSections = useMemo(
    () => groupProductsByCategory(filteredAndSortedGames, selectedCategory, siteSettings.categories),
    [filteredAndSortedGames, selectedCategory, siteSettings.categories]
  );

  const favSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const compareSet = useMemo(() => new Set(comparedIds), [comparedIds]);

  return (
    <div className="py-6 sm:py-10 max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
      {/* Page Heading */}
      <div className="mb-6">
        <span className="text-[11px] font-bold text-[#00F0FF] uppercase tracking-widest">
          {(siteSettings.brandPrefix || '2XE') + (siteSettings.brandHighlight || 'SHOP')} PANEL CATALOG
        </span>
        <h1 className="font-display text-2xl sm:text-4xl font-black text-white mt-1 tracking-tight">
          {language === 'bn' ? 'সকল ফ্রি ফায়ার প্যানেল ও টুলস' : 'All Free Fire Panels & Tools'}
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-1">
          {language === 'bn'
            ? 'নন-রুট, রুট, আইওএস, পিসি প্যানেল এবং ভিআইপি এপিকে — প্রি-স্টকড অরিজিনাল লাইসেন্স কি।'
            : 'Verified Non-Root, Root, iOS, PC Panels & VIP Tools with live pre-stocked keys in BDT.'}
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-[#0B1120] border border-[#1A2542] rounded-2xl p-4 sm:p-5 shadow-xl mb-7 space-y-3.5">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#00F0FF]" />
            <input
              type="text"
              placeholder="Search Free Fire Non-Root, Root, iOS, PC panels or APK..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#060A15] border border-[#1E2B4D] text-white placeholder-slate-500 text-xs sm:text-sm focus:outline-none focus:border-[#00F0FF]"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as CatalogSortOption)}
            aria-label="Sort panels"
            className="px-4 py-2.5 rounded-xl bg-[#060A15] border border-[#1E2B4D] text-slate-200 text-xs font-bold focus:outline-none focus:border-[#00F0FF] cursor-pointer"
          >
            <option value="popular">Most Popular</option>
            <option value="most-stock">Highest Live Stock</option>
            <option value="most-sold">Most Purchased</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="name">Alphabetical (A-Z)</option>
          </select>
        </div>

        {/* Quick attribute filter pills */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyInStock((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
              onlyInStock
                ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300'
                : 'bg-[#060A15] border-[#1A2542] text-slate-300 hover:text-white'
            }`}
          >
            <PackageCheck className="w-3.5 h-3.5" />
            <span>In Stock Only</span>
          </button>

          <button
            type="button"
            onClick={() => setOnlySafe((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
              onlySafe
                ? 'bg-cyan-500/15 border-[#00F0FF] text-[#00F0FF]'
                : 'bg-[#060A15] border-[#1A2542] text-slate-300 hover:text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Safe & Undetected</span>
          </button>

          {favoriteIds.length > 0 && (
            <button
              type="button"
              onClick={() => setFavoritesOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                favoritesOnly
                  ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                  : 'bg-[#060A15] border-[#1A2542] text-slate-300 hover:text-white'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${favoritesOnly ? 'fill-rose-400 text-rose-400' : 'text-rose-400'}`} />
              <span>Saved ({favoriteIds.length})</span>
            </button>
          )}
        </div>

        {/* Category Filter Buttons */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-2 border-t border-[#16203A]">
          {categories.map((cat) => {
            const isActive = selectedCategory === cat.id;
            const count = counts[cat.id] ?? 0;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold uppercase tracking-wider whitespace-nowrap transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#0C2138] text-white border border-[#00F0FF]'
                    : 'bg-[#060A15] border border-[#1A2542] text-slate-400 hover:text-white hover:border-cyan-500/40'
                }`}
              >
                <span>{language === 'bn' && cat.labelBn ? cat.labelBn : cat.label}</span>
                <span
                  className={`font-mono-num text-[10px] px-1.5 py-0.5 rounded ${
                    isActive ? 'bg-[#00F0FF]/20 text-[#00F0FF]' : 'bg-[#121B33] text-slate-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Categorized Sections Grid */}
      {groupedSections.length === 0 ? (
        <div className="bg-[#0B1120] border border-[#1A2542] rounded-2xl p-12 text-center space-y-3">
          <p className="text-slate-400 text-sm">No panels found matching your search or filter.</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('all');
              setOnlyInStock(false);
              setOnlySafe(false);
              setFavoritesOnly(false);
            }}
            className="px-4 py-2 rounded-xl bg-[#00D8F5] hover:bg-[#3CE9FF] text-[#04101E] text-xs font-extrabold uppercase tracking-wider cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-10">
          {groupedSections.map((section, sectionIdx) => {
            const accentStyle = SECTION_ACCENTS[section.accent] || SECTION_ACCENTS.cyan;
            const SectionIcon = accentStyle.Icon;

            return (
              <div key={section.id} className="space-y-4 sm:space-y-5">
                <div className="relative pb-3 border-b border-[#16203A]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${accentStyle.iconBg}`}>
                        <SectionIcon className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="font-display text-lg sm:text-2xl font-black text-white tracking-wide uppercase">
                          {language === 'bn' && section.titleBn ? section.titleBn : section.title}
                        </h2>
                        <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                          {section.subtitle}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-[#00F0FF] whitespace-nowrap">
                      {section.items.length} {section.items.length === 1 ? 'Panel' : 'Panels'}
                    </span>
                  </div>
                  <div className={`absolute left-0 bottom-0 h-[2px] w-32 sm:w-48 bg-gradient-to-r ${accentStyle.bar} rounded-full`} />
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
          })}
        </div>
      )}
    </div>
  );
};
