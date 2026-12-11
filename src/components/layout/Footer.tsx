import React from 'react';
import { Gamepad2, Send, MessageCircle, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useAdmin } from '../../context/AdminContext';
import { ActiveTab } from './BottomNav';

interface FooterProps {
  onSelectTab: (tab: ActiveTab) => void;
  onOpenLegal: (page: string) => void;
  onOpenAdmin?: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onSelectTab, onOpenLegal, onOpenAdmin }) => {
  const { language } = useLanguage();
  const { siteSettings, customPages } = useAdmin();
  const footerCustomPages = customPages.filter((p) => p.published && p.showInFooter !== false);

  const brandPrefix = siteSettings.brandPrefix || '2XE';
  const brandHighlight = siteSettings.brandHighlight || 'SHOP';
  const primaryColor = siteSettings.theme?.primaryColor || '#00F0FF';
  const cleanWa = (siteSettings.whatsappNumber || '8801799882211').replace(/[^0-9]/g, '');

  const panelCategoryLinks = [
    { label: 'Free Fire Non-Root Panels', labelBn: 'নন-রুট ফ্রি ফায়ার প্যানেল' },
    { label: 'Free Fire Root Panels', labelBn: 'রুট ফ্রি ফায়ার প্যানেল' },
    { label: 'iPhone & iOS Panels', labelBn: 'আইফোন ও আইওএস প্যানেল' },
    { label: 'PC Injector & Tools', labelBn: 'পিসি প্যানেল ও সফটওয়্যার' },
    { label: 'VIP Configs & APK Files', labelBn: 'ভিআইপি ফাইল ও এপিকে' },
  ];

  return (
    <footer className="relative z-10 bg-[#050814]/84 backdrop-blur-xl text-slate-400 text-xs border-t border-cyan-500/15 pt-10 pb-20 md:pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8 pb-8 border-b border-[#151F38]">
          {/* Brand Info */}
          <div className="lg:col-span-2 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#0D1426] border border-cyan-500/40 flex items-center justify-center overflow-hidden">
                {siteSettings.logoUrl ? (
                  <img src={siteSettings.logoUrl} alt="Logo" className="w-full h-full object-cover" />
                ) : (
                  <Gamepad2 className="w-4 h-4" style={{ color: primaryColor }} />
                )}
              </div>
              <span className="font-display text-lg font-black text-white tracking-tight">
                {brandPrefix}
                <span style={{ color: primaryColor }}>{brandHighlight}</span>
              </span>
            </div>

            <p className="text-slate-400 leading-relaxed max-w-sm">
              {language === 'bn'
                ? siteSettings.footerDescriptionBn ||
                  '2XESHOP হলো প্রিমিয়াম ফ্রি ফায়ার প্যানেল এবং ডিজিটাল লাইসেন্স কি মার্কেটপ্লেস। বিকাশ, নগদ, ইউপিআই ও ওয়ালেটের মাধ্যমে তাৎক্ষণিক ডেলিভারি।'
                : siteSettings.footerDescription ||
                  '2XESHOP is a dedicated Free Fire Panel Marketplace for Non-Root, Root, iOS, PC Panels & VIP Tools with instant pre-stocked license key delivery.'}
            </p>

            <div className="flex items-center gap-2 pt-1">
              <a
                href={`https://wa.me/${cleanWa}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1424] hover:bg-[#10203A] border border-emerald-500/30 text-emerald-300 text-[11px] font-bold transition-colors"
                title="WhatsApp Support"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>

              <a
                href={siteSettings.telegramContactUrl || siteSettings.telegramChannelUrl || 'https://t.me/official_2xe'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1424] hover:bg-[#10203A] border border-sky-500/30 text-sky-300 text-[11px] font-bold transition-colors"
                title="Telegram Support"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Telegram</span>
              </a>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-white font-bold text-xs tracking-wider uppercase mb-3">
              {language === 'bn' ? 'দ্রুত লিঙ্ক' : 'Quick Links'}
            </h4>
            <ul className="space-y-2">
              <li>
                <button
                  type="button"
                  onClick={() => onSelectTab('home')}
                  className="hover:text-[#00F0FF] transition-colors cursor-pointer"
                >
                  {language === 'bn' ? 'হোম পেজ' : 'Home'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onSelectTab('games')}
                  className="hover:text-[#00F0FF] transition-colors cursor-pointer"
                >
                  {language === 'bn' ? 'সকল প্যানেল' : 'All Panels'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onSelectTab('track')}
                  className="hover:text-[#00F0FF] transition-colors cursor-pointer"
                >
                  {language === 'bn' ? 'অর্ডার ট্র্যাকিং' : 'Track Order'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onSelectTab('add-fund')}
                  className="hover:text-[#00F0FF] transition-colors cursor-pointer"
                >
                  {language === 'bn' ? 'অ্যাড ফান্ড / ওয়ালেট' : 'Add Fund / Wallet'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onSelectTab('my-keys')}
                  className="hover:text-[#00F0FF] transition-colors cursor-pointer"
                >
                  {language === 'bn' ? 'আমার লাইসেন্স কিজ' : 'My License Keys'}
                </button>
              </li>
            </ul>
          </div>

          {/* Panel Categories */}
          <div>
            <h4 className="text-white font-bold text-xs tracking-wider uppercase mb-3">
              {language === 'bn' ? 'প্যানেল ক্যাটাগরি' : 'Panel Categories'}
            </h4>
            <ul className="space-y-2">
              {panelCategoryLinks.map((item) => (
                <li key={item.label}>
                  <button
                    type="button"
                    onClick={() => onSelectTab('games')}
                    className="hover:text-[#00F0FF] transition-colors cursor-pointer text-left"
                  >
                    {language === 'bn' ? item.labelBn : item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Support & Legal */}
          <div>
            <h4 className="text-white font-bold text-xs tracking-wider uppercase mb-3">
              {language === 'bn' ? 'গ্রাহক সহায়তা' : 'Help & Legal'}
            </h4>
            <ul className="space-y-2">
              <li>
                <button
                  type="button"
                  onClick={() => onSelectTab('support')}
                  className="hover:text-[#00F0FF] transition-colors cursor-pointer"
                >
                  {language === 'bn' ? 'কাস্টমার সাপোর্ট' : 'Support Desk'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal('terms')}
                  className="hover:text-[#00F0FF] transition-colors cursor-pointer"
                >
                  Terms & Conditions
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal('privacy')}
                  className="hover:text-[#00F0FF] transition-colors cursor-pointer"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal('refund')}
                  className="hover:text-[#00F0FF] transition-colors cursor-pointer"
                >
                  Refund Policy
                </button>
              </li>
              {footerCustomPages.map((cp) => (
                <li key={cp.id}>
                  <button
                    type="button"
                    onClick={() => onOpenLegal(cp.slug)}
                    className="hover:text-[#00F0FF] transition-colors cursor-pointer"
                  >
                    {language === 'bn' && cp.titleBn ? cp.titleBn : cp.title}
                  </button>
                </li>
              ))}
              {onOpenAdmin && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="hover:text-[#00F0FF] transition-colors cursor-pointer"
                  >
                    {language === 'bn' ? 'অ্যাডমিন প্যানেল' : 'Admin Portal'}
                  </button>
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* Supported Gateways */}
        <div className="py-5 flex flex-col sm:flex-row items-center justify-between gap-3 border-b border-[#151F38]">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Automated Payment & Pre-Stocked Key Fulfillment</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded bg-[#E2136E]/15 border border-[#E2136E]/35 text-[#F472B6] font-bold text-[11px]">
              bKash
            </span>
            <span className="px-2.5 py-1 rounded bg-[#F7941D]/15 border border-[#F7941D]/35 text-[#FBBF24] font-bold text-[11px]">
              Nagad
            </span>
            <span className="px-2.5 py-1 rounded bg-sky-500/15 border border-sky-500/35 text-sky-300 font-bold text-[11px]">
              India UPI
            </span>
            <span className="px-2.5 py-1 rounded bg-cyan-500/15 border border-cyan-500/35 text-[#00F0FF] font-bold text-[11px]">
              2XE Wallet
            </span>
          </div>
        </div>

        {/* Bottom Copyright */}
        <div className="pt-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-slate-500 text-[11px]">
          <p>{siteSettings.copyrightText || `© 2026 ${brandPrefix}${brandHighlight}. All rights reserved.`}</p>
          <p>Free Fire Panel Marketplace · Instant Key Delivery</p>
        </div>
      </div>
    </footer>
  );
};
