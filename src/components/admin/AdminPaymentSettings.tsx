import React, { useState, useEffect } from 'react';
import { useAdmin } from '../../context/AdminContext';
import { auth } from '../../config/firebase';
import { PaymentMethodConfig, PaymentMethodType } from '../../types';
import {
  CreditCard,
  Upload,
  Check,
  Save,
  QrCode,
  AlertCircle,
  Code2,
  Server,
  ShieldCheck,
  Copy,
  RefreshCw,
  Plus,
  Trash2,
  CheckCircle2,
  Zap,
  Globe,
  KeyRound,
} from 'lucide-react';
import { OFFICIAL_PAYMENT_LOGOS } from '../../utils/paymentLogos';

interface CustomPaymentApiConfig {
  id: string;
  name: string;
  preset: 'payhub' | 'uddoktapay' | 'sslcommerz' | 'bkash_pgw' | 'custom';
  currency: 'BDT' | 'INR' | 'USD';
  createOrderUrl: string;
  verifyUrl: string;
  authHeaderName: string;
  authMode: 'header' | 'bearer' | 'body';
  envVarName: string;
  enabled: boolean;
  notes?: string;
}

const STORAGE_KEY_GATEWAYS = '2xe_payment_api_gateways_v1';

const PAYMENT_GATEWAY_PRESETS: Array<Omit<CustomPaymentApiConfig, 'id' | 'enabled'>> = [
  {
    preset: 'uddoktapay',
    name: 'UddoktaPay (bKash / Nagad / Rocket)',
    currency: 'BDT',
    createOrderUrl: 'https://sandbox.uddoktapay.com/api/checkout-v2',
    verifyUrl: 'https://sandbox.uddoktapay.com/api/verify-payment',
    authHeaderName: 'RT-UDDOKTAPAY-API-KEY',
    authMode: 'header',
    envVarName: 'PAYMENT_UDDOKTAPAY_API_KEY',
    notes: 'Auto-verify bKash, Nagad & Rocket payments via UddoktaPay checkout-v2 API.',
  },
  {
    preset: 'bkash_pgw',
    name: 'bKash Tokenized PGW API',
    currency: 'BDT',
    createOrderUrl: 'https://tokenized.pay.bka.sh/v1.2.0-beta/tokenized/checkout/create',
    verifyUrl: 'https://tokenized.pay.bka.sh/v1.2.0-beta/tokenized/checkout/execute',
    authHeaderName: 'Authorization',
    authMode: 'bearer',
    envVarName: 'PAYMENT_BKASH_APP_SECRET',
    notes: 'Official bKash Merchant Tokenized Checkout API (requires merchant approval).',
  },
  {
    preset: 'sslcommerz',
    name: 'SSLCommerz / aamarPay (BD Auto)',
    currency: 'BDT',
    createOrderUrl: 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php',
    verifyUrl: 'https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php',
    authHeaderName: 'store_passwd',
    authMode: 'body',
    envVarName: 'PAYMENT_SSLCOMMERZ_STORE_PASS',
    notes: 'Supports bKash, Nagad, cards & bank transfer with server-side IPN validation.',
  },
  {
    preset: 'custom',
    name: 'Custom Payment Gateway API',
    currency: 'BDT',
    createOrderUrl: 'https://your-gateway.com/api/create-order',
    verifyUrl: 'https://your-gateway.com/api/verify-order',
    authHeaderName: 'X-API-Key',
    authMode: 'header',
    envVarName: 'PAYMENT_CUSTOM_API_KEY',
    notes: 'Connect any third-party hosted checkout or REST payment verification API.',
  },
];

function isValidEnvVarName(val: string): boolean {
  return /^(PAYHUB_|PAYMENT_)[A-Z0-9_]{2,48}$/.test(val.trim());
}

