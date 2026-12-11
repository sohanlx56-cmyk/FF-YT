import React, { useState, useEffect } from 'react';
import { useOrder } from '../../context/OrderContext';
import { useAuth } from '../../context/AuthContext';
import { useAdmin } from '../../context/AdminContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  Copy,
  Check,
  Send,
  Key,
  Lock,
  Cpu,
  Clock,
  Download,
  BookOpen,
  ShieldCheck,
  Ban,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Sparkles
} from 'lucide-react';
import { toast } from 'sonner';
import { getOrGenerateDeviceHwid, formatRemainingValidity } from '../../utils/hwidHelper';
import { formatKeyValidityProgress } from '../../utils/gamingPlatformHelpers';
import { openAiSpecialist } from '../../services/aiAssistantClient';

interface MyKeysPageProps {
  onRenewProduct?: (gameId: string) => void;
}

export const MyKeysPage: React.FC<MyKeysPageProps> = ({ onRenewProduct }) => {
  const { digitalKeys, isLoadingData, activateKeyDeviceHwid } = useOrder();
  const { user, isAuthenticated } = useAuth();
  const { products } = useAdmin();
  const { language } = useLanguage();

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deviceHwid] = useState<string>(() => getOrGenerateDeviceHwid());
  const [hwidOverrides, setHwidOverrides] = useState<Record<string, string>>({});
  const [bindingId, setBindingId] = useState<string | null>(null);
  const [openGuideIds, setOpenGuideIds] = useState<Record<string, boolean>>({});
  const [keyFilter, setKeyFilter] = useState<'all' | 'unbound' | 'bound' | 'expired'>('all');
  const [, setTick] = useState(0);

  // Live countdown ticker every 30s
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  const handleCopy = (id: string, code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    toast.success('License Key Copied!', {
      description: `Copied ${code} to clipboard.`
    });
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (!isAuthenticated || !user) {
    return (
      <div className="py-12 max-w-md mx-auto px-4 text-center">
        <div className="glass-floating rounded-3xl p-8 space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-black text-white">Sign In to Access My Codes</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Digital license keys are strictly protected per customer account. Log in with your Gmail or account to reveal your keys.
          </p>
        </div>
      </div>
    );
  }

  const myKeys = digitalKeys.filter((k) => !k.userId || k.userId === user.uid);
  const filteredKeys = myKeys.filter((k) => {
    const hwidStatus = k.hwidStatus || (k.hwid ? 'BOUND' : 'UNBOUND');
    const validity = formatRemainingValidity(k.expiresAt);
    if (keyFilter === 'unbound') return hwidStatus === 'UNBOUND' && !validity.expired;
    if (keyFilter === 'bound') return hwidStatus === 'BOUND' && !validity.expired;
    if (keyFilter === 'expired') return validity.expired || hwidStatus === 'BLOCKED';
    return true;
  });

  const handleBindDevice = async (keyId: string) => {
    const targetHwid = (hwidOverrides[keyId] || deviceHwid).trim();
    setBindingId(keyId);
    try {
      const res = await activateKeyDeviceHwid(keyId, targetHwid);
      if (!res.success && res.error) {
        toast.error('HWID Activation Failed', { description: res.error });
      }
    } finally {
      setBindingId(null);
    }
  };

  return (
    <div className="py-6 sm:py-10 max-w-3xl mx-auto px-4 sm:px-6">
      {/* Page Title */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-white">My Codes & Download Hub</h1>
          <p className="text-xs text-slate-400 mt-1">
            {language === 'bn'
              ? 'আপনার ক্রয়কৃত সকল ডিজিটাল লাইসেন্স কি, ডিভাইস HWID লক এবং ডাউনলোড হাব'
              : 'Your purchased VIP keys, device HWID security binding, and protected panel downloads'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="px-3.5 py-2 rounded-2xl glass-panel text-[11px]">
            <span className="text-slate-400 block">This Device HWID:</span>
            <span className="font-mono font-bold text-cyan-300">{deviceHwid}</span>
          </div>
          <button
            type="button"
            onClick={() =>
              openAiSpecialist({
                topic: 'buying-keys',
                prompt: 'Help me verify my purchased key status, HWID binding, or fix activation/expiry issues.',
                autoSend: true,
              })
            }
            className="btn-tactile px-3 py-2 rounded-2xl bg-[#0C2138] hover:bg-[#112D4D] border border-cyan-500/40 text-cyan-200 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#00F0FF]" />
            <span>Key & HWID AI Help</span>
          </button>
        </div>
      </div>

      {isLoadingData && myKeys.length === 0 ? (
        <div className="glass-floating rounded-3xl p-10 text-center text-xs text-slate-400">
          Syncing your encrypted keys from Firestore...
        </div>
      ) : myKeys.length === 0 ? (
        <div className="glass-floating rounded-3xl p-10 text-center">
          <div className="w-14 h-14 rounded-2xl bg-slate-800/80 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <Key className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-white">No Digital Keys Yet</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
            You haven't purchased any panels or license keys with this account yet. Once you place an order and Admin approves it, your secret keys and Download Hub unlock here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Vault Status Filter Bar */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {[
              { id: 'all' as const, label: `All Keys (${myKeys.length})` },
              { id: 'unbound' as const, label: 'Ready to Bind' },
              { id: 'bound' as const, label: 'Device Locked' },
              { id: 'expired' as const, label: 'Expired / Blocked' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setKeyFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer backdrop-blur-md ${
                  keyFilter === f.id
                    ? 'bg-[#0C243D]/90 border border-[#00F0FF] text-white shadow-[0_0_14px_rgba(0,240,255,0.2)]'
                    : 'glass-panel text-slate-300 hover:text-white hover:border-cyan-500/40'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredKeys.length === 0 ? (
            <div className="glass-floating rounded-3xl p-8 text-center text-xs text-slate-400">
              No license keys match this filter.
            </div>
          ) : (
            filteredKeys.map((item) => {
            const matchedProduct = products.find(
              (p) => p.id === item.gameId || p.name === item.gameName
            );
            const matchedPkg = matchedProduct?.packages?.find(
              (pk) => pk.id === item.packageId || pk.name === item.packageName
            );

            const resolvedDownloadUrl =
              item.downloadUrl || matchedPkg?.downloadUrl || matchedProduct?.downloadUrl;
            const resolvedSetupGuide =
              item.setupGuide ||
              matchedPkg?.setupGuide ||
              matchedProduct?.setupGuide ||
              (matchedProduct?.instructions?.length
                ? matchedProduct.instructions.join('\n')
                : undefined);

            const isApprovedCompleted = item.status === 'COMPLETED';
            const hwidStatus = item.hwidStatus || (item.hwid ? 'BOUND' : 'UNBOUND');
            const validity = formatRemainingValidity(item.expiresAt);
            const validityBar = formatKeyValidityProgress(item.activatedAt, item.expiresAt, item.duration);
            const isGuideOpen = !!openGuideIds[item.id];

            return (
              <div
                key={item.id}
                className="glass-floating hover:border-cyan-500/50 rounded-3xl p-5 sm:p-6 transition-all relative overflow-hidden space-y-4"
              >
                {/* Card Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-base sm:text-lg font-black text-white">
                      {item.orderRef}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                        validity.expired
                          ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                          : validity.urgent
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                          : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      <span>{validity.text}</span>
                    </span>
                  </div>

                  <span className="px-3 py-1 rounded-full bg-emerald-950/60 border border-emerald-500/50 text-emerald-400 text-xs font-black tracking-wider uppercase">
                    {item.status}
                  </span>
                </div>

                {/* Live Key Validity Progress Bar */}
                {item.expiresAt && (
                  <div className="space-y-1">
                    <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          validityBar.state === 'expired'
                            ? 'bg-rose-500'
                            : validityBar.state === 'urgent'
                            ? 'bg-amber-400'
                            : 'bg-gradient-to-r from-[#00D8F5] to-emerald-400'
                        }`}
                        style={{ width: `${validityBar.percentRemaining}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Card Meta Details */}
                <div className="space-y-2 text-xs sm:text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 font-semibold tracking-wider uppercase text-[11px]">
                      PRODUCT :
                    </span>
                    <span className="text-white font-bold">{item.gameName}</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 font-semibold tracking-wider uppercase text-[11px]">
                      PACKAGE :
                    </span>
                    <span className="text-white font-bold">{item.packageName}</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 font-semibold tracking-wider uppercase text-[11px]">
                      DATE :
                    </span>
                    <span className="text-slate-300 font-mono text-xs">{item.date}</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 font-semibold tracking-wider uppercase text-[11px]">
                      PRICE :
                    </span>
                    <span className="text-emerald-400 font-black text-base">৳{item.price}</span>
                  </div>
                </div>

                {/* Device Binding & License HWID Security */}
                <div className="p-4 rounded-2xl bg-[#090d1a] border border-purple-500/30 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-purple-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5" />
                      <span>Device HWID Security Lock</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                        hwidStatus === 'BLOCKED'
                          ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                          : hwidStatus === 'BOUND'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      }`}
                    >
                      {hwidStatus === 'BLOCKED'
                        ? 'BLOCKED'
                        : hwidStatus === 'BOUND'
                        ? 'DEVICE LOCKED'
                        : 'READY TO BIND'}
                    </span>
                  </div>

                  {hwidStatus === 'BLOCKED' ? (
                    <div className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-300 text-xs flex items-center gap-2">
                      <Ban className="w-4 h-4 shrink-0" />
                      <span>This license key was blocked by Admin. Contact support for help.</span>
                    </div>
                  ) : hwidStatus === 'BOUND' ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <span className="text-slate-400">
                        Bound HWID:{' '}
                        <strong className="font-mono text-cyan-300">{item.hwid}</strong>
                      </span>
                      <span className="text-[11px] text-emerald-400 flex items-center gap-1 font-semibold">
                        <ShieldCheck className="w-3.5 h-3.5" /> Protected • Need device reset? Ask Admin
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={hwidOverrides[item.id] ?? deviceHwid}
                        onChange={(e) =>
                          setHwidOverrides((prev) => ({
                            ...prev,
                            [item.id]: e.target.value.toUpperCase()
                          }))
                        }
                        placeholder="Device Hardware ID"
                        className="flex-1 px-3 py-2 rounded-xl bg-[#101426] border border-slate-700 font-mono text-xs text-cyan-300 focus:outline-none focus:border-purple-400"
                      />
                      <button
                        type="button"
                        disabled={bindingId === item.id}
                        onClick={() => handleBindDevice(item.id)}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Cpu className="w-3.5 h-3.5" />
                        <span>
                          {bindingId === item.id ? 'Activating...' : 'Bind & Activate Device'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                {/* YOUR CODE Box with Copy button */}
                <div>
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
                    YOUR CODE
                  </span>

                  <div className="flex items-center gap-2">
                    <div className="flex-1 bg-[#090d18] border border-cyan-500/50 rounded-2xl px-4 py-3 font-mono text-xs sm:text-base font-bold text-cyan-300 tracking-wider truncate shadow-inner">
                      {item.code}
                    </div>

                    <button
                      onClick={() => handleCopy(item.id, item.code)}
                      className="px-4 py-3 bg-[#0d1c24] hover:bg-[#112834] border border-emerald-500/50 text-emerald-300 font-bold text-xs sm:text-sm rounded-2xl flex items-center gap-1.5 transition-all shadow-md active:scale-95 cursor-pointer"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-400" />
                          <span>COPIED</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4 text-emerald-400" />
                          <span>COPY</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* SECURE DOWNLOAD HUB (Unlocked ONLY when purchase is COMPLETED) */}
                {isApprovedCompleted && (resolvedDownloadUrl || resolvedSetupGuide) && (
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-950/40 via-[#091220] to-[#090d1a] border border-emerald-500/40 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                        <Download className="w-4 h-4" />
                        <span>Secure Download Hub (Verified Buyer Unlocked)</span>
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {resolvedDownloadUrl && (
                        <a
                          href={resolvedDownloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 min-w-[180px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg transition-colors"
                        >
                          <Download className="w-4 h-4" />
                          <span>Download Panel / APK File</span>
                        </a>
                      )}

                      {resolvedSetupGuide && (
                        <button
                          type="button"
                          onClick={() =>
                            setOpenGuideIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                          }
                          className="py-2.5 px-4 rounded-xl bg-[#101830] hover:bg-[#162040] border border-cyan-500/40 text-cyan-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <BookOpen className="w-4 h-4" />
                          <span>Setup Guide</span>
                          {isGuideOpen ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>

                    {isGuideOpen && resolvedSetupGuide && (
                      <div className="p-3 rounded-xl bg-black/50 border border-slate-800 text-xs text-slate-300 whitespace-pre-line leading-relaxed">
                        {resolvedSetupGuide}
                      </div>
                    )}
                  </div>
                )}

                {/* Join Paid User Group & 1-Click Renew */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <a
                    href={item.telegramGroupUrl || 'https://t.me/official_2xe'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-3 px-4 rounded-2xl bg-sky-500 hover:bg-sky-400 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-sky-950/40 transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    <span>Join Paid User Group</span>
                  </a>

                  {onRenewProduct && (matchedProduct?.id || item.gameId) && (
                    <button
                      type="button"
                      onClick={() => onRenewProduct(matchedProduct?.id || item.gameId!)}
                      className="py-3 px-4 rounded-2xl bg-[#111C38] hover:bg-[#192A54] border border-cyan-500/40 text-cyan-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <RotateCcw className="w-4 h-4 text-[#00F0FF]" />
                      <span>Renew / Buy Again</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
          )}
        </div>
      )}
    </div>
  );
};
