import React, { useState, useEffect } from 'react';
import { 
  Users, 
  Wallet, 
  Search, 
  ArrowUpRight, 
  ArrowDownLeft, 
  CheckCircle2, 
  XCircle, 
  Eye, 
  PlusCircle, 
  MinusCircle, 
  Clock, 
  Shield, 
  AlertCircle,
  Ban,
  ShoppingBag,
  ExternalLink,
  X,
  Cpu,
  RotateCcw,
  Crown,
  RefreshCw,
  Copy,
  Check
} from 'lucide-react';
import { toast } from 'sonner';
import { useAdmin } from '../../context/AdminContext';
import { useOrder } from '../../context/OrderContext';
import { useAuth } from '../../context/AuthContext';
import { Deposit, UserProfile, Order } from '../../types';
import { ScreenshotModal } from './ScreenshotModal';
import { db, isFirebaseConfigured, fetchCollectionFresh } from '../../config/firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import { resolveWalletBalance, isDepositApprovedStatus } from '../../utils/syncHelpers';
import { safeGetStorage } from '../../utils/safeStorage';

const safeStr = (v: any) => (typeof v === 'string' ? v : v ? String(v) : '');
const safeDate = (v: any) => {
  if (!v) return 'Just now';
  try {
    const d = new Date(v);
    if (isNaN(d.getTime())) return String(v);
    return d.toLocaleString('en-GB');
  } catch (e) {
    return String(v);
  }
};

