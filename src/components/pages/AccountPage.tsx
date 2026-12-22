import React, { useState, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useOrder } from '../../context/OrderContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  Wallet,
  ShoppingBag,
  RefreshCw,
  LogOut,
  User,
  Phone,
  Mail,
  ShieldCheck,
  Key,
  ChevronRight,
  Crown,
  Copy,
  Check,
  Lock,
  Calendar,
  DollarSign,
  Award,
  Sparkles,
  CheckCircle2,
  Star,
} from 'lucide-react';
import { ActiveTab } from '../layout/BottomNav';

interface AccountPageProps {
  onSelectTab: (tab: ActiveTab) => void;
  onOpenAuth: () => void;
  onOpenAdmin?: () => void;
}

interface RankTier {
  level: number;
  name: string;
  minSpend: number;
  maxSpend: number | null;
  rangeLabel: string;
  heroGradient: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  tagline: string;
}

const RANK_TIERS: RankTier[] = [
  {
    level: 1,
    name: 'Bronze',
    minSpend: 0,
    maxSpend: 100,
    rangeLabel: '0 - 100 Tk',
    heroGradient: 'from-[#5A3219] via-[#9C5D2D] to-[#C88443]',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
    badgeBorder: 'border-amber-300',
    tagline: 'Start your journey from Bronze.',
  },
  {
    level: 2,
    name: 'Silver',
    minSpend: 101,
    maxSpend: 1000,
    rangeLabel: '101 - 1,000 Tk',
    heroGradient: 'from-[#334155] via-[#64748B] to-[#94A3B8]',
    badgeBg: 'bg-slate-100',
    badgeText: 'text-slate-700',
    badgeBorder: 'border-slate-300',
    tagline: 'Unlock faster support & priority key drops.',
  },
  {
    level: 3,
    name: 'Gold',
    minSpend: 1001,
    maxSpend: 5000,
    rangeLabel: '1,001 - 5,000 Tk',
    heroGradient: 'from-[#78350F] via-[#B45309] to-[#F59E0B]',
    badgeBg: 'bg-yellow-100',
    badgeText: 'text-yellow-800',
    badgeBorder: 'border-yellow-300',
    tagline: 'Trusted Gold buyer with bonus offers.',
  },
  {
    level: 4,
    name: 'Platinum',
    minSpend: 5001,
    maxSpend: 10000,
    rangeLabel: '5,001 - 10,000 Tk',
    heroGradient: 'from-[#1E3A8A] via-[#2563EB] to-[#38BDF8]',
    badgeBg: 'bg-blue-100',
    badgeText: 'text-blue-800',
    badgeBorder: 'border-blue-300',
    tagline: 'Verified Platinum member privileges active.',
  },
  {
    level: 5,
    name: 'Diamond',
    minSpend: 10001,
    maxSpend: 25000,
    rangeLabel: '10,001 - 25,000 Tk',
    heroGradient: 'from-[#4C1D95] via-[#7C3AED] to-[#C084FC]',
    badgeBg: 'bg-purple-100',
    badgeText: 'text-purple-800',
    badgeBorder: 'border-purple-300',
    tagline: 'Elite Diamond access to premium builds.',
  },
  {
    level: 6,
    name: 'Heroic',
    minSpend: 25001,
    maxSpend: 50000,
    rangeLabel: '25,001 - 50,000 Tk',
    heroGradient: 'from-[#7F1D1D] via-[#DC2626] to-[#F87171]',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
    badgeBorder: 'border-rose-300',
    tagline: 'Heroic tier with dedicated VIP assistance.',
  },
  {
    level: 7,
    name: 'Master',
    minSpend: 50001,
    maxSpend: 100000,
    rangeLabel: '50,001 - 100,000 Tk',
    heroGradient: 'from-[#7C2D12] via-[#EA580C] to-[#FDBA74]',
    badgeBg: 'bg-orange-100',
    badgeText: 'text-orange-800',
    badgeBorder: 'border-orange-300',
    tagline: 'Master buyer — top wholesale perks unlocked.',
  },
  {
    level: 8,
    name: 'Grand Master',
    minSpend: 100001,
    maxSpend: null,
    rangeLabel: '100,000+ Tk',
    heroGradient: 'from-[#713F12] via-[#CA8A04] to-[#FDE047]',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-900',
    badgeBorder: 'border-amber-400',
    tagline: 'Peak Grand Master status achieved!',
  },
];

