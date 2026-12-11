import React, { useState, useMemo, useEffect } from 'react';
import { useAdmin } from '../../context/AdminContext';
import {
  Key,
  Plus,
  Trash2,
  AlertTriangle,
  Search,
  Copy,
  Check,
  X,
  Cpu,
  RotateCcw,
  Ban,
  Clock,
  RefreshCw,
  Database,
  CheckCircle2,
  Layers,
  Save,
  Edit2,
  Sparkles
} from 'lucide-react';
import { formatRemainingValidity } from '../../utils/hwidHelper';
import {
  computeDurationKeyBoxDiff,
  computeKeyStockStats,
  getAvailableKeysForDuration
} from '../../utils/keyStockEngine';
import { toast } from 'sonner';

export const AdminKeyStockManager: React.FC = () => {
  const {
    products,
    keyStock,
    addKeys,
    syncDurationKeyBox,
    updateUnusedKeyCode,
    deleteKey,
    updateKeyHwidAction,
    syncKeySlotsToCloud
  } = useAdmin();

  const keyProducts = useMemo(
    () => products.filter((p) => p.productType === 'game_key' || p.productType === 'voucher' || (p.packages?.length || 0) > 0),
    [products]
  );

  const [selectedProductId, setSelectedProductId] = useState<string>(() => {
    try {
      return sessionStorage.getItem('2xe_admin_key_prod') || products[0]?.id || '';
    } catch {
      return products[0]?.id || '';
    }
  });

  const activeProduct = useMemo(
    () => keyProducts.find((p) => p.id === selectedProductId) || keyProducts[0] || products[0],
    [keyProducts, products, selectedProductId]
  );

  const [selectedPackageId, setSelectedPackageId] = useState<string>(
    () => activeProduct?.packages?.[0]?.id || ''
  );

  // Keep selectedPackageId valid when switching products
  useEffect(() => {
    if (!activeProduct?.packages?.length) {
      setSelectedPackageId('');
      return;
    }
    const stillValid = activeProduct.packages.some((pkg) => pkg.id === selectedPackageId);
    if (!stillValid) {
      setSelectedPackageId(activeProduct.packages[0].id);
    }
  }, [activeProduct?.id]);

  const activePackage = useMemo(
    () =>
      activeProduct?.packages?.find((pkg) => pkg.id === selectedPackageId) ||
      activeProduct?.packages?.[0],
    [activeProduct, selectedPackageId]
  );

  const activeDurationLabel = activePackage?.duration || activePackage?.name || 'Standard';

  // Exact AVAILABLE unused keys currently stocked under this product + duration
  const scopedAvailableKeys = useMemo(() => {
    if (!activeProduct || !activePackage) return [];
    return getAvailableKeysForDuration(
      keyStock,
      activeProduct.id,
      activePackage.id,
      activeDurationLabel
    );
  }, [keyStock, activeProduct?.id, activePackage?.id, activeDurationLabel]);

  // Multi-Line Key Stock Box Editor State
  const [boxText, setBoxText] = useState<string>('');
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [isSavingBox, setIsSavingBox] = useState<boolean>(false);

  // Quick-append batch input for adding 10-50 keys cleanly on top
  const [quickPasteText, setQuickPasteText] = useState<string>('');

  // Auto-sync the multi-line Key Stock Box whenever switching product/duration OR when an order deducts a key live
  const scopedSignature = useMemo(
    () => scopedAvailableKeys.map((k) => `${k.id}:${k.keyCode}`).join('|'),
    [scopedAvailableKeys]
  );

  useEffect(() => {
    setBoxText(scopedAvailableKeys.map((k) => k.keyCode).join('\n'));
    setIsDirty(false);
  }, [activeProduct?.id, activePackage?.id]);

  useEffect(() => {
    if (!isDirty) {
      setBoxText(scopedAvailableKeys.map((k) => k.keyCode).join('\n'));
    }
  }, [scopedSignature, isDirty]);

  const boxDiff = useMemo(
    () => computeDurationKeyBoxDiff(keyStock, scopedAvailableKeys, boxText),
    [keyStock, scopedAvailableKeys, boxText]
  );

  // Sold History + Inline Key Edit + HWID state
  const [vaultTab, setVaultTab] = useState<'STOCK_BOX' | 'SOLD_HISTORY'>('STOCK_BOX');
  const [searchQuery, setSearchQuery] = useState('');
  const [globalKeyQuery, setGlobalKeyQuery] = useState('');
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [editingKeyId, setEditingKeyId] = useState<string | null>(null);
  const [editingKeyValue, setEditingKeyValue] = useState<string>('');
  const [hwidModalKeyId, setHwidModalKeyId] = useState<string | null>(null);
  const [hwidInputVal, setHwidInputVal] = useState('');
  const [isSyncingSlots, setIsSyncingSlots] = useState(false);
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'SAVE_BOX_REMOVAL'; removeCount: number; addCount: number }
    | { type: 'DELETE_KEY'; keyId: string; keyCode: string }
    | { type: 'BLOCK_HWID'; keyId: string; keyCode: string }
    | null
  >(null);

  const stats = useMemo(() => computeKeyStockStats(keyStock, products), [keyStock, products]);
  const lowOrOutAlerts = useMemo(
    () => stats.packageBreakdowns.filter((b) => b.stockHealth !== 'HEALTHY'),
    [stats.packageBreakdowns]
  );

  const soldKeysForScope = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return keyStock
      .filter((k) => {
        if (k.status !== 'DELIVERED') return false;
        if (activeProduct && k.gameId !== activeProduct.id) return false;
        if (
          term &&
          !k.keyCode.toLowerCase().includes(term) &&
          !(k.orderId || '').toLowerCase().includes(term) &&
          !(k.customerEmail || '').toLowerCase().includes(term) &&
          !(k.customerUid || '').toLowerCase().includes(term)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (b.deliveredAt || b.createdAt || '').localeCompare(a.deliveredAt || a.createdAt || ''));
  }, [keyStock, activeProduct?.id, searchQuery]);

  const globalKeyMatches = useMemo(() => {
    const q = globalKeyQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    return keyStock
      .filter(
        (k) =>
          k.keyCode.toLowerCase().includes(q) ||
          (k.orderId || '').toLowerCase().includes(q) ||
          (k.customerEmail || '').toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [keyStock, globalKeyQuery]);

  const handleSelectProduct = (prodId: string) => {
    setSelectedProductId(prodId);
    setIsDirty(false);
    try {
      sessionStorage.setItem('2xe_admin_key_prod', prodId);
    } catch {
      // ignore
    }
  };

  const executeSaveStockBox = async () => {
    if (!activeProduct || !activePackage) return;
    setIsSavingBox(true);
    try {
      await syncDurationKeyBox(
        activeProduct.id,
        activePackage.id,
        activeDurationLabel,
        boxText
      );
      setIsDirty(false);
    } finally {
      setIsSavingBox(false);
    }
  };

  const handleSaveStockBox = async () => {
    if (!activeProduct || !activePackage) return;
    if (boxDiff.toRemoveItems.length > 0) {
      setConfirmAction({
        type: 'SAVE_BOX_REMOVAL',
        removeCount: boxDiff.toRemoveItems.length,
        addCount: boxDiff.toAddCodes.length,
      });
      return;
    }
    await executeSaveStockBox();
  };

  const handleQuickAppendKeys = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct || !activePackage || !quickPasteText.trim()) return;
    const codes = quickPasteText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (codes.length === 0) return;

    addKeys(activeProduct.id, activePackage.id, activeDurationLabel, codes);
    setQuickPasteText('');
    setIsDirty(false);
  };

  const handleSyncSlots = async () => {
    setIsSyncingSlots(true);
    try {
      const updatedCount = await syncKeySlotsToCloud();
      toast.success('Slot Index Synced', {
        description:
          updatedCount > 0
            ? `Synchronized ${updatedCount} key slot availability record(s) to Firestore.`
            : 'All public key availability slots are up to date.'
      });
    } finally {
      setIsSyncingSlots(false);
    }
  };

  const handleCopy = (id: string, code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedKeyId(id);
    toast.success('Key Copied', { description: `${code} copied to clipboard.` });
    setTimeout(() => setCopiedKeyId(null), 1800);
  };

  const productAvailTotalMap = useMemo(() => {
    const map: Record<string, number> = {};
    keyStock.forEach((k) => {
      if (k.status === 'AVAILABLE') {
        map[k.gameId] = (map[k.gameId] || 0) + 1;
      }
    });
    return map;
  }, [keyStock]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
            <Key className="w-6 h-6 text-cyan-400" />
            <span>Smart Duration Key Vault</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Select a product &amp; duration (e.g. 1 Hour), paste or edit keys in one box. Sold keys auto-remove immediately.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSyncSlots}
          disabled={isSyncingSlots}
          className="self-start sm:self-auto px-3.5 py-2.5 rounded-2xl bg-[#101426] hover:bg-slate-800 border border-slate-700 text-cyan-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSlots ? 'animate-spin' : ''}`} />
          <span>{isSyncingSlots ? 'Syncing Slots...' : 'Sync Slot Index'}</span>
        </button>
      </div>

      {/* 4 Compact KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="glass-floating rounded-2xl p-3.5 space-y-0.5">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-cyan-400" />
            <span>Total Vault</span>
          </span>
          <div className="text-xl sm:text-2xl font-black text-white font-mono-num">{stats.totalKeys}</div>
        </div>

        <div className="glass-floating border-emerald-500/35 rounded-2xl p-3.5 space-y-0.5">
          <span className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>Unused Available</span>
          </span>
          <div className="text-xl sm:text-2xl font-black text-emerald-400 font-mono-num">{stats.availableKeys}</div>
        </div>

        <div className="glass-floating border-blue-500/35 rounded-2xl p-3.5 space-y-0.5">
          <span className="text-[10px] font-bold text-blue-300 uppercase tracking-wider flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-blue-400" />
            <span>Auto-Removed (Sold)</span>
          </span>
          <div className="text-xl sm:text-2xl font-black text-blue-300 font-mono-num">{stats.soldKeys}</div>
        </div>

        <div
          className={`rounded-2xl p-3.5 space-y-0.5 border backdrop-blur-xl ${
            lowOrOutAlerts.length > 0
              ? 'bg-amber-950/35 border-amber-500/45'
              : 'glass-floating'
          }`}
        >
          <span className="text-[10px] font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
            <span>Need Restock</span>
          </span>
          <div className="text-xl sm:text-2xl font-black text-amber-300 font-mono-num">{lowOrOutAlerts.length}</div>
        </div>
      </div>

      {/* Low Stock Quick Jump Strip */}
      {lowOrOutAlerts.length > 0 && (
        <div className="bg-amber-950/20 border border-amber-500/35 rounded-2xl p-3.5 space-y-2">
          <div className="text-[11px] font-black text-amber-200 uppercase tracking-wider flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
            <span>Out / Low Durations (Tap to Open Duration Stock Box)</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {lowOrOutAlerts.slice(0, 10).map((alert) => {
              const isOut = alert.stockHealth === 'OUT_OF_STOCK';
              return (
                <button
                  key={`${alert.gameId}-${alert.packageId}`}
                  type="button"
                  onClick={() => {
                    handleSelectProduct(alert.gameId);
                    setSelectedPackageId(alert.packageId);
                    setVaultTab('STOCK_BOX');
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold cursor-pointer transition-colors ${
                    isOut
                      ? 'bg-rose-950/50 hover:bg-rose-900/60 border-rose-500/40 text-rose-200'
                      : 'bg-amber-950/50 hover:bg-amber-900/60 border-amber-500/40 text-amber-200'
                  }`}
                >
                  <span>{alert.gameName}</span>
                  <span className="opacity-70">·</span>
                  <span className="text-cyan-300">{alert.duration}</span>
                  <span className="font-mono">({alert.available})</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Global Cross-Product Key Finder */}
      <div className="glass-panel rounded-2xl p-3.5 space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-cyan-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={globalKeyQuery}
            onChange={(e) => setGlobalKeyQuery(e.target.value)}
            placeholder="Global Vault Finder: paste any Key Code, Order ID, or Customer Email across all panels..."
            className="w-full pl-10 pr-8 py-2 rounded-xl bg-[#070B16]/90 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
          />
          {globalKeyQuery && (
            <button
              type="button"
              onClick={() => setGlobalKeyQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              aria-label="Clear global key search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {globalKeyQuery.trim().length >= 2 && (
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {globalKeyMatches.length === 0 ? (
              <p className="text-[11px] text-slate-500 px-1">No matching license keys found in vault.</p>
            ) : (
              globalKeyMatches.map((match) => (
                <button
                  key={`gk-${match.id}`}
                  type="button"
                  onClick={() => {
                    handleSelectProduct(match.gameId);
                    if (match.packageId) setSelectedPackageId(match.packageId);
                    setVaultTab(match.status === 'DELIVERED' ? 'SOLD_HISTORY' : 'STOCK_BOX');
                    if (match.status === 'DELIVERED') setSearchQuery(match.keyCode);
                    setGlobalKeyQuery('');
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl bg-[#090d1a] hover:bg-[#111936] border border-slate-800 hover:border-cyan-500/40 flex flex-wrap items-center justify-between gap-2 text-[11px] cursor-pointer transition-colors"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-cyan-300">{match.keyCode}</span>
                    <span className="text-slate-400 ml-2">
                      {match.gameId} · {match.duration}
                      {match.orderId ? ` · ${match.orderId}` : ''}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                      match.status === 'AVAILABLE'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-blue-500/20 text-blue-300'
                    }`}
                  >
                    {match.status}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* STEP 1: SELECT PRODUCT & STEP 2: SELECT DURATION */}
      <div className="glass-floating rounded-3xl p-4 sm:p-5 space-y-4">
        <div>
          <label className="block text-[11px] font-black text-cyan-300 uppercase tracking-wider mb-2">
            1. Select Panel / Product
          </label>
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
            {keyProducts.map((prod) => {
              const isSelected = activeProduct?.id === prod.id;
              const avail = productAvailTotalMap[prod.id] || 0;
              return (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => handleSelectProduct(prod.id)}
                  className={`shrink-0 px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-[0_0_12px_rgba(0,240,255,0.2)]'
                      : 'bg-[#090c16] border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span className="truncate max-w-[150px]">{prod.name}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-black ${
                      avail > 0
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {avail}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Duration Tabs */}
        {activeProduct && (
          <div className="pt-3 border-t border-slate-800/80">
            <label className="block text-[11px] font-black text-emerald-300 uppercase tracking-wider mb-2">
              2. Select Duration Stock Box ({activeProduct.name})
            </label>
            <div className="flex flex-wrap gap-2">
              {(activeProduct.packages || []).map((pkg) => {
                const durLabel = pkg.duration || pkg.name;
                const durAvailCount = getAvailableKeysForDuration(
                  keyStock,
                  activeProduct.id,
                  pkg.id,
                  durLabel
                ).length;
                const isActive = activePackage?.id === pkg.id;

                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => {
                      setSelectedPackageId(pkg.id);
                      setIsDirty(false);
                    }}
                    className={`px-3 py-2 rounded-xl border text-xs font-extrabold flex items-center gap-2 transition-all cursor-pointer ${
                      isActive
                        ? 'bg-emerald-500/20 border-emerald-400 text-white shadow-md'
                        : 'bg-[#090c16] border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <span>{durLabel}</span>
                    <span
                      className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-black ${
                        durAvailCount > 3
                          ? 'bg-emerald-500/25 text-emerald-300'
                          : durAvailCount > 0
                          ? 'bg-amber-500/25 text-amber-300'
                          : 'bg-rose-500/25 text-rose-300'
                      }`}
                    >
                      {durAvailCount} Keys
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Mode Switcher: Live Multi-Line Duration Box vs Sold Key History */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setVaultTab('STOCK_BOX')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer border transition-colors ${
            vaultTab === 'STOCK_BOX'
              ? 'bg-cyan-600 border-cyan-400 text-white shadow-md'
              : 'bg-[#101426] border-slate-800 text-slate-400 hover:text-white'
          }`}
        >
          Live Multi-Line Stock Box ({scopedAvailableKeys.length} Unused)
        </button>
        <button
          type="button"
          onClick={() => setVaultTab('SOLD_HISTORY')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer border transition-colors ${
            vaultTab === 'SOLD_HISTORY'
              ? 'bg-blue-600 border-blue-400 text-white shadow-md'
              : 'bg-[#101426] border-slate-800 text-slate-400 hover:text-white'
          }`}
        >
          Sold / Delivered Audit ({soldKeysForScope.length})
        </button>
      </div>

      {vaultTab === 'STOCK_BOX' && activeProduct && activePackage && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          {/* LEFT / TOP: SINGLE LARGE MULTI-LINE KEY STOCK BOX */}
          <div className="lg:col-span-3 glass-floating border-emerald-500/35 rounded-3xl p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  <span>
                    {activeProduct.name} — {activeDurationLabel} Stock Box
                  </span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Paste 10, 20, or 50+ keys (1 key per line). Sold keys automatically vanish from this box.
                </p>
              </div>
              <span className="self-start sm:self-auto px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-mono text-xs font-black">
                {scopedAvailableKeys.length} Unused Live
              </span>
            </div>

            {/* Live Editable Textarea Box */}
            <textarea
              rows={10}
              value={boxText}
              onChange={(e) => {
                setBoxText(e.target.value);
                setIsDirty(true);
              }}
              placeholder={`Paste unused ${activeDurationLabel} keys here (one key per line):\n2XE-1H-9941-AAA1\n2XE-1H-8821-BBB2\n2XE-1H-7731-CCC3`}
              className="w-full p-3.5 rounded-2xl bg-[#070a13] border border-slate-700 font-mono text-xs text-emerald-300 placeholder-slate-600 focus:outline-none focus:border-emerald-400 leading-relaxed"
            />

            {/* Diff Preview & Action Buttons */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                  {boxDiff.cleanEditorLines.length} line(s)
                </span>
                {boxDiff.toAddCodes.length > 0 && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                    +{boxDiff.toAddCodes.length} new
                  </span>
                )}
                {boxDiff.toRemoveItems.length > 0 && (
                  <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300">
                    -{boxDiff.toRemoveItems.length} remove
                  </span>
                )}
                {boxDiff.skippedDeliveredDuplicates.length > 0 && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                    {boxDiff.skippedDeliveredDuplicates.length} sold skipped
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isDirty && (
                  <button
                    type="button"
                    onClick={() => {
                      setBoxText(scopedAvailableKeys.map((k) => k.keyCode).join('\n'));
                      setIsDirty(false);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                  >
                    Reset
                  </button>
                )}

                <button
                  type="button"
                  disabled={
                    isSavingBox ||
                    (boxDiff.toAddCodes.length === 0 && boxDiff.toRemoveItems.length === 0)
                  }
                  onClick={handleSaveStockBox}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 shadow-lg cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSavingBox ? 'Saving...' : 'Save & Sync Key Box'}</span>
                </button>
              </div>
            </div>

            {/* Quick Append Bar (to quickly paste batch without editing existing lines) */}
            <form
              onSubmit={handleQuickAppendKeys}
              className="mt-2 pt-3 border-t border-slate-800 space-y-2"
            >
              <label className="block text-[11px] font-bold text-cyan-300">
                Quick Append Batch Keys to {activeDurationLabel} (Never Overwrites Existing):
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <textarea
                  rows={2}
                  placeholder="Paste extra keys here to append immediately..."
                  value={quickPasteText}
                  onChange={(e) => setQuickPasteText(e.target.value)}
                  className="flex-1 p-2.5 rounded-xl bg-[#070a13] border border-slate-700 font-mono text-xs text-cyan-300 placeholder-slate-600 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={!quickPasteText.trim()}
                  className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Append Keys</span>
                </button>
              </div>
            </form>
          </div>

          {/* RIGHT / BOTTOM: INDIVIDUAL UNUSED KEYS INSPECTOR (COPY / EDIT / DELETE) */}
          <div className="lg:col-span-2 glass-floating rounded-3xl p-4 sm:p-5 flex flex-col max-h-[600px]">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-xs font-black text-white uppercase tracking-wider">
                  Unused Keys ({scopedAvailableKeys.length})
                </h3>
                <p className="text-[10px] text-slate-400">
                  Only unsold keys for {activeDurationLabel}
                </p>
              </div>
              {scopedAvailableKeys.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(
                      scopedAvailableKeys.map((k) => k.keyCode).join('\n')
                    );
                    toast.success('Copied All', {
                      description: `Copied ${scopedAvailableKeys.length} unused ${activeDurationLabel} key(s).`
                    });
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copy All</span>
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto pt-3 space-y-2 pr-1">
              {scopedAvailableKeys.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  <Key className="w-8 h-8 text-slate-700 mx-auto mb-2" />
                  <p className="font-bold text-slate-300">0 Keys in {activeDurationLabel}</p>
                  <p className="mt-1">Paste keys in the Stock Box on the left to restock.</p>
                </div>
              ) : (
                scopedAvailableKeys.map((k, idx) => {
                  const isEditing = editingKeyId === k.id;
                  return (
                    <div
                      key={k.id}
                      className="p-2.5 rounded-xl bg-[#070a13] border border-slate-800 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editingKeyValue}
                              onChange={(e) => setEditingKeyValue(e.target.value)}
                              className="w-full px-2 py-1 rounded bg-[#101426] border border-cyan-400 font-mono text-xs text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await updateUnusedKeyCode(k.id, editingKeyValue);
                                if (ok) setEditingKeyId(null);
                              }}
                              className="p-1 rounded bg-emerald-600 text-white cursor-pointer"
                              title="Save key edit"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingKeyId(null)}
                              className="p-1 rounded bg-slate-700 text-slate-200 cursor-pointer"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[10px] font-mono text-slate-500 shrink-0">
                              #{idx + 1}
                            </span>
                            <span className="font-mono text-xs font-bold text-emerald-300 truncate">
                              {k.keyCode}
                            </span>
                          </div>
                        )}
                      </div>

                      {!isEditing && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopy(k.id, k.keyCode)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-800 cursor-pointer"
                            title="Copy key"
                          >
                            {copiedKeyId === k.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingKeyId(k.id);
                              setEditingKeyValue(k.keyCode);
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-slate-800 cursor-pointer"
                            title="Edit unused key"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                type: 'DELETE_KEY',
                                keyId: k.id,
                                keyCode: k.keyCode,
                              })
                            }
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                            title="Delete key"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* SOLD / DELIVERED KEYS AUDIT HISTORY */}
      {vaultTab === 'SOLD_HISTORY' && (
        <div className="glass-floating rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-xs font-black text-blue-300 uppercase tracking-wider">
              Sold / Auto-Removed Keys ({activeProduct?.name || 'All'}) — {soldKeysForScope.length}
            </h3>
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search sold key, #order, UID, email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          {soldKeysForScope.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              No sold keys recorded for this product yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
              {soldKeysForScope.map((k) => {
                const hwidState = k.hwidStatus || (k.hwid ? 'BOUND' : 'UNBOUND');
                const validity = formatRemainingValidity(k.expiresAt);
                return (
                  <div
                    key={k.id}
                    className="p-3 rounded-2xl bg-[#090c16] border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-[10px] font-black">
                          SOLD
                        </span>
                        <span className="font-mono font-bold text-white break-all">{k.keyCode}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300 text-[10px] font-bold">
                          {k.duration}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border flex items-center gap-1 ${
                            hwidState === 'BLOCKED'
                              ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                              : hwidState === 'BOUND'
                              ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}
                        >
                          <Cpu className="w-2.5 h-2.5" />
                          <span>{hwidState}</span>
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-400 mt-1 flex flex-wrap items-center gap-x-2.5">
                        {k.orderId && <span>Order: <strong className="text-white">{k.orderId}</strong></span>}
                        {k.customerEmail && <span>Buyer: <strong className="text-slate-200">{k.customerEmail}</strong></span>}
                        {k.expiresAt && (
                          <span className={`inline-flex items-center gap-1 font-bold ${validity.expired ? 'text-rose-400' : 'text-amber-300'}`}>
                            <Clock className="w-2.5 h-2.5" /> {validity.text}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setHwidModalKeyId(k.id);
                          setHwidInputVal(k.hwid || '');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Cpu className="w-3 h-3" />
                        <span>{k.hwid ? 'Edit HWID' : 'Bind HWID'}</span>
                      </button>
                      {k.hwidStatus !== 'UNBOUND' && (
                        <button
                          type="button"
                          onClick={() => updateKeyHwidAction(k.id, 'RESET')}
                          className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reset</span>
                        </button>
                      )}
                      {k.hwidStatus !== 'BLOCKED' && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({
                              type: 'BLOCK_HWID',
                              keyId: k.id,
                              keyCode: k.keyCode,
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Ban className="w-3 h-3" />
                          <span>Block</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Manual Bind HWID Modal */}
      {hwidModalKeyId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await updateKeyHwidAction(hwidModalKeyId, 'BIND', hwidInputVal);
              setHwidModalKeyId(null);
              setHwidInputVal('');
            }}
            className="bg-[#101426] border border-cyan-500/40 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Cpu className="w-4 h-4 text-cyan-400" />
                <span>Bind Device Hardware ID (HWID)</span>
              </h3>
              <button
                type="button"
                onClick={() => setHwidModalKeyId(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Device HWID String</label>
              <input
                type="text"
                required
                placeholder="e.g. HWID-94A2F0-88C1"
                value={hwidInputVal}
                onChange={(e) => setHwidInputVal(e.target.value.toUpperCase())}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 font-mono text-cyan-300 focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setHwidModalKeyId(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer"
              >
                Lock Key to HWID
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Destructive Action Confirmation Modal */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="glass-floating border-rose-500/45 rounded-3xl p-6 max-w-md w-full space-y-4 text-xs animate-gaming-enter">
            <div className="flex items-center gap-2.5 text-rose-300">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
              <h3 className="text-base font-black text-white">
                {confirmAction.type === 'SAVE_BOX_REMOVAL'
                  ? 'Confirm Stock Box Removal'
                  : confirmAction.type === 'DELETE_KEY'
                  ? 'Delete Unused License Key?'
                  : 'Block License Key HWID?'}
              </h3>
            </div>

            <p className="text-slate-300 leading-relaxed">
              {confirmAction.type === 'SAVE_BOX_REMOVAL' ? (
                <>
                  Saving this box will permanently remove{' '}
                  <strong className="text-rose-300">{confirmAction.removeCount} unused key(s)</strong>
                  {confirmAction.addCount > 0 ? (
                    <>
                      {' '}and add <strong className="text-emerald-300">{confirmAction.addCount} new key(s)</strong>
                    </>
                  ) : null}
                  . Delivered keys remain safely audited.
                </>
              ) : confirmAction.type === 'DELETE_KEY' ? (
                <>
                  Remove unused key <strong className="font-mono text-white">{confirmAction.keyCode}</strong> from stock? This cannot be undone.
                </>
              ) : (
                <>
                  Block license key <strong className="font-mono text-white">{confirmAction.keyCode}</strong>? The customer will no longer be able to activate or use it.
                </>
              )}
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const action = confirmAction;
                  setConfirmAction(null);
                  if (action.type === 'SAVE_BOX_REMOVAL') {
                    await executeSaveStockBox();
                  } else if (action.type === 'DELETE_KEY') {
                    await deleteKey(action.keyId);
                  } else if (action.type === 'BLOCK_HWID') {
                    await updateKeyHwidAction(action.keyId, 'BLOCK');
                  }
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
              >
                Confirm Action
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
