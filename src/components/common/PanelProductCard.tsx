import React from 'react';
import {
  Download,
  ShoppingCart,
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
  onQuickBuy,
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
  const hasDownload = Boolean(game.downloadUrl && game.downloadUrl.trim().length > 0);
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
      className={`gaming-card-interactive cyber-rim-glow group relative bg-[#0B1224]/78 backdrop-blur-xl hover:bg-[#0F1830]/90 rounded-2xl overflow-hidden shadow-[0_14px_30px_rgba(0,0,0,0.58)] hover:shadow-[0_20px_38px_-10px_rgba(0,0,0,0.9),0_0_24px_rgba(0,240,255,0.18)] hover:-translate-y-0.5 flex flex-col cursor-pointer select-none border ${
        isCompared
          ? 'border-[#00F0FF] ring-1 ring-[#00F0FF]/50'
          : 'border-[#1E2C4F]/90 hover:border-[#00D8F5]/80'
      }`}
    >
      {/* Card Artwork */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#060A15]">
        <SafeImage
          src={game.image}
          alt={game.name}
          fallbackLabel={game.name}
          eager={eager}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ease-out"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A101E] via-transparent to-black/55 pointer-events-none" />

        {/* Single Top-Left Category Tag */}
        <div className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-md bg-[#060A15]/90 border border-slate-700/80 text-[9px] sm:text-[10px] font-bold text-slate-100 uppercase tracking-wider max-w-[54%] sm:max-w-[60%] truncate backdrop-blur-sm">
          <CategoryIcon className="w-3 h-3 text-[#00F0FF] shrink-0" />
          <span className="truncate">{game.categoryLabel}</span>
        </div>

        {/* Single Top-Right Status Marker (New / Maintenance / Testing / Popular) */}
        {(game.isNew || game.badge === 'NEW') ? (
          <div className="absolute top-2 right-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-600/95 text-white text-[9px] font-black uppercase tracking-wider shadow-sm">
            <Sparkles className="w-2.5 h-2.5" />
            <span>NEW</span>
          </div>
        ) : panelStatus === 'maintenance' ? (
          <div className="absolute top-2 right-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-950/90 border border-rose-500/50 text-rose-300 text-[9px] font-black uppercase tracking-wider">
            <Wrench className="w-2.5 h-2.5" />
            <span>MAINT</span>
          </div>
        ) : panelStatus === 'testing' ? (
          <div className="absolute top-2 right-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-950/90 border border-amber-500/50 text-amber-300 text-[9px] font-black uppercase tracking-wider">
            <AlertTriangle className="w-2.5 h-2.5" />
            <span>TEST</span>
          </div>
        ) : (game.isPopular || effectiveSold >= 5) ? (
          <div className="absolute top-2 right-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/90 text-[#050914] text-[9px] font-black uppercase tracking-wider shadow-sm">
            <Flame className="w-2.5 h-2.5" />
            <span>POPULAR</span>
          </div>
        ) : null}

        {/* Subtle Bottom-Right Utility Icon Pair (Wishlist + Compare) */}
        {(onToggleFavorite || onToggleCompare) && (
          <div className="absolute bottom-1.5 right-1.5 sm:bottom-2 sm:right-2 z-10 flex items-center gap-1">
            {onToggleCompare && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleCompare(game.id);
                }}
                aria-label={isCompared ? `Remove ${game.name} from compare` : `Compare ${game.name}`}
                title={isCompared ? 'Remove from Compare' : 'Compare Panel'}
                className={`btn-tactile w-6 h-6 sm:w-7 sm:h-7 rounded-lg backdrop-blur-md border flex items-center justify-center cursor-pointer ${
                  isCompared
                    ? 'bg-[#00D8F5] border-[#00F0FF] text-[#04101E]'
                    : 'bg-[#060A15]/80 hover:bg-[#0D162D] border-slate-700/80 text-slate-300 hover:text-[#00F0FF]'
                }`}
              >
                <GitCompare className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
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
                title={isFavorite ? 'Saved in Favorites' : 'Save to Favorites'}
                className={`btn-tactile w-6 h-6 sm:w-7 sm:h-7 rounded-lg backdrop-blur-md border flex items-center justify-center cursor-pointer ${
                  isFavorite
                    ? 'bg-rose-500/90 border-rose-400 text-white'
                    : 'bg-[#060A15]/80 hover:bg-[#0D162D] border-slate-700/80 text-slate-300 hover:text-rose-400'
                }`}
              >
                <Heart className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${isFavorite ? 'fill-white' : ''}`} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="p-2.5 sm:p-3.5 flex-1 flex flex-col justify-between gap-2">
        <div>
          <h3 className="font-display font-extrabold text-xs sm:text-sm text-white group-hover:text-[#00F0FF] transition-colors uppercase tracking-wide line-clamp-1">
            {game.name}
          </h3>
          <div className="flex items-center gap-1.5 text-[10px] font-medium mt-0.5 truncate">
            <span className="text-slate-400 truncate">
              {game.deliveryTime || 'Instant Key'}
            </span>
            <span className="text-slate-600">·</span>
            <span
              className={`inline-flex items-center gap-0.5 font-bold shrink-0 ${
                panelStatus === 'maintenance'
                  ? 'text-rose-300'
                  : panelStatus === 'testing'
                  ? 'text-amber-300'
                  : 'text-emerald-400'
              }`}
            >
              {panelStatus === 'maintenance' ? (
                <Wrench className="w-2.5 h-2.5" />
              ) : panelStatus === 'testing' ? (
                <AlertTriangle className="w-2.5 h-2.5" />
              ) : (
                <ShieldCheck className="w-2.5 h-2.5" />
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

        {/* Price Block (Starts From + Max Range) */}
        <div className="space-y-0.5">
          <div className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
            Starts From
          </div>
          <div className="flex flex-col">
            <span className="font-mono-num text-base sm:text-xl font-black text-white leading-tight">
              ৳{priceSummary.minPrice}
            </span>
            <span className="font-mono-num text-[10px] text-slate-400 truncate min-h-[15px]">
              {priceSummary.hasRange ? `Up to ৳${priceSummary.maxPrice}` : '\u00A0'}
            </span>
          </div>
        </div>

        {/* Full-Width Stock Status Bar + Subtle Live Readiness Meter */}
        <div
          className={`w-full px-2.5 py-1.5 rounded-lg border text-[10px] sm:text-[11px] font-bold space-y-1 tabular-nums ${
            stockSummary.isOutOfStock
              ? 'bg-[#261018] border-rose-500/40 text-rose-300'
              : 'bg-[#09241B] border-emerald-500/40 text-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <Package className="w-3 h-3 shrink-0" />
              <span className="truncate">{stockSummary.stockLabel}</span>
            </span>
            {!stockSummary.isOutOfStock && (
              <Zap className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
            )}
          </div>
          <div className="h-[2px] w-full rounded-full bg-black/40 overflow-hidden">
            <div
              className={`h-full rounded-full ${
                stockSummary.isOutOfStock ? 'bg-rose-500/60 w-[18%]' : 'bg-emerald-400 w-full'
              }`}
            />
          </div>
        </div>

        {/* Primary Cyan CTA + Instant Quick-Buy Cart Button */}
        <div className="flex items-center gap-1.5 pt-0.5">
          {hasDownload ? (
            <a
              href={game.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              aria-label={`Download ${game.name}`}
              className="btn-tactile flex-1 min-h-[42px] px-2.5 rounded-xl bg-[#00C4E2] hover:bg-[#22E4FF] text-[#03121E] font-black text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-[0_4px_16px_rgba(0,196,226,0.3)]"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">DOWNLOAD</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectGame(game.id);
              }}
              className={`btn-tactile flex-1 min-h-[42px] px-2.5 rounded-xl font-black text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer ${
                stockSummary.isOutOfStock
                  ? 'bg-slate-800/90 hover:bg-slate-700 text-slate-200 border border-slate-700'
                  : 'bg-[#00C4E2] hover:bg-[#22E4FF] text-[#03121E] shadow-[0_4px_16px_rgba(0,196,226,0.3)]'
              }`}
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {stockSummary.isOutOfStock ? 'DETAILS' : 'GET PANEL'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (onQuickBuy) {
                onQuickBuy(game);
              } else {
                onSelectGame(game.id);
              }
            }}
            title={`Quick Buy ${game.name}`}
            aria-label={`Quick Buy ${game.name}`}
            className="btn-tactile w-11 min-h-[42px] rounded-xl bg-[#0C1D36]/90 hover:bg-[#132B4D] border border-cyan-500/40 text-[#00F0FF] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
          </button>
        </div>

        {/* Bottom Footer Sold Count Metric */}
        <div className="flex items-center justify-between text-[10px] pt-1 border-t border-slate-800/80">
          <span className="inline-flex items-center gap-1 text-slate-300 font-bold">
            <Zap className="w-3 h-3 text-[#00F0FF] shrink-0" />
            <span>Sold</span>
            <span className="font-mono-num px-1.5 py-0.5 rounded bg-[#0D213B] border border-cyan-500/30 text-[#00F0FF] font-extrabold text-[10px]">
              {effectiveSold}
            </span>
          </span>
          <span className="font-mono-num text-slate-400 shrink-0">
            {stockSummary.totalPackageCount} {stockSummary.totalPackageCount === 1 ? 'Plan' : 'Plans'}
          </span>
        </div>
      </div>
    </div>
  );
});

PanelProductCard.displayName = 'PanelProductCard';
