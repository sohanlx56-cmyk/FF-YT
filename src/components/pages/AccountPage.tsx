import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useOrder } from '../../context/OrderContext';
import { useLanguage } from '../../context/LanguageContext';
import { 
  Wallet, 
  ShoppingBag, 
  CreditCard, 
  Award, 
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
  Check
} from 'lucide-react';
import { ActiveTab } from '../layout/BottomNav';

interface AccountPageProps {
  onSelectTab: (tab: ActiveTab) => void;
  onOpenAuth: () => void;
  onOpenAdmin?: () => void;
}

export const AccountPage: React.FC<AccountPageProps> = ({ onSelectTab, onOpenAuth, onOpenAdmin }) => {
  const { user, isAuthenticated, logout, updateUserProfile } = useAuth();
  const { orders, showToast } = useOrder();
  const { language, t } = useLanguage();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState(user?.displayName || user?.name || '');
  const [editPhone, setEditPhone] = useState(user?.phone || '');
  const [copiedRef, setCopiedRef] = useState(false);

  if (!isAuthenticated || !user) {
    return (
      <div className="py-12 max-w-md mx-auto px-4 text-center">
        <div className="relative rounded-3xl overflow-hidden glass-floating p-8">
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_12px_rgba(0,240,255,0.8)]" />
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-cyan-500 to-blue-600 text-white mx-auto flex items-center justify-center mb-4 shadow-[0_0_20px_rgba(0,240,255,0.4)]">
            <User className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">Welcome to 2XESHOP</h2>
          <p className="text-xs text-slate-400 mb-6">
            Please log in or register to access your account dashboard, wallet balance, and order history.
          </p>
          <button
            onClick={onOpenAuth}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 via-blue-600 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-white font-bold text-sm shadow-[0_0_25px_rgba(0,240,255,0.3)] transition-all active:scale-98"
          >
            Log In / Register
          </button>
        </div>
      </div>
    );
  }

  const handleRefreshBalance = () => {
    setIsRefreshing(true);
    showToast('info', 'Refreshing Wallet Balance...', 'Syncing latest balance with 2XESHOP server.');
    setTimeout(() => {
      setIsRefreshing(false);
      showToast('success', 'Balance Updated', `Current wallet balance: ৳${user.balance}`);
    }, 600);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = editName.trim() || user.displayName || user.name;
    updateUserProfile({
      name: finalName,
      displayName: finalName,
      phone: editPhone.trim() || user.phone
    });
    setIsEditingProfile(false);
    showToast('success', 'Profile Updated Successfully!', 'Your profile details have been saved.');
  };

  const myOrders = orders.filter(o => o.userId === user.uid);
  const personalTotalOrders = Math.max(user.totalOrders || 0, myOrders.length);
  const personalTotalSpent = Math.max(
    user.totalSpent || 0,
    myOrders
      .filter(o => o.orderStatus === 'Completed' || o.orderStatus === 'Approved')
      .reduce((sum, o) => sum + (o.totalPrice || 0), 0)
  );

  const displayNameStr = user.displayName || user.name || 'Customer';

  return (
    <div className="py-6 sm:py-10 max-w-3xl mx-auto px-4 sm:px-6">
      
      {/* Profile Card */}
      <div className="relative rounded-3xl overflow-hidden glass-floating p-6 sm:p-8 mb-6 text-center">
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_12px_rgba(0,240,255,0.8)]" />
        
        {/* Avatar */}
        {user.avatar ? (
          <img
            src={user.avatar}
            alt={displayNameStr}
            className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover border-4 border-[#080A12] shadow-[0_0_25px_rgba(0,240,255,0.4)] mx-auto mb-4"
          />
        ) : (
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-tr from-cyan-500 via-blue-600 to-purple-600 border-4 border-[#080A12] shadow-[0_0_25px_rgba(0,240,255,0.4)] mx-auto flex items-center justify-center text-white text-3xl sm:text-4xl font-black mb-4">
            {displayNameStr.charAt(0).toUpperCase()}
          </div>
        )}

        <h1 className="text-xl sm:text-2xl font-black text-white flex items-center justify-center gap-2 flex-wrap">
          <span>Hi, {displayNameStr}</span>
          {(user.role === 'reseller' || user.role === 'admin' || user.email === 'sohan647644@gmail.com') && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10px] font-black uppercase">
              <Crown className="w-3 h-3" />
              <span>
                {(user.resellerTier || (user.role === 'admin' ? 'vip' : 'silver')).toUpperCase()} RESELLER
              </span>
            </span>
          )}
        </h1>
        <p className="text-xs text-cyan-400 font-mono mt-0.5">{user.email}</p>
        <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
          Manage your account settings, statistics, and security
        </p>

        {/* AVAILABLE BALANCE Container (Matching screenshot 3) */}
        <div className="mt-6 pt-5 border-t border-slate-800/80">
          <span className="text-[11px] font-bold text-cyan-400 uppercase tracking-widest block mb-2">
            AVAILABLE BALANCE
          </span>

          <div className="inline-flex items-center gap-3 px-6 py-2.5 rounded-full bg-gradient-to-r from-[#0c1226] via-[#101835] to-[#0c1226] border border-cyan-500/40 shadow-[0_0_20px_rgba(0,240,255,0.15)]">
            <span className="text-2xl sm:text-3xl font-black text-white">
              ৳<span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-cyan-400">{user.balance}</span>
            </span>

            <button
              onClick={handleRefreshBalance}
              className={`p-1.5 rounded-full text-slate-400 hover:text-white transition-all ${
                isRefreshing ? 'rotate-180 animate-spin text-cyan-400' : ''
              }`}
              title="Refresh Wallet Balance"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 4 Stat Cards Grid */}
      <div className="grid grid-cols-2 gap-3.5 sm:gap-4 mb-6">
        
        {/* Card 1: BALANCE */}
        <div className="relative rounded-2xl overflow-hidden glass-panel p-4 sm:p-5 flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            BALANCE
          </span>
          <div className="mt-2 text-xl sm:text-2xl font-black text-emerald-400 font-mono-num">
            ৳{user.balance}
          </div>
        </div>

        {/* Card 2: TOTAL ORDER */}
        <div className="relative rounded-2xl overflow-hidden glass-panel p-4 sm:p-5 flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            TOTAL ORDER
          </span>
          <div className="mt-2 text-xl sm:text-2xl font-black text-cyan-400 font-mono-num">
            {personalTotalOrders}
          </div>
        </div>

        {/* Card 3: TOTAL SPENT */}
        <div className="relative rounded-2xl overflow-hidden glass-panel p-4 sm:p-5 flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            TOTAL SPENT
          </span>
          <div className="mt-2 text-xl sm:text-2xl font-black text-purple-400 font-mono-num">
            ৳{personalTotalSpent}
          </div>
        </div>

        {/* Card 4: REWARD COINS */}
        <div className="relative rounded-2xl overflow-hidden glass-panel p-4 sm:p-5 flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            REWARD COIN
          </span>
          <div className="mt-2 text-xl sm:text-2xl font-black text-amber-400 font-mono-num">
            {user.rewardPoints || 0}
          </div>
        </div>

      </div>

      {/* Quick Navigation Menu */}
      <div className="glass-floating rounded-3xl p-4 sm:p-6 mb-6 space-y-2">
        <button
          onClick={() => onSelectTab('add-fund')}
          className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-[#0c1020]/80 hover:bg-[#12182f] border border-slate-800/80 transition-colors group text-left cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white group-hover:text-emerald-400 transition-colors">
                Add Funds / Preload Wallet
              </h4>
              <p className="text-[11px] text-slate-400">Top-up via bKash, Nagad, or UPI / Paytm (INR)</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500 group-hover:translate-x-1 transition-transform" />
        </button>

        <button
          onClick={() => onSelectTab('my-orders')}
          className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-[#0c1020] hover:bg-[#12182f] border border-slate-800/80 transition-colors group text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white group-hover:text-blue-400 transition-colors">
                My Orders & History
              </h4>
              <p className="text-[11px] text-slate-400">Track and view all placed orders</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500 group-hover:translate-x-1 transition-transform" />
        </button>

        <button
          onClick={() => onSelectTab('my-keys')}
          className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-[#0c1020] hover:bg-[#12182f] border border-slate-800/80 transition-colors group text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white group-hover:text-purple-400 transition-colors">
                My Digital Keys & Codes
              </h4>
              <p className="text-[11px] text-slate-400">Access your license keys anytime</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500 group-hover:translate-x-1 transition-transform" />
        </button>

        {(user.role === 'reseller' || user.role === 'admin' || user.email === 'sohan647644@gmail.com') && (
          <button
            onClick={() => onSelectTab('reseller')}
            className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-gradient-to-r from-amber-950/50 to-orange-950/40 hover:from-amber-900/50 hover:to-orange-900/40 border border-amber-500/40 transition-colors group text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                <Crown className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-amber-300 group-hover:text-white transition-colors">
                  Reseller Wholesale Portal
                </h4>
                <p className="text-[11px] text-slate-300">Generate discounted instant keys for your clients</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-amber-400 group-hover:translate-x-1 transition-transform" />
          </button>
        )}

        {onOpenAdmin && (user.role === 'admin' || user.email === 'sohan647644@gmail.com') && (
          <button
            onClick={onOpenAdmin}
            className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-gradient-to-r from-cyan-950/60 to-purple-950/60 hover:from-cyan-900/60 hover:to-purple-900/60 border border-cyan-500/40 transition-colors group text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-cyan-300 group-hover:text-white transition-colors">
                  Admin Control Panel
                </h4>
                <p className="text-[11px] text-slate-300">Manage products, orders, deposits & settings</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-cyan-400 group-hover:translate-x-1 transition-transform" />
          </button>
        )}
      </div>

      {/* Account Settings / Edit Profile */}
      <div className="glass-floating rounded-3xl p-5 sm:p-7 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-white">Account Details</h3>
          <button
            onClick={() => setIsEditingProfile(!isEditingProfile)}
            className="text-xs font-semibold text-cyan-400 hover:text-cyan-300"
          >
            {isEditingProfile ? 'Cancel' : 'Edit Profile'}
          </button>
        </div>

        {isEditingProfile ? (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Display Name</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white text-xs focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Phone Number</label>
              <input
                type="text"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white text-xs focus:outline-none focus:border-cyan-400"
              />
            </div>

            <button
              type="submit"
              className="py-2.5 px-5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition-colors"
            >
              Save Changes
            </button>
          </form>
        ) : (
          <div className="space-y-2.5 text-xs text-slate-300">
            <div className="flex justify-between py-1.5 border-b border-slate-800">
              <span className="text-slate-400 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" /> Name:
              </span>
              <span className="font-semibold text-white">{user.displayName}</span>
            </div>

            <div className="flex justify-between py-1.5 border-b border-slate-800">
              <span className="text-slate-400 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" /> Email:
              </span>
              <span className="font-semibold text-white">{user.email}</span>
            </div>

            <div className="flex justify-between py-1.5 border-b border-slate-800">
              <span className="text-slate-400 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" /> Phone:
              </span>
              <span className="font-semibold text-white">{user.phone || '01XXXXXXXXX'}</span>
            </div>

            <div className="flex justify-between items-center py-1.5">
              <span className="text-slate-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" /> Referral Code:
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-cyan-400 font-bold">{user.referralCode || '2XE-BD-77'}</span>
                <button
                  type="button"
                  onClick={() => {
                    const ref = user.referralCode || '2XE-BD-77';
                    navigator.clipboard.writeText(ref);
                    setCopiedRef(true);
                    showToast('success', 'Referral Code Copied', `${ref} copied to clipboard.`);
                    setTimeout(() => setCopiedRef(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-cyan-300 cursor-pointer"
                >
                  {copiedRef ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedRef ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="mt-6 pt-4 border-t border-slate-800">
          <button
            onClick={() => logout()}
            className="w-full py-3 rounded-2xl bg-rose-950/40 hover:bg-rose-900/50 border border-rose-500/30 text-rose-300 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout From Account</span>
          </button>
        </div>
      </div>

    </div>
  );
};
