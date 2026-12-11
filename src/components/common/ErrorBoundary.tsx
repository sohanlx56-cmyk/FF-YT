import React from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Top-level React ErrorBoundary so any unexpected runtime exception or mobile storage
 * error displays a clean recovery screen instead of turning the viewport black.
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
    console.warn('[2XESHOP Recovery Boundary]:', error, info?.componentStack);
  }

  handleRecover = () => {
    try {
      // Clear potentially bloated non-auth local cache entries to free mobile RAM/storage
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
        <div className="min-h-screen bg-[#080A12] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#101426] border border-cyan-500/30 rounded-3xl p-7 text-center shadow-2xl space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-black text-white">Display Recovery Needed</h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Your browser ran low on memory or encountered a temporary state error. Tap below to restore cleanly without losing your account.
            </p>
            <button
              type="button"
              onClick={this.handleRecover}
              className="w-full py-3 px-5 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs inline-flex items-center justify-center gap-2 shadow-lg cursor-pointer"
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