export const AdminCustomerManager: React.FC = () => {
  const { 
    approveDeposit, 
    rejectDeposit, 
    adjustCustomerBalance, 
    toggleBanCustomer,
    updateUserResellerRole,
    updateKeyHwidAction,
    keyStock,
    refreshFromServer
  } = useAdmin();
  const { deposits, orders, refreshOrdersAndDeposits } = useOrder();
  const { user } = useAuth();

  const [activeSubTab, setActiveSubTab] = useState<'deposits' | 'customers'>('deposits');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'COMPLETED' | 'REJECTED'>('ALL');
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerRoleFilter, setCustomerRoleFilter] = useState<'ALL' | 'CUSTOMER' | 'RESELLER' | 'BANNED'>('ALL');
  const [copiedDepositRef, setCopiedDepositRef] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [confirmApproveDeposit, setConfirmApproveDeposit] = useState<Deposit | null>(null);
  const [isRefreshingList, setIsRefreshingList] = useState(false);
  
  // Screenshot modal state
  const [selectedScreenshot, setSelectedScreenshot] = useState<{
    url: string;
    refId: string;
    amount: number;
    customer: string;
  } | null>(null);

  // Inspected customer orders modal
  const [inspectedCustomer, setInspectedCustomer] = useState<UserProfile | null>(null);

  // Manual Balance Adjustment Modal
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [adjustTargetUser, setAdjustTargetUser] = useState<string>('');
  const [adjustAmount, setAdjustAmount] = useState<number>(100);
  const [adjustType, setAdjustType] = useState<'ADD' | 'DEDUCT'>('ADD');
  const [adjustReason, setAdjustReason] = useState<string>('');

  // Rejection modal
  const [rejectingDepositId, setRejectingDepositId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('Transaction ID could not be verified or amount mismatch');

  // Ban confirmation modal
  const [confirmBanTarget, setConfirmBanTarget] = useState<UserProfile | null>(null);

  // Customer List with real-time Firestore sync
  const [customerList, setCustomerList] = useState<UserProfile[]>(() => {
    const localRegistered = safeGetStorage<UserProfile[]>('2xe_registered_users', []);

    const baseList: UserProfile[] = [
      {
        id: user?.id || 'usr-sohan-01',
        uid: user?.uid || 'usr-sohan-01',
        name: user?.name || 'LX Sohan',
        displayName: user?.displayName || user?.name || 'LX Sohan',
        email: user?.email || 'sohan647644@gmail.com',
        phone: user?.phone || '01799882211',
        balance: user?.balance ?? 0,
        role: 'admin',
        totalSpent: 2685,
        totalOrders: 95,
        createdAt: '2026-10-15T10:00:00Z'
      },
      ...localRegistered
    ];

    // Deduplicate by email/id
    const seen = new Set<string>();
    return baseList.filter(u => {
      const key = String(u.email || u.uid || u.id || '');
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  });

  const loadFreshUsers = async () => {
    if (!isFirebaseConfigured || !db) return;
    const snapshot = await fetchCollectionFresh(collection(db, 'users')).catch(() => null);
    if (snapshot && !snapshot.empty) {
      const remoteUsers: UserProfile[] = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data() as any;
        const bal = resolveWalletBalance(data);
        remoteUsers.push({
          id: docSnap.id,
          uid: data.uid || docSnap.id,
          name: data.displayName || data.name || 'Customer',
          displayName: data.displayName || data.name || 'Customer',
          email: data.email || '',
          phone: data.phone || data.whatsapp || '',
          balance: bal,
          walletBalance: bal,
          role: data.role || 'user',
          resellerTier: data.resellerTier || undefined,
          resellerDiscountPercent: data.resellerDiscountPercent || undefined,
          isBanned: !!data.isBanned,
          totalSpent: typeof data.totalSpent === 'number' ? data.totalSpent : 0,
          totalOrders: typeof data.totalOrders === 'number' ? data.totalOrders : 0,
          createdAt: data.createdAt || new Date().toISOString()
        });
      });
      setCustomerList(remoteUsers);
    }
  };

  // Sync users with Firestore in real-time + initial server-fresh pull
  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;
    let isCancelled = false;
    loadFreshUsers().catch(() => {});

    try {
      const unsub = onSnapshot(collection(db, 'users'), (snapshot) => {
        if (isCancelled || snapshot.empty) return;
        const remoteUsers: UserProfile[] = [];
        snapshot.forEach(docSnap => {
          const data = docSnap.data() as any;
          const bal = resolveWalletBalance(data);
          remoteUsers.push({
            id: docSnap.id,
            uid: data.uid || docSnap.id,
            name: data.displayName || data.name || 'Customer',
            displayName: data.displayName || data.name || 'Customer',
            email: data.email || '',
            phone: data.phone || data.whatsapp || '',
            balance: bal,
            walletBalance: bal,
            role: data.role || 'user',
            resellerTier: data.resellerTier || undefined,
            resellerDiscountPercent: data.resellerDiscountPercent || undefined,
            isBanned: !!data.isBanned,
            totalSpent: typeof data.totalSpent === 'number' ? data.totalSpent : 0,
            totalOrders: typeof data.totalOrders === 'number' ? data.totalOrders : 0,
            createdAt: data.createdAt || new Date().toISOString()
          });
        });

        if (!isCancelled && remoteUsers.length > 0) {
          setCustomerList(remoteUsers);
        }
      }, (err) => console.warn('[Firestore Users onSnapshot Warn]:', err));
      return () => {
        isCancelled = true;
        unsub();
      };
    } catch (e) {
      console.warn('[Firestore Users listener error]:', e);
    }
  }, []);

  // Filter deposits safely
  const filteredDeposits = deposits.filter(d => {
    const methodStr = safeStr(d.paymentMethod || d.method).toLowerCase();
    const refStr = safeStr(d.depositRef || d.id).toLowerCase();
    const term = safeStr(searchTerm).toLowerCase();
    const matchesSearch = !term || refStr.includes(term) || methodStr.includes(term);
    
    let matchesStatus = true;
    if (statusFilter === 'PENDING') {
      matchesStatus = d.status === 'VERIFICATION_PENDING' || d.status === 'UNPAID';
    } else if (statusFilter === 'COMPLETED') {
      matchesStatus = isDepositApprovedStatus(d.status);
    } else if (statusFilter === 'REJECTED') {
      matchesStatus = d.status === 'REJECTED';
    }
    return matchesSearch && matchesStatus;
  });

  const pendingDepositsCount = deposits.filter(d => d.status === 'VERIFICATION_PENDING' || d.status === 'UNPAID').length;
  const pendingDepositsTotal = deposits
    .filter(d => d.status === 'VERIFICATION_PENDING' || d.status === 'UNPAID')
    .reduce((sum, d) => sum + (d.amount || 0), 0);
  const totalWalletLiability = customerList.reduce((sum, c) => sum + (c.balance ?? 0), 0);
  const resellerCount = customerList.filter(c => c.role === 'reseller').length;
  const bannedCount = customerList.filter(c => !!c.isBanned).length;

  const filteredCustomers = customerList.filter(c => {
    const q = safeStr(customerSearch).toLowerCase();
    const matchesSearch =
      !q ||
      safeStr(c.name).toLowerCase().includes(q) ||
      safeStr(c.email).toLowerCase().includes(q) ||
      safeStr(c.phone || c.whatsapp).toLowerCase().includes(q) ||
      safeStr(c.uid || c.id).toLowerCase().includes(q);
    const matchesRole =
      customerRoleFilter === 'ALL' ||
      (customerRoleFilter === 'BANNED' && !!c.isBanned) ||
      (customerRoleFilter === 'RESELLER' && c.role === 'reseller') ||
      (customerRoleFilter === 'CUSTOMER' && (!c.role || c.role === 'user') && !c.isBanned);
    return matchesSearch && matchesRole;
  });

  const handleConfirmAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustReason.trim()) {
      return;
    }
    const targetId = adjustTargetUser || customerList[0]?.uid || customerList[0]?.id || customerList[0]?.email;
    if (!targetId) return;
    const finalAmount = adjustType === 'ADD' ? Math.abs(adjustAmount) : -Math.abs(adjustAmount);
    const ok = await adjustCustomerBalance(targetId, finalAmount, adjustReason);
    if (ok) {
      await loadFreshUsers();
      setIsAdjustModalOpen(false);
      setAdjustReason('');
    }
  };

  const handleApproveDepositClick = async (depId: string) => {
    if (approvingId) return;
    setApprovingId(depId);
    await approveDeposit(depId);
    await loadFreshUsers();
    setApprovingId(null);
  };

  const handleConfirmRejectDeposit = async () => {
    if (rejectingDepositId) {
      await rejectDeposit(rejectingDepositId, rejectionReason);
      setRejectingDepositId(null);
    }
  };

  const handleSyncDepositsAndUsers = async () => {
    setIsRefreshingList(true);
    await Promise.all([refreshFromServer(), refreshOrdersAndDeposits(), loadFreshUsers()]);
    setIsRefreshingList(false);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 glass-floating p-5 rounded-2xl">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
            <Users className="w-5 h-5 text-cyan-400" />
            Customer & Wallet Management
          </h2>
          <p className="text-xs text-gray-400 mt-1">
            Verify deposit Transaction IDs (TrxID) and Hosted Gateway statuses, approve funds, and manage customer credit.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleSyncDepositsAndUsers}
            disabled={isRefreshingList}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-cyan-300 font-semibold text-xs border border-gray-700 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingList ? 'animate-spin' : ''}`} />
            <span>{isRefreshingList ? 'Syncing...' : 'Sync Now'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!adjustTargetUser && customerList[0]) {
                setAdjustTargetUser(customerList[0].uid || customerList[0].id || customerList[0].email);
              }
              setIsAdjustModalOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-medium text-xs shadow-lg shadow-cyan-900/30 transition-all cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            Adjust User Balance
          </button>
        </div>
      </div>

      {/* 4-Card Customer & Deposit KPI Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="glass-floating cyber-rim-glow rounded-2xl p-3.5">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Accounts</span>
          <span className="font-mono-num text-xl sm:text-2xl font-black text-white">{customerList.length}</span>
        </div>
        <div className="glass-floating cyber-rim-glow border-emerald-500/35 rounded-2xl p-3.5">
          <span className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider block">User Wallet Total</span>
          <span className="font-mono-num text-xl sm:text-2xl font-black text-emerald-400">৳{totalWalletLiability}</span>
        </div>
        <div className="glass-floating cyber-rim-glow border-amber-500/35 rounded-2xl p-3.5">
          <span className="text-[10px] font-bold text-amber-300 uppercase tracking-wider block">Pending Deposits</span>
          <span className="font-mono-num text-xl sm:text-2xl font-black text-amber-400">
            {pendingDepositsCount} <span className="text-xs font-semibold text-amber-300/80">(৳{pendingDepositsTotal})</span>
          </span>
        </div>
        <div className="glass-floating cyber-rim-glow rounded-2xl p-3.5">
          <span className="text-[10px] font-bold text-cyan-300 uppercase tracking-wider block">Resellers / Banned</span>
          <span className="font-mono-num text-xl sm:text-2xl font-black text-[#00F0FF]">
            {resellerCount} <span className="text-slate-600">/</span> <span className={bannedCount > 0 ? 'text-rose-400' : 'text-slate-400'}>{bannedCount}</span>
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center space-x-2 border-b border-gray-800 pb-3">
        <button
          onClick={() => setActiveSubTab('deposits')}
          className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            activeSubTab === 'deposits'
              ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 shadow-sm'
              : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>Wallet Deposit Requests</span>
          {pendingDepositsCount > 0 && (
            <span className="ml-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse">
              {pendingDepositsCount} Pending
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveSubTab('customers')}
          className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            activeSubTab === 'customers'
              ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 shadow-sm'
              : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Customer Accounts ({customerList.length})</span>
        </button>
      </div>

      {/* Subtab 1: Wallet Deposits */}
      {activeSubTab === 'deposits' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 glass-panel p-4 rounded-xl">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 absolute left-3 top-3 text-cyan-400" />
              <input
                type="text"
                placeholder="Search Deposit Ref or Method..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full bg-[#080a12]/90 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="flex items-center space-x-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
              {(['ALL', 'PENDING', 'COMPLETED', 'REJECTED'] as const).map(st => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    statusFilter === st
                      ? 'bg-cyan-500 text-black font-semibold'
                      : 'bg-gray-800/80 text-gray-400 hover:text-white'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Deposits List Table */}
          <div className="glass-floating rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#0b0e1b] text-gray-400 border-b border-gray-800">
                    <th className="px-4 py-3 font-semibold">Deposit Ref</th>
                    <th className="px-4 py-3 font-semibold">Method</th>
                    <th className="px-4 py-3 font-semibold">Amount (BDT)</th>
                    <th className="px-4 py-3 font-semibold">Transaction Verification</th>
                    <th className="px-4 py-3 font-semibold">Date & Time</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800/60">
                  {filteredDeposits.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-12 text-center text-gray-500">
                        No wallet deposit requests found matching your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredDeposits.map(dep => {
                      const isPending = dep.status === 'VERIFICATION_PENDING' || dep.status === 'UNPAID';
                      const screenshot = dep.depositScreenshot || dep.screenshotUrl;
                      const method = dep.paymentMethod || dep.method;
                      return (
                        <tr key={dep.id} className="hover:bg-gray-800/30 transition-colors">
                          <td className="px-4 py-3 font-mono text-cyan-400 font-medium">
                            <div className="inline-flex items-center gap-1.5">
                              <span>{dep.depositRef}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  const refVal = dep.depositRef || dep.id;
                                  navigator.clipboard.writeText(refVal);
                                  setCopiedDepositRef(dep.id);
                                  toast.success('Deposit Ref Copied', { description: refVal });
                                  setTimeout(() => setCopiedDepositRef(null), 1600);
                                }}
                                title="Copy Deposit Ref"
                                className="p-1 rounded bg-slate-800/80 hover:bg-slate-700 text-slate-300 cursor-pointer"
                              >
                                {copiedDepositRef === dep.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="capitalize px-2 py-0.5 rounded bg-gray-800 text-gray-300 font-medium">
                              {method === 'payhub' ? 'UPI / Paytm (INR)' : method}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-bold text-white text-sm">
                            ৳{dep.amount}
                            {typeof dep.amountInr === 'number' && (
                              <span className="block text-[10px] font-mono text-cyan-300">
                                (₹{dep.amountInr} INR)
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 space-y-1">
                            {dep.transactionReference && (
                              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#070B16] border border-cyan-500/35 font-mono text-[11px] text-cyan-300">
                                <span className="select-all font-bold">{dep.transactionReference}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(dep.transactionReference!);
                                    setCopiedDepositRef(`trx-${dep.id}`);
                                    toast.success('TrxID Copied', { description: dep.transactionReference });
                                    setTimeout(() => setCopiedDepositRef(null), 1600);
                                  }}
                                  title="Copy TrxID"
                                  className="p-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                                >
                                  {copiedDepositRef === `trx-${dep.id}` ? <Check className="w-2.5 h-2.5 text-emerald-400" /> : <Copy className="w-2.5 h-2.5" />}
                                </button>
                              </div>
                            )}
                            {dep.senderPhone && (
                              <div className="text-[10px] text-slate-400 font-mono">
                                Sender: <span className="text-slate-200">{dep.senderPhone}</span>
                              </div>
                            )}
                            {method === 'payhub' ? (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                                  dep.payhubTxnStatus === 'SUCCESS'
                                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                    : 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/30'
                                }`}
                              >
                                Hosted Gateway {dep.payhubTxnStatus || 'PENDING'}
                              </span>
                            ) : screenshot ? (
                              <button
                                onClick={() => setSelectedScreenshot({
                                  url: screenshot,
                                  refId: dep.depositRef,
                                  amount: dep.amount,
                                  customer: 'Wallet Deposit'
                                })}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-cyan-300 hover:bg-slate-700 text-[10px] cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Legacy Proof</span>
                              </button>
                            ) : !dep.transactionReference ? (
                              <span className="text-gray-500 italic text-[11px]">Pending TrxID</span>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 text-gray-400 text-[11px]">
                            {safeDate(dep.createdAt)}
                          </td>
                          <td className="px-4 py-3">
                            {(dep.status === 'VERIFICATION_PENDING' || dep.status === 'UNPAID') && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/30">
                                <Clock className="w-3 h-3" /> Pending Review
                              </span>
                            )}
                            {isDepositApprovedStatus(dep.status) && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                                <CheckCircle2 className="w-3 h-3" /> Approved
                              </span>
                            )}
                            {dep.status === 'REJECTED' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-red-500/10 text-red-400 border border-red-500/30">
                                <XCircle className="w-3 h-3" /> Rejected
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {isPending ? (
                              <div className="flex items-center justify-end space-x-2">
                                <button
                                  type="button"
                                  disabled={approvingId === dep.id}
                                  onClick={() => setConfirmApproveDeposit(dep)}
                                  className="btn-tactile px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium shadow-sm cursor-pointer"
                                >
                                  {approvingId === dep.id ? 'Crediting...' : 'Approve'}
                                </button>
                                <button
                                  type="button"
                                  disabled={approvingId === dep.id}
                                  onClick={() => {
                                    setRejectingDepositId(dep.id);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 disabled:opacity-50 text-red-400 font-medium transition-colors cursor-pointer"
                                >
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <span className="text-gray-500 text-[11px]">Processed</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Subtab 2: Customer Accounts & Ban/Unban Management */}
      {activeSubTab === 'customers' && (
        <div className="glass-floating rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-gray-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-cyan-400" />
                Registered Customer Accounts &amp; Security Controls
              </h3>
              <span className="text-[11px] text-gray-400">
                Showing {filteredCustomers.length} of {customerList.length} accounts
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-cyan-400" />
                <input
                  type="text"
                  placeholder="Search name, email, phone, UID..."
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  className="w-full sm:w-56 bg-[#080a12]/90 border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(['ALL', 'CUSTOMER', 'RESELLER', 'BANNED'] as const).map((rf) => (
                  <button
                    key={rf}
                    type="button"
                    onClick={() => setCustomerRoleFilter(rf)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      customerRoleFilter === rf
                        ? 'bg-cyan-500 text-black font-extrabold'
                        : 'bg-gray-800/80 text-gray-400 hover:text-white'
                    }`}
                  >
                    {rf}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#0b0e1b] text-gray-400 border-b border-gray-800">
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Email &amp; Phone</th>
                  <th className="px-4 py-3 font-semibold">Wallet Balance</th>
                  <th className="px-4 py-3 font-semibold">Orders &amp; Spent</th>
                  <th className="px-4 py-3 font-semibold">Status &amp; Role</th>
                  <th className="px-4 py-3 font-semibold text-right">Administrative Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/60">
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-gray-500">
                      No customer accounts match your search or role filter.
                    </td>
                  </tr>
                ) : filteredCustomers.map(cust => {
                  const initialLetter = (safeStr(cust.name || 'C').charAt(0)).toUpperCase();
                  const isBanned = !!cust.isBanned;

                  return (
                    <tr key={cust.id || cust.uid || cust.email} className={`hover:bg-gray-800/30 transition-colors ${isBanned ? 'bg-red-950/20' : ''}`}>
                      <td className="px-4 py-3">
                        <div className="flex items-center space-x-2.5">
                          <div className={`w-8 h-8 rounded-full border flex items-center justify-center font-bold text-xs ${
                            isBanned ? 'bg-red-500/20 border-red-500/50 text-red-400' : 'bg-cyan-600/30 border-cyan-500/40 text-cyan-300'
                          }`}>
                            {initialLetter}
                          </div>
                          <div>
                            <span className="font-semibold text-white block">{cust.name || 'Gamer'}</span>
                            <span className="text-[10px] text-gray-400 font-mono">UID: {cust.uid?.slice(0, 10) || cust.id?.slice(0, 10)}...</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-gray-300">
                        <div className="font-medium text-white">{cust.email}</div>
                        <div className="text-gray-400 text-[11px] font-mono">{cust.phone || cust.whatsapp || 'No phone'}</div>
                      </td>
                      <td className="px-4 py-3 font-bold text-emerald-400 text-sm">
                        ৳{cust.balance ?? 0}
                      </td>
                      <td className="px-4 py-3 text-gray-300">
                        <div className="font-bold text-white font-mono">{cust.totalOrders ?? 0} Orders</div>
                        <div className="text-gray-400 text-[11px]">Total: ৳{cust.totalSpent ?? 0}</div>
                      </td>
                      <td className="px-4 py-3 space-y-1">
                        <div>
                          {isBanned ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-red-500/20 text-red-400 border border-red-500/40">
                              <Ban className="w-2.5 h-2.5" /> BANNED
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
                              <CheckCircle2 className="w-2.5 h-2.5" /> ACTIVE
                            </span>
                          )}
                        </div>
                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                          cust.role === 'admin' 
                            ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30' 
                            : cust.role === 'reseller'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : 'bg-gray-800 text-gray-400'
                        }`}>
                          {cust.role === 'reseller' && <Crown className="w-2.5 h-2.5" />}
                          {cust.role === 'reseller' ? `${cust.resellerTier || 'silver'} reseller` : cust.role || 'customer'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {/* Inspect Orders */}
                          <button
                            onClick={() => setInspectedCustomer(cust)}
                            className="px-2 py-1 rounded bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/40 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                            title="View Customer Order History"
                          >
                            <ShoppingBag className="w-3 h-3" />
                            <span>Orders</span>
                          </button>

                          {/* Adjust Balance */}
                          <button
                            onClick={() => {
                              setAdjustTargetUser(cust.uid || cust.id || cust.email);
                              setIsAdjustModalOpen(true);
                            }}
                            className="px-2 py-1 rounded bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-500/40 text-cyan-300 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Wallet className="w-3 h-3" />
                            <span>Balance</span>
                          </button>

                          {/* Quick Role Switcher */}
                          <select
                            aria-label={`Role for ${cust.name}`}
                            value={cust.role || 'user'}
                            onChange={async (e) => {
                              const nextRole = e.target.value as UserProfile['role'];
                              const targetId = cust.uid || cust.id || cust.email;
                              const ok = await updateUserResellerRole(
                                targetId,
                                nextRole,
                                cust.resellerTier || 'silver',
                                cust.resellerDiscountPercent
                              );
                              if (ok) {
                                setCustomerList(prev =>
                                  prev.map(u =>
                                    u.email === cust.email || u.uid === cust.uid
                                      ? { ...u, role: nextRole }
                                      : u
                                  )
                                );
                              }
                            }}
                            className="px-2 py-1 rounded bg-[#090c16] border border-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer focus:outline-none focus:border-cyan-400"
                          >
                            <option value="user">Customer</option>
                            <option value="reseller">Reseller</option>
                            <option value="admin">Admin</option>
                          </select>

                          {/* Ban / Unban */}
                          {cust.role !== 'admin' && (
                            <button
                              type="button"
                              onClick={() => setConfirmBanTarget(cust)}
                              className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                                isBanned 
                                  ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border border-emerald-500/40' 
                                  : 'bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/40'
                              }`}
                            >
                              <Ban className="w-3 h-3" />
                              <span>{isBanned ? 'Unban' : 'Ban'}</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Approve Deposit Confirmation Modal */}
      {confirmApproveDeposit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md glass-floating border-emerald-500/50 rounded-2xl p-6 shadow-2xl space-y-4 animate-modal-pop">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              <span>Approve Wallet Deposit?</span>
            </h3>
            <div className="p-3.5 rounded-xl bg-[#070B16] border border-slate-800 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-400">Deposit Ref</span>
                <span className="font-mono font-bold text-cyan-300">{confirmApproveDeposit.depositRef || confirmApproveDeposit.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Method</span>
                <span className="uppercase font-bold text-white">{confirmApproveDeposit.paymentMethod || confirmApproveDeposit.method}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Credit Amount</span>
                <span className="font-mono-num font-black text-emerald-400">৳{confirmApproveDeposit.amount}</span>
              </div>
            </div>
            <p className="text-[11px] text-slate-400">
              Confirming will atomically credit ৳{confirmApproveDeposit.amount} (plus any active bonus) to the customer&apos;s wallet.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmApproveDeposit(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={approvingId === confirmApproveDeposit.id}
                onClick={async () => {
                  const id = confirmApproveDeposit.id;
                  setConfirmApproveDeposit(null);
                  await handleApproveDepositClick(id);
                }}
                className="btn-tactile px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer"
              >
                Confirm &amp; Credit Wallet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Balance Adjustment Modal */}
      {isAdjustModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-[#101426] border border-cyan-500/30 rounded-2xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1 flex items-center gap-2">
              <Wallet className="w-5 h-5 text-cyan-400" />
              Adjust Customer Wallet Balance
            </h3>
            <p className="text-xs text-gray-400 mb-4">
              Add bonus credits or deduct wallet balance with an audit log reason.
            </p>

            <form onSubmit={handleConfirmAdjust} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-300 mb-1">Target Customer</label>
                <select
                  value={adjustTargetUser || (customerList[0]?.uid || customerList[0]?.id || customerList[0]?.email || '')}
                  onChange={e => setAdjustTargetUser(e.target.value)}
                  className="w-full bg-[#080a12] border border-gray-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-cyan-500"
                >
                  {customerList.map(c => {
                    const optionVal = c.uid || c.id || c.email;
                    return (
                      <option key={optionVal} value={optionVal}>
                        {c.name} ({c.email}) - Current: ৳{c.balance}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustType('ADD')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold border transition-all ${
                    adjustType === 'ADD'
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400 shadow-sm'
                      : 'border-gray-800 text-gray-400 hover:bg-gray-800/40'
                  }`}
                >
                  <PlusCircle className="w-4 h-4" />
                  Add Funds (+)
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustType('DEDUCT')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold border transition-all ${
                    adjustType === 'DEDUCT'
                      ? 'bg-red-500/20 border-red-500 text-red-400 shadow-sm'
                      : 'border-gray-800 text-gray-400 hover:bg-gray-800/40'
                  }`}
                >
                  <MinusCircle className="w-4 h-4" />
                  Deduct Funds (-)
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-300 mb-1">Amount (BDT ৳)</label>
                <input
                  type="number"
                  min="1"
                  max="100000"
                  value={adjustAmount}
                  onChange={e => setAdjustAmount(Number(e.target.value))}
                  required
                  className="w-full bg-[#080a12] border border-gray-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-cyan-500 font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-300 mb-1">Audit Reason (Mandatory)</label>
                <input
                  type="text"
                  placeholder="e.g. Compensation for failed top-up, Contest reward, or Manual adjustment"
                  value={adjustReason}
                  onChange={e => setAdjustReason(e.target.value)}
                  required
                  className="w-full bg-[#080a12] border border-gray-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAdjustModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold shadow-lg shadow-cyan-900/30"
                >
                  Confirm Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Deposit Modal */}
      {rejectingDepositId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-[#101426] border border-red-500/30 rounded-2xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-red-400" />
              Reject Deposit Request
            </h3>
            <p className="text-xs text-gray-400 mb-4">
              State the rejection reason. This will be recorded in customer history.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-300 mb-1">Reason</label>
                <textarea
                  rows={3}
                  value={rejectionReason}
                  onChange={e => setRejectionReason(e.target.value)}
                  className="w-full bg-[#080a12] border border-gray-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-red-500"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectingDepositId(null)}
                  className="px-4 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRejectDeposit}
                  className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
                >
                  Confirm Rejection
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Customer Order History Inspector Modal */}
      {inspectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
          <div className="w-full max-w-2xl bg-[#101426] border border-cyan-500/30 rounded-3xl p-6 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-gray-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-cyan-600/30 text-cyan-300 flex items-center justify-center font-bold">
                  {(safeStr(inspectedCustomer.name || 'C').charAt(0)).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <span>{inspectedCustomer.name}</span>
                    <span className="text-xs text-gray-400 font-normal">({inspectedCustomer.email})</span>
                  </h3>
                  <p className="text-xs text-emerald-400 font-semibold">
                    Current Wallet Balance: ৳{inspectedCustomer.balance ?? 0}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setInspectedCustomer(null)}
                className="p-1.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-3">
              {(() => {
                const customerOrders = orders.filter(o => 
                  safeStr(o.customerEmail).toLowerCase() === safeStr(inspectedCustomer.email).toLowerCase() ||
                  o.userId === inspectedCustomer.uid ||
                  o.userId === inspectedCustomer.id
                );

                if (customerOrders.length === 0) {
                  return (
                    <div className="py-10 text-center text-gray-500 text-xs">
                      No orders found for this customer account.
                    </div>
                  );
                }

                return customerOrders.map(ord => {
                  const matchedKey = keyStock.find(k => k.keyCode === ord.digitalCode || (ord.orderId && k.orderId === ord.orderId));
                  return (
                    <div key={ord.id} className="p-3.5 bg-[#090d18] border border-gray-800 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-white text-sm">{ord.orderId}</span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            ord.orderStatus === 'Completed' || ord.orderStatus === 'Approved'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}>
                            {ord.orderStatus}
                          </span>
                          <span className="text-gray-500 text-[10px]">{safeDate(ord.createdAt)}</span>
                        </div>
                        <p className="font-semibold text-cyan-300 mt-1">{ord.gameName} — {ord.packageName}</p>
                        {ord.digitalCode && (
                          <p className="font-mono text-emerald-400 text-[11px] mt-0.5">Key: {ord.digitalCode}</p>
                        )}
                        {matchedKey && (
                          <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1 text-[10px] font-mono text-purple-300 bg-purple-500/10 border border-purple-500/30 px-2 py-0.5 rounded">
                              <Cpu className="w-3 h-3" />
                              {matchedKey.hwid || matchedKey.hwidStatus || 'UNBOUND'}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateKeyHwidAction(matchedKey.id, 'RESET')}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[10px] font-bold cursor-pointer"
                            >
                              <RotateCcw className="w-2.5 h-2.5" />
                              <span>Reset HWID</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => updateKeyHwidAction(matchedKey.id, 'BLOCK')}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-[10px] font-bold cursor-pointer"
                            >
                              <Ban className="w-2.5 h-2.5" />
                              <span>Block</span>
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-base font-black text-white">৳{ord.totalPrice}</span>
                        <span className="block text-[10px] text-gray-400 uppercase">{ord.paymentMethod}</span>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            <div className="pt-3 border-t border-gray-800 flex justify-end">
              <button
                onClick={() => setInspectedCustomer(null)}
                className="px-4 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-white text-xs font-bold"
              >
                Close History
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Screenshot Viewer */}
      {selectedScreenshot && (
        <ScreenshotModal
          isOpen={true}
          onClose={() => setSelectedScreenshot(null)}
          imageUrl={selectedScreenshot.url}
          referenceId={selectedScreenshot.refId}
          amount={selectedScreenshot.amount}
          customer={selectedScreenshot.customer}
        />
      )}

      {/* Confirm Ban / Unban Customer Modal */}
      {confirmBanTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-md glass-floating border-rose-500/40 rounded-3xl p-6 space-y-4 text-xs animate-gaming-enter">
            <h3 className="text-base font-black text-white flex items-center gap-2">
              <Ban className="w-5 h-5 text-rose-400" />
              <span>{confirmBanTarget.isBanned ? 'Restore Customer Account?' : 'Ban Customer Account?'}</span>
            </h3>
            <p className="text-slate-300 leading-relaxed">
              {confirmBanTarget.isBanned ? (
                <>
                  Restore access for <strong className="text-white">{confirmBanTarget.name}</strong> ({confirmBanTarget.email})?
                </>
              ) : (
                <>
                  Ban <strong className="text-white">{confirmBanTarget.name}</strong> ({confirmBanTarget.email}) from placing orders or using wallet features?
                </>
              )}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmBanTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const cust = confirmBanTarget;
                  setConfirmBanTarget(null);
                  const targetId = cust.uid || cust.id || cust.email;
                  const newBanState = !cust.isBanned;
                  await toggleBanCustomer(
                    targetId,
                    newBanState,
                    newBanState ? 'Administrative policy enforcement' : undefined
                  );
                  setCustomerList(prev =>
                    prev.map(u =>
                      u.email === cust.email || u.uid === cust.uid ? { ...u, isBanned: newBanState } : u
                    )
                  );
                }}
                className={`px-4 py-2 rounded-xl text-white font-bold cursor-pointer ${
                  confirmBanTarget.isBanned
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                {confirmBanTarget.isBanned ? 'Confirm Unban' : 'Confirm Ban'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
