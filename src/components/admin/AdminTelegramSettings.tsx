import React, { useState } from 'react';
import { useAdmin } from '../../context/AdminContext';
import {
  Send,
  Check,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';

export const AdminTelegramSettings: React.FC = () => {
  const { telegramSettings, updateTelegramSettings, testTelegramNotification } = useAdmin();

  const [botToken, setBotToken] = useState(telegramSettings.botToken || '');
  const [chatId, setChatId] = useState(telegramSettings.chatId || '');
  const [enabled, setEnabled] = useState(telegramSettings.enabled || false);

  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateTelegramSettings({
      botToken: botToken.trim(),
      chatId: chatId.trim(),
      enabled
    });
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const handleTestNotification = async () => {
    if (!botToken.trim() || !chatId.trim()) {
      setTestResult({ success: false, message: 'Please enter Bot Token and Chat ID first.' });
      return;
    }

    setIsTesting(true);
    setTestResult(null);

    // Save state first
    updateTelegramSettings({
      botToken: botToken.trim(),
      chatId: chatId.trim(),
      enabled: true
    });

    const res = await testTelegramNotification();
    setIsTesting(false);
    setTestResult(res);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      
      {/* Header */}
      <div className="pb-4 border-b border-slate-800">
        <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
          <Send className="w-6 h-6 text-sky-400" />
          <span>Telegram Bot Instant Order Alerts</span>
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Receive real-time push notifications on Telegram whenever a customer submits an order, TrxID, or wallet deposit.
        </p>
      </div>

      {/* Admin Login 2FA OTP Server Secret Notice */}
      <div className="p-4 sm:p-5 rounded-2xl bg-red-950/35 border border-red-500/35 text-xs space-y-2 leading-relaxed">
        <div className="flex items-center gap-2 font-bold text-amber-300">
          <ShieldCheck className="w-4 h-4 text-red-400 shrink-0" />
          <span>Admin Login 2FA OTP (Server-Side Protection)</span>
        </div>
        <p className="text-slate-300">
          For security, Admin Login OTP codes are sent strictly from the server using Environment Variables — never stored in frontend code. Add{' '}
          <span className="font-mono text-amber-300">TELEGRAM_BOT_TOKEN</span> (from <span className="text-white">@BotFather</span>) and{' '}
          <span className="font-mono text-amber-300">TELEGRAM_CHAT_ID</span> (from <span className="text-white">@userinfobot</span>) under{' '}
          <strong className="text-white">Vercel → Settings → Environment Variables</strong> to enforce a 6-digit Telegram OTP on every Admin login.
        </p>
      </div>

      {/* Main Settings Box */}
      <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-7 shadow-xl space-y-6">
        
        {/* Status Callout */}
        <div className={`p-4 rounded-2xl border flex items-center justify-between ${
          enabled && botToken && chatId
            ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
            : 'bg-[#090c16] border-slate-800 text-slate-400'
        }`}>
          <div className="flex items-center gap-3">
            <div className={`w-3 h-3 rounded-full ${enabled && botToken ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`}></div>
            <div>
              <h4 className="text-xs font-bold text-white">
                {enabled && botToken ? 'Telegram Alert Dispatcher: ACTIVE' : 'Telegram Notifications: DISABLED'}
              </h4>
              <p className="text-[11px] text-slate-400">
                {enabled && botToken ? `Configured for Chat ID: ${chatId}` : 'Toggle enabled below to start receiving push alerts.'}
              </p>
            </div>
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <span className="text-xs font-bold text-white">Enable Alerts:</span>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="w-5 h-5 rounded text-sky-500 accent-sky-500 cursor-pointer"
            />
          </label>
        </div>

        {/* Test Result Message */}
        {testResult && (
          <div className={`p-4 rounded-2xl border text-xs flex items-center gap-3 animate-in fade-in ${
            testResult.success
              ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
          }`}>
            {testResult.success ? (
              <Check className="w-5 h-5 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
            )}
            <div>
              <p className="font-bold">{testResult.success ? 'Success!' : 'Notification Error'}</p>
              <p className="text-[11px] mt-0.5">{testResult.message}</p>
            </div>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          
          <div>
            <label className="block text-slate-300 font-semibold mb-1">
              Telegram Bot Token <span className="text-rose-400">*</span>
            </label>
            <input
              type="password"
              placeholder="e.g. 7192847192:AAHk..."
              value={botToken}
              onChange={(e) => setBotToken(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl bg-[#090c16] border border-slate-700 text-white font-mono text-xs focus:outline-none focus:border-sky-400"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Create a free bot via Telegram @BotFather to get your secret token.
            </p>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">
              Admin Telegram Chat ID <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. 192847291 or -100192847291"
              value={chatId}
              onChange={(e) => setChatId(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl bg-[#090c16] border border-slate-700 text-white font-mono text-xs focus:outline-none focus:border-sky-400"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Get your chat ID from Telegram bot @userinfobot or @GetMyChatID_Bot.
            </p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <button
              type="submit"
              className="flex-1 py-3.5 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs uppercase tracking-wider shadow-lg shadow-sky-950/40 transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>{saveSuccess ? 'Settings Saved ✓' : 'Save Bot Settings'}</span>
            </button>

            <button
              type="button"
              disabled={isTesting}
              onClick={handleTestNotification}
              className="py-3.5 px-6 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs uppercase tracking-wider shadow-lg transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{isTesting ? 'Sending Test...' : 'Send Test Notification'}</span>
            </button>
          </div>
        </form>

        {/* Message Template Preview (Requirement 7) */}
        <div className="p-4 rounded-2xl bg-[#080a14] border border-slate-800 space-y-2">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Telegram Alert Preview (Automated):
          </span>
          <pre className="p-3 bg-black/60 border border-slate-800 rounded-xl font-mono text-[11px] text-emerald-400 whitespace-pre-wrap leading-relaxed">
{`🚨 New FF YT SHOP Order! A customer submitted a Transaction ID for verification.

• Order ID: #6832
• Customer: Demo Customer (customer@example.com)
• Product: DRIP WIRE - NON ROOT
• Package/Duration: 1 Hour Key (1 Hour)
• Amount: ৳14
• Method: BKASH (TrxID Verified Queue)
• Status: Payment Verification

Please open Admin Panel to verify TrxID and approve.`}
          </pre>
        </div>

      </div>

    </div>
  );
};
