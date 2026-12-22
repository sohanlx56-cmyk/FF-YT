import React, { useEffect, useState } from 'react';
import {
  Webhook,
  Plus,
  Edit3,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  KeyRound,
  Link2,
  Activity,
  X,
  Zap,
  Server,
  Clock,
  Info,
  Power,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAdmin } from '../../context/AdminContext';
import { auth } from '../../config/firebase';
import type { SupplierApiAuthType, SupplierApiProvider } from '../../types';
import { maskApiKey, validateSupplierUrl, isValidSupplierEnvVarName } from '../../utils/supplierApiHelpers';

interface ApiPreset {
  id: string;
  label: string;
  authType: SupplierApiAuthType;
  authKeyName: string;
  httpMethod: 'POST' | 'GET';
  contentType: 'json' | 'form';
  orderEndpointPlaceholder?: string;
  requestBodyTemplate: string;
  responseKeyPath: string;
  balancePath: string;
}

const API_PRESETS: ApiPreset[] = [
  {
    id: 'licencedashboard_form',
    label: 'LicenceDashboard / PHP Form API (X-API-Token)',
    authType: 'header',
    authKeyName: 'X-API-Token',
    httpMethod: 'POST',
    contentType: 'form',
    orderEndpointPlaceholder: 'https://licencedashboard.store/api/v1/generate_key.php',
    requestBodyTemplate: 'product_id={product_code}&quantity={quantity}',
    responseKeyPath: 'key',
    balancePath: 'balance',
  },
  {
    id: 'bearer_json',
    label: 'Bearer Token (REST JSON)',
    authType: 'bearer',
    authKeyName: 'Authorization',
    httpMethod: 'POST',
    contentType: 'json',
    requestBodyTemplate:
      '{"product":"{product_code}","duration":"{duration}","quantity":{quantity},"order_id":"{order_id}"}',
    responseKeyPath: 'data.key',
    balancePath: 'data.balance',
  },
  {
    id: 'header_xapikey',
    label: 'X-API-Key Header (JSON)',
    authType: 'header',
    authKeyName: 'X-API-Key',
    httpMethod: 'POST',
    contentType: 'json',
    requestBodyTemplate:
      '{"product_code":"{product_code}","duration":"{duration}","qty":{quantity},"reference":"{order_id}"}',
    responseKeyPath: 'key',
    balancePath: 'balance',
  },
  {
    id: 'body_apikey',
    label: 'JSON Body api_key (PHP Panel Bot)',
    authType: 'body',
    authKeyName: 'api_key',
    httpMethod: 'POST',
    contentType: 'json',
    requestBodyTemplate:
      '{"api_key":"{api_key}","game":"{product_code}","duration":"{duration}","quantity":{quantity},"order_id":"{order_id}"}',
    responseKeyPath: 'license_key',
    balancePath: 'balance',
  },
  {
    id: 'query_get',
    label: 'GET Query Param (?api_key=...)',
    authType: 'query',
    authKeyName: 'api_key',
    httpMethod: 'GET',
    contentType: 'json',
    requestBodyTemplate: '',
    responseKeyPath: 'key',
    balancePath: 'balance',
  },
];

