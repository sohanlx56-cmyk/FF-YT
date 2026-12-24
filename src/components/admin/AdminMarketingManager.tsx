import React, { useState, useEffect } from 'react';
import { useAdmin } from '../../context/AdminContext';
import { DEFAULT_SITE_SETTINGS } from '../../config/storeCatalog';
import { CouponItem } from '../../types';
import {
  Tag,
  Megaphone,
  Gift,
  Plus,
  Trash2,
  Copy,
  Power,
  Send,
  XCircle,
  CheckCircle2
} from 'lucide-react';
import { toast } from 'sonner';

export const AdminMarketingManager: React.FC = () => {
  const {
    coupons,
    addCoupon,
    toggleCoupon,
    deleteCoupon,
    siteSettings,
    updateSiteSettings,
    sendBroadcast,
    clearBroadcast
  } = useAdmin();

  // Coupon form state
  const [code, setCode] = useState('');
  const [discountPercent, setDiscountPercent] = useState('10');
  const [maxDiscountBdt, setMaxDiscountBdt] = useState('50');
  const [minOrderAmount, setMinOrderAmount] = useState('100');
  const [expiresAt, setExpiresAt] = useState('');

  // Deposit Bonus state
  const [bonusEnabled, setBonusEnabled] = useState(siteSettings.depositBonus?.enabled ?? false);
  const [bonusPercent, setBonusPercent] = useState(String(siteSettings.depositBonus?.bonusPercent ?? 5));
  const [bonusMin, setBonusMin] = useState(String(siteSettings.depositBonus?.minAmount ?? 500));
  const [bonusLabel, setBonusLabel] = useState(
    siteSettings.depositBonus?.labelText || DEFAULT_SITE_SETTINGS.depositBonus!.labelText
  );

  // Global Broadcast state
  const [bcTitle, setBcTitle] = useState(siteSettings.broadcast?.title || '');
  const [bcMessage, setBcMessage] = useState(siteSettings.broadcast?.message || '');
  const [bcType, setBcType] = useState<'info' | 'promo' | 'warning'>(siteSettings.broadcast?.type || 'promo');

  useEffect(() => {
    if (siteSettings.depositBonus) {
      setBonusEnabled(siteSettings.depositBonus.enabled);
      setBonusPercent(String(siteSettings.depositBonus.bonusPercent));
      setBonusMin(String(siteSettings.depositBonus.minAmount));
      setBonusLabel(siteSettings.depositBonus.labelText);
    }
    if (siteSettings.broadcast) {
      setBcTitle(siteSettings.broadcast.title);
      setBcMessage(siteSettings.broadcast.message);
      setBcType(siteSettings.broadcast.type);
    }
  }, [siteSettings]);

  const handleCreateCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, '');
    if (!cleanCode) {
      toast.error('Enter a coupon code!');
      return;
    }
    if (coupons.some(c => c.code.toUpperCase() === cleanCode)) {
      toast.error('This coupon code already exists.');
      return;
    }

    const newCoupon: CouponItem = {
      id: `cp-${Date.now()}`,
      code: cleanCode,
      discountPercent: Math.min(90, Math.max(1, parseInt(discountPercent, 10) || 10)),
      maxDiscountBdt: parseInt(maxDiscountBdt, 10) || 50,
      minOrderAmount: parseInt(minOrderAmount, 10) || 0,
      usageCount: 0,
      active: true,
      expiresAt: expiresAt || undefined
    };

    addCoupon(newCoupon);
    setCode('');
    toast.success(`Promo coupon ${cleanCode} created & synced to Firestore!`);
  };

  const handleSaveDepositBonus = (e: React.FormEvent) => {
    e.preventDefault();
    updateSiteSettings({
      depositBonus: {
        enabled: bonusEnabled,
        bonusPercent: Math.max(1, Math.min(50, parseInt(bonusPercent, 10) || 5)),
        minAmount: Math.max(10, parseInt(bonusMin, 10) || 500),
        labelText: bonusLabel.trim() || `Get +${bonusPercent}% Bonus on Deposits ৳${bonusMin}+`
      }
    });
    toast.success('Wallet deposit bonus settings saved live!');
  };

  const handlePublishBroadcast = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bcMessage.trim()) {
      toast.error('Please write a broadcast message.');
      return;
    }
    sendBroadcast(bcTitle.trim() || 'STORE ALERT', bcMessage.trim(), bcType);
    toast.success('Live alert banner broadcast to all active shoppers!');
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-slate-800">
        <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
          <Gift className="w-6 h-6 text-amber-400" />
          <span>Promotions, Coupons & Broadcasts</span>
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Boost sales with checkout promo codes, automatic wallet deposit bonuses, and live storewide alerts.
        </p>
      </div>

      {/* 1. Promo Coupon Manager */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Create Coupon Card */}
        <form onSubmit={handleCreateCoupon} className="bg-[#101426] border border-slate-800 rounded-3xl p-5 space-y-3.5 text-xs">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
            <Tag className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-white">Create Promo Coupon</h3>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Coupon Code</label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. VIP20"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-cyan-300 font-mono font-black uppercase focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Discount (%)</label>
              <input
                type="number"
                min="1"
                max="90"
                required
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white font-bold"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Max Off (৳)</label>
              <input
                type="number"
                min="1"
                value={maxDiscountBdt}
                onChange={(e) => setMaxDiscountBdt(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Min Order (৳)</label>
              <input
                type="number"
                min="0"
                value={minOrderAmount}
                onChange={(e) => setMinOrderAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Expiry Date</label>
              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-slate-200"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Live Coupon</span>
          </button>
        </form>

        {/* Active Coupons List */}
        <div className="lg:col-span-2 bg-[#101426] border border-slate-800 rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <h3 className="text-sm font-bold text-white">Active & Saved Promo Codes ({coupons.length})</h3>
            <span className="text-[11px] text-slate-400">Customers apply these in Checkout</span>
          </div>

          {coupons.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No promo coupons yet. Create your first code on the left!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {coupons.map(cp => (
                <div
                  key={cp.id}
                  className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                    cp.active
                      ? 'bg-[#090e20] border-cyan-500/40'
                      : 'bg-[#090c16] border-slate-800 opacity-65'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-base text-cyan-300 tracking-wider">
                          {cp.code}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(cp.code);
                            toast.success(`Copied ${cp.code}`);
                          }}
                          className="text-slate-400 hover:text-white cursor-pointer"
                          title="Copy code"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-emerald-400 font-bold mt-0.5">
                        {cp.discountPercent}% OFF {cp.maxDiscountBdt ? `(Up to ৳${cp.maxDiscountBdt})` : ''}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Min Order: ৳{cp.minOrderAmount || 0} • Used: <strong className="text-white">{cp.usageCount || 0}x</strong>
                      </p>
                      {cp.expiresAt && (
                        <p className="text-[10px] text-amber-400 mt-0.5">Expires: {cp.expiresAt}</p>
                      )}
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        cp.active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {cp.active ? 'ACTIVE' : 'PAUSED'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                    <button
                      type="button"
                      onClick={() => toggleCoupon(cp.id, !cp.active)}
                      className="flex items-center gap-1 text-[11px] font-bold text-cyan-400 hover:underline cursor-pointer"
                    >
                      <Power className="w-3 h-3" />
                      <span>{cp.active ? 'Pause' : 'Activate'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        deleteCoupon(cp.id);
                        toast.success(`Deleted coupon ${cp.code}`);
                      }}
                      className="text-rose-400 hover:text-rose-300 flex items-center gap-1 text-[11px] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 2. Wallet Deposit Bonus & Live Global Broadcast */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Auto Deposit Bonus */}
        <form onSubmit={handleSaveDepositBonus} className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-white">Auto Wallet Deposit Bonus</h3>
            </div>

            <button
              type="button"
              onClick={() => setBonusEnabled(!bonusEnabled)}
              className={`px-3 py-1 rounded-xl font-black text-[10px] cursor-pointer ${
                bonusEnabled
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-slate-800 text-slate-400 border border-slate-700'
              }`}
            >
              {bonusEnabled ? 'BONUS ACTIVE' : 'DISABLED'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Bonus Percentage (%)</label>
              <input
                type="number"
                min="1"
                max="50"
                value={bonusPercent}
                onChange={(e) => setBonusPercent(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-emerald-400 font-black"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Minimum Deposit (৳)</label>
              <input
                type="number"
                min="10"
                value={bonusMin}
                onChange={(e) => setBonusMin(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Promotional Banner Text (Shown on Add Funds page)</label>
            <input
              type="text"
              value={bonusLabel}
              onChange={(e) => setBonusLabel(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer shadow-lg"
          >
            Save Deposit Bonus Rule
          </button>
        </form>

        {/* Global Broadcast Alert */}
        <form onSubmit={handlePublishBroadcast} className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-purple-400" />
              <h3 className="text-sm font-bold text-white">Live Global Store Broadcast</h3>
            </div>
            {siteSettings.broadcast?.active && (
              <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[10px] font-bold animate-pulse">
                LIVE NOW
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className="block text-slate-300 font-semibold mb-1">Alert Title</label>
              <input
                type="text"
                value={bcTitle}
                onChange={(e) => setBcTitle(e.target.value)}
                placeholder="FLASH SALE / IMPORTANT"
                className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white font-bold"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Style</label>
              <select
                value={bcType}
                onChange={(e) => setBcType(e.target.value as 'info' | 'promo' | 'warning')}
                className="w-full px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white"
              >
                <option value="promo">Promo (Purple)</option>
                <option value="info">Info (Cyan)</option>
                <option value="warning">Warning (Amber)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Broadcast Message</label>
            <textarea
              rows={2}
              value={bcMessage}
              onChange={(e) => setBcMessage(e.target.value)}
              placeholder="Use code 2XE50 at checkout for 10% OFF on all panels tonight!"
              className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Publish Live Alert</span>
            </button>
            {siteSettings.broadcast?.active && (
              <button
                type="button"
                onClick={() => {
                  clearBroadcast();
                  toast.info('Global broadcast cleared.');
                }}
                className="px-4 py-2.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/60 border border-rose-500/40 text-rose-300 font-bold flex items-center gap-1 cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Stop</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
