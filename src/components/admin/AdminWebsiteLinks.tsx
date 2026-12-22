import React, { useState } from 'react';
import { useAdmin } from '../../context/AdminContext';
import { 
  Globe, 
  Youtube, 
  Send, 
  Phone, 
  Save, 
  Check, 
  ExternalLink,
  Eye,
  EyeOff,
  Menu
} from 'lucide-react';

export const AdminWebsiteLinks: React.FC = () => {
  const { siteSettings, updateSiteSettings } = useAdmin();

  const [websiteUrl, setWebsiteUrl] = useState(siteSettings.websiteUrl);
  const [youtubeUrl, setYoutubeUrl] = useState(siteSettings.youtubeUrl);
  const [telegramChannelUrl, setTelegramChannelUrl] = useState(siteSettings.telegramChannelUrl);
  const [telegramContactUrl, setTelegramContactUrl] = useState(siteSettings.telegramContactUrl);
  const [telegramGroupUrl, setTelegramGroupUrl] = useState(siteSettings.telegramGroupUrl || '');
  const [whatsappNumber, setWhatsappNumber] = useState(siteSettings.whatsappNumber);
  const [whatsappGroupUrl, setWhatsappGroupUrl] = useState(siteSettings.whatsappGroupUrl || '');
  const [navItems, setNavItems] = useState(siteSettings.navItems);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleToggleNavVisibility = (id: string) => {
    setNavItems(prev => prev.map(item => item.id === id ? { ...item, visible: !item.visible } : item));
  };

  const handleUpdateNavLabel = (id: string, label: string) => {
    setNavItems(prev => prev.map(item => item.id === id ? { ...item, label } : item));
  };

  const handleSaveAll = (e: React.FormEvent) => {
    e.preventDefault();
    updateSiteSettings({
      websiteUrl,
      youtubeUrl,
      telegramChannelUrl,
      telegramContactUrl,
      telegramGroupUrl: telegramGroupUrl.trim(),
      whatsappNumber,
      whatsappGroupUrl: whatsappGroupUrl.trim(),
      navItems
    });
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      
      {/* Header */}
      <div className="pb-4 border-b border-slate-800">
        <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
          <Globe className="w-6 h-6 text-cyan-400" />
          <span>Website Links & Navigation Control</span>
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Manage official WhatsApp/Telegram contacts & group links shown in the corner Help menu, plus header navigation.
        </p>
      </div>

      <form onSubmit={handleSaveAll} className="space-y-6">
        
        {/* Social & Community Links (Requirement 8) */}
        <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-7 shadow-xl space-y-4">
          <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <span>Official Brand & Help Menu Links</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-cyan-400" />
                <span>Primary Website URL</span>
              </label>
              <input
                type="url"
                required
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white font-mono focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                <Youtube className="w-3.5 h-3.5 text-rose-400" />
                <span>Official YouTube Channel</span>
              </label>
              <input
                type="url"
                required
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white font-mono focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5 text-sky-400" />
                <span>Telegram Channel URL</span>
              </label>
              <input
                type="url"
                value={telegramChannelUrl}
                onChange={(e) => setTelegramChannelUrl(e.target.value)}
                placeholder="https://t.me/your_channel"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white font-mono focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5 text-sky-400" />
                <span>Telegram Username / Direct Link</span>
              </label>
              <input
                type="text"
                value={telegramContactUrl}
                onChange={(e) => setTelegramContactUrl(e.target.value)}
                placeholder="@your_username or https://t.me/your_username"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white font-mono focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5 text-cyan-400" />
                <span>Telegram Group Link (Help Menu)</span>
              </label>
              <input
                type="url"
                value={telegramGroupUrl}
                onChange={(e) => setTelegramGroupUrl(e.target.value)}
                placeholder="https://t.me/+your_group_invite"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white font-mono focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-emerald-400" />
                <span>WhatsApp Support Number</span>
              </label>
              <input
                type="text"
                required
                placeholder="+88017XXXXXXXX"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white font-mono focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-emerald-300" />
                <span>WhatsApp Group Invite Link (Help Menu)</span>
              </label>
              <input
                type="url"
                value={whatsappGroupUrl}
                onChange={(e) => setWhatsappGroupUrl(e.target.value)}
                placeholder="https://chat.whatsapp.com/..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white font-mono focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-yellow-400" />
                <span>Top Notice Bar Announcement Text</span>
              </label>
              <textarea
                rows={2}
                value={siteSettings.noticeMarquee || ''}
                onChange={(e) => updateSiteSettings({ noticeMarquee: e.target.value })}
                placeholder="আমাদের সার্ভিস চালু আছে ২৪ ঘণ্টা • টপ আপ ডেলিভারি মাত্র ৫ সেকেন্ডে ডেলিভারি..."
                className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>
        </div>

        {/* Header Navigation Items Visibility & Labels */}
        <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-7 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">
              Header Navigation Menu Items
            </h3>
            <span className="text-[11px] text-slate-400">
              Toggle visibility or rename labels
            </span>
          </div>

          <div className="space-y-2 text-xs">
            {navItems.map(item => (
              <div
                key={item.id}
                className="p-3 rounded-2xl bg-[#090c16] border border-slate-800 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 flex-1">
                  <Menu className="w-4 h-4 text-slate-600" />
                  <input
                    type="text"
                    value={item.label}
                    onChange={(e) => handleUpdateNavLabel(item.id, e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white font-bold text-xs focus:outline-none focus:border-cyan-400 max-w-xs"
                  />
                  <span className="text-slate-500 font-mono text-[11px] hidden sm:inline">
                    {item.url}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleNavVisibility(item.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    item.visible
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                      : 'bg-slate-800 text-slate-500 border border-slate-700'
                  }`}
                >
                  {item.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>{item.visible ? 'Visible' : 'Hidden'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>

        <button
          type="submit"
          className="w-full py-4 rounded-2xl bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-bold text-sm tracking-wider uppercase shadow-xl shadow-cyan-950/40 active:scale-98 transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{savedSuccess ? 'Links Saved Successfully ✓' : 'Save Links & Navigation'}</span>
        </button>
      </form>

    </div>
  );
};
