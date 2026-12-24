import React, { useMemo, useState } from 'react';
import {
  Webhook,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Trash2,
  Power,
  Save,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Clock,
  Activity,
  KeyRound,
  Settings2,
  Zap,
  Layers,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAdmin } from '../../context/AdminContext';
import { auth } from '../../config/firebase';
import type { SupplierApiAuthType, SupplierApiProvider, TopUpPackage } from '../../types';
import {
  isValidSupplierEnvVarName,
  maskApiKey,
  parseSupplierApiSnippet,
  validateSupplierUrl,
} from '../../utils/supplierApiHelpers';

export const AdminSupplierApiManager: React.FC = () => {
  const {
    supplierApis,
    supplierLogs,
    products,
    saveSupplierApi,
    deleteSupplierApi,
    updateProduct,
  } = useAdmin();

  // Step 1: Select product -> Step 2: Select duration package -> Step 3: Configure that exact duration
  const [selectedProductId, setSelectedProductId] = useState<string>(() => products[0]?.id || '');
  const [selectedPackageId, setSelectedPackageId] = useState<string>(
    () => products[0]?.packages?.[0]?.id || ''
  );

  // Per-selected-duration form state
  const [mode, setMode] = useState<'supplier_api' | 'local_stock'>('supplier_api');
  const [snippetText, setSnippetText] = useState('');
  const [chosenProviderId, setChosenProviderId] = useState('');
  const [manualProductCode, setManualProductCode] = useState('');
  const [customProviderName, setCustomProviderName] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Saved provider test state
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    id: string;
    ok: boolean;
    message: string;
  } | null>(null);

  // Collapsible drawers
  const [showProviders, setShowProviders] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showLogs, setShowLogs] = useState(false);

  // Advanced manual override state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [advName, setAdvName] = useState('');
  const [advEndpoint, setAdvEndpoint] = useState('');
  const [advAuthType, setAdvAuthType] = useState<SupplierApiAuthType>('header');
  const [advAuthKeyName, setAdvAuthKeyName] = useState('X-API-Token');
  const [advApiKey, setAdvApiKey] = useState('');
  const [advEnvVar, setAdvEnvVar] = useState('');
  const [advBodyTemplate, setAdvBodyTemplate] = useState('product_id={product_code}&quantity={quantity}');
  const [advContentType, setAdvContentType] = useState<'form' | 'json'>('form');
  const [advMethod, setAdvMethod] = useState<'POST' | 'GET'>('POST');
  const [advKeyPath, setAdvKeyPath] = useState('key');

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || products[0] || null,
    [products, selectedProductId]
  );

  const selectedPackage = useMemo(
    () =>
      selectedProduct?.packages.find((pkg) => pkg.id === selectedPackageId) ||
      selectedProduct?.packages[0] ||
      null,
    [selectedProduct, selectedPackageId]
  );

  // Sync active duration's saved config whenever user switches product or duration card
  React.useEffect(() => {
    if (!selectedProduct) return;
    if (!selectedProduct.packages.some((p) => p.id === selectedPackageId)) {
      setSelectedPackageId(selectedProduct.packages[0]?.id || '');
    }
  }, [selectedProduct, selectedPackageId]);

  React.useEffect(() => {
    if (!products.length) return;
    if (!selectedProductId || !products.some((p) => p.id === selectedProductId)) {
      setSelectedProductId(products[0].id);
      setSelectedPackageId(products[0].packages?.[0]?.id || '');
    }
  }, [products, selectedProductId]);

  React.useEffect(() => {
    if (!selectedPackage) return;
    const isApi = selectedPackage.fulfillmentMode === 'supplier_api' && Boolean(selectedPackage.supplierApiId);
    setMode(isApi ? 'supplier_api' : 'supplier_api');
    setChosenProviderId(selectedPackage.supplierApiId || supplierApis[0]?.id || '');
    setManualProductCode(selectedPackage.supplierProductCode || '');
    setSnippetText('');
    setCustomProviderName('');
    // If explicitly set to local_stock and has no supplierApiId, show manual mode only if user switched
    if (selectedPackage.fulfillmentMode === 'local_stock' && !selectedPackage.supplierProductCode) {
      setMode('supplier_api');
    } else if (selectedPackage.fulfillmentMode === 'local_stock') {
      setMode('local_stock');
    }
  }, [selectedPackage?.id, selectedProduct?.id]);

  const parsed = useMemo(() => {
    if (!snippetText.trim()) return null;
    return parseSupplierApiSnippet(snippetText);
  }, [snippetText]);

  const linkedProviderForSelected = useMemo(
    () =>
      selectedPackage?.supplierApiId
        ? supplierApis.find((s) => s.id === selectedPackage.supplierApiId) || null
        : null,
    [selectedPackage, supplierApis]
  );

  const effectiveProductCode = (parsed?.ok && parsed.productId) || manualProductCode.trim();

  const handleSaveSelectedDuration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct || !selectedPackage) {
      toast.error('আগে একটি প্রোডাক্ট ও ডিউরেশন সিলেক্ট করুন।');
      return;
    }

    setIsSaving(true);
    try {
      if (mode === 'local_stock') {
        const updatedPackages: TopUpPackage[] = selectedProduct.packages.map((item) =>
          item.id === selectedPackage.id
            ? {
                ...item,
                fulfillmentMode: 'local_stock',
                supplierApiId: undefined,
                supplierProductCode: undefined,
              }
            : item
        );
        updateProduct(selectedProduct.id, { packages: updatedPackages });
        toast.success(`${selectedPackage.name} আপডেট হয়েছে`, {
          description: 'এখন এটি Manual Key Stock মোডে আছে।',
        });
        return;
      }

      if (snippetText.trim() && parsed && !parsed.ok) {
        toast.error(parsed.error || 'সঠিক API কোড বা Product ID দিন।');
        return;
      }

      // Resolve which supplier provider to create/update/reuse
      const existingByUrl = parsed?.orderEndpoint
        ? supplierApis.find(
            (p) => p.orderEndpoint.replace(/\/+$/, '') === parsed.orderEndpoint!.replace(/\/+$/, '')
          )
        : undefined;
      const existingBySelect = chosenProviderId
        ? supplierApis.find((p) => p.id === chosenProviderId)
        : undefined;
      const baseProvider = existingByUrl || existingBySelect || supplierApis[0];

      if (!parsed?.orderEndpoint && !baseProvider) {
        toast.error('প্রথমবার পুরো cURL / API কোডটি পেস্ট করুন (URL ও Token সহ)।');
        return;
      }

      if (!effectiveProductCode) {
        toast.error(`${selectedPackage.name}-এর জন্য Product ID (যেমন: 128397) দিন বা cURL কোড পেস্ট করুন।`);
        return;
      }

      let providerId = baseProvider?.id || '';
      const shouldSaveProvider = Boolean(parsed?.orderEndpoint || parsed?.apiKey || !baseProvider);

      if (shouldSaveProvider) {
        providerId =
          existingByUrl?.id ||
          (parsed?.orderEndpoint && existingBySelect && parsed.orderEndpoint !== existingBySelect.orderEndpoint
            ? `sup-${(customProviderName.trim() || parsed.suggestedName || 'reseller')
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '')
                .slice(0, 20)}-${Date.now().toString().slice(-4)}`
            : baseProvider?.id ||
              `sup-${(customProviderName.trim() || parsed?.suggestedName || 'reseller')
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '')
                .slice(0, 20)}-${Date.now().toString().slice(-4)}`);

        const existingTarget = supplierApis.find((p) => p.id === providerId);
        const finalEndpoint = parsed?.orderEndpoint || existingTarget!.orderEndpoint;
        const finalKey = parsed?.apiKey || existingTarget?.apiKey || undefined;
        const masked = parsed?.apiKey
          ? maskApiKey(parsed.apiKey)
          : existingTarget?.maskedKeyPreview;

        const savedOk = await saveSupplierApi({
          id: providerId,
          name:
            customProviderName.trim() ||
            existingTarget?.name ||
            parsed?.suggestedName ||
            'Reseller API',
          baseUrl: parsed?.baseUrl || existingTarget?.baseUrl || finalEndpoint,
          orderEndpoint: finalEndpoint,
          httpMethod: parsed?.httpMethod || existingTarget?.httpMethod || 'POST',
          contentType: parsed?.contentType || existingTarget?.contentType || 'form',
          authType: parsed?.authType || existingTarget?.authType || 'header',
          authKeyName: parsed?.authKeyName || existingTarget?.authKeyName || 'X-API-Token',
          apiKey: finalKey,
          apiKeyEnvVar: existingTarget?.apiKeyEnvVar,
          maskedKeyPreview: masked,
          requestBodyTemplate:
            parsed?.requestBodyTemplate ||
            existingTarget?.requestBodyTemplate ||
            'product_id={product_code}&quantity={quantity}',
          responseKeyPath: parsed?.responseKeyPath || existingTarget?.responseKeyPath || 'key',
          balancePath: existingTarget?.balancePath || 'balance',
          enabled: true,
          createdAt: existingTarget?.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });

        if (!savedOk) return;
      }

      const updatedPackages: TopUpPackage[] = selectedProduct.packages.map((item) =>
        item.id === selectedPackage.id
          ? {
              ...item,
              fulfillmentMode: 'supplier_api',
              supplierApiId: providerId,
              supplierProductCode: effectiveProductCode,
              inStock: true,
            }
          : item
      );
      updateProduct(selectedProduct.id, { packages: updatedPackages });
      setChosenProviderId(providerId);
      setManualProductCode(effectiveProductCode);
      setSnippetText('');
      setCustomProviderName('');

      toast.success(`${selectedPackage.name} কানেক্ট হয়ে গেছে!`, {
        description: `Product ID #${effectiveProductCode} এখন অটো-বাই API-এর সাথে যুক্ত।`,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDisconnectDuration = () => {
    if (!selectedProduct || !selectedPackage) return;
    const updatedPackages: TopUpPackage[] = selectedProduct.packages.map((item) =>
      item.id === selectedPackage.id
        ? {
            ...item,
            fulfillmentMode: 'local_stock',
            supplierApiId: undefined,
            supplierProductCode: undefined,
          }
        : item
    );
    updateProduct(selectedProduct.id, { packages: updatedPackages });
    setManualProductCode('');
    setSnippetText('');
    toast.info(`${selectedPackage.name} ডিসকানেক্ট করা হয়েছে।`);
  };

  const handleTestProvider = async (prov: SupplierApiProvider) => {
    setTestingId(prov.id);
    setTestResult(null);
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) {
        toast.error('টেস্ট করতে ওপরের বার থেকে Connect Google Admin করুন।');
        return;
      }
      const res = await fetch('/api/supplier/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ provider: prov, apiKey: prov.apiKey, checkBalance: false }),
      });
      const data = await res.json();
      setTestResult({
        id: prov.id,
        ok: Boolean(data.ok),
        message: data.ok
          ? `Connected ✓ (HTTP ${data.httpStatus || 200}, ${data.latencyMs || 0}ms)`
          : data.error || `Failed (HTTP ${data.httpStatus || res.status})`,
      });
      await saveSupplierApi({
        ...prov,
        lastTestStatus: data.ok ? 'SUCCESS' : 'FAILED',
        lastTestMessage: data.ok
          ? `OK (${data.latencyMs || 0}ms)`
          : (data.error || 'Failed').slice(0, 120),
        lastTestedAt: new Date().toISOString(),
      });
      if (data.ok) toast.success('API কানেকশন সফল!');
      else toast.error('API টেস্ট ব্যর্থ হয়েছে', { description: data.error });
    } catch (err: any) {
      toast.error('সার্ভার এরর', { description: err?.message });
    } finally {
      setTestingId(null);
    }
  };

  const loadIntoAdvanced = (prov: SupplierApiProvider) => {
    setEditingId(prov.id);
    setAdvName(prov.name);
    setAdvEndpoint(prov.orderEndpoint);
    setAdvAuthType(prov.authType);
    setAdvAuthKeyName(prov.authKeyName);
    setAdvApiKey('');
    setAdvEnvVar(prov.apiKeyEnvVar || '');
    setAdvBodyTemplate(prov.requestBodyTemplate || 'product_id={product_code}&quantity={quantity}');
    setAdvContentType(prov.contentType === 'json' ? 'json' : 'form');
    setAdvMethod(prov.httpMethod || 'POST');
    setAdvKeyPath(prov.responseKeyPath || 'key');
    setShowAdvanced(true);
  };

  const handleSaveAdvanced = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateSupplierUrl(advEndpoint);
    if (!check.valid) {
      toast.error(check.error);
      return;
    }
    if (advEnvVar.trim() && !isValidSupplierEnvVarName(advEnvVar)) {
      toast.error('Env name must start with SUPPLIER_ (UPPERCASE).');
      return;
    }
    const existing = editingId ? supplierApis.find((p) => p.id === editingId) : undefined;
    const providerId = editingId || `sup-${Date.now()}`;
    const trimmedKey = advApiKey.trim();
    const ok = await saveSupplierApi({
      id: providerId,
      name: advName.trim() || 'Reseller API',
      baseUrl: existing?.baseUrl || check.normalizedUrl!,
      orderEndpoint: check.normalizedUrl!,
      httpMethod: advMethod,
      contentType: advContentType,
      authType: advAuthType,
      authKeyName: advAuthKeyName.trim() || 'X-API-Token',
      apiKey: trimmedKey || existing?.apiKey || undefined,
      apiKeyEnvVar: advEnvVar.trim() || undefined,
      maskedKeyPreview: trimmedKey
        ? maskApiKey(trimmedKey)
        : existing?.maskedKeyPreview || (advEnvVar.trim() ? `ENV:${advEnvVar.trim()}` : undefined),
      requestBodyTemplate: advMethod === 'POST' ? advBodyTemplate.trim() : '',
      responseKeyPath: advKeyPath.trim() || 'key',
      enabled: existing?.enabled ?? true,
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    if (ok) {
      setShowAdvanced(false);
      setEditingId(null);
      setAdvApiKey('');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="pb-4 border-b border-slate-800">
        <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
          <Webhook className="w-6 h-6 text-[#00F0FF]" />
          <span>Reseller Key API — টাইম অনুযায়ী সেটআপ</span>
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          আগে প্যানেল ও <strong>টাইম (১ ঘণ্টা, ১ দিন, ৭ দিন...)</strong> সিলেক্ট করুন—ঠিক নিচেই ওই টাইমের API কোড বসানোর ঘর খুলে যাবে।
        </p>
      </div>

      {/* STEP 1: SELECT PRODUCT */}
      <div className="glass-floating rounded-3xl p-4 sm:p-5 border border-slate-800 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-cyan-300">
            <Layers className="w-3.5 h-3.5" />
            ধাপ ১ — কোন প্যানেল?
          </span>
          <span className="text-[11px] text-slate-400">
            মোট কানেক্টেড API ওয়েবসাইট: <strong className="text-white">{supplierApis.length}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {products.map((prod) => {
            const isSelected = selectedProduct?.id === prod.id;
            const apiLinkedCount = (prod.packages || []).filter(
              (pkg) => pkg.fulfillmentMode === 'supplier_api' && pkg.supplierApiId
            ).length;
            return (
              <button
                key={prod.id}
                type="button"
                onClick={() => {
                  setSelectedProductId(prod.id);
                  setSelectedPackageId(prod.packages?.[0]?.id || '');
                }}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-cyan-500/15 border-cyan-400 shadow-[0_0_20px_rgba(0,240,255,0.15)]'
                    : 'bg-[#070B16]/85 border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="text-xs font-black text-white truncate">{prod.name}</div>
                <div className="flex items-center justify-between mt-1 text-[10px]">
                  <span className="text-slate-400">{prod.packages.length} টি টাইম</span>
                  <span className={apiLinkedCount > 0 ? 'text-emerald-300 font-bold' : 'text-slate-500'}>
                    {apiLinkedCount > 0 ? `${apiLinkedCount} API ✓` : 'Set হয়নি'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* STEP 2: SELECT DURATION PACKAGE */}
      {selectedProduct && (
        <div className="glass-floating rounded-3xl p-4 sm:p-5 border border-slate-800 space-y-3">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-300">
            <Clock className="w-3.5 h-3.5" />
            ধাপ ২ — কোন টাইমের API কোড দেবেন? সিলেক্ট করুন
          </span>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {selectedProduct.packages.map((pkg) => {
              const isSelected = selectedPackage?.id === pkg.id;
              const isApi = pkg.fulfillmentMode === 'supplier_api' && Boolean(pkg.supplierApiId);
              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => setSelectedPackageId(pkg.id)}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer relative ${
                    isSelected
                      ? 'bg-emerald-500/15 border-emerald-400 ring-2 ring-emerald-400/30'
                      : 'bg-[#070B16] border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isApi ? 'bg-emerald-400' : 'bg-slate-600'
                      }`}
                    />
                    <span
                      className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                        isApi
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {isApi ? 'API ✓' : 'Manual'}
                    </span>
                  </div>
                  <div className="text-xs font-black text-white truncate">{pkg.duration || pkg.name}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                    ৳{pkg.price}
                    {isApi && pkg.supplierProductCode ? ` · #${pkg.supplierProductCode}` : ''}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 3: DEDICATED API PANEL RIGHT BELOW FOR THE SELECTED DURATION */}
      {selectedProduct && selectedPackage && (
        <form
          onSubmit={handleSaveSelectedDuration}
          className="glass-floating cyber-rim-glow rounded-3xl p-4 sm:p-6 border-cyan-500/40 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-800">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
                <Sparkles className="w-3 h-3" />
                ধাপ ৩ — এখন সেট করছেন
              </span>
              <h3 className="text-base sm:text-lg font-black text-white mt-1.5">
                {selectedProduct.name} →{' '}
                <span className="text-cyan-300">{selectedPackage.name}</span>
              </h3>
              {linkedProviderForSelected && selectedPackage.fulfillmentMode === 'supplier_api' ? (
                <p className="text-[11px] text-emerald-300 font-mono mt-0.5">
                  বর্তমানে কানেক্টেড: {linkedProviderForSelected.name} · Product ID #{selectedPackage.supplierProductCode || '—'} · Token {linkedProviderForSelected.maskedKeyPreview || 'Saved'}
                </p>
              ) : (
                <p className="text-[11px] text-slate-400 mt-0.5">
                  এই টাইমটি এখনো API-তে কানেক্ট করা হয়নি। নিচে কোড পেস্ট করে Save দিন।
                </p>
              )}
            </div>

            {/* Clean Mode Toggle */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#070B16] border border-slate-800 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setMode('supplier_api')}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer transition-colors ${
                  mode === 'supplier_api'
                    ? 'bg-cyan-500 text-[#03121E]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Auto-Buy API</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('local_stock')}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer transition-colors ${
                  mode === 'local_stock'
                    ? 'bg-amber-500 text-[#1a1203]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Manual Stock</span>
              </button>
            </div>
          </div>

          {mode === 'supplier_api' ? (
            <>
              <div>
                <label className="block text-xs font-bold text-white mb-1.5">
                  {selectedPackage.name}-এর cURL / API কোডটি এখানে পেস্ট করুন
                </label>
                <textarea
                  rows={4}
                  value={snippetText}
                  onChange={(e) => setSnippetText(e.target.value)}
                  placeholder={`curl -X POST -H "X-API-Token: YOUR_TOKEN" \\\n  -d "product_id=128397&quantity=1" \\\n  https://licencedashboard.store/api/v1/generate_key.php`}
                  className="w-full px-3.5 py-3 rounded-2xl bg-[#070B16] border border-slate-700 focus:border-cyan-400 text-cyan-200 font-mono text-[11px] sm:text-xs focus:outline-none"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  প্রথমবার পুরো cURL কোড পেস্ট করুন। পরের টাইমগুলোতে (যেমন 1 Day, 7 Days) চাইলে পুরো কোড <strong>অথবা শুধু Product ID</strong> (যেমন <code className="text-amber-300">128398</code>) লিখলেই হবে!
                </p>
              </div>

              {/* Live auto-detected preview */}
              {parsed && (
                <div
                  className={`p-3 rounded-2xl border text-[11px] ${
                    parsed.ok
                      ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
                      : 'bg-rose-950/35 border-rose-500/40 text-rose-200'
                  }`}
                >
                  {parsed.ok ? (
                    <div className="space-y-1.5">
                      <div className="font-bold flex items-center gap-1.5 text-emerald-300">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>কোড অটো-ডিটেক্ট হয়েছে! নিচে Save বাটনে ক্লিক করুন।</span>
                      </div>
                      <div className="flex flex-wrap gap-2 font-mono text-[10px]">
                        {parsed.orderEndpoint && (
                          <span className="px-2 py-1 rounded-lg bg-black/40 border border-emerald-500/30 text-cyan-200 break-all">
                            URL: {parsed.orderEndpoint}
                          </span>
                        )}
                        {parsed.apiKey && (
                          <span className="px-2 py-1 rounded-lg bg-black/40 border border-emerald-500/30 text-emerald-200">
                            Token: {maskApiKey(parsed.apiKey)}
                          </span>
                        )}
                        {parsed.productId && (
                          <span className="px-2 py-1 rounded-lg bg-black/40 border border-emerald-500/30 text-amber-200 font-bold">
                            Product ID: #{parsed.productId}
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 font-bold">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{parsed.error}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Compact optional overrides */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Product ID (অটো-ফিল হবে)
                  </label>
                  <input
                    type="text"
                    value={parsed?.ok && parsed.productId ? parsed.productId : manualProductCode}
                    onChange={(e) => setManualProductCode(e.target.value)}
                    placeholder="যেমন: 128397"
                    className="w-full px-3 py-2.5 rounded-xl bg-[#070B16] border border-amber-500/35 text-amber-200 font-mono focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    কোন ওয়েবসাইট API ব্যবহার হবে?
                  </label>
                  <select
                    value={chosenProviderId}
                    onChange={(e) => setChosenProviderId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#070B16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                  >
                    {supplierApis.length === 0 ? (
                      <option value="">নতুন কোড পেস্ট করলে অটো তৈরি হবে</option>
                    ) : (
                      supplierApis.map((api) => (
                        <option key={api.id} value={api.id}>
                          {api.name} ({api.maskedKeyPreview || 'Key'})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    নাম (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={customProviderName}
                    onChange={(e) => setCustomProviderName(e.target.value)}
                    placeholder={parsed?.suggestedName || 'যেমন: LicenceDashboard'}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#070B16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn-tactile px-6 py-3 rounded-2xl bg-[#00C4E2] hover:bg-[#22E4FF] disabled:opacity-50 text-[#03121E] font-black text-xs sm:text-sm flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSaving ? 'সেভ হচ্ছে...' : `Save ${selectedPackage.name} API`}</span>
                </button>

                {linkedProviderForSelected && (
                  <button
                    type="button"
                    disabled={testingId === linkedProviderForSelected.id}
                    onClick={() => handleTestProvider(linkedProviderForSelected)}
                    className="px-4 py-3 rounded-2xl bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-500/40 text-cyan-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        testingId === linkedProviderForSelected.id ? 'animate-spin' : ''
                      }`}
                    />
                    <span>Test Connection</span>
                  </button>
                )}

                {selectedPackage.fulfillmentMode === 'supplier_api' && (
                  <button
                    type="button"
                    onClick={handleDisconnectDuration}
                    className="px-4 py-3 rounded-2xl bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/35 text-rose-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer ml-auto"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Disconnect</span>
                  </button>
                )}
              </div>

              {testResult && linkedProviderForSelected?.id === testResult.id && (
                <div
                  className={`p-3 rounded-xl text-xs font-bold border ${
                    testResult.ok
                      ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-300'
                      : 'bg-rose-950/35 border-rose-500/40 text-rose-300'
                  }`}
                >
                  {testResult.message}
                </div>
              )}
            </>
          ) : (
            <div className="p-4 rounded-2xl bg-[#070B16] border border-slate-800 space-y-3 text-xs">
              <p className="text-slate-300 leading-relaxed">
                <strong>Manual Key Stock</strong> চালু করলে <strong>{selectedPackage.name}</strong> অর্ডারে কোনো এক্সটার্নাল API কল হবে না—নিজের স্টক থেকে কি ডেলিভারি হবে।
              </p>
              <button
                type="submit"
                disabled={isSaving}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#1a1203] font-black cursor-pointer"
              >
                Save as Manual Stock
              </button>
            </div>
          )}
        </form>
      )}

      {/* COLLAPSIBLE CONNECTED WEBSITES */}
      <div className="glass-floating rounded-2xl border border-slate-800 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowProviders((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-cyan-400" />
            Saved API Websites ({supplierApis.length})
          </span>
          {showProviders ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showProviders && (
          <div className="p-4 pt-2 border-t border-slate-800 space-y-2.5">
            {supplierApis.length === 0 ? (
              <p className="text-xs text-slate-500 py-2 text-center">এখনো কোনো ওয়েবসাইট সেভ নেই।</p>
            ) : (
              supplierApis.map((prov) => (
                <div
                  key={prov.id}
                  className="p-3 rounded-xl bg-[#070B16] border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-black text-white">{prov.name}</span>
                    <span className="ml-2 text-[10px] font-mono text-cyan-300">
                      {prov.maskedKeyPreview || 'Key'}
                    </span>
                    <p className="text-[10px] text-slate-400 font-mono truncate">{prov.orderEndpoint}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => saveSupplierApi({ ...prov, enabled: !prov.enabled })}
                      className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                      title="Toggle ON/OFF"
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTestProvider(prov)}
                      className="px-2.5 py-1.5 rounded-lg bg-cyan-600/20 text-cyan-200 text-[10px] font-bold cursor-pointer"
                    >
                      Test
                    </button>
                    <button
                      type="button"
                      onClick={() => loadIntoAdvanced(prov)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-[10px] font-bold cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Delete "${prov.name}"?`)) deleteSupplierApi(prov.id);
                      }}
                      className="p-1.5 rounded-lg bg-rose-950/50 text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* COLLAPSIBLE ADVANCED */}
      <div className="glass-floating rounded-2xl border border-slate-800 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Settings2 className="w-4 h-4 text-slate-400" />
            Advanced Settings (শুধু দরকার হলে খুলুন)
          </span>
          {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showAdvanced && (
          <form onSubmit={handleSaveAdvanced} className="p-4 pt-2 border-t border-slate-800 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={advName}
                onChange={(e) => setAdvName(e.target.value)}
                placeholder="Name"
                className="px-3 py-2 rounded-xl bg-[#070B16] border border-slate-700 text-white"
              />
              <input
                type="url"
                value={advEndpoint}
                onChange={(e) => setAdvEndpoint(e.target.value)}
                placeholder="https://licencedashboard.store/api/v1/generate_key.php"
                className="px-3 py-2 rounded-xl bg-[#070B16] border border-slate-700 text-cyan-300 font-mono"
              />
              <input
                type="text"
                value={advAuthKeyName}
                onChange={(e) => setAdvAuthKeyName(e.target.value)}
                placeholder="Auth header (X-API-Token)"
                className="px-3 py-2 rounded-xl bg-[#070B16] border border-slate-700 text-white font-mono"
              />
              <input
                type="password"
                value={advApiKey}
                onChange={(e) => setAdvApiKey(e.target.value)}
                placeholder="New API Token (blank = keep saved)"
                className="px-3 py-2 rounded-xl bg-[#070B16] border border-slate-700 text-white font-mono"
              />
              <input
                type="text"
                value={advEnvVar}
                onChange={(e) => setAdvEnvVar(e.target.value.toUpperCase())}
                placeholder="Optional ENV (SUPPLIER_KEY)"
                className="px-3 py-2 rounded-xl bg-[#070B16] border border-slate-700 text-emerald-300 font-mono"
              />
              <input
                type="text"
                value={advKeyPath}
                onChange={(e) => setAdvKeyPath(e.target.value)}
                placeholder="Response key path (e.g. key)"
                className="px-3 py-2 rounded-xl bg-[#070B16] border border-slate-700 text-white font-mono"
              />
              <select
                value={advContentType}
                onChange={(e) => setAdvContentType(e.target.value as 'form' | 'json')}
                className="px-3 py-2 rounded-xl bg-[#070B16] border border-slate-700 text-white"
              >
                <option value="form">Form URL-Encoded</option>
                <option value="json">JSON</option>
              </select>
              <select
                value={advMethod}
                onChange={(e) => setAdvMethod(e.target.value as 'POST' | 'GET')}
                className="px-3 py-2 rounded-xl bg-[#070B16] border border-slate-700 text-white"
              >
                <option value="POST">POST</option>
                <option value="GET">GET</option>
              </select>
            </div>
            <input
              type="text"
              value={advBodyTemplate}
              onChange={(e) => setAdvBodyTemplate(e.target.value)}
              placeholder="product_id={product_code}&quantity={quantity}"
              className="w-full px-3 py-2 rounded-xl bg-[#070B16] border border-slate-700 text-cyan-200 font-mono"
            />
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer"
            >
              Save Advanced Settings
            </button>
          </form>
        )}
      </div>

      {/* COLLAPSIBLE LOGS */}
      <div className="glass-floating rounded-2xl border border-slate-800 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowLogs((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400" />
            Recent API Logs ({supplierLogs.length})
          </span>
          {showLogs ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showLogs && (
          <div className="p-4 pt-2 border-t border-slate-800 overflow-x-auto">
            {supplierLogs.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-3">এখনো কোনো লগ নেই।</p>
            ) : (
              <table className="w-full text-left text-[11px] min-w-[460px]">
                <thead className="text-slate-400 border-b border-slate-800 uppercase text-[10px]">
                  <tr>
                    <th className="py-2 pr-3">Time</th>
                    <th className="py-2 pr-3">Provider</th>
                    <th className="py-2 pr-3">Action</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {supplierLogs.slice(0, 15).map((log) => (
                    <tr key={log.id}>
                      <td className="py-2 pr-3 text-slate-400 font-mono">
                        {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="py-2 pr-3 text-white font-bold">{log.providerName}</td>
                      <td className="py-2 pr-3 text-cyan-300 font-mono">{log.action}</td>
                      <td className="py-2">
                        <span
                          className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                            log.status === 'SUCCESS'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
