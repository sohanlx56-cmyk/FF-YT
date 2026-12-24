import React from 'react';
import { Clock, ArrowRight, Gift, Crown, Zap, ShieldCheck, Key } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useAdmin } from '../../context/AdminContext';
import { useAuth } from '../../context/AuthContext';
import { GAMES } from '../../config/storeCatalog';
import { getProductStockSummary } from '../../utils/marketplaceHelpers';
import { Game } from '../../types';

interface SpecialOffersProps {
  onSelectGame: (gameId: string) => void;
  onOpenReseller?: () => void;
  onOpenSupport?: () => void;
}

export const SpecialOffers: React.FC<SpecialOffersProps> = ({
  onSelectGame,
  onOpenReseller,
  onOpenSupport,
}) => {
  const { language, t } = useLanguage();
  const { siteSettings, products } = useAdmin();
  const { user, isAuthenticated } = useAuth();

  const catalog = products && products.length > 0 ? products : GAMES;
  const withPackages = catalog.filter((g) => Array.isArray(g.packages) && g.packages.length > 0);
  if (withPackages.length === 0) return null;

  // Prefer products with live stock first, then featured/popular items, capped at 3 unique products
  const rankedProducts = [...withPackages].sort((a, b) => {
    const aStock = (getProductStockSummary(a)?.totalAvailableKeys ?? 0) > 0 ? 1 : 0;
    const bStock = (getProductStockSummary(b)?.totalAvailableKeys ?? 0) > 0 ? 1 : 0;
    if (bStock !== aStock) return bStock - aStock;
    const aPop = (a.isPopular ? 2 : 0) + (a.isFeatured ? 1 : 0);
    const bPop = (b.isPopular ? 2 : 0) + (b.isFeatured ? 1 : 0);
    return bPop - aPop;
  });

  const featuredProducts: Game[] = rankedProducts.slice(0, 3);

  const cardThemes = [
    {
      accentClass: 'border-cyan-500/35 hover:border-cyan-400/80',
      badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
      fallbackBadge: 'Popular Deal',
      fallbackBadgeBn: 'জনপ্রিয় ডিল',
    },
    {
      accentClass: 'border-purple-500/35 hover:border-purple-400/80',
      badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/40',
      fallbackBadge: 'Best Value',
      fallbackBadgeBn: 'সেরা ভ্যালু',
    },
    {
      accentClass: 'border-emerald-500/35 hover:border-emerald-400/80',
      badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
      fallbackBadge: 'Instant Key',
      fallbackBadgeBn: 'ইনস্ট্যান্ট কী',
    },
  ];

  const sectionTitle = siteSettings.sections?.specialOffersTitle;
  const sectionSubtitle = siteSettings.sections?.specialOffersSubtitle;
  const isDealer =
    isAuthenticated &&
    user &&
    (user.role === 'reseller' || user.role === 'admin' || user.email === 'sohan647644@gmail.com');

  return (
    <section className="py-6 sm:py-8 relative">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-amber-400 text-[11px] font-black uppercase tracking-wider mb-1">
              <Gift className="w-3.5 h-3.5 text-amber-400" />
              <span>{language === 'bn' ? 'ফিচার্ড প্যানেল ডিল' : 'FEATURED PANEL BUNDLES'}</span>
            </div>
            <h2 className="font-display text-lg sm:text-2xl font-black text-white tracking-tight">
              {sectionTitle || (language === 'bn' ? 'জনপ্রিয় ও ভ্যালু প্যাক অফার' : 'Featured Builds & Best-Value Packs')}
            </h2>
          </div>

          <p className="text-xs text-slate-400 font-medium">
            {sectionSubtitle ||
              (language === 'bn'
                ? 'সরাসরি লাইভ স্টক থেকে ইনস্ট্যান্ট কী ডেলিভারি ও ছাড়'
                : 'Live-stocked duration passes with instant Wallet or Hosted/TrxID delivery')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          {featuredProducts.map((product, idx) => {
            const theme = cardThemes[idx % cardThemes.length];
            const inStockPkgs = product.packages.filter((p) => (p.availableKeysCount ?? 0) > 0 || p.inStock);
            const pool = inStockPkgs.length > 0 ? inStockPkgs : product.packages;
            // Pick a strong mid/value pack when multiple durations exist, otherwise the first available
            const targetPkg = pool[Math.min(1, pool.length - 1)] || pool[0];
            if (!targetPkg) return null;

            const stock = getProductStockSummary(product);
            const savePct =
              targetPkg.originalPrice && targetPkg.originalPrice > targetPkg.price
                ? Math.round(((targetPkg.originalPrice - targetPkg.price) / targetPkg.originalPrice) * 100)
                : 0;

            const badgeText =
              product.badge ||
              (language === 'bn' ? theme.fallbackBadgeBn : theme.fallbackBadge);
            const descText =
              language === 'bn'
                ? product.descriptionBn || product.description
                : product.description;

            return (
              <div
                key={product.id}
                onClick={() => onSelectGame(product.id)}
                className={`glass-floating cyber-rim-glow rounded-2xl p-5 border ${theme.accentClass} transition-all duration-300 hover:-translate-y-1 cursor-pointer flex flex-col justify-between group`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2.5 py-1 rounded-lg border text-[10px] font-black uppercase tracking-wider ${theme.badgeClass}`}>
                      {badgeText}
                      {savePct > 0 ? ` • -${savePct}%` : ''}
                    </span>

                    <div className="flex items-baseline gap-1.5">
                      {targetPkg.originalPrice && targetPkg.originalPrice > targetPkg.price && (
                        <span className="text-xs text-slate-500 line-through font-mono-num">
                          ৳{targetPkg.originalPrice}
                        </span>
                      )}
                      <span className="font-mono-num text-lg sm:text-xl font-black text-emerald-400">
                        ৳{targetPkg.price}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] font-bold text-cyan-300/90 uppercase tracking-wider truncate">
                      {product.categoryLabel} • {targetPkg.name}
                    </div>
                    <h3 className="text-base font-black text-white group-hover:text-[#00F0FF] transition-colors mt-0.5 truncate">
                      {product.name}
                    </h3>
                    <p className="mt-1.5 text-xs text-slate-300 leading-relaxed line-clamp-2">
                      {descText || `${product.categoryLabel} license build with automated key delivery.`}
                    </p>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold flex items-center gap-1.5 text-slate-300">
                    {stock.isOutOfStock ? (
                      <>
                        <Clock className="w-3.5 h-3.5 text-amber-400" />
                        <span className="text-amber-300">Restocking Soon</span>
                      </>
                    ) : (
                      <>
                        <Key className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-emerald-300">
                          {stock.totalAvailableKeys} {stock.totalAvailableKeys === 1 ? 'Key' : 'Keys'} Ready
                        </span>
                      </>
                    )}
                  </span>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectGame(product.id);
                    }}
                    className="btn-tactile inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0C2138] hover:bg-[#133254] border border-cyan-500/40 text-xs font-black text-[#00F0FF] cursor-pointer"
                  >
                    <span>{t('View Build', 'অফারটি নিন')}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Reseller Wholesale Tier & Dealer Program Banner */}
        <div className="glass-floating cyber-rim-glow rounded-2xl p-4 sm:p-5 border border-amber-500/35 bg-gradient-to-r from-[#17122B]/85 via-[#0E162D]/90 to-[#0B1E29]/85 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs sm:text-sm font-black text-white">
                  {language === 'bn' ? 'রিসেলার হোলসেল প্রোগ্রাম (১৫%–২৫% ছাড়)' : 'Reseller Wholesale Portal • Save 15%–25%'}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-black uppercase">
                  Instant Wallet Keys
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-300 mt-0.5">
                {language === 'bn'
                  ? 'নিজস্ব কাস্টমারদের জন্য হোলসেল রেটে ইনস্ট্যান্ট কী জেনারেট করুন সিলভার, গোল্ড বা ভিআইপি টায়ারে।'
                  : 'Generate license keys for your own clients at wholesale Silver, Gold, or VIP reseller rates with 1-tap copy & live stock.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (isDealer && onOpenReseller) {
                  onOpenReseller();
                } else if (onOpenSupport) {
                  onOpenSupport();
                } else {
                  onSelectGame(featuredProducts[0].id);
                }
              }}
              className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-[#05101C] text-xs font-black uppercase tracking-wider shadow-[0_6px_20px_rgba(245,158,11,0.28)] cursor-pointer"
            >
              {isDealer ? <Zap className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              <span>{isDealer ? 'Open Reseller Desk' : 'Apply / Ask AI About Reseller'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
