import React, { useState } from 'react';
import { useAdmin } from '../../context/AdminContext';
import { PaymentMethodConfig, PaymentMethodType } from '../../types';
import { 
  CreditCard, 
  Upload, 
  Check, 
  Save, 
  QrCode, 
  Eye, 
  RefreshCw,
  AlertCircle
} from 'lucide-react';

export const AdminPaymentSettings: React.FC = () => {
  const { paymentMethods, updatePaymentMethod, togglePaymentMethod } = useAdmin();
  const [editingMethodId, setEditingMethodId] = useState<PaymentMethodType>('bkash');
  const [name, setName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [inrToBdtRate, setInrToBdtRate] = useState('1.4');
  const [instructionsText, setInstructionsText] = useState('');
  const [qrPreview, setQrPreview] = useState('');
  const [isSavedNotice, setIsSavedNotice] = useState(false);

  const selectedMethod = paymentMethods.find(m => m.id === editingMethodId) || paymentMethods[0];

  const handleSelectMethod = (method: PaymentMethodConfig) => {
    setEditingMethodId(method.id);
    setName(method.name);
    setAccountNumber(method.accountNumber);
    setInrToBdtRate(String(method.inrToBdtRate || 1.4));
    setInstructionsText(method.instructions.join('\n'));
    setQrPreview(method.qrImage || '');
  };

  // Sync state on initial load
  React.useEffect(() => {
    if (selectedMethod) {
      setName(selectedMethod.name);
      setAccountNumber(selectedMethod.accountNumber);
      setInrToBdtRate(String(selectedMethod.inrToBdtRate || 1.4));
      setInstructionsText(selectedMethod.instructions.join('\n'));
      setQrPreview(selectedMethod.qrImage || '');
    }
  }, [editingMethodId]);

  const handleQrUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      setQrPreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const instructions = instructionsText
      .split('\n')
      .map(s => s.trim())
      .filter(s => s.length > 0);

    const parsedRate = Number(inrToBdtRate);
    updatePaymentMethod(editingMethodId, {
      name,
      accountNumber,
      instructions,
      qrImage: qrPreview,
      ...(editingMethodId === 'payhub' && Number.isFinite(parsedRate) && parsedRate > 0
        ? { inrToBdtRate: Math.round(parsedRate * 100) / 100 }
        : {})
    });

    setIsSavedNotice(true);
    setTimeout(() => setIsSavedNotice(false), 3000);
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="pb-4 border-b border-slate-800">
        <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
          <CreditCard className="w-6 h-6 text-cyan-400" />
          <span>Payment Methods & QR Code Control</span>
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Configure bKash, Nagad, PayHub UPI / Paytm (INR), and India UPI QR scanner images, rates, and active statuses.
        </p>
      </div>

      {/* Grid: Methods List & Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left: Methods Selector */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1">
            Available Gateways ({paymentMethods.length})
          </h3>

          <div className="space-y-2.5">
            {paymentMethods.map(method => {
              const isSelected = method.id === editingMethodId;

              return (
                <div
                  key={method.id}
                  onClick={() => handleSelectMethod(method)}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between group ${
                    isSelected
                      ? 'bg-[#151c38] border-cyan-400 shadow-md ring-1 ring-cyan-400/50'
                      : 'bg-[#101426] border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div 
                      className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs text-white shrink-0 shadow-md"
                      style={{ backgroundColor: method.color || '#3b82f6' }}
                    >
                      {method.id === 'payhub' ? 'UPI' : method.id.slice(0, 3).toUpperCase()}
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-white group-hover:text-cyan-300">
                        {method.name}
                      </h4>
                      <p className="text-[10px] text-slate-400 font-mono">
                        {method.accountNumber}
                      </p>
                    </div>
                  </div>

                  {/* Enable / Disable switch */}
                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      method.enabled !== false
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-rose-500/20 text-rose-400'
                    }`}>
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
        </div>

        {/* Right: Method Editor & QR Image Uploader */}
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
                  <span>Changes Saved Successfully!</span>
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
                      Your PayHub API secret (<code className="font-mono text-amber-300">PAYHUB_KEY</code>) is read exclusively from server environment variables and never stored in Firestore or frontend code. Register your domain under PayHub <strong>Connected sites</strong>.
                    </span>
                  </div>
                </div>
              ) : (
                /* QR Image Box & Phone Uploader */
                <div className="p-4 rounded-2xl bg-[#090c16] border border-slate-800 space-y-3">
                  <label className="block text-slate-200 font-bold mb-1">
                    QR Scanner Image (bKash / Nagad / UPI)
                  </label>

                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    <div className="w-28 h-28 bg-white p-2 rounded-2xl shadow-md shrink-0 flex items-center justify-center">
                      {qrPreview ? (
                        <img src={qrPreview} alt="QR Scanner" className="w-full h-full object-contain" />
                      ) : (
                        <QrCode className="w-16 h-16 text-slate-800" />
                      )}
                    </div>

                    <div className="space-y-2 flex-1">
                      <p className="text-[11px] text-slate-400">
                        Upload your official personal or merchant QR code image directly from your phone gallery.
                      </p>

                      <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs cursor-pointer shadow-md transition-all">
                        <Upload className="w-4 h-4" />
                        <span>Choose QR Image from Gallery</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleQrUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* Instructions Editor */}
              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Payment Instructions (1 bullet per line)
                </label>
                <textarea
                  rows={4}
                  value={instructionsText}
                  onChange={(e) => setInstructionsText(e.target.value)}
                  className="w-full p-3 rounded-xl bg-[#090c16] border border-slate-700 text-white text-xs focus:outline-none focus:border-cyan-400"
                  placeholder="Scan QR or Send Money to the number above..."
                ></textarea>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold text-xs sm:text-sm tracking-wider uppercase shadow-xl shadow-cyan-950/40 active:scale-98 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save Payment Settings</span>
              </button>
            </form>

          </div>
        </div>

      </div>

    </div>
  );
};