function buildBackendSnippet(cfg: CustomPaymentApiConfig): string {
  const safeEnv = isValidEnvVarName(cfg.envVarName) ? cfg.envVarName.trim() : 'PAYMENT_GATEWAY_API_KEY';
  const safeHeader = JSON.stringify(cfg.authHeaderName || 'X-API-Key');
  const safeCreateUrl = JSON.stringify(cfg.createOrderUrl);
  const authLine =
    cfg.authMode === 'bearer'
      ? `Authorization: \`Bearer \${process.env.${safeEnv}}\`,`
      : cfg.authMode === 'header'
      ? `${safeHeader}: process.env.${safeEnv} || '',`
      : `// Included in JSON body: ${safeHeader}: process.env.${safeEnv}`;

  const bodyField =
    cfg.authMode === 'body' ? `    [${safeHeader}]: process.env.${safeEnv},\n` : '';

  return `// server.ts — ${cfg.name} (${cfg.currency})
app.post('/api/payments/${cfg.preset}/create', async (req, res) => {
  const apiKey = process.env.${safeEnv};
  if (!apiKey) {
    return res.status(503).json({ ok: false, message: 'Set ${safeEnv} in server Secrets.' });
  }
  const response = await fetch(${safeCreateUrl}, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ${authLine}
    },
    body: JSON.stringify({
${bodyField}      amount: req.body.amount,
      order_id: req.body.order_id,
      redirect_url: \`\${resolveRequestOrigin(req)}/?payment_order_id=\${req.body.order_id}\`,
    }),
  });
  const data = await response.json();
  return res.json(data);
});`;
}

