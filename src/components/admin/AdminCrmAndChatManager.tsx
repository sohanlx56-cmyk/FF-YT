import React, { useEffect, useMemo, useState } from 'react';
import {
  Users,
  MessageCircle,
  Search,
  Tag,
  Send,
  CheckCircle2,
  X,
  Edit3,
  Clock,
  Sparkles
} from 'lucide-react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { toast } from 'sonner';
import { db, fetchCollectionFresh, isFirebaseConfigured } from '../../config/firebase';
import { useAdmin } from '../../context/AdminContext';
import { useOrder } from '../../context/OrderContext';
import { useAuth } from '../../context/AuthContext';
import { LiveChatMessage, UserProfile } from '../../types';
import { resolveWalletBalance } from '../../utils/syncHelpers';
import { safeGetStorage } from '../../utils/safeStorage';
import { requestAdminAiAssistant } from '../../services/aiAssistantClient';

type SegmentType = 'ALL' | 'VIP' | 'HIGH_SPENDER' | 'AT_RISK' | 'RESELLER' | 'BANNED';

const QUICK_CRM_TAGS = ['VIP', 'Repeat Buyer', 'Reseller Lead', 'Priority Support', 'Chargeback Risk'];

export const AdminCrmAndChatManager: React.FC = () => {
  const { updateCustomerCrm, liveChats, sendAdminChatReply, updateLiveChatStatus } = useAdmin();
  const { orders } = useOrder();
  const { user } = useAuth();

  const [subTab, setSubTab] = useState<'crm' | 'chat'>('crm');
  const [segment, setSegment] = useState<SegmentType>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [usersList, setUsersList] = useState<UserProfile[]>(() => {
    const localRegistered = safeGetStorage<UserProfile[]>('2xe_registered_users', []);
    const fallbackAdmin: UserProfile = {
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
      crmTags: ['VIP'],
      crmNotes: '',
      createdAt: '2026-10-15T10:00:00Z'
    };
    const seen = new Set<string>();
    return [fallbackAdmin, ...localRegistered].filter((u) => {
      const k = String(u.email || u.uid || u.id || '');
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  });

  // CRM Edit Modal
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [tagsInput, setTagsInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [savingCrm, setSavingCrm] = useState(false);

  // Live Chat Desk
  const [activeChatId, setActiveChatId] = useState<string>('');
  const [chatMessages, setChatMessages] = useState<LiveChatMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [draftingReply, setDraftingReply] = useState(false);

  // Load Firestore users + enrich with live orders
  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;
    let cancelled = false;

    fetchCollectionFresh(collection(db, 'users'))
      .then((snap) => {
        if (cancelled || !snap || snap.empty) return;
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
            balance: resolveWalletBalance(data),
            totalOrders: Number(data.totalOrders || 0),
            totalSpent: Number(data.totalSpent || 0),
            role: data.role || 'customer',
            resellerTier: data.resellerTier,
            isBanned: !!data.isBanned,
            crmTags: Array.isArray(data.crmTags) ? data.crmTags : [],
            crmNotes: data.crmNotes || '',
            createdAt: data.createdAt || new Date().toISOString()
          });
        });
        setUsersList(loaded);
      })
      .catch(() => {});

    const unsub = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        if (cancelled || snap.empty) return;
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
            balance: resolveWalletBalance(data),
            totalOrders: Number(data.totalOrders || 0),
            totalSpent: Number(data.totalSpent || 0),
            role: data.role || 'customer',
            resellerTier: data.resellerTier,
            isBanned: !!data.isBanned,
            crmTags: Array.isArray(data.crmTags) ? data.crmTags : [],
            crmNotes: data.crmNotes || '',
            createdAt: data.createdAt || new Date().toISOString()
          });
        });
        setUsersList(loaded);
      },
      () => {}
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  // Merge order-derived spend + lastOrderDate into customer list
  const enrichedCustomers = useMemo(() => {
    const map = new Map<string, UserProfile & { computedSpent: number; computedOrders: number; lastOrderAt?: string }>();

    usersList.forEach((u) => {
      const key = u.uid || u.email;
      map.set(key, {
        ...u,
        computedSpent: u.totalSpent || 0,
        computedOrders: u.totalOrders || 0
      });
    });

    orders.forEach((o) => {
      const key = (o.userId && o.userId !== 'guest' ? o.userId : '') || o.customerEmail || o.customerName;
      if (!key) return;
      const existing = map.get(key) || {
        uid: key,
        name: o.customerName || 'Customer',
        email: o.customerEmail || '',
        phone: o.customerPhone || '',
        balance: 0,
        totalOrders: 0,
        totalSpent: 0,
        role: 'customer' as const,
        createdAt: o.createdAt,
        crmTags: [],
        crmNotes: '',
        computedSpent: 0,
        computedOrders: 0
      };

      const isPaid = o.orderStatus === 'Completed' || o.orderStatus === 'Approved' || o.orderStatus === 'Delivered';
      if (isPaid) {
        existing.computedSpent += o.totalPrice || 0;
      }
      existing.computedOrders += 1;
      if (!existing.lastOrderAt || new Date(o.createdAt) > new Date(existing.lastOrderAt)) {
        existing.lastOrderAt = o.createdAt;
      }
      map.set(key, existing);
    });

    return Array.from(map.values()).map((c) => ({
      ...c,
      effectiveSpent: Math.max(c.totalSpent || 0, c.computedSpent),
      effectiveOrders: Math.max(c.totalOrders || 0, c.computedOrders)
    }));
  }, [usersList, orders]);

  const filteredCustomers = useMemo(() => {
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const term = searchTerm.trim().toLowerCase();

    return enrichedCustomers.filter((c) => {
      const matchesSearch =
        !term ||
        c.name.toLowerCase().includes(term) ||
        c.email.toLowerCase().includes(term) ||
        (c.crmTags || []).some((t) => t.toLowerCase().includes(term));
      if (!matchesSearch) return false;

      if (segment === 'VIP') return c.effectiveSpent >= 5000 || (c.crmTags || []).includes('VIP');
      if (segment === 'HIGH_SPENDER') return c.effectiveSpent >= 1500;
      if (segment === 'AT_RISK') {
        if (!c.lastOrderAt) return false;
        return new Date(c.lastOrderAt).getTime() < thirtyDaysAgo;
      }
      if (segment === 'RESELLER') return c.role === 'reseller';
      if (segment === 'BANNED') return !!c.isBanned;
      return true;
    });
  }, [enrichedCustomers, segment, searchTerm]);

  // Select first chat thread automatically
  useEffect(() => {
    if (!activeChatId && liveChats.length > 0) {
      setActiveChatId(liveChats[0].id);
    }
  }, [liveChats, activeChatId]);

  // Listen to active chat messages
  useEffect(() => {
    if (!isFirebaseConfigured || !db || !activeChatId) {
      setChatMessages([]);
      return;
    }
    const q = query(collection(db, 'liveChats', activeChatId, 'messages'), orderBy('createdAt', 'asc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: LiveChatMessage[] = [];
        snap.forEach((d) => list.push({ ...(d.data() as LiveChatMessage), id: d.id }));
        setChatMessages(list);
      },
      () => {}
    );
    return () => unsub();
  }, [activeChatId]);

  const activeThread = liveChats.find((c) => c.id === activeChatId);
  const openChatCount = liveChats.filter((c) => c.status === 'OPEN').length;

  const handleSaveCrm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSavingCrm(true);
    const parsedTags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const targetId = editingUser.uid || editingUser.id || '';
    if (targetId) {
      await updateCustomerCrm(targetId, parsedTags, notesInput.trim());
      setUsersList((prev) =>
        prev.map((u) => (u.uid === targetId || u.id === targetId ? { ...u, crmTags: parsedTags, crmNotes: notesInput.trim() } : u))
      );
    }
    setSavingCrm(false);
    setEditingUser(null);
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChatId || !replyText.trim() || sendingReply) return;
    setSendingReply(true);
    await sendAdminChatReply(activeChatId, replyText);
    setReplyText('');
    setSendingReply(false);
  };

  const handleDraftAiReply = async () => {
    if (!activeThread || draftingReply) return;
    setDraftingReply(true);
    try {
      const recentMessages = chatMessages.slice(-6).map((m) => ({
        sender: m.sender,
        senderName: m.senderName,
        text: m.text,
      }));
      const res = await requestAdminAiAssistant({
        prompt:
          'Draft a clear, helpful, human-sounding reply to send to this customer based on their conversation below. Keep it ready to paste and send directly.',
        history: [],
        mode: 'support_draft',
        customerThreadContext: {
          customerName: activeThread.customerName,
          customerEmail: activeThread.customerEmail,
          status: activeThread.status,
          recentMessages,
        },
      });
      if (res.ok && res.reply) {
        setReplyText(res.reply);
        toast.success('AI Reply Draft Ready', {
          description: 'Review or customize the message before clicking Send.',
        });
      } else {
        toast.error('AI Draft Unavailable', {
          description: res.error || 'Could not draft AI reply right now.',
        });
      }
    } finally {
      setDraftingReply(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
            <Users className="w-6 h-6 text-cyan-400" />
            <span>Customer CRM & Live Chat Inbox</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Segment buyers by lifetime spend, assign persistent CRM tags/notes, and reply to real-time chats.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('crm')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
              subTab === 'crm'
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                : 'bg-[#101426] text-slate-400 border-slate-800 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>CRM Segments ({enrichedCustomers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('chat')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
              subTab === 'chat'
                ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                : 'bg-[#101426] text-slate-400 border-slate-800 hover:text-white'
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Live Chat ({openChatCount} Open)</span>
          </button>
        </div>
      </div>

      {/* Subtab 1: CRM */}
      {subTab === 'crm' && (
        <div className="space-y-4">
          <div className="bg-[#101426] border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search customer, email or CRM tag..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: 'All Buyers' },
                  { id: 'VIP', label: 'VIP (৳5,000+)' },
                  { id: 'HIGH_SPENDER', label: 'High Spender (৳1,500+)' },
                  { id: 'AT_RISK', label: 'At-Risk (30d+ Inactive)' },
                  { id: 'RESELLER', label: 'Resellers' },
                  { id: 'BANNED', label: 'Banned' }
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSegment(s.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer transition-colors ${
                    segment === s.id
                      ? 'bg-cyan-600 text-white'
                      : 'bg-[#090c16] border border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredCustomers.length === 0 ? (
              <div className="col-span-full py-12 text-center bg-[#101426] border border-slate-800 rounded-3xl text-xs text-slate-500">
                No customers match the selected CRM segment.
              </div>
            ) : (
              filteredCustomers.map((c) => (
                <div
                  key={c.uid}
                  className="bg-[#101426] border border-slate-800 hover:border-slate-700 rounded-2xl p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-white">{c.name}</h4>
                        <p className="text-[11px] text-slate-400 truncate max-w-[210px]">{c.email}</p>
                      </div>
                      <span className="text-sm font-black text-emerald-400">৳{c.effectiveSpent.toLocaleString()}</span>
                    </div>

                    <div className="mt-2.5 flex items-center gap-3 text-[11px] text-slate-400">
                      <span>{c.effectiveOrders} orders</span>
                      <span>•</span>
                      <span>Wallet: ৳{c.balance}</span>
                    </div>

                    {(c.crmTags && c.crmTags.length > 0) && (
                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {c.crmTags.map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-purple-500/20 border border-purple-500/30 text-purple-300 text-[10px] font-bold"
                          >
                            <Tag className="w-2.5 h-2.5" />
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}

                    {c.crmNotes && (
                      <p className="mt-2 text-[11px] text-slate-300 bg-[#090c16] border border-slate-800 rounded-xl p-2 line-clamp-2">
                        {c.crmNotes}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingUser(c);
                      setTagsInput((c.crmTags || []).join(', '));
                      setNotesInput(c.crmNotes || '');
                    }}
                    className="w-full py-2 rounded-xl bg-[#090c16] hover:bg-cyan-950/60 border border-slate-700 hover:border-cyan-500/40 text-cyan-300 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit CRM Tags & Notes</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Subtab 2: Live Support Chat Desk */}
      {subTab === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 min-h-[480px]">
          <div className="bg-[#101426] border border-slate-800 rounded-3xl p-4 space-y-2 overflow-y-auto max-h-[540px]">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider pb-2 border-b border-slate-800">
              Live Customer Threads ({liveChats.length})
            </h3>
            {liveChats.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">
                No active live chats yet. Messages from Support Page appear here in real time.
              </p>
            ) : (
              liveChats.map((thread) => {
                const isSelected = thread.id === activeChatId;
                return (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => setActiveChatId(thread.id)}
                    className={`w-full text-left p-3 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#151c38] border-cyan-500/50'
                        : 'bg-[#090c16] border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white truncate">{thread.customerName}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                          thread.status === 'OPEN'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {thread.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">{thread.lastMessage || thread.customerEmail}</p>
                  </button>
                );
              })
            )}
          </div>

          <div className="lg:col-span-2 bg-[#101426] border border-slate-800 rounded-3xl p-5 flex flex-col justify-between min-h-[480px]">
            {!activeThread ? (
              <div className="flex-1 flex flex-col items-center justify-center text-xs text-slate-500">
                <MessageCircle className="w-10 h-10 text-slate-700 mb-2" />
                <p>Select a customer conversation thread to reply live.</p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <div>
                    <h4 className="text-sm font-bold text-white">{activeThread.customerName}</h4>
                    <p className="text-[11px] text-slate-400">{activeThread.customerEmail}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      updateLiveChatStatus(
                        activeThread.id,
                        activeThread.status === 'OPEN' ? 'RESOLVED' : 'OPEN'
                      )
                    }
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                      activeThread.status === 'OPEN'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    }`}
                  >
                    {activeThread.status === 'OPEN' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                    <span>{activeThread.status === 'OPEN' ? 'Mark Resolved' : 'Reopen Thread'}</span>
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto py-4 space-y-2.5 max-h-[340px]">
                  {chatMessages.map((msg) => {
                    const isAdmin = msg.sender === 'admin';
                    return (
                      <div key={msg.id} className={`flex flex-col ${isAdmin ? 'items-end' : 'items-start'}`}>
                        <span className="text-[10px] text-slate-500 mb-0.5">{msg.senderName}</span>
                        <div
                          className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-xs ${
                            isAdmin
                              ? 'bg-cyan-600/30 border border-cyan-500/40 text-white'
                              : 'bg-[#090c16] border border-slate-800 text-slate-200'
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <form onSubmit={handleSendReply} className="pt-3 border-t border-slate-800 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDraftAiReply}
                    disabled={draftingReply}
                    title="Generate a helpful Gemini AI reply draft for review"
                    className="btn-tactile px-3 py-2.5 rounded-xl bg-[#0C2138] hover:bg-[#133254] border border-cyan-500/40 text-cyan-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Sparkles className={`w-3.5 h-3.5 text-[#00F0FF] ${draftingReply ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">{draftingReply ? 'Drafting...' : 'AI Draft'}</span>
                  </button>
                  <input
                    type="text"
                    placeholder="Type real-time admin reply..."
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    className="flex-1 px-4 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    disabled={sendingReply || !replyText.trim()}
                    className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send</span>
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* Edit CRM Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <form
            onSubmit={handleSaveCrm}
            className="w-full max-w-md bg-[#101426] border border-cyan-500/40 rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white">CRM Profile — {editingUser.name}</h3>
              <button type="button" onClick={() => setEditingUser(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Tags (Comma separated)</label>
              <input
                type="text"
                placeholder="VIP, Repeat Buyer"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {QUICK_CRM_TAGS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      const current = tagsInput.split(',').map((s) => s.trim()).filter(Boolean);
                      if (!current.includes(t)) {
                        setTagsInput([...current, t].join(', '));
                      }
                    }}
                    className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[10px] font-bold cursor-pointer"
                  >
                    + {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Internal Admin CRM Notes</label>
              <textarea
                rows={3}
                placeholder="Special preferences, reseller discounts agreed, or payment verification history..."
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCrm}
                className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer disabled:opacity-60"
              >
                {savingCrm ? 'Saving...' : 'Save CRM Profile'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
