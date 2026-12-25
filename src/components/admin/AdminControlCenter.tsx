import React, { useMemo, useState } from 'react';
import {
  Zap,
  Shield,
  Terminal,
  DatabaseBackup,
  Sparkles,
  CheckCircle2,
  Trash2,
  Plus,
  Send,
  RefreshCw,
  Download,
  Upload,
  RotateCcw,
  Globe,
  AlertCircle
} from 'lucide-react';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../../config/firebase';
import { useAdmin } from '../../context/AdminContext';
import { useOrder } from '../../context/OrderContext';
import { StaffMember } from '../../types';
import { computeFinanceSummary, countAvailableKeysForPackage } from '../../utils/pricingAndStock';
import {
  AiGroundedSource,
  buildSafeCatalogSummary,
  requestAdminAiAssistant,
} from '../../services/aiAssistantClient';
import { AiFormattedMessage } from '../common/AiFormattedMessage';

type ControlSubTab = 'automation' | 'staff' | 'developer' | 'recovery' | 'ai';

export const AdminControlCenter: React.FC = () => {
  const {
    products,
    keyStock,
    paymentMethods,
    expenses,
    automationRules,
    updateAutomationRule,
    staffMembers,
    addStaffMember,
    updateStaffMember,
    removeStaffMember,
    isCloudAdminActive,
    cloudBackups,
    createCloudBackup,
    restoreCloudBackup,
    deleteCloudBackup,
    exportDatabaseBackup,
    importDatabaseBackup,
    coupons,
    customPages
  } = useAdmin();
  const { orders, deposits } = useOrder();

  const [subTab, setSubTab] = useState<ControlSubTab>('automation');

  // Staff state
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffUid, setStaffUid] = useState('');
  const [staffRole, setStaffRole] = useState<StaffMember['role']>('manager');

  // Developer health ping state
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthResult, setHealthResult] = useState<{
    firestoreLatencyMs?: number;
    productsCount?: number;
    settingsExists?: boolean;
    serverOk?: boolean;
    geminiConfigured?: boolean;
    error?: string;
    checkedAt?: string;
  } | null>(null);

  // Recovery snapshot state
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [creatingBackup, setCreatingBackup] = useState(false);

  // AI Business & Panel Specialist state
  const [aiMode, setAiMode] = useState<'operations' | 'panel_research' | 'support_draft'>('operations');
  const [aiWebResearch, setAiWebResearch] = useState(false);
  const [geminiKeyConfigured, setGeminiKeyConfigured] = useState<boolean | null>(null);
  const [aiMessages, setAiMessages] = useState<{
    role: 'admin' | 'assistant';
    text: string;
    source?: string;
    sources?: AiGroundedSource[];
    isError?: boolean;
  }[]>([
    {
      role: 'assistant',
      text: 'Hello Admin! Ask me for **profit & margin audits**, **low-stock restock priority**, **key/payment troubleshooting guides**, or **panel research & pricing ideas** based on your live store telemetry.',
      source: 'ready'
    }
  ]);
  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  React.useEffect(() => {
    if (subTab !== 'ai' || geminiKeyConfigured !== null) return;
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setGeminiKeyConfigured(Boolean(d?.geminiConfigured)))
      .catch(() => setGeminiKeyConfigured(false));
  }, [subTab, geminiKeyConfigured]);

  const liveMetrics = useMemo(() => {
    const fin = computeFinanceSummary(orders, products, expenses, paymentMethods);
    const pendingOrders = orders.filter(
      (o) => o.orderStatus === 'Pending' || o.orderStatus === 'Payment Verification'
    ).length;
    const pendingDeposits = deposits.filter(
      (d) => d.status === 'VERIFICATION_PENDING' || d.status === 'UNPAID'
    ).length;
    const availableKeys = keyStock.filter((k) => k.status === 'AVAILABLE').length;
    const lowStockItems = products.flatMap((prod) =>
      (prod.packages || [])
        .map((pkg) => ({
          product: prod.name,
          packageName: pkg.name,
          count: countAvailableKeysForPackage(keyStock, prod.id, pkg.id, pkg.duration || pkg.name)
        }))
        .filter((x) => x.count < 3)
    );

    return {
      grossRevenue: fin.grossRevenue,
      netProfit: fin.netProfit,
      totalExpenses: fin.operatingExpenses,
      totalOrders: orders.length,
      completedOrders: fin.completedOrdersCount,
      pendingOrders,
      pendingDeposits,
      availableKeys,
      lowStockItems
    };
  }, [orders, deposits, products, keyStock, expenses, paymentMethods]);

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffEmail.trim() || !staffName.trim()) return;
    const uid =
      staffUid.trim() ||
      `staff-${staffEmail.trim().toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
    await addStaffMember({
      uid,
      email: staffEmail.trim().toLowerCase(),
      name: staffName.trim(),
      role: staffRole,
      permissions: staffRole === 'super_admin' ? ['all'] : staffRole === 'manager' ? ['orders', 'keys', 'products'] : ['support', 'chat'],
      active: true
    });
    setStaffEmail('');
    setStaffName('');
    setStaffUid('');
  };

  const runDeveloperHealthCheck = async () => {
    setHealthLoading(true);
    const started = performance.now();
    try {
      let productsCount = products.length;
      let settingsExists = false;

      if (isFirebaseConfigured && db) {
        const [prodSnap, setSnap] = await Promise.all([
          getDocs(collection(db, 'products')).catch(() => null),
          getDoc(doc(db, 'site_settings', 'global')).catch(() => null)
        ]);
        if (prodSnap) productsCount = prodSnap.size;
        settingsExists = Boolean(setSnap?.exists());
      }

      const firestoreLatencyMs = Math.round(performance.now() - started);
      const apiRes = await fetch('/api/health').then((r) => r.json()).catch(() => ({ ok: false }));

      setHealthResult({
        firestoreLatencyMs,
        productsCount,
        settingsExists,
        serverOk: Boolean(apiRes?.ok),
        geminiConfigured: Boolean(apiRes?.geminiConfigured),
        checkedAt: new Date().toLocaleTimeString()
      });
    } catch (err: any) {
      setHealthResult({
        error: err?.message || 'Health ping failed',
        checkedAt: new Date().toLocaleTimeString()
      });
    } finally {
      setHealthLoading(false);
    }
  };

  const handleCreateSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingBackup(true);
    await createCloudBackup(snapshotLabel);
    setSnapshotLabel('');
    setCreatingBackup(false);
  };

  const safeCatalogSummary = useMemo(
    () => buildSafeCatalogSummary(products, keyStock),
    [products, keyStock]
  );

  const askAiAssistant = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || aiLoading) return;
    setAiLoading(true);
    const nextHistory = [...aiMessages, { role: 'admin' as const, text: clean }];
    setAiMessages(nextHistory);
    setAiInput('');

    try {
      const data = await requestAdminAiAssistant({
        prompt: clean,
        mode: aiMode,
        metrics: liveMetrics,
        catalogSummary: safeCatalogSummary,
        history: nextHistory
          .filter((m) => !m.isError)
          .slice(-6)
          .map((m) => ({ role: m.role, text: m.text })),
        useWebResearch: aiWebResearch,
      });

      if (!data.ok || !data.reply) {
        setAiMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: data.error || 'Gemini AI request could not complete.',
            source: data.errorCode || 'error',
            isError: true,
          },
        ]);
      } else {
        setAiMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: data.reply!,
            source: data.model || data.source || 'gemini',
            sources: data.groundedSources,
          },
        ]);
      }
    } catch {
      setAiMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: 'Could not reach /api/ai-assistant server route.',
          source: 'error',
          isError: true,
        },
      ]);
    } finally {
      setAiLoading(false);
    }
  };

  const tabs: { id: ControlSubTab; label: string; icon: React.ComponentType<any> }[] = [
    { id: 'automation', label: 'Automation', icon: Zap },
    { id: 'staff', label: 'Staff & RBAC', icon: Shield },
    { id: 'developer', label: 'Developer Control', icon: Terminal },
    { id: 'recovery', label: 'Cloud Recovery', icon: DatabaseBackup },
    { id: 'ai', label: 'AI Business Assistant', icon: Sparkles }
  ];

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-slate-800">
        <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
          <Sparkles className="w-6 h-6 text-cyan-400" />
          <span>Ultimate Control Center</span>
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Workflow automation, staff RBAC permissions, Firestore diagnostics, cloud data recovery & AI advisor.
        </p>

        <div className="flex flex-wrap gap-2 mt-4">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border transition-all ${
                  active
                    ? 'bg-gradient-to-r from-cyan-600/30 to-purple-600/20 text-cyan-300 border-cyan-500/50'
                    : 'bg-[#101426] text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. Workflow Automation */}
      {subTab === 'automation' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {automationRules.map((rule) => (
            <div
              key={rule.id}
              className={`p-5 rounded-3xl border space-y-3 ${
                rule.enabled ? 'bg-[#101426] border-cyan-500/40' : 'bg-[#0b0e1c] border-slate-800 opacity-80'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-white">{rule.name}</h4>
                  <p className="text-xs text-slate-400 mt-0.5">{rule.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => updateAutomationRule(rule.id, { enabled: !rule.enabled })}
                  className={`px-3 py-1 rounded-xl text-[11px] font-black cursor-pointer shrink-0 ${
                    rule.enabled
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {rule.enabled ? 'ENABLED' : 'PAUSED'}
                </button>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
                <span className="text-cyan-300 font-semibold">{rule.actionLabel}</span>
                {typeof rule.threshold === 'number' && (
                  <label className="flex items-center gap-1.5 text-slate-300">
                    <span>Threshold:</span>
                    <input
                      type="number"
                      min="1"
                      value={rule.threshold}
                      onChange={(e) =>
                        updateAutomationRule(rule.id, { threshold: Math.max(1, Number(e.target.value) || 1) })
                      }
                      className="w-16 px-2 py-1 rounded-lg bg-[#090c16] border border-slate-700 text-white font-bold text-center"
                    />
                  </label>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 2. Staff & RBAC */}
      {subTab === 'staff' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleAddStaff}
            className="bg-[#101426] border border-slate-800 rounded-3xl p-5 space-y-3.5 text-xs h-fit"
          >
            <h3 className="text-sm font-bold text-white flex items-center gap-2 pb-2 border-b border-slate-800">
              <Plus className="w-4 h-4 text-cyan-400" />
              <span>Authorize Staff / Moderator</span>
            </h3>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Full Name</label>
              <input
                type="text"
                required
                placeholder="Moderator Name"
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Google / Login Email</label>
              <input
                type="email"
                required
                placeholder="staff@example.com"
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Firebase UID (Optional)</label>
              <input
                type="text"
                placeholder="Paste UID if known"
                value={staffUid}
                onChange={(e) => setStaffUid(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Role</label>
              <select
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value as StaffMember['role'])}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white"
              >
                <option value="super_admin">Super Admin (Full Access)</option>
                <option value="manager">Manager (Orders & Key Stock)</option>
                <option value="support">Support Agent (Chat & Tickets)</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer"
            >
              Grant Staff Role
            </button>
          </form>

          <div className="lg:col-span-2 bg-[#101426] border border-slate-800 rounded-3xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white pb-2 border-b border-slate-800">
              Authorized Team ({staffMembers.length})
            </h3>
            {staffMembers.map((st) => (
              <div
                key={st.uid}
                className="p-3.5 rounded-2xl bg-[#090c16] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white">{st.name}</span>
                    <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 text-[10px] font-bold uppercase">
                      {st.role}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 font-mono">{st.email} • Permissions: {st.permissions.join(', ')}</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateStaffMember(st.uid, { active: !st.active })}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                      st.active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {st.active ? 'ACTIVE' : 'DISABLED'}
                  </button>
                  {st.email !== 'sohan647644@gmail.com' && (
                    <button
                      type="button"
                      onClick={() => removeStaffMember(st.uid)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Developer Control Center */}
      {subTab === 'developer' && (
        <div className="bg-[#101426] border border-slate-800 rounded-3xl p-6 space-y-5 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-white">Runtime & Firestore Telemetry</h3>
              <p className="text-slate-400 text-[11px]">Verify real Firestore read latency, active project flags, and API routes.</p>
            </div>
            <button
              type="button"
              onClick={runDeveloperHealthCheck}
              disabled={healthLoading}
              className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${healthLoading ? 'animate-spin' : ''}`} />
              <span>{healthLoading ? 'Pinging...' : 'Run Live Health Check'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-[#090c16] border border-slate-800">
              <span className="text-slate-400 block">Firebase SDK</span>
              <span className="font-black text-emerald-400 text-sm">{isFirebaseConfigured ? 'CONFIGURED' : 'LOCAL MODE'}</span>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#090c16] border border-slate-800">
              <span className="text-slate-400 block">Cloud Admin Auth</span>
              <span className={`font-black text-sm ${isCloudAdminActive ? 'text-emerald-400' : 'text-amber-300'}`}>
                {isCloudAdminActive ? 'VERIFIED' : 'LOCAL SESSION'}
              </span>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#090c16] border border-slate-800">
              <span className="text-slate-400 block">Catalog / Keys</span>
              <span className="font-black text-white text-sm">{products.length} Prods • {keyStock.length} Keys</span>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#090c16] border border-slate-800">
              <span className="text-slate-400 block">Coupons / Pages</span>
              <span className="font-black text-cyan-300 text-sm">{coupons.length} Coupons • {customPages.length} Pages</span>
            </div>
          </div>

          {healthResult && (
            <div className="p-4 rounded-2xl bg-[#090c16] border border-emerald-500/40 space-y-1.5 font-mono text-[11px]">
              <div className="flex items-center gap-2 text-emerald-300 font-bold">
                <CheckCircle2 className="w-4 h-4" />
                <span>Diagnostics Checked at {healthResult.checkedAt}</span>
              </div>
              {healthResult.error ? (
                <p className="text-rose-400">{healthResult.error}</p>
              ) : (
                <p className="text-slate-300">
                  Firestore Roundtrip: {healthResult.firestoreLatencyMs}ms • Server API: {healthResult.serverOk ? 'HTTP 200 OK' : 'Offline'} • Gemini Key Configured: {String(healthResult.geminiConfigured)} • Remote Global Settings Doc: {String(healthResult.settingsExists)}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. Cloud Data Recovery */}
      {subTab === 'recovery' && (
        <div className="space-y-4 text-xs">
          <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <form onSubmit={handleCreateSnapshot} className="flex flex-1 flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                placeholder="Snapshot label (e.g. Pre-Price-Update)"
                value={snapshotLabel}
                onChange={(e) => setSnapshotLabel(e.target.value)}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white"
              />
              <button
                type="submit"
                disabled={creatingBackup}
                className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer shrink-0"
              >
                {creatingBackup ? 'Saving...' : 'Create Cloud Snapshot'}
              </button>
            </form>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const raw = exportDatabaseBackup();
                  const blob = new Blob([raw], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `ffytshop-backup-${new Date().toISOString().slice(0, 10)}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>JSON Export</span>
              </button>

              <label className="px-3.5 py-2.5 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/40 text-purple-300 font-bold flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Import JSON</span>
                <input
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === 'string') {
                        importDatabaseBackup(reader.result);
                      }
                    };
                    reader.readAsText(file);
                  }}
                />
              </label>
            </div>
          </div>

          <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 space-y-2.5">
            <h3 className="text-sm font-bold text-white pb-2 border-b border-slate-800">
              Saved Cloud Recovery Snapshots ({cloudBackups.length})
            </h3>
            {cloudBackups.length === 0 ? (
              <p className="py-8 text-center text-slate-500">No cloud snapshots created yet.</p>
            ) : (
              cloudBackups.map((b) => (
                <div
                  key={b.id}
                  className="p-3.5 rounded-2xl bg-[#090c16] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-bold text-white">{b.label}</span>
                    <p className="text-[11px] text-slate-400">
                      {new Date(b.createdAt).toLocaleString('en-GB')} • {b.counts.products} products • {b.counts.keys} keys
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => restoreCloudBackup(b.id)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Restore</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteCloudBackup(b.id)}
                      className="p-1.5 rounded-xl text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 5. AI Business & Panel Specialist */}
      {subTab === 'ai' && (
        <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'operations' as const, label: 'Ops & Profit Audit' },
                { id: 'panel_research' as const, label: 'Panel Research & Ideas' },
                { id: 'support_draft' as const, label: 'Troubleshooting & Reply Drafts' }
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setAiMode(m.id)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                    aiMode === m.id
                      ? 'bg-[#0C2138] border-[#00F0FF]/60 text-[#00F0FF]'
                      : 'bg-[#090c16] border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAiWebResearch((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                  aiWebResearch
                    ? 'bg-purple-500/20 border-purple-400/50 text-purple-200'
                    : 'bg-[#090c16] border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{aiWebResearch ? 'Web Research ON' : 'Web Research'}</span>
              </button>

              {geminiKeyConfigured !== null && (
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[10px] font-bold border ${
                    geminiKeyConfigured
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                  }`}
                >
                  {geminiKeyConfigured ? 'GEMINI_API_KEY Ready' : 'Set GEMINI_API_KEY in Secrets'}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {(aiMode === 'panel_research'
              ? [
                  'Suggest best-converting panel duration bundles and pricing structure',
                  'Outline a clear beginner PC emulator panel setup & troubleshooting guide',
                  'Compare Root vs Non-Root Android panel pros/cons for buyer FAQ',
                  'Suggest tutorial / FAQ topics buyers search on YouTube'
                ]
              : aiMode === 'support_draft'
              ? [
                  'Draft polite reply for delayed bKash/Nagad TrxID verification',
                  'Draft step-by-step response for customer HWID mismatch error',
                  'Draft clear response for pending PayHub UPI / Paytm (INR) deposit',
                  'Explain when a key replacement or refund review is appropriate'
                ]
              : [
                  'Give me a full Profit & Margin Brief',
                  'Which packages need urgent key restocking?',
                  'Summarize pending orders and deposits queue',
                  'Recommend top 3 revenue growth actions'
                ]
            ).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => askAiAssistant(q)}
                className="px-3 py-1.5 rounded-xl bg-[#090c16] hover:bg-cyan-950/60 border border-slate-700 hover:border-cyan-500/40 text-cyan-300 text-[11px] font-bold cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>

          <div className="bg-[#090c16] border border-slate-800 rounded-2xl p-4 space-y-3 max-h-[380px] overflow-y-auto text-xs">
            {aiMessages.map((m, idx) => (
              <div key={idx} className={`flex flex-col ${m.role === 'admin' ? 'items-end' : 'items-start'}`}>
                <span className="text-[10px] text-slate-500 mb-0.5">
                  {m.role === 'admin' ? 'Admin' : `FF YT SHOP Gemini Specialist (${m.source || 'live'})`}
                </span>
                <div
                  className={`max-w-[90%] px-3.5 py-2.5 rounded-2xl leading-relaxed ${
                    m.role === 'admin'
                      ? 'bg-cyan-600/30 border border-cyan-500/40 text-white whitespace-pre-wrap'
                      : m.isError
                      ? 'bg-rose-950/40 border border-rose-500/40 text-rose-200'
                      : 'bg-[#101426] border border-slate-800 text-slate-200'
                  }`}
                >
                  {m.role === 'admin' ? (
                    m.text
                  ) : m.isError ? (
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>{m.text}</span>
                    </div>
                  ) : (
                    <AiFormattedMessage text={m.text} sources={m.sources} />
                  )}
                </div>
              </div>
            ))}
            {aiLoading && <p className="text-cyan-400 animate-pulse">Consulting Gemini AI Specialist...</p>}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              askAiAssistant(aiInput);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              placeholder="Ask Gemini AI about revenue, key stock, panel guides, or support drafts..."
              value={aiInput}
              onChange={(e) => setAiInput(e.target.value)}
              className="flex-1 px-4 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={aiLoading || !aiInput.trim()}
              className="btn-tactile px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-purple-600 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Analyze</span>
            </button>
          </form>

          <p className="text-[10px] text-slate-500">
            All wallet credits, order approvals, and key assignments remain strictly protected by manual Admin confirmation.
          </p>
        </div>
      )}
    </div>
  );
};