export const AdminPaymentSettings: React.FC = () => {
  const { paymentMethods, updatePaymentMethod, togglePaymentMethod } = useAdmin();
  const [activeTab, setActiveTab] = useState<'accounts' | 'api'>('accounts');

  // Existing Manual / Account Settings state
  const [editingMethodId, setEditingMethodId] = useState<PaymentMethodType>('bkash');
  const [name, setName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [inrToBdtRate, setInrToBdtRate] = useState('1.4');
  const [instructionsText, setInstructionsText] = useState('');
  const [qrPreview, setQrPreview] = useState('');
  const [isSavedNotice, setIsSavedNotice] = useState(false);

  // Payment API & Coding Hub state
  const [serverConfig, setServerConfig] = useState<{
    loaded: boolean;
    payhubEnabled: boolean;
    payhubRedirectConfigured: boolean;
    firebaseAdminConfigured: boolean;
    configuredPaymentEnvVars: string[];
    callbackBaseUrl: string;
  }>({
    loaded: false,
    payhubEnabled: false,
    payhubRedirectConfigured: false,
    firebaseAdminConfigured: false,
    configuredPaymentEnvVars: [],
    callbackBaseUrl: typeof window !== 'undefined' ? window.location.origin : '',
  });
  const [isCheckingServer, setIsCheckingServer] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [customGateways, setCustomGateways] = useState<CustomPaymentApiConfig[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_GATEWAYS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [
      {
        id: 'gw-uddoktapay-default',
        enabled: false,
        ...PAYMENT_GATEWAY_PRESETS[0],
      },
    ];
  });

  const [draft, setDraft] = useState<CustomPaymentApiConfig>({
    id: 'draft',
    enabled: true,
    ...PAYMENT_GATEWAY_PRESETS[0],
  });
  const [showAddForm, setShowAddForm] = useState(false);
  const [snippetTarget, setSnippetTarget] = useState<CustomPaymentApiConfig | null>(null);
  const [formError, setFormError] = useState('');

  const selectedMethod = paymentMethods.find((m) => m.id === editingMethodId) || paymentMethods[0];

  const handleSelectMethod = (method: PaymentMethodConfig) => {
    setEditingMethodId(method.id);
    setName(method.name);
    setAccountNumber(method.accountNumber);
    setInrToBdtRate(String(method.inrToBdtRate || 1.4));
    setInstructionsText(method.instructions.join('\n'));
    setQrPreview(method.qrImage || '');
  };

  useEffect(() => {
    if (selectedMethod) {
      setName(selectedMethod.name);
      setAccountNumber(selectedMethod.accountNumber);
      setInrToBdtRate(String(selectedMethod.inrToBdtRate || 1.4));
      setInstructionsText(selectedMethod.instructions.join('\n'));
      setQrPreview(selectedMethod.qrImage || '');
    }
  }, [editingMethodId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_GATEWAYS, JSON.stringify(customGateways));
    } catch {
      // ignore
    }
  }, [customGateways]);

  const fetchServerPaymentStatus = async () => {
    setIsCheckingServer(true);
    try {
      const token = await auth?.currentUser?.getIdToken();
      const res = await fetch(token ? '/api/payments/admin-status' : '/api/payhub/config', {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!res.ok) return;
      const data = await res.json();
      setServerConfig({
        loaded: true,
        payhubEnabled: Boolean(data.enabled),
        payhubRedirectConfigured: Boolean(data.payhubRedirectConfigured),
        firebaseAdminConfigured: Boolean(data.firebaseAdminConfigured),
        configuredPaymentEnvVars: Array.isArray(data.configuredPaymentEnvVars)
          ? data.configuredPaymentEnvVars
          : [],
        callbackBaseUrl:
          typeof data.callbackBaseUrl === 'string' && data.callbackBaseUrl
            ? data.callbackBaseUrl
            : window.location.origin,
      });
    } catch {
      // ignore offline preview errors
    } finally {
      setIsCheckingServer(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'api' && !serverConfig.loaded) {
      fetchServerPaymentStatus();
    }
  }, [activeTab]);

  const handleCopyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleQrUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setQrPreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const instructions = instructionsText
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    const parsedRate = Number(inrToBdtRate);
    updatePaymentMethod(editingMethodId, {
      name,
      accountNumber,
      instructions,
      qrImage: qrPreview,
      ...(editingMethodId === 'payhub' && Number.isFinite(parsedRate) && parsedRate > 0
        ? { inrToBdtRate: Math.round(parsedRate * 100) / 100 }
        : {}),
    });

    setIsSavedNotice(true);
    setTimeout(() => setIsSavedNotice(false), 3000);
  };

  const handleAddGatewayConfig = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!draft.name.trim()) {
      setFormError('Gateway নাম লিখুন (যেমন: UddoktaPay bKash API)।');
      return;
    }
    if (!/^https:\/\//i.test(draft.createOrderUrl.trim())) {
      setFormError('Create Order URL অবশ্যই https:// দিয়ে শুরু হতে হবে।');
      return;
    }
    if (!isValidEnvVarName(draft.envVarName)) {
      setFormError('Secret Env Var Name অবশ্যই PAYMENT_ বা PAYHUB_ দিয়ে শুরু হতে হবে (যেমন: PAYMENT_UDDOKTAPAY_API_KEY)।');
      return;
    }

    const newItem: CustomPaymentApiConfig = {
      ...draft,
      id: `gw-${Date.now()}`,
      name: draft.name.trim(),
      createOrderUrl: draft.createOrderUrl.trim(),
      verifyUrl: draft.verifyUrl.trim(),
      envVarName: draft.envVarName.trim().toUpperCase(),
    };
    setCustomGateways((prev) => [newItem, ...prev]);
    setSnippetTarget(newItem);
    setShowAddForm(false);
  };

  const activeCallbackUrl = `${serverConfig.callbackBaseUrl.replace(/\/+$/, '')}/`;

  return (
    <div className="space-y-6">
      {/* Header + 2 Mode Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
            <CreditCard className="w-6 h-6 text-cyan-400" />
            <span>Payment Gateways &amp; API Hub</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            bKash, Nagad, PayHub UPI/Paytm অ্যাকাউন্ট সেট করুন অথবা নতুন Payment API / Coding Gateway যুক্ত করুন।
          </p>
        </div>

        <div className="inline-flex p-1 rounded-2xl bg-[#090d1a] border border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('accounts')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'accounts'
                ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-[0_4px_16px_rgba(6,182,212,0.35)]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Accounts &amp; Numbers</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('api')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'api'
                ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-[0_4px_16px_rgba(6,182,212,0.35)]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Payment API &amp; Coding</span>
          </button>
        </div>
      </div>

      {/* TAB 1: EXISTING ACCOUNTS & MANUAL NUMBERS */}
      {activeTab === 'accounts' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Methods Selector */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1">
              Available Gateways ({paymentMethods.length})
            </h3>

            <div className="space-y-2.5">
              {paymentMethods.map((method) => {
                const isSelected = method.id === editingMethodId;
                const logoSrc =
                  method.id === 'bkash'
                    ? OFFICIAL_PAYMENT_LOGOS.bkash
                    : method.id === 'nagad'
                    ? OFFICIAL_PAYMENT_LOGOS.nagad
                    : method.id === 'payhub' || method.id === 'upi'
                    ? OFFICIAL_PAYMENT_LOGOS.upi
                    : null;

                return (
                  <div
                    key={method.id}
                    onClick={() => handleSelectMethod(method)}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between group ${
                      isSelected
                        ? 'bg-[#151c38] border-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.2)] ring-1 ring-cyan-400/50'
                        : 'bg-[#101426] border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {logoSrc ? (
                        <img
                          src={logoSrc}
                          alt={method.name}
                          className="w-10 h-10 rounded-xl object-cover border border-white/15 shrink-0 shadow-md"
                        />
                      ) : (
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs text-white shrink-0 shadow-md"
                          style={{ backgroundColor: method.color || '#3b82f6' }}
                        >
                          {method.id === 'payhub' ? 'UPI' : method.id.slice(0, 3).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h4 className="text-xs sm:text-sm font-bold text-white group-hover:text-cyan-300 truncate">
                          {method.name}
                        </h4>
                        <p className="text-[10px] text-slate-400 font-mono truncate">
                          {method.accountNumber}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                          method.enabled !== false
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-rose-500/20 text-rose-400'
                        }`}
                      >
                        {method.enabled !== false ? 'ACTIVE' : 'OFF'}
                      </span>
                      <input
                        type="checkbox"
                        checked={method.enabled !== false}
                        onChange={(e) => togglePaymentMethod(method.id, e.target.checked)}
                        className="w-4 h-4 rounded text-cyan-500 accent-cyan-500 cursor-pointer"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('api')}
              className="w-full p-3.5 rounded-2xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/35 text-cyan-300 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Code2 className="w-4 h-4" />
              <span>API / কোডিং দিয়ে নতুন Gateway যুক্ত করুন →</span>
            </button>
          </div>

          {/* Right: Method Editor */}
          <div className="lg:col-span-2">
            <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-7 shadow-xl">
              <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-5">
                <div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 uppercase">
                    EDITING GATEWAY
                  </span>
                  <h3 className="text-base sm:text-lg font-bold text-white mt-1">
                    {selectedMethod.name}
                  </h3>
                </div>

                {isSavedNotice && (
                  <span className="text-xs text-emerald-400 font-bold flex items-center gap-1 animate-in fade-in">
                    <Check className="w-4 h-4" />
                    <span>Changes Saved!</span>
                  </span>
                )}
              </div>

              <form onSubmit={handleSave} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Method Name</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400 font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">
                      {editingMethodId === 'payhub' ? 'Gateway Display Label' : 'Account Number / UPI ID'}
                    </label>
                    <input
                      type="text"
                      required
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-emerald-400 font-mono font-bold focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>

                {editingMethodId === 'payhub' ? (
                  <div className="p-4 rounded-2xl bg-[#090c16] border border-cyan-500/30 space-y-3">
                    <div>
                      <label className="block text-slate-200 font-bold mb-1">
                        INR to BDT Conversion Rate (1 INR = ? ৳ BDT)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.1"
                        max="10"
                        required
                        value={inrToBdtRate}
                        onChange={(e) => setInrToBdtRate(e.target.value)}
                        className="w-full sm:w-48 px-3.5 py-2 rounded-xl bg-[#101426] border border-slate-700 text-cyan-300 font-mono font-bold focus:outline-none focus:border-cyan-400"
                      />
                      <p className="text-[11px] text-slate-400 mt-1">
                        Example: At 1.40, ₹100 INR equals ৳140 BDT wallet credit / checkout value.
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/30 text-[11px] text-amber-200 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        আপনার PayHub API Key (<code className="font-mono text-amber-300">PAYHUB_KEY</code>) নিরাপদে সার্ভারের Environment Secret থেকে পড়া হয়। বিস্তারিত সেটআপ ও কোড দেখতে উপরের <strong>Payment API &amp; Coding</strong> ট্যাবে যান।
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-[#090c16] border border-slate-800 space-y-3">
                    <label className="block text-slate-200 font-bold mb-1">
                      Optional Gateway Badge / QR Image
                    </label>
                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      <div className="w-24 h-24 bg-white p-2 rounded-2xl shadow-md shrink-0 flex items-center justify-center">
                        {qrPreview ? (
                          <img src={qrPreview} alt="Gateway Asset" className="w-full h-full object-contain" />
                        ) : (
                          <QrCode className="w-12 h-12 text-slate-800" />
                        )}
                      </div>
                      <div className="space-y-2 flex-1">
                        <p className="text-[11px] text-slate-400">
                          চেকআউটে কপি করার নম্বর এবং TrxID ইনপুট ব্যবহার করা হয়। প্রয়োজনে রেফারেন্স QR ইমেজ আপলোড রাখতে পারেন।
                        </p>
                        <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs cursor-pointer shadow-md transition-all">
                          <Upload className="w-4 h-4" />
                          <span>Choose QR Image</span>
                          <input type="file" accept="image/*" onChange={handleQrUpload} className="hidden" />
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    Payment Instructions (1 bullet per line)
                  </label>
                  <textarea
                    rows={4}
                    value={instructionsText}
                    onChange={(e) => setInstructionsText(e.target.value)}
                    className="w-full p-3 rounded-xl bg-[#090c16] border border-slate-700 text-white text-xs focus:outline-none focus:border-cyan-400"
                    placeholder="Send Money to the number above and submit TrxID..."
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold text-xs sm:text-sm tracking-wider uppercase shadow-[0_8px_24px_rgba(6,182,212,0.3)] active:scale-98 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Payment Settings</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PAYMENT API & CODING GATEWAY HUB */}
      {activeTab === 'api' && (
        <div className="space-y-6">
          {/* Live Server Readiness Status */}
          <div className="bg-[#101426] border border-cyan-500/35 rounded-3xl p-5 sm:p-6 shadow-[0_0_30px_rgba(6,182,212,0.12)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <Server className="w-5 h-5 text-cyan-400" />
                  <span>লাইভ পেমেন্ট API কানেকশন স্ট্যাটাস</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  সকল গোপন API Key নিরাপদে সার্ভারের Secrets / Environment Variables এ রাখা হয়—কোনো Secret ফ্রন্টএন্ডে সেভ হয় না।
                </p>
              </div>
              <button
                type="button"
                onClick={fetchServerPaymentStatus}
                disabled={isCheckingServer}
                className="px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isCheckingServer ? 'animate-spin' : ''}`} />
                <span>Refresh Status</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-[#090d1a] border border-slate-800 space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-500 block">PayHub UPI / Paytm API</span>
                <div className="flex items-center gap-2 font-bold">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      serverConfig.payhubEnabled ? 'bg-emerald-400 shadow-[0_0_10px_#34d399]' : 'bg-amber-400'
                    }`}
                  />
                  <span className={serverConfig.payhubEnabled ? 'text-emerald-300' : 'text-amber-300'}>
                    {serverConfig.payhubEnabled ? 'PAYHUB_KEY Connected' : 'PAYHUB_KEY Missing'}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#090d1a] border border-slate-800 space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Auto-Fulfill Admin SDK</span>
                <div className="flex items-center gap-2 font-bold">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      serverConfig.firebaseAdminConfigured
                        ? 'bg-emerald-400 shadow-[0_0_10px_#34d399]'
                        : 'bg-amber-400'
                    }`}
                  />
                  <span className={serverConfig.firebaseAdminConfigured ? 'text-emerald-300' : 'text-amber-300'}>
                    {serverConfig.firebaseAdminConfigured ? 'Auto-Credit Ready' : 'Manual Approval Mode'}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#090d1a] border border-slate-800 space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Server Secret Keys Found</span>
                <span className="font-mono font-bold text-cyan-300 block truncate">
                  {serverConfig.configuredPaymentEnvVars.length > 0
                    ? serverConfig.configuredPaymentEnvVars.join(', ')
                    : 'No PAYHUB_/PAYMENT_ env set'}
                </span>
              </div>
            </div>

            {/* Copyable Live Callback & API Endpoints */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-800/80 text-xs">
              <div className="p-3 rounded-xl bg-[#070b16] border border-slate-800 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    Redirect / Callback URL (Copy for Gateway)
                  </span>
                  <code className="text-cyan-300 font-mono text-[11px] truncate block">{activeCallbackUrl}</code>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyText(activeCallbackUrl, 'cb')}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[10px] flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedId === 'cb' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedId === 'cb' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              <div className="p-3 rounded-xl bg-[#070b16] border border-slate-800 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    Active Backend Routes
                  </span>
                  <code className="text-emerald-300 font-mono text-[11px] truncate block">
                    POST /api/payhub/create-order · /check-status
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyText(`${activeCallbackUrl}api/payhub/create-order`, 'ep')}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[10px] flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedId === 'ep' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedId === 'ep' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Add Custom Payment Gateway API Blueprint */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-white flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-400" />
                <span>অতিরিক্ত Payment API Gateway যুক্ত করুন (bKash / Nagad / UddoktaPay / Custom)</span>
              </h3>
              <p className="text-xs text-slate-400">
                যেকোনো গেটওয়ের API তথ্য বসিয়ে সাথে সাথে সার্ভার কোড (Backend Route Snippet) তৈরি করে কপি করতে পারবেন।
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-[0_4px_16px_rgba(6,182,212,0.35)] cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{showAddForm ? 'Close Form' : 'New Payment API'}</span>
            </button>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleAddGatewayConfig}
              className="bg-[#101426] border border-cyan-500/40 rounded-3xl p-5 sm:p-6 space-y-4 text-xs shadow-xl"
            >
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block mb-2">
                  ১-ক্লিক Preset বাছাই করুন
                </span>
                <div className="flex flex-wrap gap-2">
                  {PAYMENT_GATEWAY_PRESETS.map((p) => (
                    <button
                      key={p.preset}
                      type="button"
                      onClick={() => setDraft({ ...p, id: 'draft', enabled: true })}
                      className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer transition-colors ${
                        draft.preset === p.preset
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-[#090d1a] border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 font-medium">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Gateway Name *</label>
                  <input
                    type="text"
                    required
                    value={draft.name}
                    onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Currency</label>
                  <select
                    value={draft.currency}
                    onChange={(e) => setDraft((d) => ({ ...d, currency: e.target.value as 'BDT' | 'INR' | 'USD' }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="BDT">BDT (৳)</option>
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Create Order Endpoint (HTTPS) *</label>
                  <input
                    type="url"
                    required
                    value={draft.createOrderUrl}
                    onChange={(e) => setDraft((d) => ({ ...d, createOrderUrl: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-cyan-300 font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Verify Payment Endpoint (HTTPS)</label>
                  <input
                    type="url"
                    value={draft.verifyUrl}
                    onChange={(e) => setDraft((d) => ({ ...d, verifyUrl: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-emerald-300 font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Auth Mode</label>
                  <select
                    value={draft.authMode}
                    onChange={(e) => setDraft((d) => ({ ...d, authMode: e.target.value as 'header' | 'bearer' | 'body' }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="header">Custom Header</option>
                    <option value="bearer">Bearer Token</option>
                    <option value="body">JSON Body Field</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Header / Field Name</label>
                  <input
                    type="text"
                    value={draft.authHeaderName}
                    onChange={(e) => setDraft((d) => ({ ...d, authHeaderName: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1">
                    <KeyRound className="w-3 h-3 text-emerald-400" />
                    <span>Server Secret Env Name *</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="PAYMENT_UDDOKTAPAY_API_KEY"
                    value={draft.envVarName}
                    onChange={(e) => setDraft((d) => ({ ...d, envVarName: e.target.value.toUpperCase() }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-emerald-500/40 text-emerald-300 font-mono focus:outline-none focus:border-emerald-400"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-emerald-200 text-[11px] flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  নিরাপত্তার জন্য এখানে আসল API Secret Key পেস্ট করবেন না। শুধু Env নামটি লিখুন (যেমন <code className="font-mono text-emerald-300">PAYMENT_UDDOKTAPAY_API_KEY</code>) এবং আসল Key টি আপনার হোস্টিং / Settings → Secrets এ যুক্ত করুন।
                </span>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-black cursor-pointer"
                >
                  Save Gateway &amp; Generate Code
                </button>
              </div>
            </form>
          )}

          {/* Saved Payment Gateway API Blueprints */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {customGateways.map((gw) => {
              const envPresent = serverConfig.configuredPaymentEnvVars.includes(gw.envVarName);
              return (
                <div
                  key={gw.id}
                  className="bg-[#101426] border border-slate-800 hover:border-cyan-500/40 rounded-3xl p-5 space-y-3 transition-all"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-black text-white truncate">{gw.name}</h4>
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-mono text-cyan-300 mt-0.5">
                        <Globe className="w-3 h-3" />
                        <span className="truncate">{gw.createOrderUrl}</span>
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 border ${
                        envPresent
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                          : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                      }`}
                    >
                      {envPresent ? 'SECRET READY' : 'NEEDS SECRET'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="p-2.5 rounded-xl bg-[#090d1a] border border-slate-800">
                      <span className="text-[10px] text-slate-500 block font-bold uppercase">Currency</span>
                      <span className="font-mono font-bold text-white">{gw.currency}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#090d1a] border border-slate-800">
                      <span className="text-[10px] text-slate-500 block font-bold uppercase">Env Var</span>
                      <span className="font-mono font-bold text-emerald-300 truncate block">{gw.envVarName}</span>
                    </div>
                  </div>

                  {gw.notes && <p className="text-[11px] text-slate-400 leading-relaxed">{gw.notes}</p>}

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                    <button
                      type="button"
                      onClick={() => setSnippetTarget(gw)}
                      className="px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-cyan-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                      <span>View Backend Code</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCustomGateways((prev) => prev.filter((item) => item.id !== gw.id))}
                      aria-label={`Remove ${gw.name}`}
                      className="p-1.5 rounded-xl bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/30 text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Code Snippet Viewer */}
          {snippetTarget && (
            <div className="bg-[#090d1a] border border-cyan-500/40 rounded-3xl p-5 space-y-3 shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-wider flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Server-Side Integration Snippet
                  </span>
                  <h4 className="text-sm font-black text-white mt-0.5">{snippetTarget.name}</h4>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyText(buildBackendSnippet(snippetTarget), 'code')}
                    className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedId === 'code' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === 'code' ? 'Copied Code!' : 'Copy Code'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSnippetTarget(null)}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
              <pre className="p-4 rounded-2xl bg-[#050811] border border-slate-800 text-[11px] font-mono text-cyan-200 overflow-x-auto leading-relaxed">
                {buildBackendSnippet(snippetTarget)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
