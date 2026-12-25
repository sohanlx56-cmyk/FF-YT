import React, { useEffect, useState } from 'react';
import { useAdmin } from '../../context/AdminContext';
import { firebaseConfig } from '../../config/firebase';
import { normalizeOrigin } from '../../utils/adminOtpHelpers';
import {
  ShieldCheck,
  Copy,
  Wrench,
  CloudUpload,
  Download,
  Upload,
  Activity,
  Lock,
  ExternalLink,
  AlertTriangle,
  Globe,
  CheckCircle2,
  XCircle,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';

interface HealthChecklist {
  telegramOtpConfigured: boolean;
  adminOriginLocked: boolean;
  firebaseAdminConfigured: boolean;
  payhubConfigured: boolean;
  geminiConfigured: boolean;
}

export const AdminSystemSecurity: React.FC = () => {
  const {
    siteSettings,
    updateSiteSettings,
    activityLogs,
    syncAllToCloud,
    exportDatabaseBackup,
    importDatabaseBackup,
  } = useAdmin();

  const [isMaintenance, setIsMaintenance] = useState(siteSettings.isMaintenanceMode);
  const [maintenanceMsg, setMaintenanceMsg] = useState(
    siteSettings.maintenanceMessage || 'We are currently upgrading our key servers. Back online shortly!'
  );
  const [preventDuplicateTrx, setPreventDuplicateTrx] = useState(
    siteSettings.preventDuplicateTrx !== false
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [health, setHealth] = useState<HealthChecklist | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(false);

  const currentHostname =
    typeof window !== 'undefined' ? window.location.hostname : 'ffytshop.app';
  const currentOrigin =
    typeof window !== 'undefined' ? normalizeOrigin(window.location.origin) : '';
  const lockedOrigin = normalizeOrigin(siteSettings.lockedAdminOrigin);
  const isLockedToThisSite = Boolean(lockedOrigin && lockedOrigin === currentOrigin);

  const checkServerHealth = async () => {
    setLoadingHealth(true);
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        const data = (await res.json()) as Partial<HealthChecklist>;
        setHealth({
          telegramOtpConfigured: Boolean(data.telegramOtpConfigured),
          adminOriginLocked: Boolean(data.adminOriginLocked),
          firebaseAdminConfigured: Boolean(data.firebaseAdminConfigured),
          payhubConfigured: Boolean(data.payhubConfigured),
          geminiConfigured: Boolean(data.geminiConfigured),
        });
      }
    } catch {
      setHealth(null);
    } finally {
      setLoadingHealth(false);
    }
  };

  useEffect(() => {
    checkServerHealth();
  }, []);

  const handleSaveSecurity = (e: React.FormEvent) => {
    e.preventDefault();
    updateSiteSettings({
      isMaintenanceMode: isMaintenance,
      maintenanceMessage: maintenanceMsg.trim(),
      preventDuplicateTrx,
    });
    toast.success('System & security rules updated live!');
  };

  const handleLockToCurrentOrigin = () => {
    if (!currentOrigin) return;
    updateSiteSettings({ lockedAdminOrigin: currentOrigin });
    toast.success(`Admin locked strictly to ${currentOrigin}!`);
  };

  const handleClearOriginLock = () => {
    updateSiteSettings({ lockedAdminOrigin: '' });
    toast.success('Admin URL lock cleared.');
  };

  const handleCloudSync = async () => {
    setIsSyncing(true);
    const res = await syncAllToCloud();
    setIsSyncing(false);
    if (res.success) {
      toast.success(`Synced ${res.syncedCount} records to Firestore Cloud!`);
    } else {
      toast.error('Cloud sync failed. Verify you are signed in with the owner Gmail.');
    }
  };

  const handleDownloadBackup = () => {
    const json = exportDatabaseBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ffyt-shop-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Database backup downloaded!');
  };

  const handleRestoreBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = importDatabaseBackup(reader.result as string);
      if (ok) {
        toast.success('Backup restored! Click "Sync Everything to Cloud" to push to Firestore.');
      } else {
        toast.error('Invalid backup JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const readinessItems = [
    {
      label: 'Telegram Bot 1-Min OTP',
      ok: Boolean(health?.telegramOtpConfigured),
      hint: 'Add TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID in Vercel Environment Variables',
    },
    {
      label: 'Server Official URL Lock',
      ok: Boolean(health?.adminOriginLocked),
      hint: `Add ALLOWED_ADMIN_ORIGIN="${currentOrigin}" in Vercel Environment Variables to hard-block old links`,
    },
    {
      label: 'Firebase Admin SDK',
      ok: Boolean(health?.firebaseAdminConfigured),
      hint: 'Optional: FIREBASE_SERVICE_ACCOUNT_JSON for instant auto-delivery & auto-refund',
    },
    {
      label: 'PayHub UPI Auto Gateway',
      ok: Boolean(health?.payhubConfigured),
      hint: 'Add PAYHUB_KEY in Vercel Environment Variables for automatic INR checkout',
    },
    {
      label: 'Support Assistant AI',
      ok: Boolean(health?.geminiConfigured),
      hint: 'Add GEMINI_API_KEY in Vercel Environment Variables for live help replies',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-slate-800">
        <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-emerald-400" />
          <span>Security Center, Domain Lock &amp; Backups</span>
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Lock Admin updates strictly to this website link, inspect live 2FA/security readiness, sync cloud data &amp; manage backups.
        </p>
      </div>

      {/* 1. Live Production Security Checklist */}
      <div className="bg-[#0E1324] border border-red-500/35 rounded-3xl p-5 sm:p-6 space-y-4 text-xs shadow-xl">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-sm font-black text-white">Live Security &amp; Readiness Checklist</h3>
              <p className="text-[11px] text-slate-400">
                Real-time server check (shows active status only — never exposes secret values)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={checkServerHealth}
            disabled={loadingHealth}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingHealth ? 'animate-spin' : ''}`} />
            <span>Re-check</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {readinessItems.map((item) => (
            <div
              key={item.label}
              className={`p-3.5 rounded-2xl border flex items-start gap-3 ${
                item.ok
                  ? 'bg-emerald-950/30 border-emerald-500/35'
                  : 'bg-[#090c16] border-amber-500/30'
              }`}
            >
              {item.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5">
                <p className="font-bold text-white flex items-center gap-2">
                  <span>{item.label}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-black ${
                      item.ok
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {item.ok ? 'ACTIVE' : 'SETUP NEEDED'}
                  </span>
                </p>
                <p className="text-[11px] text-slate-400">{item.hint}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Official Domain Lock (Anti-Old-Link Guard) */}
      <div className="bg-gradient-to-br from-[#1A0D12] to-[#101426] border border-red-500/40 rounded-3xl p-5 sm:p-6 space-y-4 text-xs shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Globe className="w-5 h-5 text-red-400" />
            <div>
              <h3 className="text-sm font-black text-white">Official Website Lock (Block Old Links)</h3>
              <p className="text-[11px] text-slate-400">
                Warns &amp; blocks Admin OTP requests coming from older or cloned website URLs
              </p>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-lg border font-black text-[10px] uppercase ${
              isLockedToThisSite
                ? 'bg-emerald-950 text-emerald-300 border-emerald-500/40'
                : 'bg-amber-950 text-amber-300 border-amber-500/40'
            }`}
          >
            {isLockedToThisSite ? 'LOCKED TO THIS URL' : lockedOrigin ? 'LOCKED ELSEWHERE' : 'UNLOCKED'}
          </span>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#090c16] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <span className="text-[10px] text-slate-400 uppercase font-bold block">
              Current Active Link:
            </span>
            <span className="text-sm font-mono font-black text-amber-300 break-all">
              {currentOrigin}
            </span>
            {lockedOrigin && (
              <p className="text-[11px] text-slate-400">
                Locked Official URL:{' '}
                <span className="font-mono text-emerald-300">{lockedOrigin}</span>
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleLockToCurrentOrigin}
              className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Lock to This URL</span>
            </button>
            {lockedOrigin && (
              <button
                type="button"
                onClick={handleClearOriginLock}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold cursor-pointer"
              >
                Clear Lock
              </button>
            )}
          </div>
        </div>

        <p className="text-[11px] text-slate-300 leading-relaxed">
          For permanent server-level blocking of old links, also add{' '}
          <code className="px-1.5 py-0.5 rounded bg-black/50 text-emerald-300 font-mono">
            ALLOWED_ADMIN_ORIGIN={currentOrigin}
          </code>{' '}
          in Vercel → Settings → Environment Variables, and remove old domains inside Firebase Console → Authentication → Settings → Authorized domains.
        </p>
      </div>

      {/* 3. Google Sign-In Domain Diagnostic */}
      <div className="bg-gradient-to-br from-[#0e1930] to-[#101426] border border-cyan-500/40 rounded-3xl p-5 sm:p-6 space-y-4 text-xs shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-sm font-black text-white">Google Sign-In Authorized Domain Diagnostic</h3>
              <p className="text-[11px] text-slate-400">
                Required so customers &amp; Admin can sign in with any Gmail on this domain
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-cyan-950 text-cyan-300 border border-cyan-500/30 font-mono text-[11px]">
            Project: {firebaseConfig.projectId}
          </span>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#090c16] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[10px] text-slate-400 uppercase font-bold block">Active Domain:</span>
            <span className="text-base font-mono font-black text-cyan-300">{currentHostname}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(currentHostname);
                toast.success(`Copied domain: ${currentHostname}`);
              }}
              className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Domain</span>
            </button>
            <a
              href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center gap-1.5"
            >
              <span>Open Firebase Console</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-300 leading-relaxed">
          <li>Open Firebase Console → <strong>Authentication</strong> → <strong>Settings</strong> → <strong>Authorized domains</strong>.</li>
          <li>Click <strong>Add domain</strong> and add <code className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300">{currentHostname}</code>, and delete any old links you no longer use.</li>
          <li>Save — mobile &amp; desktop users can immediately sign in with Google.</li>
        </ol>
      </div>

      {/* 4. Maintenance & Security + Cloud Sync & Backup */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveSecurity} className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 text-xs">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
            <Wrench className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Maintenance &amp; Anti-Fraud</h3>
          </div>

          <div
            onClick={() => setIsMaintenance(!isMaintenance)}
            className={`p-3.5 rounded-2xl border flex items-center justify-between cursor-pointer ${
              isMaintenance ? 'bg-amber-950/30 border-amber-500/40' : 'bg-[#090c16] border-slate-800'
            }`}
          >
            <div>
              <p className="font-bold text-white">Storefront Maintenance Mode</p>
              <p className="text-[11px] text-slate-400">Temporarily pauses customer orders with upgrade notice</p>
            </div>
            <span className={`px-3 py-1 rounded-lg font-black text-[10px] ${isMaintenance ? 'bg-amber-500 text-black' : 'bg-slate-800 text-slate-400'}`}>
              {isMaintenance ? 'ACTIVE' : 'LIVE STORE'}
            </span>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Maintenance Message</label>
            <textarea
              rows={2}
              value={maintenanceMsg}
              onChange={(e) => setMaintenanceMsg(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white"
            />
          </div>

          <div
            onClick={() => setPreventDuplicateTrx(!preventDuplicateTrx)}
            className={`p-3.5 rounded-2xl border flex items-center justify-between cursor-pointer ${
              preventDuplicateTrx ? 'bg-emerald-950/20 border-emerald-500/30' : 'bg-[#090c16] border-slate-800'
            }`}
          >
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-400" />
              <div>
                <p className="font-bold text-white">Duplicate Transaction Guard</p>
                <p className="text-[11px] text-slate-400">Blocks submitting the same TrxID multiple times</p>
              </div>
            </div>
            <span className={`px-3 py-1 rounded-lg font-black text-[10px] ${preventDuplicateTrx ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>
              {preventDuplicateTrx ? 'ON' : 'OFF'}
            </span>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer"
          >
            Save Security Settings
          </button>
        </form>

        {/* Cloud Sync & JSON Backup */}
        <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 text-xs">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
            <CloudUpload className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Firebase Cloud Sync &amp; Backup</h3>
          </div>

          <p className="text-slate-300 leading-relaxed">
            Push all local products, theme customization, payment QR codes, and coupons directly to Cloud Firestore so every customer device sees identical live data.
          </p>

          <button
            type="button"
            disabled={isSyncing}
            onClick={handleCloudSync}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-red-600 to-amber-500 hover:from-red-500 hover:to-amber-400 text-white font-black flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-60"
          >
            <CloudUpload className="w-4 h-4" />
            <span>{isSyncing ? 'Syncing to Firestore...' : '1-Click Sync Everything to Firestore Cloud'}</span>
          </button>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="py-2.5 px-3 rounded-xl bg-[#090c16] hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>Export Backup</span>
            </button>

            <label className="py-2.5 px-3 rounded-xl bg-[#090c16] hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold flex items-center justify-center gap-1.5 cursor-pointer">
              <Upload className="w-4 h-4 text-purple-400" />
              <span>Restore JSON</span>
              <input type="file" accept="application/json" className="hidden" onChange={handleRestoreBackup} />
            </label>
          </div>
        </div>
      </div>

      {/* 5. Live Admin Activity Audit Log */}
      <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-purple-400" />
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Recent Admin Audit Logs</h3>
          </div>
          <span className="text-[11px] text-slate-400">{activityLogs.length} events</span>
        </div>

        <div className="space-y-2 max-h-64 overflow-y-auto pr-1 text-xs">
          {activityLogs.slice(0, 20).map((log) => (
            <div
              key={log.id}
              className="p-3 rounded-xl bg-[#090c16] border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
            >
              <div>
                <span className="font-bold text-amber-300 mr-2">[{log.action}]</span>
                <span className="text-slate-200">{log.details}</span>
              </div>
              <span className="text-[10px] font-mono text-slate-500 shrink-0">
                {new Date(log.timestamp).toLocaleString()}
              </span>
            </div>
          ))}
          {activityLogs.length === 0 && (
            <p className="text-center text-slate-500 py-4">No audit events recorded yet.</p>
          )}
        </div>
      </div>
    </div>
  );
};
