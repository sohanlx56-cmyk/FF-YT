import React from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Top-level React ErrorBoundary so any unexpected runtime exception or mobile storage
 * error displays a clean recovery screen instead of turning the viewport blank.
 */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.warn('[FF YT SHOP Recovery Boundary]:', error, info?.componentStack);
  }

  handleRecover = () => {
    try {
      const keepKeys = new Set(['2xe_auth_active', '2xe_user', '2xe_lang']);
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && key.startsWith('2xe_') && !keepKeys.has(key)) {
          localStorage.removeItem(key);
        }
      }
    } catch {
      // ignore storage errors
    }
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4F7FB] text-slate-900 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl p-7 text-center shadow-xl space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-black text-slate-900">Display Recovery Needed</h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              Your browser ran low on memory or encountered a temporary state error. Tap below to restore cleanly without losing your account.
            </p>
            <button
              type="button"
              onClick={this.handleRecover}
              className="w-full py-3 px-5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Restore Storefront</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
