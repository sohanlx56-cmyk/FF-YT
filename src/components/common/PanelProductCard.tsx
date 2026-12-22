import React from 'react';
import {
  Download,
  ShieldCheck,
  AlertTriangle,
  Wrench,
  Smartphone,
  Laptop,
  Flame,
  Zap,
  Sparkles,
  Package,
  Heart,
  GitCompare,
  ShoppingBag,
} from 'lucide-react';
import { Game } from '../../types';
import { SafeImage } from './SafeImage';
import { getProductPriceSummary, getProductStockSummary } from '../../utils/marketplaceHelpers';

interface PanelProductCardProps {
  game: Game;
  soldCount?: number;
  onSelectGame: (gameId: string) => void;
  onQuickBuy?: (game: Game) => void;
  isFavorite?: boolean;
  onToggleFavorite?: (gameId: string) => void;
  isCompared?: boolean;
  onToggleCompare?: (gameId: string) => void;
  eager?: boolean;
}

const getCategoryIcon = (category: string): React.ElementType => {
  switch (category) {
    case 'pc':
      return Laptop;
    case 'root':
      return Flame;
    case 'ios':
      return Smartphone;
    case 'services':
      return Zap;
    default:
      return ShieldCheck;
  }
};

export const PanelProductCard: React.FC<PanelProductCardProps> = React.memo(({
  game,
  soldCount,
  onSelectGame,
  onQuickBuy: _onQuickBuy,
  isFavorite = false,
  onToggleFavorite,
  isCompared = false,
  onToggleCompare,
  eager = false,
}) => {
  const priceSummary = getProductPriceSummary(game);
  const stockSummary = getProductStockSummary(game);
  const panelStatus = game.panelStatus || 'safe';
  const CategoryIcon = getCategoryIcon(game.category);
  const trimmedDownloadUrl = (game.downloadUrl || '').trim();
  const hasDownload = trimmedDownloadUrl.length > 0;
  const effectiveSold = typeof soldCount === 'number' ? soldCount : game.soldCount || 0;

  return (
    <div
      onClick={() => onSelectGame(game.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectGame(game.id);
        }
      }}
      className={`gaming-card-interactive group relative bg-white rounded-2xl overflow-hidden flex flex-col cursor-pointer select-none border transition-all duration-300 ${
        isCompared
          ? 'border-red-500 ring-2 ring-red-400/70 shadow-[0_0_32px_rgba(220,38,38,0.36)]'
          : 'border-rose-200/90 shadow-[0_10px_28px_-12px_rgba(220,38,38,0.18),0_2px_6px_rgba(15,23,42,0.04)] hover:border-red-500 hover:shadow-[0_22px_44px_-10px_rgba(220,38,38,0.34),0_0_28px_-4px_rgba(244,63,94,0.3)]'
      }`}
    >
      {/* Top thin radiant gradient accent */}
      <div className="h-[2.5px] w-full glow-top-bar shrink-0" />

      {/* Card Artwork */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
        <SafeImage
          src={game.image}
          alt={game.name}
          fallbackLabel={game.name}
          eager={eager}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ease-out"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/50 via-transparent to-transparent pointer-events-none" />

        {/* Single Top-Left Category Tag */}
        <div className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/95 text-[10px] font-bold text-slate-900 uppercase tracking-wider shadow-[0_2px_10px_rgba(15,23,42,0.18)]">
          <CategoryIcon className="w-3 h-3 text-red-600 shrink-0" />
          <span className="truncate">{game.categoryLabel}</span>
        </div>

        {/* Single Top-Right Status Marker */}
        {(game.isNew || game.badge === 'NEW') ? (
          <div className="absolute top-2 right-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gradient-to-r from-rose-500 to-pink-600 text-white text-[9px] font-bold uppercase tracking-wider shadow-[0_0_16px_rgba(244,63,94,0.65)]">
            <Sparkles className="w-2.5 h-2.5" />
            <span>NEW</span>
          </div>
        ) : panelStatus === 'maintenance' ? (
          <div className="absolute top-2 right-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[9px] font-bold uppercase tracking-wider shadow-[0_0_14px_rgba(225,29,72,0.55)]">
            <Wrench className="w-2.5 h-2.5" />
            <span>MAINT</span>
          </div>
        ) : panelStatus === 'testing' ? (
          <div className="absolute top-2 right-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[9px] font-bold uppercase tracking-wider shadow-[0_0_14px_rgba(245,158,11,0.6)]">
            <AlertTriangle className="w-2.5 h-2.5" />
            <span>TEST</span>
          </div>
        ) : (game.isPopular || effectiveSold >= 5) ? (
          <div className="absolute top-2 right-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[9px] font-bold uppercase tracking-wider shadow-[0_0_16px_rgba(249,115,22,0.65)]">
            <Flame className="w-2.5 h-2.5" />
            <span>POPULAR</span>
          </div>
        ) : null}

        {/* Subtle Utility Icons */}
        {(onToggleFavorite || onToggleCompare) && (
          <div className="absolute bottom-2 right-2 z-10 flex items-center gap-1">
            {onToggleCompare && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleCompare(game.id);
                }}
                aria-label={isCompared ? `Remove ${game.name} from compare` : `Compare ${game.name}`}
                className={`btn-tactile w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer shadow-xs ${
                  isCompared
                    ? 'bg-red-600 border-red-500 text-white shadow-[0_0_12px_rgba(220,38,38,0.6)]'
                    : 'bg-white/95 hover:bg-rose-50 border-slate-200 text-slate-600 hover:text-red-600'
                }`}
              >
                <GitCompare className="w-3.5 h-3.5" />
              </button>
            )}
            {onToggleFavorite && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavorite(game.id);
                }}
                aria-label={isFavorite ? `Remove ${game.name} from favorites` : `Save ${game.name} to favorites`}
                className={`btn-tactile w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer shadow-xs ${
                  isFavorite
                    ? 'bg-rose-500 border-rose-400 text-white shadow-[0_0_12px_rgba(244,63,94,0.6)]'
                    : 'bg-white/95 hover:bg-rose-50 border-slate-200 text-slate-600 hover:text-rose-500'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-white' : ''}`} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Card Body — uniform subtle warm crimson-rose ivory tint */}
      <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-2.5 bg-gradient-to-b from-[#FFFDFD] via-[#FFF5F5] to-[#FFEBEF]">
        <div>
          <h3 className="font-display font-extrabold text-xs sm:text-[15px] text-slate-900 group-hover:text-red-700 transition-colors line-clamp-1">
            {game.name}
          </h3>
          <div className="flex items-center gap-1.5 text-[11px] font-medium mt-0.5 truncate">
            <span className="text-slate-500 truncate">{game.deliveryTime || 'Instant Key'}</span>
            <span className="text-slate-300">·</span>
            <span
              className={`inline-flex items-center gap-0.5 font-semibold shrink-0 ${
                panelStatus === 'maintenance'
                  ? 'text-rose-600'
                  : panelStatus === 'testing'
                  ? 'text-amber-600'
                  : 'text-emerald-700'
              }`}
            >
              {panelStatus === 'maintenance' ? (
                <Wrench className="w-3 h-3" />
              ) : panelStatus === 'testing' ? (
                <AlertTriangle className="w-3 h-3" />
              ) : (
                <ShieldCheck className="w-3 h-3" />
              )}
              <span>
                {panelStatus === 'maintenance'
                  ? 'Maintenance'
                  : panelStatus === 'testing'
                  ? 'Testing'
                  : 'Verified Safe'}
              </span>
            </span>
          </div>
        </div>

        {/* Price */}
        <div>
          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
            Starts From
          </span>
          <div className="flex items-baseline gap-2">
            <span className="font-mono-num text-lg sm:text-xl font-black text-gradient-cyan leading-tight">
              ৳{priceSummary.minPrice}
            </span>
            {priceSummary.hasRange && (
              <span className="font-mono-num text-[11px] text-slate-400 truncate">
                – ৳{priceSummary.maxPrice}
              </span>
            )}
          </div>
        </div>

        {/* Stock Status */}
        <div
          className={`w-full px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center justify-between gap-1.5 tabular-nums ${
            stockSummary.isOutOfStock
              ? 'bg-rose-50/90 border-rose-200 text-rose-700 shadow-[0_4px_12px_-6px_rgba(244,63,94,0.3)]'
              : 'bg-emerald-50/90 border-emerald-300 text-emerald-700 shadow-[0_4px_14px_-6px_rgba(16,185,129,0.4)]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <Package className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{stockSummary.stockLabel}</span>
          </span>
          {!stockSummary.isOutOfStock && <Zap className="w-3 h-3 text-emerald-600 shrink-0" />}
        </div>

        {/* Primary Action Buttons: ALWAYS Buy Now for in-stock items + Direct Download icon button on the right */}
        <div className="flex items-center gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectGame(game.id);
            }}
            className={`btn-tactile flex-1 min-h-[40px] px-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
              stockSummary.isOutOfStock
                ? 'bg-white hover:bg-rose-50 text-slate-700 hover:text-red-700 border border-rose-200 hover:border-red-400'
                : 'glow-btn-crimson text-white'
            }`}
          >
            {!stockSummary.isOutOfStock && <ShoppingBag className="w-3.5 h-3.5 shrink-0" />}
            <span>{stockSummary.isOutOfStock ? 'Details' : 'Buy Now'}</span>
          </button>

          {hasDownload ? (
            <a
              href={trimmedDownloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              title={`Download ${game.name}`}
              aria-label={`Download ${game.name}`}
              className="glow-btn-emerald btn-tactile w-10 min-h-[40px] rounded-xl text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
            </a>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectGame(game.id);
              }}
              title={`Download ${game.name} (view details)`}
              aria-label={`Download ${game.name}`}
              className="btn-tactile w-10 min-h-[40px] rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 shadow-[0_4px_12px_-4px_rgba(16,185,129,0.28)] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Footer Sold Metric */}
        <div className="flex items-center justify-between text-[11px] pt-2 border-t border-rose-200/75 text-slate-600">
          <span className="font-semibold tabular-nums">{effectiveSold} Sold</span>
          <span className="font-mono-num">
            {stockSummary.totalPackageCount} {stockSummary.totalPackageCount === 1 ? 'Plan' : 'Plans'}
          </span>
        </div>
      </div>
    </div>
  );
});

PanelProductCard.displayName = 'PanelProductCard';
