import React, { useState } from 'react';
import { Activity, ShieldCheck, AlertTriangle, Wrench, Save, Radio } from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { PanelStatusType } from '../../types';

const STATUS_META: Record<
  PanelStatusType,
  { label: string; desc: string; pill: string; icon: React.FC<{ className?: string }> }
> = {
  safe: {
    label: 'Safe & Undetected',
    desc: 'Main account safe, anti-ban active.',
    pill: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    icon: ShieldCheck
  },
  testing: {
    label: 'Risk / Testing',
    desc: 'Use secondary account while testing update.',
    pill: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    icon: AlertTriangle
  },
  maintenance: {
    label: 'Under Maintenance',
    desc: 'Panel offline for security patch or update.',
    pill: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    icon: Wrench
  }
};

export const AdminLiveStatusManager: React.FC = () => {
  const { products, updateProduct } = useAdmin();
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});

  const safeCount = products.filter((p) => (p.panelStatus || 'safe') === 'safe').length;
  const testingCount = products.filter((p) => p.panelStatus === 'testing').length;
  const maintCount = products.filter((p) => p.panelStatus === 'maintenance').length;

  const handleSetStatus = (productId: string, status: PanelStatusType) => {
    const prod = products.find((p) => p.id === productId);
    const customNote =
      notesDraft[productId] !== undefined
        ? notesDraft[productId]
        : prod?.panelStatusNote || STATUS_META[status].desc;

    updateProduct(productId, {
      panelStatus: status,
      panelStatusNote: customNote,
      panelStatusUpdatedAt: new Date().toISOString()
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
            <Radio className="w-6 h-6 text-emerald-400 animate-pulse" />
            <span>Live Panel Status & Safety Checker</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Broadcast real-time Safe / Testing / Maintenance status badges directly to the storefront homepage and product cards.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            {safeCount} Safe
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-300 border border-amber-500/30">
            {testingCount} Testing
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-300 border border-rose-500/30">
            {maintCount} Maint.
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {products.map((prod) => {
          const currentStatus: PanelStatusType = prod.panelStatus || 'safe';
          const meta = STATUS_META[currentStatus];
          const CurrentIcon = meta.icon;
          const noteVal =
            notesDraft[prod.id] !== undefined ? notesDraft[prod.id] : prod.panelStatusNote || '';

          return (
            <div
              key={prod.id}
              className="bg-[#101426] border border-slate-800 rounded-3xl p-5 shadow-xl flex flex-col justify-between space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={prod.image}
                    alt={prod.name}
                    className="w-12 h-12 rounded-2xl object-cover border border-slate-700 shrink-0"
                  />
                  <div>
                    <h3 className="text-sm font-black text-white">{prod.name}</h3>
                    <p className="text-[11px] text-slate-400">{prod.categoryLabel}</p>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase border ${meta.pill}`}
                >
                  <CurrentIcon className="w-3 h-3" />
                  {meta.label}
                </span>
              </div>

              {/* Quick Toggle Buttons */}
              <div className="grid grid-cols-3 gap-2">
                {(['safe', 'testing', 'maintenance'] as PanelStatusType[]).map((st) => {
                  const isActive = currentStatus === st;
                  const StIcon = STATUS_META[st].icon;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleSetStatus(prod.id, st)}
                      className={`py-2 px-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                        isActive
                          ? STATUS_META[st].pill + ' ring-1 ring-white/20 shadow-md'
                          : 'bg-[#090c16] border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      <StIcon className="w-3.5 h-3.5" />
                      <span>{st === 'safe' ? 'Safe' : st === 'testing' ? 'Testing' : 'Maint.'}</span>
                    </button>
                  );
                })}
              </div>

              {/* Status Note Editor */}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Optional note (e.g. Updated OB48 Antiban Active)"
                  value={noteVal}
                  onChange={(e) => setNotesDraft((prev) => ({ ...prev, [prod.id]: e.target.value }))}
                  className="flex-1 px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  onClick={() => handleSetStatus(prod.id, currentStatus)}
                  className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Update</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
