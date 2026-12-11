import React, { useState, useEffect } from 'react';
import {
  Crown,
  Users,
  Wallet,
  Percent,
  CheckCircle2,
  PlusCircle,
  Search,
  Tag,
  Save,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { UserProfile } from '../../types';
import { db, isFirebaseConfigured } from '../../config/firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import { TIER_DEFAULT_DISCOUNT } from '../../utils/resellerPricing';
import { toast } from 'sonner';

export const AdminResellerManager: React.FC = () => {
  const {
    products,
    updateDuration,
    updateUserResellerRole,
    adjustCustomerBalance
  } = useAdmin();

  const [usersList, setUsersList] = useState<UserProfile[]>(() => {
    try {
      const raw = localStorage.getItem('2xe_registered_users');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string>(products[0]?.id || '');
  const [resellerPricesDraft, setResellerPricesDraft] = useState<Record<string, string>>({});
  const [transferUser, setTransferUser] = useState<UserProfile | null>(null);
  const [transferAmount, setTransferAmount] = useState<string>('500');
  const [transferNote, setTransferNote] = useState<string>('Reseller Wallet Deposit');

  // Promote / edit modal state
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editRole, setEditRole] = useState<UserProfile['role']>('reseller');
  const [editTier, setEditTier] = useState<'silver' | 'gold' | 'vip'>('gold');
  const [editDiscount, setEditDiscount] = useState<number>(18);

  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;
    let isCancelled = false;
    const unsub = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        if (isCancelled || snap.empty) return;
        const loaded: UserProfile[] = [];
        snap.forEach((d) => {
          const data = d.data() as any;
          loaded.push({
            id: d.id,
            uid: data.uid || d.id,
            name: data.displayName || data.name || 'Customer',
            displayName: data.displayName || data.name || 'Customer',
            email: data.email || '',
            phone: data.phone || data.whatsapp || '',
            balance: typeof data.balance === 'number' ? data.balance : 0,
            role: data.role || 'customer',
            resellerTier: data.resellerTier || undefined,
            resellerDiscountPercent: data.resellerDiscountPercent || undefined,
            totalSpent: data.totalSpent || 0,
            totalOrders: data.totalOrders || 0,
            createdAt: data.createdAt || new Date().toISOString()
          });
        });
        if (!isCancelled) {
          setUsersList(loaded);
        }
      },
      (err) => console.warn('[Reseller Manager Users Listener]:', err.message)
    );
    return () => {
      isCancelled = true;
      unsub();
    };
  }, []);

  const currentProduct = products.find((p) => p.id === selectedProductId) || products[0];

  const filteredUsers = usersList.filter((u) => {
    const q = searchQuery.toLowerCase();
    return (
      !q ||
      (u.name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.role || '').toLowerCase().includes(q)
    );
  });

  const resellersCount = usersList.filter((u) => u.role === 'reseller').length;

  const handleOpenEditRole = (u: UserProfile) => {
    setEditingUser(u);
    const tier = u.resellerTier || 'gold';
    setEditRole(u.role === 'admin' ? 'admin' : u.role === 'reseller' ? 'reseller' : 'reseller');
    setEditTier(tier);
    setEditDiscount(u.resellerDiscountPercent || TIER_DEFAULT_DISCOUNT[tier]);
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    const uid = editingUser.uid || editingUser.id || editingUser.email;
    const ok = await updateUserResellerRole(uid, editRole, editTier, editDiscount);
    if (ok) {
      setUsersList((prev) =>
        prev.map((u) =>
          u.uid === editingUser.uid || u.email === editingUser.email
            ? {
                ...u,
                role: editRole,
                resellerTier: editRole === 'reseller' ? editTier : undefined,
                resellerDiscountPercent: editRole === 'reseller' ? editDiscount : 0
              }
            : u
        )
      );
      setEditingUser(null);
    }
  };

  const handleTransferBalance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferUser) return;
    const amt = Math.abs(parseInt(transferAmount, 10) || 0);
    if (amt <= 0) return;
    const uid = transferUser.uid || transferUser.id || transferUser.email;
    adjustCustomerBalance(uid, amt, transferNote || 'Reseller Wallet Top-up');
    setUsersList((prev) =>
      prev.map((u) =>
        u.uid === transferUser.uid ? { ...u, balance: (u.balance || 0) + amt } : u
      )
    );
    setTransferUser(null);
  };

  const handleSavePackageResellerPrice = (pkgId: string, defaultPrice: number) => {
    if (!currentProduct) return;
    const valStr = resellerPricesDraft[pkgId];
    const parsed = parseInt(valStr, 10);
    if (isNaN(parsed) || parsed <= 0) {
      toast.error('Enter a valid reseller price (> 0 BDT)');
      return;
    }
    if (parsed > defaultPrice) {
      toast.warning('Note: Reseller price is higher than retail price.');
    }
    updateDuration(currentProduct.id, pkgId, { resellerPrice: parsed });
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
            <Crown className="w-6 h-6 text-amber-400" />
            <span>Multi-Tier Reseller Panel & Wholesale Pricing</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Promote customers to Silver / Gold / VIP resellers, transfer dealer wallet credit, and set package reseller rates.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="px-4 py-2 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-bold flex items-center gap-2">
            <Sparkles className="w-4 h-4" />
            <span>{resellersCount} Active Resellers</span>
          </div>
        </div>
      </div>

      {/* Section 1: Users & Reseller Tier Assignment */}
      <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-cyan-400" />
            <span>Dealer & Customer Accounts</span>
          </h3>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search user name, email or role..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#0b0e1b] text-slate-400 border-b border-slate-800">
                <th className="px-4 py-3 font-semibold">User</th>
                <th className="px-4 py-3 font-semibold">Role & Tier</th>
                <th className="px-4 py-3 font-semibold">Discount</th>
                <th className="px-4 py-3 font-semibold">Wallet Balance</th>
                <th className="px-4 py-3 font-semibold text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No matching users found. Registered customers sync automatically here.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isReseller = u.role === 'reseller';
                  const tier = u.resellerTier || 'silver';
                  return (
                    <tr key={u.uid || u.email} className="hover:bg-slate-800/30 transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-bold text-white">{u.displayName || u.name}</p>
                        <p className="text-[11px] text-slate-400 font-mono">{u.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        {isReseller ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500/20 text-amber-300 border border-amber-500/40">
                            <Crown className="w-3 h-3" />
                            {tier} Reseller
                          </span>
                        ) : u.role === 'admin' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-purple-500/20 text-purple-300 border border-purple-500/40">
                            <ShieldCheck className="w-3 h-3" />
                            Admin
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-800 text-slate-400">
                            Customer
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-cyan-300">
                        {isReseller
                          ? `${u.resellerDiscountPercent ?? TIER_DEFAULT_DISCOUNT[tier]}% OFF`
                          : 'Retail (0%)'}
                      </td>
                      <td className="px-4 py-3 font-black text-emerald-400 text-sm">
                        ৳{u.balance ?? 0}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleOpenEditRole(u)}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            {isReseller ? 'Edit Tier' : 'Promote Reseller'}
                          </button>
                          <button
                            onClick={() => {
                              setTransferUser(u);
                              setTransferAmount('500');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Wallet className="w-3 h-3" />
                            <span>Transfer Credit</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 2: Package-Level Reseller Price Customizer */}
      <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Tag className="w-4 h-4 text-purple-400" />
              <span>Custom Package Wholesale Pricing</span>
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Set an explicit Reseller Price per package (overrides tier percentage discount).
            </p>
          </div>

          <select
            value={currentProduct?.id || ''}
            onChange={(e) => setSelectedProductId(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-purple-400"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {currentProduct?.packages?.map((pkg) => {
            const draftVal =
              resellerPricesDraft[pkg.id] !== undefined
                ? resellerPricesDraft[pkg.id]
                : pkg.resellerPrice
                ? String(pkg.resellerPrice)
                : String(Math.max(1, Math.floor(pkg.price * 0.85)));

            return (
              <div
                key={pkg.id}
                className="p-4 rounded-2xl bg-[#090c16] border border-slate-800 space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-white">{pkg.name}</h4>
                    <span className="text-[10px] text-slate-400">
                      Retail Price: <strong className="text-emerald-400">৳{pkg.price}</strong>
                    </span>
                  </div>
                  {pkg.resellerPrice && (
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold">
                      ৳{pkg.resellerPrice}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    value={draftVal}
                    onChange={(e) =>
                      setResellerPricesDraft((prev) => ({ ...prev, [pkg.id]: e.target.value }))
                    }
                    className="flex-1 px-3 py-1.5 rounded-xl bg-[#101426] border border-slate-700 text-xs text-amber-300 font-mono font-bold focus:outline-none focus:border-amber-400"
                    placeholder="Reseller BDT"
                  />
                  <button
                    type="button"
                    onClick={() => handleSavePackageResellerPrice(pkg.id, pkg.price)}
                    className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Save className="w-3 h-3" />
                    <span>Save</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Edit Reseller Tier Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <form
            onSubmit={handleSaveRole}
            className="w-full max-w-md bg-[#101426] border border-amber-500/40 rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
          >
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Crown className="w-5 h-5 text-amber-400" />
              <span>Configure Reseller Access</span>
            </h3>
            <p className="text-slate-400">
              Account: <strong className="text-white">{editingUser.email}</strong>
            </p>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Account Role</label>
              <select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value as UserProfile['role'])}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white"
              >
                <option value="reseller">Reseller (Wholesale Portal Access)</option>
                <option value="customer">Standard Customer</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            {editRole === 'reseller' && (
              <>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Reseller Tier</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['silver', 'gold', 'vip'] as const).map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => {
                          setEditTier(tier);
                          setEditDiscount(TIER_DEFAULT_DISCOUNT[tier]);
                        }}
                        className={`py-2 rounded-xl border font-bold uppercase text-[11px] cursor-pointer ${
                          editTier === tier
                            ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                            : 'bg-[#090c16] border-slate-700 text-slate-400'
                        }`}
                      >
                        {tier} ({TIER_DEFAULT_DISCOUNT[tier]}%)
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1">
                    <Percent className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Custom Discount Percentage (%)</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={80}
                    value={editDiscount}
                    onChange={(e) => setEditDiscount(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-cyan-300 font-mono font-bold"
                  />
                </div>
              </>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Save Reseller Status</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Transfer Wallet Balance Modal */}
      {transferUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <form
            onSubmit={handleTransferBalance}
            className="w-full max-w-md bg-[#101426] border border-emerald-500/40 rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
          >
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <PlusCircle className="w-5 h-5 text-emerald-400" />
              <span>Transfer Reseller Wallet Credit</span>
            </h3>
            <p className="text-slate-400">
              Recipient: <strong className="text-white">{transferUser.email}</strong> (Balance: ৳{transferUser.balance})
            </p>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Credit Amount (৳ BDT)</label>
              <input
                type="number"
                min={1}
                required
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-emerald-400 font-mono font-bold text-sm"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Reference Note</label>
              <input
                type="text"
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTransferUser(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
              >
                Transfer Credit Now
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