export const AdminSupplierApiManager: React.FC = () => {
  const { supplierApis, supplierLogs, products, saveSupplierApi, deleteSupplierApi } = useAdmin();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [orderEndpoint, setOrderEndpoint] = useState('');
  const [balanceEndpoint, setBalanceEndpoint] = useState('');
  const [httpMethod, setHttpMethod] = useState<'POST' | 'GET'>('POST');
  const [contentType, setContentType] = useState<'json' | 'form'>('form');
  const [authType, setAuthType] = useState<SupplierApiAuthType>('header');
  const [authKeyName, setAuthKeyName] = useState('X-API-Token');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [apiKeyEnvVar, setApiKeyEnvVar] = useState('');
  const [requestBodyTemplate, setRequestBodyTemplate] = useState(API_PRESETS[0].requestBodyTemplate);
  const [responseKeyPath, setResponseKeyPath] = useState('key');
  const [balancePath, setBalancePath] = useState('data.balance');
  const [customHeadersJson, setCustomHeadersJson] = useState('');
  const [notes, setNotes] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    id: string;
    ok: boolean;
    message: string;
    preview?: string;
    balance?: string | number;
    latencyMs?: number;
  } | null>(null);

  const [serverStatus, setServerStatus] = useState<{
    loaded: boolean;
    configuredEnvVars: string[];
    hasFirebaseServiceAccount: boolean;
  }>({ loaded: false, configuredEnvVars: [], hasFirebaseServiceAccount: false });

  useEffect(() => {
    let active = true;
    const loadEnvStatus = async () => {
      try {
        const token = await auth?.currentUser?.getIdToken();
        if (!token) return;
        const res = await fetch('/api/supplier/env-status', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = await res.json();
        if (active && data?.ok) {
          setServerStatus({
            loaded: true,
            configuredEnvVars: Array.isArray(data.configuredEnvVars) ? data.configuredEnvVars : [],
            hasFirebaseServiceAccount: Boolean(data.hasFirebaseServiceAccount),
          });
        }
      } catch {
        // Silent fallback in offline preview
      }
    };
    loadEnvStatus();
    return () => {
      active = false;
    };
  }, []);

  const linkedPackagesCount = (providerId: string) =>
    products.reduce(
      (sum, p) =>
        sum +
        (p.packages || []).filter(
          (pkg) => pkg.fulfillmentMode === 'supplier_api' && pkg.supplierApiId === providerId
        ).length,
      0
    );

  const openCreateModal = () => {
    setEditingId(null);
    setName('');
    setBaseUrl('');
    setOrderEndpoint('');
    setBalanceEndpoint('');
    setHttpMethod('POST');
    setContentType('form');
    setAuthType('header');
    setAuthKeyName('X-API-Token');
    setApiKeyInput('');
    setApiKeyEnvVar('');
    setRequestBodyTemplate(API_PRESETS[0].requestBodyTemplate);
    setResponseKeyPath('key');
    setBalancePath('balance');
    setCustomHeadersJson('');
    setNotes('');
    setEnabled(true);
    setIsModalOpen(true);
  };

  const openEditModal = (prov: SupplierApiProvider) => {
    setEditingId(prov.id);
    setName(prov.name);
    setBaseUrl(prov.baseUrl || '');
    setOrderEndpoint(prov.orderEndpoint || '');
    setBalanceEndpoint(prov.balanceEndpoint || '');
    setHttpMethod(prov.httpMethod || 'POST');
    setContentType(prov.contentType === 'form' ? 'form' : 'json');
    setAuthType(prov.authType || 'bearer');
    setAuthKeyName(prov.authKeyName || 'Authorization');
    setApiKeyInput(''); // Never prefill raw secret into editable input
    setApiKeyEnvVar(prov.apiKeyEnvVar || '');
    setRequestBodyTemplate(prov.requestBodyTemplate || API_PRESETS[0].requestBodyTemplate);
    setResponseKeyPath(prov.responseKeyPath || 'data.key');
    setBalancePath(prov.balancePath || 'data.balance');
    setCustomHeadersJson(prov.customHeadersJson || '');
    setNotes(prov.notes || '');
    setEnabled(prov.enabled !== false);
    setIsModalOpen(true);
  };

  const applyPreset = (preset: ApiPreset) => {
    setAuthType(preset.authType);
    setAuthKeyName(preset.authKeyName);
    setHttpMethod(preset.httpMethod);
    setContentType(preset.contentType);
    if (preset.orderEndpointPlaceholder && !orderEndpoint.trim()) {
      setOrderEndpoint(preset.orderEndpointPlaceholder);
    }
    setRequestBodyTemplate(preset.requestBodyTemplate);
    setResponseKeyPath(preset.responseKeyPath);
    setBalancePath(preset.balancePath);
    toast.info(`Preset applied: ${preset.label}`);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Please enter a provider name (e.g. Rezz x Mod API).');
      return;
    }

    const endpointCheck = validateSupplierUrl(orderEndpoint || baseUrl);
    if (!endpointCheck.valid) {
      toast.error('Invalid Order Endpoint URL', { description: endpointCheck.error });
      return;
    }

    if (balanceEndpoint.trim()) {
      const balCheck = validateSupplierUrl(balanceEndpoint);
      if (!balCheck.valid) {
        toast.error('Invalid Balance Endpoint URL', { description: balCheck.error });
        return;
      }
    }

    if (apiKeyEnvVar.trim() && !isValidSupplierEnvVarName(apiKeyEnvVar)) {
      toast.error('Invalid Secret Variable Name', {
        description: 'Must start with SUPPLIER_ and use UPPERCASE letters, numbers, or underscores.',
      });
      return;
    }

    if (customHeadersJson.trim()) {
      try {
        const parsed = JSON.parse(customHeadersJson);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('Must be a JSON object');
        }
      } catch {
        toast.error('Custom Headers must be valid JSON object, e.g. {"X-Client":"2xe"}');
        return;
      }
    }

    const existing = editingId ? supplierApis.find((p) => p.id === editingId) : undefined;
    const providerId =
      editingId ||
      `sup-${name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 24)}-${Date.now().toString().slice(-4)}`;

    const trimmedKey = apiKeyInput.trim();
    const resolvedKeyToStore = trimmedKey || existing?.apiKey || undefined;
    const maskedPreview = trimmedKey
      ? maskApiKey(trimmedKey)
      : existing?.maskedKeyPreview || (apiKeyEnvVar.trim() ? `ENV:${apiKeyEnvVar.trim()}` : undefined);

    setIsSaving(true);
    try {
      const ok = await saveSupplierApi({
        id: providerId,
        name: name.trim(),
        baseUrl: (baseUrl.trim() || endpointCheck.normalizedUrl || '').replace(/\/+$/, ''),
        orderEndpoint: endpointCheck.normalizedUrl!,
        balanceEndpoint: balanceEndpoint.trim() || undefined,
        httpMethod,
        contentType,
        authType,
        authKeyName: authKeyName.trim() || (authType === 'bearer' ? 'Authorization' : 'X-API-Token'),
        apiKey: resolvedKeyToStore,
        apiKeyEnvVar: apiKeyEnvVar.trim() || undefined,
        maskedKeyPreview: maskedPreview,
        requestBodyTemplate: httpMethod === 'POST' ? requestBodyTemplate.trim() : '',
        responseKeyPath: responseKeyPath.trim() || 'data.key',
        balancePath: balancePath.trim() || undefined,
        customHeadersJson: customHeadersJson.trim() || undefined,
        enabled,
        notes: notes.trim() || undefined,
        createdAt: existing?.createdAt || new Date().toISOString(),
      });
      if (ok) {
        setIsModalOpen(false);
        setApiKeyInput('');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestProvider = async (prov: SupplierApiProvider, checkBalance = false) => {
    setTestingId(`${prov.id}-${checkBalance ? 'bal' : 'test'}`);
    setTestResult(null);
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) {
        toast.error('Please sign in with your Admin Google account to test API connections.');
        return;
      }

      const res = await fetch('/api/supplier/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          provider: prov,
          apiKey: prov.apiKey,
          checkBalance,
        }),
      });
      const data = await res.json();

      setTestResult({
        id: prov.id,
        ok: Boolean(data.ok),
        message: data.ok
          ? checkBalance && data.balance !== undefined
            ? `Connected! Reseller Balance: ${data.balance}`
            : `Connected (HTTP ${data.httpStatus || 200}) in ${data.latencyMs || 0}ms`
          : data.error || `Connection failed (HTTP ${data.httpStatus || res.status})`,
        preview: data.preview,
        balance: data.balance,
        latencyMs: data.latencyMs,
      });

      await saveSupplierApi({
        ...prov,
        lastTestStatus: data.ok ? 'SUCCESS' : 'FAILED',
        lastTestMessage: data.ok
          ? checkBalance && data.balance !== undefined
            ? `Balance: ${data.balance}`
            : `HTTP ${data.httpStatus || 200} (${data.latencyMs || 0}ms)`
          : (data.error || 'Failed').slice(0, 160),
        lastTestedAt: new Date().toISOString(),
      });

      if (data.ok) {
        toast.success('Supplier API Connected', {
          description:
            data.balance !== undefined
              ? `Live Balance: ${data.balance}`
              : `Responded in ${data.latencyMs || 0}ms`,
        });
      } else {
        toast.error('API Test Failed', { description: data.error || 'Check endpoint & API key.' });
      }
    } catch (err: any) {
      toast.error('Network Error', { description: err?.message || 'Unable to reach server test route.' });
    } finally {
      setTestingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
            <Webhook className="w-6 h-6 text-[#00F0FF]" />
            <span>API Auto-Buy &amp; Reseller Bots</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Connect external panel reseller site APIs so customer purchases automatically fetch &amp; deliver fresh license keys.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="btn-tactile px-4 py-2.5 rounded-2xl bg-[#00C4E2] hover:bg-[#22E4FF] text-[#03121E] font-black text-xs flex items-center justify-center gap-1.5 shadow-[0_4px_20px_rgba(0,196,226,0.35)] cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Supplier API</span>
        </button>
      </div>

      {/* Quick Bengali + English Setup Guide */}
      <div className="glass-floating cyber-rim-glow rounded-3xl p-4 sm:p-5 border-cyan-500/30 space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-[#00F0FF] flex items-center justify-center shrink-0">
            <Info className="w-4.5 h-4.5" />
          </div>
          <div className="space-y-1.5 text-xs">
            <h3 className="font-bold text-white">
              কীভাবে রিসেলার বট / সাপ্লায়ার সাইটের API যুক্ত করবেন (Quick Setup Guide)
            </h3>
            <ol className="list-decimal list-inside text-slate-300 space-y-1 leading-relaxed">
              <li>
                যে সেলার থেকে প্যানেল নেন, তার সাইট থেকে <strong className="text-cyan-300">API Endpoint URL</strong>, <strong className="text-cyan-300">API Key</strong>, আর কোন <strong className="text-cyan-300">Product/Duration Code</strong> পাঠাতে হবে তা নিন।
              </li>
              <li>
                উপরের <strong className="text-white">Add Supplier API</strong> বাটনে ক্লিক করে URL ও Key সেভ করুন এবং <strong className="text-emerald-300">Test Connection</strong> দিয়ে চেক করুন।
              </li>
              <li>
                এরপর <strong className="text-white">Products &amp; Packages → Edit Duration</strong> এ গিয়ে <em>Fulfillment Source</em> এ <strong className="text-[#00F0FF]">Auto-Buy via Supplier API</strong> সিলেক্ট করে দিন।
              </li>
            </ol>
          </div>
        </div>

        {/* Server Readiness Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-800/80 text-[11px]">
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#070B16]/85 border border-slate-800">
            <span className="text-slate-400 flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-cyan-400" />
              <span>Server Secret Vault</span>
            </span>
            <span
              className={`font-bold ${
                serverStatus.configuredEnvVars.length > 0 ? 'text-emerald-400' : 'text-amber-300'
              }`}
            >
              {serverStatus.configuredEnvVars.length > 0
                ? `${serverStatus.configuredEnvVars.length} SUPPLIER_* Key(s)`
                : 'Optional (0 Env Keys)'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#070B16]/85 border border-slate-800">
            <span className="text-slate-400 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Auto Customer API Mode</span>
            </span>
            <span
              className={`font-bold ${
                serverStatus.hasFirebaseServiceAccount ? 'text-emerald-400' : 'text-amber-300'
              }`}
            >
              {serverStatus.hasFirebaseServiceAccount ? 'Ready (Server Verified)' : 'Needs FIREBASE_SERVICE_ACCOUNT_JSON'}
            </span>
          </div>
        </div>

        {serverStatus.loaded && !serverStatus.hasFirebaseServiceAccount && (
          <p className="text-[11px] text-amber-200/90 bg-amber-950/35 border border-amber-500/35 rounded-xl px-3 py-2 leading-relaxed">
            <strong>Notice:</strong> You can save and test supplier APIs right now. For 24/7 automatic buyer-side API key generation on wallet orders, add <code className="text-amber-300 font-mono">FIREBASE_SERVICE_ACCOUNT_JSON</code> in your server Secrets so the backend can securely read hidden supplier keys without exposing them to customers.
          </p>
        )}
      </div>

      {/* Configured Providers Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
            Connected Supplier APIs ({supplierApis.length})
          </h3>
          {serverStatus.configuredEnvVars.length > 0 && (
            <span className="text-[11px] text-emerald-300 font-mono">
              Env Secrets: {serverStatus.configuredEnvVars.join(', ')}
            </span>
          )}
        </div>

        {supplierApis.length === 0 ? (
          <div className="glass-floating rounded-3xl p-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-[#00F0FF] flex items-center justify-center mx-auto">
              <KeyRound className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-bold text-white">No Supplier APIs Connected Yet</h4>
            <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
              Add your panel seller&apos;s API Endpoint URL &amp; API Key here. Once linked to a duration package (1 Hour, 2 Hours, 1 Day), orders can automatically buy fresh keys directly from your reseller bot.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="btn-tactile px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer"
            >
              + Connect First Supplier API
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {supplierApis.map((prov) => {
              const linkedCount = linkedPackagesCount(prov.id);
              const activeResult = testResult?.id === prov.id ? testResult : null;

              return (
                <div
                  key={prov.id}
                  className={`glass-floating rounded-3xl p-5 space-y-4 border transition-all ${
                    prov.enabled ? 'border-cyan-500/30' : 'border-slate-800 opacity-75'
                  }`}
                >
                  {/* Card Top */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm sm:text-base font-black text-white truncate">
                          {prov.name}
                        </h4>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                            prov.enabled
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                              : 'bg-slate-800 text-slate-400 border border-slate-700'
                          }`}
                        >
                          {prov.enabled ? 'ACTIVE' : 'PAUSED'}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-300 border border-cyan-500/25 text-[10px] font-mono">
                          {prov.httpMethod} · {(prov.contentType || 'json').toUpperCase()} · {prov.authType.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 font-mono truncate mt-1">
                        {prov.orderEndpoint}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => saveSupplierApi({ ...prov, enabled: !prov.enabled })}
                      title={prov.enabled ? 'Pause Provider' : 'Enable Provider'}
                      className={`p-2 rounded-xl border cursor-pointer transition-colors ${
                        prov.enabled
                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300 hover:bg-rose-950/50 hover:text-rose-300'
                          : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-emerald-300'
                      }`}
                    >
                      <Power className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Key / Mapping Summary */}
                  <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                    <div className="p-2.5 rounded-xl bg-[#070B16]/85 border border-slate-800">
                      <span className="text-slate-500 block text-[10px] uppercase font-bold">API Key Status</span>
                      <span className="text-cyan-300 font-mono font-bold truncate block">
                        {prov.apiKeyEnvVar
                          ? `ENV: ${prov.apiKeyEnvVar}`
                          : prov.maskedKeyPreview || (prov.apiKey ? maskApiKey(prov.apiKey) : 'Not Set')}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#070B16]/85 border border-slate-800">
                      <span className="text-slate-500 block text-[10px] uppercase font-bold">Linked Packages</span>
                      <span className="text-white font-bold flex items-center gap-1">
                        <Link2 className="w-3.5 h-3.5 text-[#00F0FF]" />
                        <span>{linkedCount} Duration Plan{linkedCount === 1 ? '' : 's'}</span>
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#070B16]/85 border border-slate-800">
                      <span className="text-slate-500 block text-[10px] uppercase font-bold">Key JSON Path</span>
                      <span className="text-slate-200 font-mono">{prov.responseKeyPath || 'data.key'}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#070B16]/85 border border-slate-800">
                      <span className="text-slate-500 block text-[10px] uppercase font-bold">Last Test</span>
                      <span
                        className={`font-bold ${
                          prov.lastTestStatus === 'SUCCESS'
                            ? 'text-emerald-400'
                            : prov.lastTestStatus === 'FAILED'
                            ? 'text-rose-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {prov.lastTestMessage || 'Not tested yet'}
                      </span>
                    </div>
                  </div>

                  {/* Live Test Result Banner */}
                  {activeResult && (
                    <div
                      className={`p-3 rounded-xl border text-[11px] space-y-1 ${
                        activeResult.ok
                          ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
                          : 'bg-rose-950/35 border-rose-500/40 text-rose-200'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-bold">
                        {activeResult.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        )}
                        <span>{activeResult.message}</span>
                      </div>
                      {activeResult.preview && (
                        <pre className="text-[10px] font-mono bg-black/50 p-2 rounded-lg overflow-x-auto text-slate-300 max-h-24">
                          {activeResult.preview}
                        </pre>
                      )}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={testingId === `${prov.id}-test`}
                        onClick={() => handleTestProvider(prov, false)}
                        className="btn-tactile px-3 py-1.5 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-500/40 text-cyan-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${testingId === `${prov.id}-test` ? 'animate-spin' : ''}`}
                        />
                        <span>Test API</span>
                      </button>

                      {prov.balanceEndpoint && (
                        <button
                          type="button"
                          disabled={testingId === `${prov.id}-bal`}
                          onClick={() => handleTestProvider(prov, true)}
                          className="btn-tactile px-3 py-1.5 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/30 border border-emerald-500/35 text-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Zap className="w-3.5 h-3.5" />
                          <span>Balance</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(prov)}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Delete supplier API "${prov.name}"?`)) {
                            deleteSupplierApi(prov.id);
                          }
                        }}
                        className="p-1.5 rounded-xl bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/30 text-rose-300 cursor-pointer"
                        title="Delete provider"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recent API Auto-Buy Logs */}
      <div className="glass-floating rounded-3xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#00F0FF]" />
            <span>Recent Supplier API Logs ({supplierLogs.length})</span>
          </h3>
          <span className="text-[10px] text-slate-500">API Keys are always masked</span>
        </div>

        {supplierLogs.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            No supplier API requests logged yet. Test a connection or fulfill an order to view live logs.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px] min-w-[600px]">
              <thead className="text-slate-400 border-b border-slate-800 uppercase text-[10px]">
                <tr>
                  <th className="py-2 pr-3">Time</th>
                  <th className="py-2 pr-3">Provider</th>
                  <th className="py-2 pr-3">Action</th>
                  <th className="py-2 pr-3">Order</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {supplierLogs.slice(0, 25).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-900/40">
                    <td className="py-2.5 pr-3 text-slate-400 font-mono whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-bold text-white">{log.providerName}</td>
                    <td className="py-2.5 pr-3 font-mono text-cyan-300">{log.action}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">{log.orderId || '—'}</td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                          log.status === 'SUCCESS'
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                        }`}
                      >
                        {log.status}
                        {log.httpStatus ? ` (${log.httpStatus})` : ''}
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-400 max-w-xs truncate">
                      {log.status === 'SUCCESS'
                        ? `${log.keysCount ? `${log.keysCount} key(s) · ` : ''}${log.latencyMs ?? 0}ms`
                        : log.errorMessage || 'Failed'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="glass-floating border-cyan-500/40 rounded-3xl p-6 max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-base font-black text-white">
                  {editingId ? 'Edit Supplier API Connection' : 'Add Supplier / Reseller API'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Stored strictly inside admin-only access; never sent to customer browsers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Format Presets */}
            <div className="space-y-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Quick Format Presets
              </span>
              <div className="flex flex-wrap gap-1.5">
                {API_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="px-2.5 py-1 rounded-lg bg-[#070B16] hover:bg-cyan-500/15 border border-slate-700 hover:border-cyan-400/50 text-[10px] font-bold text-slate-300 hover:text-cyan-200 cursor-pointer transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Supplier / Panel Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rezz x Mod Reseller API"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">HTTP Method</label>
                  <select
                    value={httpMethod}
                    onChange={(e) => setHttpMethod(e.target.value as 'POST' | 'GET')}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="POST">POST (Recommended)</option>
                    <option value="GET">GET (Query Params)</option>
                  </select>
                </div>
              </div>

              {httpMethod === 'POST' && (
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Request Body Format</label>
                  <select
                    value={contentType}
                    onChange={(e) => setContentType(e.target.value as 'json' | 'form')}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B16] border border-slate-700 text-cyan-200 focus:outline-none focus:border-cyan-400"
                  >
                    <option value="form">Form URL-Encoded (application/x-www-form-urlencoded — LicenceDashboard / PHP)</option>
                    <option value="json">JSON (application/json — REST API)</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Order / Buy Key Endpoint URL (HTTPS) *</label>
                <input
                  type="url"
                  required
                  placeholder="https://seller-panel.com/api/v1/order"
                  value={orderEndpoint}
                  onChange={(e) => setOrderEndpoint(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B16] border border-slate-700 text-cyan-300 font-mono focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Balance Check URL (Optional)</label>
                  <input
                    type="url"
                    placeholder="https://seller-panel.com/api/balance"
                    value={balanceEndpoint}
                    onChange={(e) => setBalanceEndpoint(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B16] border border-slate-700 text-slate-200 font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Website Base URL (Optional)</label>
                  <input
                    type="url"
                    placeholder="https://seller-panel.com"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B16] border border-slate-700 text-slate-200 font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Auth Mode</label>
                  <select
                    value={authType}
                    onChange={(e) => {
                      const next = e.target.value as SupplierApiAuthType;
                      setAuthType(next);
                      if (next === 'bearer') setAuthKeyName('Authorization');
                      if (next === 'header') setAuthKeyName('X-API-Key');
                      if (next === 'query' || next === 'body') setAuthKeyName('api_key');
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="bearer">Bearer Token Header</option>
                    <option value="header">Custom Header (X-API-Key)</option>
                    <option value="body">JSON Body Field (api_key)</option>
                    <option value="query">URL Query Param (?api_key=...)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Auth Header / Field Name</label>
                  <input
                    type="text"
                    placeholder="Authorization / X-API-Key / api_key"
                    value={authKeyName}
                    onChange={(e) => setAuthKeyName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B16] border border-slate-700 text-white font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#070B16] border border-emerald-500/30 space-y-2.5">
                <p className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Supplier API Key (Encrypted Admin-Only / Server Env)</span>
                </p>

                <div>
                  <label className="block text-slate-400 mb-1">
                    Option A (Recommended): Server Secret Variable Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. SUPPLIER_REZZ_API_KEY"
                    value={apiKeyEnvVar}
                    onChange={(e) => setApiKeyEnvVar(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 rounded-xl bg-[#0D1426] border border-slate-700 text-emerald-300 font-mono focus:outline-none focus:border-emerald-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">
                    Option B: Paste API Key Directly {editingId ? '(Leave blank to keep saved key)' : ''}
                  </label>
                  <input
                    type="password"
                    autoComplete="off"
                    placeholder={editingId ? '•••••••• (Saved — enter new to replace)' : 'Paste seller API key here'}
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#0D1426] border border-slate-700 text-white font-mono focus:outline-none focus:border-emerald-400"
                  />
                </div>
              </div>

              {httpMethod === 'POST' && (
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    {contentType === 'form'
                      ? 'Form Body Template (application/x-www-form-urlencoded)'
                      : 'JSON Request Template'}
                  </label>
                  <textarea
                    rows={3}
                    placeholder={
                      contentType === 'form'
                        ? 'product_id={product_code}&quantity={quantity}'
                        : '{"product":"{product_code}","quantity":{quantity}}'
                    }
                    value={requestBodyTemplate}
                    onChange={(e) => setRequestBodyTemplate(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#070B16] border border-slate-700 text-cyan-200 font-mono text-[11px] focus:outline-none focus:border-cyan-400"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Use <code className="text-cyan-300">{'{product_code}'}</code> for each duration&apos;s Product ID (e.g. 1 Hour = <code className="text-white">483829</code>, 2 Hours = <code className="text-white">483830</code> set inside Products &amp; Packages). Also supports <code className="text-slate-300">{'{quantity}'}</code>, <code className="text-slate-300">{'{duration}'}</code>, <code className="text-slate-300">{'{order_id}'}</code>.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Response Key JSON Path</label>
                  <input
                    type="text"
                    placeholder="data.key or key or keys.0"
                    value={responseKeyPath}
                    onChange={(e) => setResponseKeyPath(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#070B16] border border-slate-700 text-white font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Balance JSON Path (Optional)</label>
                  <input
                    type="text"
                    placeholder="data.balance or balance"
                    value={balancePath}
                    onChange={(e) => setBalancePath(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#070B16] border border-slate-700 text-white font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Custom Extra Headers JSON (Optional)</label>
                <input
                  type="text"
                  placeholder='{"X-Reseller-Id":"2xe"}'
                  value={customHeadersJson}
                  onChange={(e) => setCustomHeadersJson(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#070B16] border border-slate-700 text-slate-200 font-mono focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Internal Notes (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Seller Telegram @... — 1h code is 1H"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#070B16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="rounded border-slate-600"
                />
                <span>Enable this supplier API for automatic key fulfillment</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn-tactile px-5 py-2.5 rounded-xl bg-[#00C4E2] hover:bg-[#22E4FF] text-[#03121E] font-black cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'Saving...' : editingId ? 'Update Supplier API' : 'Save Supplier API'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
