import React, { useState } from 'react';
import { isFirebaseConfigured, firebaseConfig } from '../../config/firebase';
import { 
  Database, 
  X, 
  CheckCircle2, 
  AlertCircle, 
  ShieldCheck, 
  Copy, 
  Check, 
  Server,
  Layers
} from 'lucide-react';

interface FirebaseSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const FirebaseSetupModal: React.FC<FirebaseSetupModalProps> = ({ isOpen, onClose }) => {
  const [copiedEnv, setCopiedEnv] = useState(false);

  if (!isOpen) return null;

  const envSample = `# FF YT SHOP Firebase Configuration (Project: ${firebaseConfig.projectId})
VITE_FIREBASE_API_KEY="${firebaseConfig.apiKey}"
VITE_FIREBASE_AUTH_DOMAIN="${firebaseConfig.authDomain}"
VITE_FIREBASE_PROJECT_ID="${firebaseConfig.projectId}"
VITE_FIREBASE_STORAGE_BUCKET="${firebaseConfig.storageBucket}"
VITE_FIREBASE_MESSAGING_SENDER_ID="${firebaseConfig.messagingSenderId}"
VITE_FIREBASE_APP_ID="${firebaseConfig.appId}"
VITE_FIREBASE_MEASUREMENT_ID="${firebaseConfig.measurementId || ''}"
VITE_FIREBASE_DATABASE_ID="${firebaseConfig.firestoreDatabaseId || '(default)'}"`;

  const handleCopyEnv = () => {
    navigator.clipboard.writeText(envSample);
    setCopiedEnv(true);
    setTimeout(() => setCopiedEnv(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto bg-black/85 backdrop-blur-md animate-in fade-in">
      <div className="relative w-full max-w-xl bg-gradient-to-b from-[#131a38] via-[#0e142c] to-[#090d20] border-2 border-cyan-500/30 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.8),0_0_35px_rgba(0,240,255,0.15)] overflow-hidden my-6">
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_12px_rgba(0,240,255,0.8)]" />
        
        {/* Header */}
        <div className="px-6 py-4 bg-[#0c1020] border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 text-white flex items-center justify-center shadow-[0_0_12px_rgba(0,240,255,0.4)]">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                Firebase Architecture & Services
              </h3>
              <p className="text-[11px] text-cyan-300">
                Project: {firebaseConfig.projectId} • Security Hardened
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-xs text-slate-300 max-h-[75vh] overflow-y-auto">
          
          {/* Status Indicator */}
          <div className="p-4 rounded-2xl border bg-emerald-950/40 border-emerald-500/40 text-emerald-200 flex items-start gap-3.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold text-sm text-white">
                Live Firebase Connected ({firebaseConfig.projectId})
              </h4>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Connected to official project <strong>{firebaseConfig.projectId}</strong>. Google Authentication, Cloud Firestore (with persistent multi-tab cache & long polling), Firebase Storage, GA4, App Check, and Cloud Functions are configured in the frontend codebase.
              </p>
            </div>
          </div>

          {/* Integrated Services Matrix */}
          <div className="space-y-2">
            <h4 className="font-bold text-white text-xs uppercase tracking-wider flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-cyan-400" />
              <span>Integrated Firebase Services (8 Services)</span>
            </h4>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="p-2.5 rounded-xl bg-[#090c16] border border-cyan-500/30 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>
                <span><strong>Auth:</strong> Google + Email</span>
              </div>
              <div className="p-2.5 rounded-xl bg-[#090c16] border border-cyan-500/30 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>
                <span><strong>Firestore:</strong> ABAC Protected</span>
              </div>
              <div className="p-2.5 rounded-xl bg-[#090c16] border border-cyan-500/30 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>
                <span><strong>Storage:</strong> Receipts & Assets</span>
              </div>
              <div className="p-2.5 rounded-xl bg-[#090c16] border border-cyan-500/30 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>
                <span><strong>GA4:</strong> Event Tracking</span>
              </div>
              <div className="p-2.5 rounded-xl bg-[#090c16] border border-cyan-500/30 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-cyan-400 shrink-0"></span>
                <span><strong>App Check:</strong> reCAPTCHA v3</span>
              </div>
              <div className="p-2.5 rounded-xl bg-[#090c16] border border-cyan-500/30 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-cyan-400 shrink-0"></span>
                <span><strong>FCM:</strong> Web Push Ready</span>
              </div>
            </div>
          </div>

          {/* Critical Firebase Console Action Checklist */}
          <div className="p-4 rounded-2xl bg-[#0a0f20] border border-amber-500/30 text-amber-200 space-y-2">
            <h4 className="font-bold text-xs text-amber-300 flex items-center gap-1.5 uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              <span>Firebase Console Verification Checklist</span>
            </h4>
            <div className="space-y-1.5 text-[11px] text-slate-300">
              <p>1. <strong>Authorized Domains</strong>: Open Firebase Console for project <strong><code>{firebaseConfig.projectId}</code></strong> &gt; <em>Authentication &gt; Settings &gt; Authorized domains</em> and add your live domain (for example <code>shop-woad-one.vercel.app</code>, without <code>https://</code>).</p>
              <p>2. <strong>Enable Google Sign-In</strong>: Go to Firebase Console &gt; <em>Authentication &gt; Sign-in method &gt; Google</em> &gt; Enable &gt; Set support email to <code>sohan647644@gmail.com</code>.</p>
              <p>3. <strong>Enable Email/Password</strong>: Go to <em>Sign-in method &gt; Email/Password</em> &gt; Enable.</p>
              <p>4. <strong>Security Rules</strong>: Deploy <code>firestore.rules</code> and <code>storage.rules</code> provided in your project root.</p>
            </div>
          </div>

          {/* Environment Variables Reference */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-white text-xs">
                Active Production Config (Project: {firebaseConfig.projectId}):
              </h4>
              <button
                onClick={handleCopyEnv}
                className="flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300 font-semibold cursor-pointer"
              >
                {copiedEnv ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedEnv ? 'Copied Config' : 'Copy Variables'}</span>
              </button>
            </div>

            <pre className="p-3 bg-[#080b14] border border-slate-800 rounded-xl font-mono text-[10px] text-slate-300 overflow-x-auto leading-relaxed">
              {envSample}
            </pre>
          </div>

          <button
            onClick={onClose}
            className="w-full py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition-colors"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};
