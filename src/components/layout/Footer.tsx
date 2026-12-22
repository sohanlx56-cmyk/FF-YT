import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useAdmin } from '../../context/AdminContext';
import { ActiveTab } from './BottomNav';
import { OFFICIAL_PAYMENT_LOGOS, OFFICIAL_SOCIAL_LOGOS } from '../../utils/paymentLogos';
import { BrandLogoMark } from '../common/BrandLogoMark';

interface FooterProps {
  onSelectTab: (tab: ActiveTab) => void;
  onOpenLegal: (page: string) => void;
  onOpenAdmin?: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onSelectTab, onOpenLegal, onOpenAdmin }) => {
  const { language } = useLanguage();
  const { siteSettings, customPages } = useAdmin();
  const footerCustomPages = customPages.filter((p) => p.published && p.showInFooter !== false);

  const brandPrefix = siteSettings.brandPrefix || 'FF YT ';
  const brandHighlight = siteSettings.brandHighlight || 'SHOP';
  const cleanWa = (siteSettings.whatsappNumber || '8801799882211').replace(/[^0-9]/g, '');

  const panelCategoryLinks = [
    { label: 'Non-Root Panels', labelBn: 'নন-রুট প্যানেল' },
    { label: 'Root Pro Panels', labelBn: 'রুট প্রো প্যানেল' },
    { label: 'iPhone & iOS Editions', labelBn: 'আইফোন ও আইওএস প্যানেল' },
    { label: 'PC Emulator Suite', labelBn: 'পিসি এমুলেটর প্যানেল' },
  ];

  return (
    <footer className="relative z-10 bg-white text-slate-600 text-xs border-t border-rose-100 shadow-[0_-12px_32px_-20px_rgba(220,38,38,0.14)] pt-10 pb-20 md:pb-10">
      <div className="absolute top-0 inset-x-0 h-[3px] glow-top-bar" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8 pb-8 border-b border-rose-100">
          {/* Brand Info */}
          <div className="lg:col-span-2 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <BrandLogoMark size="md" logoUrl={siteSettings.logoUrl} />
              <span className="font-display text-lg font-black text-slate-900 tracking-tight">
                {brandPrefix}
                <span className="text-gradient-cyan">{brandHighlight}</span>
              </span>
            </div>

            <p className="text-slate-500 leading-relaxed max-w-sm">
              {language === 'bn'
                ? siteSettings.footerDescriptionBn ||
                  'FF YT SHOP হলো বিশ্বস্ত ডিজিটাল প্যানেল ও লাইসেন্স কি মার্কেটপ্লেস। বিকাশ, নগদ, ইউপিআই ও ওয়ালেটের মাধ্যমে তাৎক্ষণিক ডেলিভারি।'
                : siteSettings.footerDescription ||
                  'Trusted digital panel storefront with instant wallet delivery, verified bKash/Nagad/UPI payments, and live key stock.'}
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={`https://wa.me/${cleanWa}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-700 text-[11px] font-bold shadow-[0_4px_14px_-4px_rgba(16,185,129,0.35)] transition-all"
              >
                <img src={OFFICIAL_SOCIAL_LOGOS.whatsapp} alt="WhatsApp" className="w-4 h-4 rounded-full object-cover" />
                <span>WhatsApp</span>
              </a>

              <a
                href={siteSettings.telegramContactUrl || siteSettings.telegramChannelUrl || 'https://t.me/ffytshop'}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-300 text-sky-700 text-[11px] font-bold shadow-[0_4px_14px_-4px_rgba(14,165,233,0.35)] transition-all"
              >
                <img src={OFFICIAL_SOCIAL_LOGOS.telegram} alt="Telegram" className="w-4 h-4 rounded-full object-cover" />
                <span>Telegram</span>
              </a>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-slate-900 font-bold text-xs tracking-wider uppercase mb-3">
              {language === 'bn' ? 'দ্রুত লিঙ্ক' : 'Quick Links'}
            </h4>
            <ul className="space-y-2">
              <li>
                <button type="button" onClick={() => onSelectTab('home')} className="hover:text-red-600 transition-colors cursor-pointer">
                  {language === 'bn' ? 'হোম পেজ' : 'Home'}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onSelectTab('games')} className="hover:text-red-600 transition-colors cursor-pointer">
                  {language === 'bn' ? 'সকল প্যানেল' : 'All Panels'}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onSelectTab('track')} className="hover:text-red-600 transition-colors cursor-pointer">
                  {language === 'bn' ? 'অর্ডার ট্র্যাকিং' : 'Track Order'}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onSelectTab('add-fund')} className="hover:text-red-600 transition-colors cursor-pointer">
                  {language === 'bn' ? 'অ্যাড ফান্ড / ওয়ালেট' : 'Add Money / Wallet'}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onSelectTab('my-keys')} className="hover:text-red-600 transition-colors cursor-pointer">
                  {language === 'bn' ? 'আমার লাইসেন্স কিজ' : 'My License Keys'}
                </button>
              </li>
            </ul>
          </div>

          {/* Categories */}
          <div>
            <h4 className="text-slate-900 font-bold text-xs tracking-wider uppercase mb-3">
              {language === 'bn' ? 'প্যানেল ক্যাটাগরি' : 'Categories'}
            </h4>
            <ul className="space-y-2">
              {panelCategoryLinks.map((item) => (
                <li key={item.label}>
                  <button type="button" onClick={() => onSelectTab('games')} className="hover:text-red-600 transition-colors cursor-pointer text-left">
                    {language === 'bn' ? item.labelBn : item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Help & Legal */}
          <div>
            <h4 className="text-slate-900 font-bold text-xs tracking-wider uppercase mb-3">
              {language === 'bn' ? 'সহায়তা ও নিয়মাবলী' : 'Help & Legal'}
            </h4>
            <ul className="space-y-2">
              <li>
                <button type="button" onClick={() => onSelectTab('support')} className="hover:text-red-600 transition-colors cursor-pointer">
                  {language === 'bn' ? 'কাস্টমার সাপোর্ট' : 'Support Desk'}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenLegal('terms')} className="hover:text-red-600 transition-colors cursor-pointer">
                  Terms & Conditions
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenLegal('privacy')} className="hover:text-red-600 transition-colors cursor-pointer">
                  Privacy Policy
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenLegal('refund')} className="hover:text-red-600 transition-colors cursor-pointer">
                  Refund Policy
                </button>
              </li>
              {footerCustomPages.map((cp) => (
                <li key={cp.id}>
                  <button type="button" onClick={() => onOpenLegal(cp.slug)} className="hover:text-red-600 transition-colors cursor-pointer">
                    {language === 'bn' && cp.titleBn ? cp.titleBn : cp.title}
                  </button>
                </li>
              ))}
              {onOpenAdmin && (
                <li>
                  <button type="button" onClick={onOpenAdmin} className="hover:text-red-600 transition-colors cursor-pointer">
                    {language === 'bn' ? 'অ্যাডমিন প্যানেল' : 'Admin Portal'}
                  </button>
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* Supported Gateways with official logos */}
        <div className="py-5 flex flex-col sm:flex-row items-center justify-between gap-3 border-b border-slate-100">
          <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Verified Payment Rails & Instant Key Fulfillment</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 font-bold text-[11px]">
              <img src={OFFICIAL_PAYMENT_LOGOS.bkash} alt="bKash" className="w-4 h-4 rounded object-cover" />
              <span>bKash</span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 font-bold text-[11px]">
              <img src={OFFICIAL_PAYMENT_LOGOS.nagad} alt="Nagad" className="w-4 h-4 rounded object-cover bg-white" />
              <span>Nagad</span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 font-bold text-[11px]">
              <img src={OFFICIAL_PAYMENT_LOGOS.upi} alt="UPI / PhonePe" className="w-4 h-4 rounded object-cover" />
              <span>UPI / Paytm</span>
            </div>
          </div>
        </div>

        <div className="pt-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-slate-400 text-[11px]">
          <p>{siteSettings.copyrightText || `© 2026 ${brandPrefix}${brandHighlight}. All rights reserved.`}</p>
          <p>Trusted Digital Panel Storefront · Instant Key Delivery</p>
        </div>
      </div>
    </footer>
  );
};
