import React, { useCallback, useEffect, useState } from 'react';
import {
  HardDrive,
  RefreshCw,
  Search,
  UploadCloud,
  Trash2,
  ExternalLink,
  LogOut,
  FileText,
  AlertTriangle,
  CheckCircle2,
  FolderOpen
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { useOrder } from '../../context/OrderContext';
import {
  clearDriveToken,
  connectGoogleDrive,
  deleteDriveFile,
  getCachedDriveEmail,
  getCachedDriveToken,
  listDriveFiles,
  uploadJsonBackupToDrive,
  type DriveFileItem
} from '../../services/googleDriveService';

function formatBytes(sizeStr?: string): string {
  const bytes = Number(sizeStr || 0);
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export const AdminGoogleDriveManager: React.FC = () => {
  const { products, siteSettings, customPages } = useAdmin();
  const { showToast } = useOrder();

  const [accessToken, setAccessToken] = useState<string | null>(() => getCachedDriveToken());
  const [accountEmail, setAccountEmail] = useState<string>(() => getCachedDriveEmail() || '');
  const [isConnecting, setIsConnecting] = useState(false);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DriveFileItem | null>(null);

  const loadFiles = useCallback(async (token: string, query = '') => {
    setIsLoadingFiles(true);
    setErrorMsg(null);
    try {
      const items = await listDriveFiles(token, query);
      setFiles(items);
    } catch (err: any) {
      if (err?.status === 401 || err?.status === 403) {
        setAccessToken(null);
        setFiles([]);
      }
      setErrorMsg(err?.message || 'Could not load files from Google Drive.');
    } finally {
      setIsLoadingFiles(false);
    }
  }, []);

  useEffect(() => {
    if (accessToken) {
      loadFiles(accessToken);
    }
  }, [accessToken, loadFiles]);

  const handleConnect = async () => {
    setIsConnecting(true);
    setErrorMsg(null);
    try {
      const result = await connectGoogleDrive();
      setAccessToken(result.accessToken);
      setAccountEmail(result.email);
      showToast('success', 'Google Drive Connected', `Connected to ${result.email || 'Google Drive'}.`);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMsg('Google sign-in popup was closed before completing connection. Please try again.');
      } else {
        setErrorMsg(err?.message || 'Failed to connect Google Drive. Please allow pop-ups and try again.');
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = () => {
    clearDriveToken();
    setAccessToken(null);
    setAccountEmail('');
    setFiles([]);
    setErrorMsg(null);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (accessToken) {
      loadFiles(accessToken, searchQuery);
    }
  };

  const handleBackupStore = async () => {
    if (!accessToken) return;
    setIsBackingUp(true);
    setErrorMsg(null);
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const fileName = `ff-yt-shop-backup-${stamp}.json`;
      const backupPayload = {
        app: 'FF YT SHOP',
        exportedAt: new Date().toISOString(),
        counts: {
          products: products.length,
          categories: siteSettings.categories?.length || 0,
          pages: customPages.length
        },
        categories: siteSettings.categories || [],
        products: products.map((p) => ({
          ...p,
          // Keep backup compact and skip giant inline data URIs if present
          image: typeof p.image === 'string' && p.image.startsWith('data:') ? '' : p.image
        })),
        pages: customPages,
        siteSettings: {
          brandPrefix: siteSettings.brandPrefix,
          brandHighlight: siteSettings.brandHighlight,
          telegramGroupUrl: siteSettings.telegramGroupUrl,
          whatsappGroupUrl: siteSettings.whatsappGroupUrl,
          whatsappNumber: siteSettings.whatsappNumber
        }
      };

      const uploaded = await uploadJsonBackupToDrive(accessToken, fileName, backupPayload);
      showToast('success', 'Backup Saved', `Saved "${uploaded.name}" to your Google Drive.`);
      await loadFiles(accessToken, searchQuery);
    } catch (err: any) {
      if (err?.status === 401 || err?.status === 403) {
        setAccessToken(null);
        setFiles([]);
      }
      setErrorMsg(err?.message || 'Backup upload failed.');
    } finally {
      setIsBackingUp(false);
    }
  };

  const confirmDelete = async () => {
    if (!accessToken || !pendingDelete) return;
    setIsDeleting(true);
    setErrorMsg(null);
    try {
      await deleteDriveFile(accessToken, pendingDelete.id);
      showToast('success', 'File Deleted', `Deleted "${pendingDelete.name}" from Google Drive.`);
      setPendingDelete(null);
      await loadFiles(accessToken, searchQuery);
    } catch (err: any) {
      if (err?.status === 401 || err?.status === 403) {
        setAccessToken(null);
        setFiles([]);
        setPendingDelete(null);
      }
      setErrorMsg(err?.message || 'Failed to delete file from Google Drive.');
    } finally {
      setIsDeleting(false);
    }
  };

  if (!accessToken) {
    return (
      <div className="max-w-2xl mx-auto py-8">
        <div className="bg-[#0D1326] border border-slate-800 rounded-3xl p-8 text-center shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-blue-600/20 via-cyan-500/20 to-emerald-500/20 border border-cyan-500/30 flex items-center justify-center mx-auto mb-5">
            <HardDrive className="w-8 h-8 text-cyan-400" />
          </div>
          <h2 className="text-xl font-black text-white mb-2">Connect Google Drive</h2>
          <p className="text-sm text-slate-300 leading-relaxed max-w-md mx-auto mb-6">
            Sign in with Google to browse your Drive files, save timestamped JSON backups of your FF YT SHOP catalog, and manage stored backups safely. Access is kept in memory for this session only.
          </p>

          {errorMsg && (
            <div className="mb-5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2 text-left">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleConnect}
            disabled={isConnecting}
            className="inline-flex items-center justify-center gap-3 px-6 py-3 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm border border-slate-300 shadow-lg transition-all cursor-pointer disabled:opacity-60"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-5 h-5 shrink-0">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            <span>{isConnecting ? 'Connecting...' : 'Sign in with Google'}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#0D1326] border border-slate-800 rounded-3xl p-5">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <HardDrive className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              Google Drive Backups
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
                <CheckCircle2 className="w-3 h-3" /> Connected
              </span>
            </h2>
            <p className="text-xs text-slate-400 font-mono">{accountEmail || 'Authorized Google Account'}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleBackupStore}
            disabled={isBackingUp}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-bold shadow-lg cursor-pointer disabled:opacity-60"
          >
            <UploadCloud className={`w-4 h-4 ${isBackingUp ? 'animate-pulse' : ''}`} />
            <span>{isBackingUp ? 'Saving Backup...' : 'Save Catalog Backup'}</span>
          </button>

          <button
            type="button"
            onClick={handleDisconnect}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Disconnect</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => loadFiles(accessToken, searchQuery)}
            className="px-3 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 font-bold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      <div className="bg-[#0D1326] border border-slate-800 rounded-3xl p-5 space-y-4">
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Google Drive files by name..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#070B17] border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>
          <button
            type="submit"
            disabled={isLoadingFiles}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingFiles ? 'animate-spin' : ''}`} />
            <span>{isLoadingFiles ? 'Loading...' : 'Search / Refresh'}</span>
          </button>
        </form>

        {isLoadingFiles ? (
          <div className="space-y-2.5 py-2">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-14 rounded-2xl bg-slate-800/50 animate-pulse" />
            ))}
          </div>
        ) : files.length === 0 ? (
          <div className="py-12 text-center">
            <FolderOpen className="w-10 h-10 text-slate-600 mx-auto mb-3" />
            <p className="text-sm font-bold text-slate-300">No Drive files found</p>
            <p className="text-xs text-slate-500 mt-1">
              Click &ldquo;Save Catalog Backup&rdquo; above to create your first backup in Google Drive.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80 border border-slate-800/80 rounded-2xl overflow-hidden">
            {files.map((file) => (
              <div
                key={file.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 bg-[#090E1D] hover:bg-[#111830] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 text-cyan-400" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{file.name}</p>
                    <p className="text-[11px] text-slate-400 font-mono">
                      {formatBytes(file.size)} • Modified {formatDate(file.modifiedTime)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {file.webViewLink && (
                    <a
                      href={file.webViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setPendingDelete(file)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => !isDeleting && setPendingDelete(null)}
        >
          <div
            className="w-full max-w-md bg-[#0D1326] border border-rose-500/40 rounded-3xl p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <h3 className="text-base font-black text-white">Delete Drive File?</h3>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  Are you sure you want to permanently delete <span className="font-bold text-white">&ldquo;{pendingDelete.name}&rdquo;</span> from your Google Drive? This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setPendingDelete(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
