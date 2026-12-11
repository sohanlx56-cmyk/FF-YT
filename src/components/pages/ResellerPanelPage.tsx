import React, { useState } from 'react';
import {
  Crown,
  Wallet,
  Key,
  Zap,
  ShieldCheck,
  Copy,
  Check,
  Lock,
  Sparkles,
  Tag
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAdmin } from '../../context/AdminContext';
import { useOrder } from '../../context/OrderContext';
import { getResellerUnitPrice, getResellerSavingsPercent, TIER_DEFAULT_DISCOUNT } from '../../utils/resellerPricing';
import { checkPackagePurchaseEligibility } from '../../utils/pricingAndStock';
import { TopUpPackage, Game } from '../../types';
import { toast } from 'sonner';

interface ResellerPanelPageProps {
  onOpenAddFunds: () => void;
  onOpenMyKeys: () => void;
}

export const ResellerPanelPage: React.FC<ResellerPanelPageProps> = ({
  onOpenAddFunds,
  onOpenMyKeys
}) => {
  const { user, isAuthenticated } = useAuth();
  const { products, siteSettings } = useAdmin();
  const { createOrder, digitalKeys } = useOrder();

  const [selectedProdId, setSelectedProdId] = useState<string>(products[0]?.id || '');
  const [clientTag, setClientTag] = useState('');
  const [isGenerating, setIsGenerating] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const isAllowed =
    isAuthenticated &&
    user &&
    (user.role === 'reseller' ||
      user.role === 'admin' ||
      user.email === 'sohan647644@gmail.com');

  if (!isAllowed || !user) {
    return (
      <div className="py-12 max-w-lg mx-auto px-4 text-center">
        <div className="bg-[#101426] border border-amber-500/30 rounded-3xl p-8 shadow-2xl space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/15 text-amber-400 border border-amber-500/30 flex items-center justify-center mx-auto">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black text-white">Reseller & Dealer Access Only</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            This wholesale portal unlocks discounted reseller pricing and instant client key generation. Contact Admin on Telegram to upgrade your account to Silver, Gold, or VIP Reseller.
          </p>
          <a
            href={siteSettings.telegramContactUrl || 'https://t.me/SOHAN_2XE'}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs shadow-lg transition-colors"
          >
            <Crown className="w-4 h-4" />
            <span>Apply for Reseller Tier</span>
          </a>
        </div>
      </div>
    );
  }

  const tier = user.resellerTier || (user.role === 'admin' ? 'vip' : 'silver');
  const discountPct = user.resellerDiscountPercent ?? TIER_DEFAULT_DISCOUNT[tier];
  const selectedProduct = products.find((p) => p.id === selectedProdId) || products[0];

  const handleInstantResellerBuy = async (game: Game, pkg: TopUpPackage) => {
    const stockCheck = checkPackagePurchaseEligibility(pkg, 1, game.productType);
    if (!stockCheck.eligible) {
      toast.error('Stock Out', { description: stockCheck.reason || 'Out of stock.' });
      return;
    }

    const unitPrice = getResellerUnitPrice(pkg, user, true);
    if ((user.balance ?? 0) < unitPrice) {
      toast.error('Insufficient Reseller Wallet Balance', {
        description: `Need ৳${unitPrice}, available ৳${user.balance ?? 0}. Please add funds first.`
      });
      onOpenAddFunds();
      return;
    }

    setIsGenerating(pkg.id);
    try {
      const res = await createOrder({
        gameId: game.id,
        gameName: game.name,
        packageId: pkg.id,
        packageName: pkg.name,
        duration: pkg.duration,
        productType: 'game_key',
        unitPrice,
        quantity: 1,
        totalPrice: unitPrice,
        playerId: clientTag.trim() ? `CLIENT:${clientTag.trim()}` : 'RESELLER-CLIENT',
        customerName: user.displayName || user.name || 'Reseller',
        customerEmail: user.email,
        paymentMethod: 'wallet'
      });

      if (res.success && res.order?.digitalCode) {
        toast.success('Reseller Key Generated Instantly!', {
          description: `Key ${res.order.digitalCode} delivered to My Keys (Paid ৳${unitPrice}).`
        });
        setClientTag('');
      } else if (!res.success && res.error) {
        toast.error('Generation Failed', { description: res.error });
      }
    } finally {
      setIsGenerating(null);
    }
  };

  const handleCopy = (id: string, code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    toast.success('Key Copied!');
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="py-6 sm:py-10 max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
      {/* Reseller Header Banner */}
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-[#1a1533] via-[#101630] to-[#0a1924] border-2 border-amber-500/40 p-6 sm:p-8 shadow-2xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[11px] font-black uppercase tracking-wider mb-2">
              <Crown className="w-3.5 h-3.5" />
              <span>{tier.toUpperCase()} RESELLER PORTAL • {discountPct}% WHOLESALE DISCOUNT</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white">
              Dealer & Reseller Key Generator
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              Generate instant license keys for your own clients at wholesale reseller rates using your wallet balance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="px-5 py-3 rounded-2xl bg-[#090d1e]/90 border border-emerald-500/40 text-left">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">
                RESELLER WALLET
              </span>
              <span className="text-2xl font-black text-emerald-400">৳{user.balance ?? 0}</span>
            </div>

            <button
              onClick={onOpenAddFunds}
              className="px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg cursor-pointer"
            >
              <Wallet className="w-4 h-4" />
              <span>Top-Up Wallet</span>
            </button>
          </div>
        </div>
      </div>

      {/* Product Selector & Optional Client Reference */}
      <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 shadow-xl space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              Select Panel / Software Product
            </label>
            <select
              value={selectedProduct?.id || ''}
              onChange={(e) => setSelectedProdId(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl bg-[#090c16] border border-slate-700 text-white text-xs font-bold focus:outline-none focus:border-amber-400"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.categoryLabel})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              Client Label / Note (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Client @Rahim or Phone last 4 digits"
              value={clientTag}
              onChange={(e) => setClientTag(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl bg-[#090c16] border border-slate-700 text-white text-xs focus:outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        {/* Wholesale Package Cards */}
        {selectedProduct && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
            {selectedProduct.packages.map((pkg) => {
              const resellerUnit = getResellerUnitPrice(pkg, user, true);
              const savedPct = getResellerSavingsPercent(pkg, user, true);
              const eligible = checkPackagePurchaseEligibility(pkg, 1, selectedProduct.productType).eligible;

              return (
                <div
                  key={pkg.id}
                  className="p-4 rounded-2xl bg-[#090d1c] border border-slate-800 hover:border-amber-500/50 transition-all flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-black text-white">{pkg.name}</h3>
                        <p className="text-[11px] text-slate-400">{pkg.duration || 'Standard Access'}</p>
                      </div>
                      {savedPct > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10px] font-black">
                          SAVE {savedPct}%
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-xl font-black text-emerald-400">৳{resellerUnit}</span>
                      {resellerUnit < pkg.price && (
                        <span className="text-xs text-slate-500 line-through">৳{pkg.price}</span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!eligible || isGenerating === pkg.id}
                    onClick={() => handleInstantResellerBuy(selectedProduct, pkg)}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-black font-black text-xs flex items-center justify-center gap-1.5 shadow-md transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>
                      {isGenerating === pkg.id
                        ? 'Generating Key...'
                        : !eligible
                        ? 'Stock Out'
                        : `Generate Key (৳${resellerUnit})`}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recent Generated Keys for Clients */}
      <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Key className="w-4 h-4 text-cyan-400" />
            <span>Your Generated Client Keys ({digitalKeys.length})</span>
          </h3>
          <button
            onClick={onOpenMyKeys}
            className="text-xs font-bold text-cyan-400 hover:underline cursor-pointer"
          >
            Open Full My Keys & Download Hub →
          </button>
        </div>

        {digitalKeys.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            No keys generated yet. Select a package above to generate an instant key at your reseller rate.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {digitalKeys.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-2xl bg-[#090d1a] border border-slate-800 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white truncate">{item.gameName}</span>
                    <span className="text-[10px] text-cyan-300 font-semibold">{item.packageName}</span>
                  </div>
                  <p className="font-mono text-xs text-emerald-400 font-bold truncate mt-1">
                    {item.code}
                  </p>
                </div>
                <button
                  onClick={() => handleCopy(item.id, item.code)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
