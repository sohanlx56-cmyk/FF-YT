import React, { useState } from 'react';
import { useAdmin } from '../../context/AdminContext';
import { firebaseConfig } from '../../config/firebase';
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
  AlertTriangle
} from 'lucide-react';
import { toast } from 'sonner';

export const AdminSystemSecurity: React.FC = () => {
  const {
    siteSettings,
    updateSiteSettings,
    activityLogs,
    syncAllToCloud,
    exportDatabaseBackup,
    importDatabaseBackup
  } = useAdmin();

  const [isMaintenance, setIsMaintenance] = useState(siteSettings.isMaintenanceMode);
  const [maintenanceMsg, setMaintenanceMsg] = useState(
    siteSettings.maintenanceMessage || 'We are currently upgrading our key servers. Back online shortly!'
  );
  const [preventDuplicateTrx, setPreventDuplicateTrx] = useState(siteSettings.preventDuplicateTrx !== false);
  const [isSyncing, setIsSyncing] = useState(false);

  const currentHostname = typeof window !== 'undefined' ? window.location.hostname : '2xeshop.netlify.app';

  const handleSaveSecurity = (e: React.FormEvent) => {
    e.preventDefault();
    updateSiteSettings({
      isMaintenanceMode: isMaintenance,
      maintenanceMessage: maintenanceMsg.trim(),
      preventDuplicateTrx
    });
    toast.success('System & security rules updated live!');
  };

  const handleCloudSync = async () => {
    setIsSyncing(true);
    const res = await syncAllToCloud();
    setIsSyncing(false);
    if (res.success) {
      toast.success(`Synced ${res.syncedCount} records (Products, Settings, Payments, Coupons) to Firestore!`);
    } else {
      toast.error('Cloud sync failed. Verify you are logged in with Admin Gmail & Firestore rules allow write.');
    }
  };

  const handleDownloadBackup = () => {
    const json = exportDatabaseBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `2xeshop-backup-${new Date().toISOString().slice(0, 10)}.json`;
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

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-slate-800">
        <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-emerald-400" />
          <span>System, Google Auth & Backup</span>
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Fix mobile Google Sign-In domain whitelist, toggle maintenance mode, cloud sync & download backups.
        </p>
      </div>

      {/* 1. Google Sign-In Domain Diagnostic */}
      <div className="bg-gradient-to-br from-[#0e1930] to-[#101426] border border-cyan-500/40 rounded-3xl p-5 sm:p-6 space-y-4 text-xs shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-sm font-black text-white">Google Sign-In Authorized Domain Diagnostic</h3>
              <p className="text-[11px] text-slate-400">
                Required so customers on mobile & Netlify URLs can sign in with their own Gmail without errors
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-cyan-950 text-cyan-300 border border-cyan-500/30 font-mono text-[11px]">
            Project: {firebaseConfig.projectId}
          </span>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#090c16] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[10px] text-slate-400 uppercase font-bold block">Active Domain You Are Viewing Now:</span>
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
          <li>Click <strong>Add domain</strong> and paste <code className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300">{currentHostname}</code> (plus any other Netlify domains like <code className="px-1 py-0.5 rounded bg-slate-800">2xepanel.netlify.app</code>).</li>
          <li>Save — mobile Chrome/Safari & desktop browsers will immediately let every customer pick any Gmail on their phone!</li>
        </ol>
      </div>

      {/* 2. Maintenance & Security + Cloud Sync & Backup */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveSecurity} className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 text-xs">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
            <Wrench className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Maintenance & Anti-Fraud</h3>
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
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Firebase Cloud Sync & Backup</h3>
          </div>

          <p className="text-slate-300 leading-relaxed">
            Push all local products, theme customization, payment QR codes, and coupons directly to Cloud Firestore so every customer phone sees identical live data.
          </p>

          <button
            type="button"
            disabled={isSyncing}
            onClick={handleCloudSync}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-black flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-60"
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

      {/* 3. Live Admin Activity Audit Log */}
      <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-purple-400" />
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Recent Admin Audit Logs</h3>
          </div>
          <span className="text-[11px] text-slate-400">{activityLogs.length} events</span>
        </div>

        <div className="space-y-2 max-h-64 overflow-y-auto pr-1 text-xs">
          {activityLogs.slice(0, 20).map(log => (
            <div
              key={log.id}
              className="p-3 rounded-xl bg-[#090c16] border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
            >
              <div>
                <span className="font-bold text-cyan-300 mr-2">[{log.action}]</span>
                <span className="text-slate-200">{log.details}</span>
              </div>
              <span className="text-[10px] font-mono text-slate-500 shrink-0">
                {new Date(log.timestamp).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