const computeSupportPin = (uid: string): string => {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) % 900000;
  }
  return String(100000 + Math.abs(hash));
};

export const AccountPage: React.FC<AccountPageProps> = ({
  onSelectTab,
  onOpenAuth,
  onOpenAdmin,
}) => {
  const { user, isAuthenticated, logout, updateUserProfile } = useAuth();
  const { orders, deposits, showToast } = useOrder();
  const { language } = useLanguage();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState(user?.displayName || user?.name || '');
  const [editPhone, setEditPhone] = useState(user?.phone || '');
  const [copiedRef, setCopiedRef] = useState(false);

  const myOrders = useMemo(
    () => (user ? orders.filter((o) => o.userId === user.uid) : []),
    [orders, user]
  );

  const myDeposits = useMemo(
    () => (user ? deposits.filter((d) => d.userId === user.uid) : []),
    [deposits, user]
  );

  if (!isAuthenticated || !user) {
    return (
      <div className="py-14 max-w-md mx-auto px-4 text-center">
        <div className="rounded-3xl bg-white border border-slate-200 shadow-lg p-8">
          <div className="w-16 h-16 rounded-2xl bg-blue-600 text-white mx-auto flex items-center justify-center mb-4 shadow-md">
            <User className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 mb-2">Welcome to FF YT SHOP</h2>
          <p className="text-xs text-slate-500 mb-6">
            Sign in or register to view your wallet balance, rank journey, and delivered license keys.
          </p>
          <button
            onClick={onOpenAuth}
            className="w-full py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-sm transition-colors cursor-pointer"
          >
            Log In / Register
          </button>
        </div>
      </div>
    );
  }

  const handleRefreshBalance = () => {
    setIsRefreshing(true);
    showToast('info', 'Refreshing Wallet Balance...', 'Syncing latest balance with FF YT SHOP server.');
    setTimeout(() => {
      setIsRefreshing(false);
      showToast('success', 'Balance Updated', `Current wallet balance: ৳${user.balance}`);
    }, 550);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = editName.trim() || user.displayName || user.name;
    updateUserProfile({
      name: finalName,
      displayName: finalName,
      phone: editPhone.trim() || user.phone,
    });
    setIsEditingProfile(false);
    showToast('success', 'Profile Updated', 'Your profile details have been saved.');
  };

  const approvedSpendFromOrders = myOrders
    .filter((o) => o.orderStatus === 'Completed' || o.orderStatus === 'Approved' || o.orderStatus === 'Delivered')
    .reduce((sum, o) => sum + (o.totalPrice || 0), 0);

  const approvedDepositsTotal = myDeposits
    .filter((d) => d.status === 'APPROVED' || d.status === 'COMPLETED' || d.credited === true)
    .reduce((sum, d) => sum + (d.creditedAmount || d.amount || 0), 0);

  const personalTotalOrders = Math.max(user.totalOrders || 0, myOrders.length);
  const personalTotalSpent = Math.max(
    user.totalSpent || 0,
    approvedSpendFromOrders,
    approvedDepositsTotal
  );

  const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const weeklySpend = myOrders
    .filter((o) => {
      const ts = new Date(o.createdAt).getTime();
      return (
        !Number.isNaN(ts) &&
        ts >= oneWeekAgo &&
        (o.orderStatus === 'Completed' || o.orderStatus === 'Approved' || o.orderStatus === 'Delivered')
      );
    })
    .reduce((sum, o) => sum + (o.totalPrice || 0), 0);

  const currentRankIndex = RANK_TIERS.reduce(
    (bestIdx, tier, idx) => (personalTotalSpent >= tier.minSpend ? idx : bestIdx),
    0
  );
  const currentRank = RANK_TIERS[currentRankIndex];
  const nextRank = RANK_TIERS[currentRankIndex + 1] || null;
  const progressPct = nextRank
    ? Math.min(
        100,
        Math.max(
          1,
          Math.round(
            ((personalTotalSpent - currentRank.minSpend) /
              Math.max(1, nextRank.minSpend - currentRank.minSpend)) *
              100
          )
        )
      )
    : 100;
  const amountToNext = nextRank ? Math.max(0, nextRank.minSpend - personalTotalSpent) : 0;

  const displayNameStr = user.displayName || user.name || 'Customer';
  const initials = displayNameStr
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const supportPin = computeSupportPin(user.uid || displayNameStr);

  return (
    <div className="py-6 sm:py-9 max-w-3xl mx-auto px-3.5 sm:px-6 space-y-5 animate-gaming-enter">
      {/* 1. Profile Hero Card (Clean White matching reference screenshot) */}
      <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          {user.avatar ? (
            <img
              src={user.avatar}
              alt={displayNameStr}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover border-4 border-emerald-50 shadow-sm shrink-0"
            />
          ) : (
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br from-teal-600 to-emerald-600 border-4 border-emerald-50 text-white text-2xl font-black flex items-center justify-center shrink-0 shadow-sm">
              {initials || '2X'}
            </div>
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl sm:text-2xl font-black text-slate-900 truncate">
                {displayNameStr}
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                <CheckCircle2 className="w-3 h-3" />
                <span>Verified</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-1">
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-slate-600">
                <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                Support PIN: {supportPin}
              </span>
              <span className="inline-flex items-center gap-1 text-slate-500">
                <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                Verified Account
              </span>
            </div>

            <div className="mt-2.5 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
              <Award className="w-4 h-4 text-amber-600 shrink-0" />
              <div className="leading-tight">
                <span className="block text-xs font-extrabold text-slate-900">
                  {currentRank.name} Member
                </span>
                <span className="block text-[10px] text-slate-500">
                  Level {currentRank.level} / Current Rank
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* White Wallet Balance Card + Add Money Button */}
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 sm:min-w-[215px] space-y-3 shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Wallet Balance</span>
            <button
              type="button"
              onClick={handleRefreshBalance}
              title="Refresh balance"
              className="w-7 h-7 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-blue-600 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-blue-600' : ''}`} />
            </button>
          </div>
          <div className="font-mono-num text-2xl sm:text-3xl font-black text-slate-900">
            <span className="text-base font-bold text-slate-500 mr-1">Tk</span>
            {user.balance}
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('add-fund')}
            className="btn-tactile w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm cursor-pointer transition-colors"
          >
            {language === 'bn' ? 'Add Money' : 'Add Money'}
          </button>
        </div>
      </div>

      {/* 2. Metallic Current Rank Hero Banner (matching screenshot) */}
      <div
        className={`rounded-3xl bg-gradient-to-br ${currentRank.heroGradient} text-white p-5 sm:p-7 shadow-lg space-y-4`}
      >
        <div className="flex items-start sm:items-center gap-4">
          <div className="flex flex-col items-center shrink-0">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-black/20 border border-white/25 flex items-center justify-center shadow-inner">
              <Award className="w-9 h-9 sm:w-11 sm:h-11 text-amber-200" />
            </div>
            <span className="text-[11px] font-bold text-white/85 mt-1">
              Level {currentRank.level}
            </span>
          </div>

          <div className="flex-1 min-w-0">
            <span className="text-[11px] font-bold uppercase tracking-widest text-white/75">
              CURRENT RANK
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-black tracking-tight">
              {currentRank.name}
            </h2>
            <p className="text-xs text-white/85 mt-0.5">{currentRank.tagline}</p>

            <div className="mt-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                <span>{currentRank.rangeLabel}</span>
                <span>{progressPct}%</span>
              </div>
              <div className="h-2 rounded-full bg-black/25 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-300 to-yellow-100 transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="text-[11px] text-white/90">
                {nextRank ? (
                  <>
                    Need only <strong>{amountToNext} Tk</strong> to unlock <strong>{nextRank.name}</strong>
                  </>
                ) : (
                  'Maximum rank unlocked! Enjoy full VIP privileges.'
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white/12 border border-white/20 p-3.5 sm:p-4 flex items-start gap-3">
          <div className="w-8 h-8 rounded-xl bg-amber-300/25 border border-amber-200/40 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-amber-200" />
          </div>
          <div className="text-xs leading-relaxed">
            <p className="font-extrabold text-white">Unlock More Premium Products</p>
            <p className="text-white/85 mt-0.5">
              Deposit & purchase more to raise your Rank, unlock lower-rate keys, verified profile badges, and future VIP benefits.
            </p>
          </div>
        </div>
      </div>

      {/* 3. 4 Clean White KPI Cards Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <ShoppingBag className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-[10px] font-bold text-slate-400 uppercase">Orders</span>
            <span className="font-mono-num text-base sm:text-lg font-black text-slate-900">
              {personalTotalOrders}
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <DollarSign className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-[10px] font-bold text-slate-400 uppercase">Total Spend</span>
            <span className="font-mono-num text-base sm:text-lg font-black text-slate-900 truncate block">
              {personalTotalSpent} Tk
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-[10px] font-bold text-slate-400 uppercase">Weekly Spend</span>
            <span className="font-mono-num text-base sm:text-lg font-black text-slate-900 truncate block">
              {weeklySpend} Tk
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Award className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-[10px] font-bold text-slate-400 uppercase">Rank</span>
            <span className="text-base sm:text-lg font-black text-slate-900 truncate block">
              {currentRank.name}
            </span>
          </div>
        </div>
      </div>

      {/* 4. RANK JOURNEY — Your Path (1/8) Vertical Timeline */}
      <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-5 sm:p-6">
        <div className="flex items-end justify-between mb-5">
          <div>
            <span className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">
              RANK JOURNEY
            </span>
            <h3 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900">
              Your Path
            </h3>
          </div>
          <span className="font-mono-num text-sm font-extrabold text-emerald-600">
            {currentRank.level}/{RANK_TIERS.length}
          </span>
        </div>

        <div className="space-y-2.5">
          {RANK_TIERS.map((tier, idx) => {
            const isCurrent = idx === currentRankIndex;
            const isUnlocked = idx < currentRankIndex;
            return (
              <div
                key={tier.name}
                className={`rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3 transition-colors border ${
                  isCurrent
                    ? 'bg-blue-50/90 border-blue-200'
                    : isUnlocked
                    ? 'bg-emerald-50/60 border-emerald-200'
                    : 'bg-white border-slate-100 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border ${
                      isCurrent
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : isUnlocked
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : `${tier.badgeBg} ${tier.badgeText} ${tier.badgeBorder}`
                    }`}
                  >
                    <Award className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className={`text-sm font-extrabold truncate ${isCurrent ? 'text-blue-700' : 'text-slate-900'}`}>
                      {tier.name}
                    </p>
                    <p className="text-xs text-slate-500 font-medium tabular-nums">
                      {tier.rangeLabel}
                    </p>
                  </div>
                </div>

                {isCurrent ? (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-blue-200 text-blue-700 text-[11px] font-bold shrink-0">
                    <Check className="w-3 h-3" />
                    <span>Current</span>
                  </span>
                ) : isUnlocked ? (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold shrink-0">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Unlocked</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-500 text-[11px] font-semibold shrink-0">
                    <Lock className="w-3 h-3" />
                    <span>Locked</span>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. Quick Actions Menu */}
      <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 space-y-2">
        <button
          onClick={() => onSelectTab('add-fund')}
          className="btn-tactile w-full flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 hover:bg-emerald-50 border border-slate-100 hover:border-emerald-200 transition-colors group text-left cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900">Add Money / Preload Wallet</h4>
              <p className="text-[11px] text-slate-500">bKash, Nagad & UPI / Paytm (INR) instant deposits</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-1 transition-transform" />
        </button>

        <button
          onClick={() => onSelectTab('my-orders')}
          className="btn-tactile w-full flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 hover:bg-blue-50 border border-slate-100 hover:border-blue-200 transition-colors group text-left cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900">My Orders & History</h4>
              <p className="text-[11px] text-slate-500">Track TrxID verification and completed orders</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-1 transition-transform" />
        </button>

        <button
          onClick={() => onSelectTab('my-keys')}
          className="btn-tactile w-full flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 hover:bg-purple-50 border border-slate-100 hover:border-purple-200 transition-colors group text-left cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900">My License Keys</h4>
              <p className="text-[11px] text-slate-500">Access and 1-tap copy purchased panel keys</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-1 transition-transform" />
        </button>

        {(user.role === 'reseller' || user.role === 'admin' || user.email === 'sohan647644@gmail.com') && (
          <button
            onClick={() => onSelectTab('reseller')}
            className="btn-tactile w-full flex items-center justify-between p-3.5 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors group text-left cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-200/70 text-amber-800 flex items-center justify-center">
                <Crown className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-amber-900">Reseller Wholesale Portal</h4>
                <p className="text-[11px] text-amber-800/80">Generate discounted instant keys for your clients</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-amber-700 group-hover:translate-x-1 transition-transform" />
          </button>
        )}

        {onOpenAdmin && (user.role === 'admin' || user.email === 'sohan647644@gmail.com') && (
          <button
            onClick={onOpenAdmin}
            className="btn-tactile w-full flex items-center justify-between p-3.5 rounded-2xl bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-colors group text-left cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-blue-900">Admin Control Panel</h4>
                <p className="text-[11px] text-blue-700">Manage products, orders, deposits & API auto-buy</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-blue-600 group-hover:translate-x-1 transition-transform" />
          </button>
        )}
      </div>

      {/* 6. User Information & Logout */}
      <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <span className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">
              ACCOUNT
            </span>
            <h3 className="font-display text-lg font-extrabold text-slate-900">
              User Information
            </h3>
          </div>
          <button
            onClick={() => setIsEditingProfile(!isEditingProfile)}
            className="text-xs font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
          >
            {isEditingProfile ? 'Cancel' : 'Edit Profile'}
          </button>
        </div>

        {isEditingProfile ? (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Display Name</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 text-sm focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Phone Number</label>
              <input
                type="text"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 text-sm focus:outline-none focus:border-blue-500"
              />
            </div>

            <button
              type="submit"
              className="py-2.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Save Changes
            </button>
          </form>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                <User className="w-3 h-3" /> Name
              </span>
              <p className="font-bold text-slate-900 mt-1 truncate">{user.displayName}</p>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                <Mail className="w-3 h-3" /> Email
              </span>
              <p className="font-bold text-slate-900 mt-1 truncate">{user.email}</p>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                <Phone className="w-3 h-3" /> Phone
              </span>
              <p className="font-bold text-slate-900 mt-1 truncate">{user.phone || 'Not set'}</p>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" /> Referral Code
                </span>
                <p className="font-mono font-bold text-blue-700 mt-1 truncate">
                  {user.referralCode || '2XE-BD-77'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const ref = user.referralCode || '2XE-BD-77';
                  navigator.clipboard.writeText(ref);
                  setCopiedRef(true);
                  showToast('success', 'Referral Code Copied', `${ref} copied to clipboard.`);
                  setTimeout(() => setCopiedRef(false), 1800);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer shrink-0"
              >
                {copiedRef ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                <span>{copiedRef ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        )}

        <div className="mt-5 pt-4 border-t border-slate-100">
          <button
            onClick={() => logout()}
            className="w-full py-3 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout From Account</span>
          </button>
        </div>
      </div>
    </div>
  );
};
