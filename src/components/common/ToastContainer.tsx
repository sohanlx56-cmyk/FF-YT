import React from 'react';
import { useOrder } from '../../context/OrderContext';
import { CheckCircle2, AlertCircle, AlertTriangle, Sparkles, X } from 'lucide-react';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useOrder();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2.5 w-[94%] sm:w-full sm:max-w-md pointer-events-none">
      {toasts.map(toast => {
        const isSuccess = toast.type === 'success';
        const isError = toast.type === 'error';
        const isWarning = toast.type === 'warning';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto relative overflow-hidden rounded-2xl border backdrop-blur-2xl p-4 shadow-2xl transition-all duration-300 animate-in slide-in-from-top-5 fade-in ${
              isSuccess
                ? 'bg-[#09181a]/95 border-emerald-400/80 text-emerald-100 shadow-[0_12px_36px_rgba(16,185,129,0.3)] ring-1 ring-emerald-400/30'
                : isError
                ? 'bg-[#1c0812]/95 border-rose-500/80 text-rose-100 shadow-[0_12px_36px_rgba(244,63,94,0.3)] ring-1 ring-rose-500/30'
                : isWarning
                ? 'bg-[#1c1206]/95 border-amber-400/80 text-amber-100 shadow-[0_12px_36px_rgba(245,158,11,0.3)] ring-1 ring-amber-400/30'
                : 'bg-[#081329]/95 border-cyan-400/80 text-cyan-100 shadow-[0_12px_36px_rgba(0,240,255,0.3)] ring-1 ring-cyan-400/30'
            }`}
          >
            {/* Top ambient highlight line */}
            <div
              className={`absolute top-0 left-0 right-0 h-[2px] ${
                isSuccess
                  ? 'bg-gradient-to-r from-transparent via-emerald-400 to-transparent'
                  : isError
                  ? 'bg-gradient-to-r from-transparent via-rose-500 to-transparent'
                  : isWarning
                  ? 'bg-gradient-to-r from-transparent via-amber-400 to-transparent'
                  : 'bg-gradient-to-r from-transparent via-cyan-400 to-transparent'
              }`}
            />

            <div className="flex items-start gap-3">
              {/* Icon Container with glowing background */}
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-lg ${
                  isSuccess
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-400/40 shadow-emerald-950/60'
                    : isError
                    ? 'bg-rose-500/20 text-rose-400 border border-rose-400/40 shadow-rose-950/60'
                    : isWarning
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-400/40 shadow-amber-950/60'
                    : 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40 shadow-cyan-950/60'
                }`}
              >
                {isSuccess && <CheckCircle2 className="w-5 h-5" />}
                {isError && <AlertCircle className="w-5 h-5" />}
                {isWarning && <AlertTriangle className="w-5 h-5" />}
                {!isSuccess && !isError && !isWarning && <Sparkles className="w-5 h-5" />}
              </div>

              {/* Text content */}
              <div className="flex-1 min-w-0 pr-1">
                <div className="flex items-center gap-2 mb-0.5">
                  <span
                    className={`text-[9px] font-black uppercase tracking-widest px-1.5 py-0.2 rounded border ${
                      isSuccess
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : isError
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                        : isWarning
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                    }`}
                  >
                    {isSuccess ? 'SUCCESS' : isError ? 'ALERT' : isWarning ? 'WARNING' : 'NOTICE'}
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">2XESHOP</span>
                </div>

                <h4 className="text-sm font-extrabold text-white tracking-wide leading-tight">
                  {toast.title}
                </h4>

                {toast.message && (
                  <p className="text-xs mt-1 text-slate-300 leading-relaxed break-words font-medium">
                    {toast.message}
                  </p>
                )}
              </div>

              {/* Close Button */}
              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors shrink-0 -mt-1 -mr-1 cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Bottom Progress Countdown Bar */}
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/40 overflow-hidden">
              <div
                className={`h-full animate-toast-progress ${
                  isSuccess
                    ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                    : isError
                    ? 'bg-rose-500 shadow-[0_0_8px_#f43f5e]'
                    : isWarning
                    ? 'bg-amber-400 shadow-[0_0_8px_#fbbf24]'
                    : 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]'
                }`}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
