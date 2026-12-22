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

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  const handleCopy = (id: string, code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    toast.success('License Key Copied!', { description: `Copied ${code} to clipboard.` });
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (!isAuthenticated || !user) {
    return (
      <div className="py-12 max-w-md mx-auto px-4 text-center">
        <div className="bg-white border border-slate-200 shadow-sm rounded-3xl p-8 space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-black text-slate-900">Sign In to Access My Codes</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            Digital license keys are strictly protected per customer account. Log in to reveal your keys.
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
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900">My Codes & Download Hub</h1>
          <p className="text-xs text-slate-500 mt-1">
            {language === 'bn'
              ? 'আপনার ক্রয়কৃত সকল ডিজিটাল লাইসেন্স কি, ডিভাইস HWID লক এবং ডাউনলোড হাব'
              : 'Your purchased VIP keys, device HWID security binding, and protected panel downloads'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="px-3.5 py-2 rounded-2xl bg-white border border-slate-200 shadow-xs text-[11px]">
            <span className="text-slate-500 block">This Device HWID:</span>
            <span className="font-mono font-bold text-blue-700">{deviceHwid}</span>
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
            className="btn-tactile px-3 py-2 rounded-2xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Help</span>
          </button>
        </div>
      </div>

      {isLoadingData && myKeys.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center text-xs text-slate-500">
          Syncing your encrypted keys...
        </div>
      ) : myKeys.length === 0 ? (
        <div className="bg-white border border-slate-200 shadow-xs rounded-3xl p-10 text-center">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <Key className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-900">No Digital Keys Yet</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Once you purchase a panel and it is verified, your license keys and Download Hub unlock here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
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
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer border ${
                  keyFilter === f.id
                    ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredKeys.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center text-xs text-slate-500">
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
                  className="bg-white border border-slate-200 hover:border-blue-300 shadow-xs rounded-3xl p-5 sm:p-6 transition-all space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-base sm:text-lg font-black text-slate-900">
                        {item.orderRef}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                          validity.expired
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : validity.urgent
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        <span>{validity.text}</span>
                      </span>
                    </div>

                    <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-black tracking-wide uppercase">
                      {item.status}
                    </span>
                  </div>

                  {item.expiresAt && (
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          validityBar.state === 'expired'
                            ? 'bg-rose-500'
                            : validityBar.state === 'urgent'
                            ? 'bg-amber-500'
                            : 'bg-gradient-to-r from-blue-600 to-emerald-500'
                        }`}
                        style={{ width: `${validityBar.percentRemaining}%` }}
                      />
                    </div>
                  )}

                  <div className="space-y-2 text-xs sm:text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-semibold uppercase text-[11px]">PRODUCT :</span>
                      <span className="text-slate-900 font-bold">{item.gameName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-semibold uppercase text-[11px]">PACKAGE :</span>
                      <span className="text-slate-900 font-bold">{item.packageName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-semibold uppercase text-[11px]">DATE :</span>
                      <span className="text-slate-700 font-mono text-xs">{item.date}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-semibold uppercase text-[11px]">PRICE :</span>
                      <span className="text-emerald-700 font-black text-base">৳{item.price}</span>
                    </div>
                  </div>

                  {/* HWID Security */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                        <Cpu className="w-3.5 h-3.5 text-blue-600" />
                        <span>Device HWID Security Lock</span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                          hwidStatus === 'BLOCKED'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : hwidStatus === 'BOUND'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {hwidStatus === 'BLOCKED' ? 'BLOCKED' : hwidStatus === 'BOUND' ? 'DEVICE LOCKED' : 'READY TO BIND'}
                      </span>
                    </div>

                    {hwidStatus === 'BLOCKED' ? (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                        <Ban className="w-4 h-4 shrink-0" />
                        <span>This license key was blocked by Admin. Contact support for help.</span>
                      </div>
                    ) : hwidStatus === 'BOUND' ? (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <span className="text-slate-600">
                          Bound HWID: <strong className="font-mono text-blue-700">{item.hwid}</strong>
                        </span>
                        <span className="text-[11px] text-emerald-700 flex items-center gap-1 font-semibold">
                          <ShieldCheck className="w-3.5 h-3.5" /> Protected • Need reset? Ask Admin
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
                          className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-300 font-mono text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                        />
                        <button
                          type="button"
                          disabled={bindingId === item.id}
                          onClick={() => handleBindDevice(item.id)}
                          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Cpu className="w-3.5 h-3.5" />
                          <span>{bindingId === item.id ? 'Activating...' : 'Bind & Activate'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* YOUR CODE Box */}
                  <div>
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
                      YOUR CODE
                    </span>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3 font-mono text-xs sm:text-base font-bold text-emerald-800 tracking-wider truncate">
                        {item.code}
                      </div>
                      <button
                        onClick={() => handleCopy(item.id, item.code)}
                        className="px-4 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm rounded-2xl flex items-center gap-1.5 transition-all shadow-xs active:scale-95 cursor-pointer"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="w-4 h-4" />
                            <span>COPIED</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" />
                            <span>COPY</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Download Hub */}
                  {isApprovedCompleted && (resolvedDownloadUrl || resolvedSetupGuide) && (
                    <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200 space-y-3">
                      <span className="text-[11px] font-black text-blue-800 uppercase tracking-wider flex items-center gap-1.5">
                        <Download className="w-4 h-4" />
                        <span>Secure Download Hub (Verified Buyer)</span>
                      </span>

                      <div className="flex flex-wrap gap-2">
                        {resolvedDownloadUrl && (
                          <a
                            href={resolvedDownloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 min-w-[180px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-colors"
                          >
                            <Download className="w-4 h-4" />
                            <span>Download Panel / APK</span>
                          </a>
                        )}

                        {resolvedSetupGuide && (
                          <button
                            type="button"
                            onClick={() =>
                              setOpenGuideIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                            }
                            className="py-2.5 px-4 rounded-xl bg-white hover:bg-slate-50 border border-blue-200 text-blue-700 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                          >
                            <BookOpen className="w-4 h-4" />
                            <span>Setup Guide</span>
                            {isGuideOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        )}
                      </div>

                      {isGuideOpen && resolvedSetupGuide && (
                        <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                          {resolvedSetupGuide}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Telegram & Renew */}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <a
                      href={item.telegramGroupUrl || 'https://t.me/official_2xe'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-3 px-4 rounded-2xl bg-sky-500 hover:bg-sky-600 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-colors"
                    >
                      <Send className="w-4 h-4" />
                      <span>Join Paid User Group</span>
                    </a>

                    {onRenewProduct && (matchedProduct?.id || item.gameId) && (
                      <button
                        type="button"
                        onClick={() => onRenewProduct(matchedProduct?.id || item.gameId!)}
                        className="py-3 px-4 rounded-2xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <RotateCcw className="w-4 h-4" />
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
