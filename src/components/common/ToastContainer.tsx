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
            className={`pointer-events-auto relative overflow-hidden rounded-2xl border bg-white/95 backdrop-blur-xl p-4 shadow-[0_14px_38px_rgba(15,23,42,0.14)] transition-all duration-300 animate-in slide-in-from-top-5 fade-in ${
              isSuccess
                ? 'border-emerald-200'
                : isError
                ? 'border-rose-200'
                : isWarning
                ? 'border-amber-200'
                : 'border-blue-200'
            }`}
          >
            {/* Top accent bar */}
            <div
              className={`absolute top-0 left-0 right-0 h-[3px] ${
                isSuccess
                  ? 'bg-emerald-500'
                  : isError
                  ? 'bg-rose-500'
                  : isWarning
                  ? 'bg-amber-500'
                  : 'bg-blue-600'
              }`}
            />

            <div className="flex items-start gap-3">
              {/* Icon Container */}
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                  isSuccess
                    ? 'bg-emerald-50 text-emerald-600 border-emerald-200'
                    : isError
                    ? 'bg-rose-50 text-rose-600 border-rose-200'
                    : isWarning
                    ? 'bg-amber-50 text-amber-600 border-amber-200'
                    : 'bg-blue-50 text-blue-600 border-blue-200'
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
                    className={`text-[9px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded border ${
                      isSuccess
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : isError
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : isWarning
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-blue-50 text-blue-700 border-blue-200'
                    }`}
                  >
                    {isSuccess ? 'SUCCESS' : isError ? 'ALERT' : isWarning ? 'WARNING' : 'NOTICE'}
                  </span>
                  <span className="text-[10px] text-blue-600 font-bold font-mono">FF YT SHOP</span>
                </div>

                <h4 className="text-sm font-extrabold text-slate-900 tracking-tight leading-tight">
                  {toast.title}
                </h4>

                {toast.message && (
                  <p className="text-xs mt-1 text-slate-600 leading-relaxed break-words font-medium">
                    {toast.message}
                  </p>
                )}
              </div>

              {/* Close Button */}
              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 transition-colors shrink-0 -mt-1 -mr-1 cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Bottom Progress Countdown Bar */}
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-100 overflow-hidden">
              <div
                className={`h-full animate-toast-progress ${
                  isSuccess
                    ? 'bg-emerald-500'
                    : isError
                    ? 'bg-rose-500'
                    : isWarning
                    ? 'bg-amber-500'
                    : 'bg-blue-600'
                }`}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
