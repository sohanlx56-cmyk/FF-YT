import React, { useEffect, useState } from 'react';
import {
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Copy,
  Check,
  ShieldCheck,
  ExternalLink,
  Smartphone,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAdmin } from '../../context/AdminContext';

export const AdminPaymentApiManager: React.FC = () => {
  const { paymentMethods, updatePaymentMethod } = useAdmin();

  const [loading, setLoading] = useState(true);
  const [bongopayEnabled, setBongopayEnabled] = useState(false);
  const [bongopayBaseUrl, setBongopayBaseUrl] = useState('https://bongopay-nu.vercel.app');
  const [payhubEnabled, setPayhubEnabled] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const fetchStatus = async () => {
    setLoading(true);
    try {
      const [healthRes, bpRes] = await Promise.all([
        fetch('/api/health').catch(() => null),
        fetch('/api/bongopay/config').catch(() => null),
      ]);
      if (healthRes?.ok) {
        const h = await healthRes.json();
        setBongopayEnabled(Boolean(h.bongopayConfigured));
        setPayhubEnabled(Boolean(h.payhubConfigured));
      }
      if (bpRes?.ok) {
        const bp = await bpRes.json();
        setBongopayEnabled(Boolean(bp.enabled));
        if (bp.baseUrl) setBongopayBaseUrl(String(bp.baseUrl));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const webhookUrl = `${origin}/api/bongopay-webhook`;

  const copyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(id);
    toast.success('Copied to clipboard');
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const bkashCfg = paymentMethods.find((m) => m.id === 'bkash');
  const nagadCfg = paymentMethods.find((m) => m.id === 'nagad');
  const payhubCfg = paymentMethods.find((m) => m.id === 'payhub');

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
            <Smartphone className="w-6 h-6 text-emerald-400" />
            <span>Payment App API (BongoPay / bKash)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            এটি শুধু <strong>পেমেন্ট গেটওয়ে API</strong>-এর জন্য (লাইসেন্স কি সাপ্লায়ার API থেকে সম্পূর্ণ আলাদা)।
          </p>
        </div>

        <button
          type="button"
          onClick={fetchStatus}
          disabled={loading}
          className="btn-tactile px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Check Status</span>
        </button>
      </div>

      {/* BongoPay Card */}
      <div className="glass-floating cyber-rim-glow rounded-3xl p-5 border-emerald-500/35 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-black text-white">BongoPay (bKash / Nagad Auto Checkout)</h3>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                  bongopayEnabled
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                }`}
              >
                {bongopayEnabled ? (
                  <>
                    <CheckCircle2 className="w-3 h-3" />
                    Connected
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3 h-3" />
                    Not Configured
                  </>
                )}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Gateway URL:{' '}
              <a
                href={bongopayBaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-cyan-300 font-mono hover:underline inline-flex items-center gap-1"
              >
                {bongopayBaseUrl}
                <ExternalLink className="w-3 h-3" />
              </a>
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#070B16] border border-slate-800 space-y-2.5 text-xs">
          <div className="flex items-start gap-2 text-slate-300">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-white">কোথায় BongoPay API Key বসাবেন?</p>
              <p className="text-slate-400 leading-relaxed">
                নিরাপত্তার জন্য API Key সার্ভারের <strong>Vercel → Settings → Environment Variables</strong>-এ{' '}
                <code className="px-1.5 py-0.5 rounded bg-slate-900 text-emerald-300 font-mono">
                  BONGOPAY_API_KEY
                </code>{' '}
                নামে সেভ করা থাকে। এখন স্ট্যাটাস:{' '}
                <strong className={bongopayEnabled ? 'text-emerald-400' : 'text-amber-300'}>
                  {bongopayEnabled ? 'কানেক্ট করা আছে ✓' : 'মিসিং — Secrets-এ যোগ করুন'}
                </strong>
                ।
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800/80">
            <span className="text-[10px] uppercase font-bold text-slate-500 block mb-1">
              Webhook Callback URL (BongoPay ড্যাশবোর্ডে দিন)
            </span>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-slate-700 text-cyan-300 font-mono text-[11px] truncate">
                {webhookUrl}
              </code>
              <button
                type="button"
                onClick={() => copyText(webhookUrl, 'webhook')}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copiedKey === 'webhook' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedKey === 'webhook' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Toggle methods */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          {[
            { id: 'bkash', label: 'bKash (BDT)', cfg: bkashCfg },
            { id: 'nagad', label: 'Nagad (BDT)', cfg: nagadCfg },
            { id: 'payhub', label: 'UPI / Paytm (INR)', cfg: payhubCfg },
          ].map((item) => {
            const isOn = item.cfg ? item.cfg.enabled !== false : true;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (!item.cfg) return;
                  updatePaymentMethod(item.cfg.id, { enabled: !isOn });
                  toast.success(`${item.label} ${!isOn ? 'enabled' : 'disabled'}`);
                }}
                className={`p-3 rounded-2xl border flex items-center justify-between cursor-pointer transition-colors ${
                  isOn
                    ? 'bg-emerald-950/30 border-emerald-500/40 text-white'
                    : 'bg-[#070B16] border-slate-800 text-slate-400'
                }`}
              >
                <span className="font-bold flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-emerald-400" />
                  {item.label}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-black ${
                    isOn ? 'bg-emerald-500/25 text-emerald-300' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {isOn ? 'ON' : 'OFF'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* PayHub INR Status Card */}
      <div className="glass-floating rounded-3xl p-5 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-black text-white">PayHub UPI / Paytm (INR Auto Gateway)</h4>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Secret name: <code className="text-cyan-300 font-mono">PAYHUB_KEY</code>
          </p>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-[11px] font-black uppercase ${
            payhubEnabled
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
          }`}
        >
          {payhubEnabled ? 'Connected ✓' : 'Missing'}
        </span>
      </div>
    </div>
  );
};
