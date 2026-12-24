import React, { useState, useEffect, useRef, useMemo } from 'react';
import { GAMES } from '../../config/storeCatalog';
import { useAdmin } from '../../context/AdminContext';
import { Search, X, Flame, Heart, Package } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { filterAndSortCatalog } from '../../utils/gamingPlatformHelpers';
import { getProductPriceSummary, getProductStockSummary } from '../../utils/marketplaceHelpers';
import { GameCategory } from '../../types';
import { SafeImage } from '../common/SafeImage';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectGame: (gameId: string) => void;
  favoriteIds?: string[];
}

const SEARCH_CAT_FILTERS: { id: GameCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'non_root', label: 'Non-Root' },
  { id: 'root', label: 'Root' },
  { id: 'pc', label: 'PC' },
  { id: 'ios', label: 'iOS' },
];

export const SearchModal: React.FC<SearchModalProps> = ({
  isOpen,
  onClose,
  onSelectGame,
  favoriteIds = [],
}) => {
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<GameCategory>('all');
  const [onlyInStock, setOnlyInStock] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { language } = useLanguage();
  const { products } = useAdmin();

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 80);
    } else {
      setQuery('');
      setCatFilter('all');
      setOnlyInStock(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const catalog = products && products.length > 0 ? products : GAMES;

  const results = useMemo(() => {
    const filtered = filterAndSortCatalog(catalog, {
      category: catFilter,
      query,
      onlyInStock,
      sortBy: 'popular',
    });

    if (!query.trim() && catFilter === 'all' && !onlyInStock) {
      if (favoriteIds.length > 0) {
        const favSet = new Set(favoriteIds);
        const favs = filtered.filter((g) => favSet.has(g.id));
        const others = filtered.filter((g) => !favSet.has(g.id));
        return [...favs, ...others].slice(0, 8);
      }
      return filtered.slice(0, 7);
    }
    return filtered;
  }, [catalog, catFilter, query, onlyInStock, favoriteIds]);

  if (!isOpen) return null;

  const favSet = new Set(favoriteIds);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-14 sm:pt-20 px-3 sm:px-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Search panels"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden animate-gaming-enter"
      >
        <div className="h-[3px] w-full bg-gradient-to-r from-blue-600 via-sky-500 to-emerald-500" />

        {/* Search Input Bar */}
        <div className="p-3.5 sm:p-4 border-b border-slate-200 flex items-center gap-3 bg-white">
          <Search className="w-5 h-5 text-blue-600 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            placeholder={
              language === 'bn'
                ? 'ফ্রি ফায়ার নন-রুট, রুট, পিসি বা আইওএস প্যানেল খুঁজুন...'
                : 'Search Free Fire Non-Root, Root, iOS, PC Panels...'
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full bg-transparent text-slate-900 placeholder-slate-400 text-sm sm:text-base focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search query"
              className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-600 cursor-pointer"
          >
            ESC
          </button>
        </div>

        {/* Quick Category & Stock Filter Strip */}
        <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {SEARCH_CAT_FILTERS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCatFilter(cat.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider whitespace-nowrap border transition-colors cursor-pointer ${
                catFilter === cat.id
                  ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {cat.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setOnlyInStock((v) => !v)}
            className={`ml-auto px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap border transition-colors cursor-pointer inline-flex items-center gap-1 ${
              onlyInStock
                ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Package className="w-3 h-3" />
            <span>In Stock</span>
          </button>
        </div>

        {/* Results List */}
        <div className="max-h-[60dvh] overflow-y-auto p-3 sm:p-4 space-y-2 bg-white">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider px-1 mb-1 flex items-center justify-between">
            <span>
              {query.trim() || catFilter !== 'all' || onlyInStock
                ? `Matching Panels (${results.length})`
                : favoriteIds.length > 0
                ? 'Saved & Popular Panels'
                : 'Popular Free Fire Panels'}
            </span>
          </div>

          {results.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 space-y-2">
              <p>No matching panels found for your current filter.</p>
              {(query || catFilter !== 'all' || onlyInStock) && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setCatFilter('all');
                    setOnlyInStock(false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 font-bold text-[11px] cursor-pointer hover:bg-blue-100"
                >
                  Reset Search Filters
                </button>
              )}
            </div>
          ) : (
            results.map((game) => {
              const priceSummary = getProductPriceSummary(game);
              const stockSummary = getProductStockSummary(game);
              const isFav = favSet.has(game.id);

              return (
                <button
                  key={game.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectGame(game.id);
                  }}
                  className="w-full text-left flex items-center justify-between gap-3 p-2.5 sm:p-3 rounded-xl bg-slate-50/70 hover:bg-blue-50/60 border border-slate-200 hover:border-blue-300 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl overflow-hidden bg-white border border-slate-200 shrink-0 shadow-sm">
                      <SafeImage
                        src={game.image}
                        alt={game.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    </div>

                    <div className="min-w-0">
                      <h4 className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-blue-700 transition-colors flex items-center gap-1.5 truncate">
                        <span className="truncate">{game.name}</span>
                        {game.isHot && <Flame className="w-3.5 h-3.5 text-orange-500 shrink-0" />}
                        {isFav && <Heart className="w-3 h-3 text-rose-500 fill-rose-500 shrink-0" />}
                      </h4>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                        <span>{game.categoryLabel}</span>
                        <span>·</span>
                        <span
                          className={
                            stockSummary.isOutOfStock
                              ? 'text-rose-600 font-semibold'
                              : 'text-emerald-600 font-semibold'
                          }
                        >
                          {stockSummary.stockLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="font-mono-num text-xs sm:text-sm font-black text-blue-700 block">
                      From ৳{priceSummary.minPrice}
                    </span>
                    <span className="text-[10px] text-slate-500 group-hover:text-blue-600 font-semibold">
                      Open →
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
