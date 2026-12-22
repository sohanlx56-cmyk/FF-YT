import React, { useState } from 'react';
import {
  Crown,
  Wallet,
  Key,
  Zap,
  Copy,
  Check,
  Lock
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
        <div className="bg-white border border-amber-200 rounded-3xl p-8 shadow-sm space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black text-slate-900">Reseller & Dealer Access Only</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            This wholesale portal unlocks discounted reseller pricing and instant client key generation. Contact Admin on Telegram to upgrade your account.
          </p>
          <a
            href={siteSettings.telegramContactUrl || 'https://t.me/SOHAN_2XE'}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-xs transition-colors"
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
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-amber-500 via-amber-600 to-orange-600 p-6 sm:p-8 shadow-md text-white">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 backdrop-blur-sm text-white text-[11px] font-black uppercase tracking-wider mb-2">
              <Crown className="w-3.5 h-3.5" />
              <span>{tier.toUpperCase()} RESELLER PORTAL • {discountPct}% DISCOUNT</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-black">
              Dealer & Reseller Key Generator
            </h1>
            <p className="text-xs sm:text-sm text-amber-50 mt-1">
              Generate instant license keys for your own clients at wholesale reseller rates using your wallet balance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="px-5 py-3 rounded-2xl bg-white text-slate-900 shadow-sm text-left">
              <span className="text-[10px] font-bold text-slate-500 uppercase block">RESELLER WALLET</span>
              <span className="font-mono-num text-2xl font-black text-emerald-700">৳{user.balance ?? 0}</span>
            </div>
            <button
              onClick={onOpenAddFunds}
              className="btn-tactile px-4 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Wallet className="w-4 h-4" />
              <span>Top-Up Wallet</span>
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Select Panel / Software Product</label>
            <select
              value={selectedProduct?.id || ''}
              onChange={(e) => setSelectedProdId(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl bg-slate-50 border border-slate-300 text-slate-900 text-xs font-bold focus:outline-none focus:border-amber-500"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.categoryLabel})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Client Label / Note (Optional)</label>
            <input
              type="text"
              placeholder="e.g. Client @Rahim or Phone last 4 digits"
              value={clientTag}
              onChange={(e) => setClientTag(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl bg-slate-50 border border-slate-300 text-slate-900 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
            />
          </div>
        </div>

        {selectedProduct && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
            {selectedProduct.packages.map((pkg) => {
              const resellerUnit = getResellerUnitPrice(pkg, user, true);
              const savedPct = getResellerSavingsPercent(pkg, user, true);
              const eligible = checkPackagePurchaseEligibility(pkg, 1, selectedProduct.productType).eligible;

              return (
                <div
                  key={pkg.id}
                  className="p-4 rounded-2xl bg-slate-50 hover:bg-white border border-slate-200 hover:border-amber-400 transition-all flex flex-col justify-between space-y-4 shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-black text-slate-900">{pkg.name}</h3>
                        <p className="text-[11px] text-slate-500">{pkg.duration || 'Standard Access'}</p>
                      </div>
                      {savedPct > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-200 text-amber-800 text-[10px] font-black">
                          SAVE {savedPct}%
                        </span>
                      )}
                    </div>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="font-mono-num text-xl font-black text-emerald-700">৳{resellerUnit}</span>
                      {resellerUnit < pkg.price && (
                        <span className="font-mono-num text-xs text-slate-400 line-through">৳{pkg.price}</span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!eligible || isGenerating === pkg.id}
                    onClick={() => handleInstantResellerBuy(selectedProduct, pkg)}
                    className="btn-tactile w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>
                      {isGenerating === pkg.id ? 'Generating Key...' : !eligible ? 'Stock Out' : `Generate Key (৳${resellerUnit})`}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Key className="w-4 h-4 text-blue-600" />
            <span>Your Generated Client Keys ({digitalKeys.length})</span>
          </h3>
          <button onClick={onOpenMyKeys} className="text-xs font-bold text-blue-600 hover:underline cursor-pointer">
            Open Full My Keys →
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
                className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900 truncate">{item.gameName}</span>
                    <span className="text-[10px] text-blue-700 font-semibold">{item.packageName}</span>
                  </div>
                  <p className="font-mono text-xs text-emerald-700 font-bold truncate mt-1">{item.code}</p>
                </div>
                <button
                  onClick={() => handleCopy(item.id, item.code)}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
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
