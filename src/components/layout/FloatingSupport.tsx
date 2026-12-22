import React, { useState, useEffect, useRef } from 'react';
import { Headset, X, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '../../context/LanguageContext';
import { useAdmin } from '../../context/AdminContext';
import { OFFICIAL_SOCIAL_LOGOS } from '../../utils/paymentLogos';

interface FloatingSupportProps {
  onOpenSupportModal?: () => void;
  onOpenAuth?: () => void;
}

const normalizeTelegramUrl = (raw?: string): string => {
  const val = (raw || '').trim();
  if (!val) return '';
  if (val.startsWith('http://') || val.startsWith('https://')) return val;
  const cleaned = val.replace(/^@/, '').replace(/^t\.me\//i, '');
  return cleaned ? `https://t.me/${cleaned}` : '';
};

const normalizeExternalUrl = (raw?: string): string => {
  const val = (raw || '').trim();
  if (!val) return '';
  if (val.startsWith('http://') || val.startsWith('https://')) return val;
  return `https://${val}`;
};

export const FloatingSupport: React.FC<FloatingSupportProps> = () => {
  const [isOpen, setIsOpen] = useState(false);
  const { language } = useLanguage();
  const { siteSettings } = useAdmin();
  const containerRef = useRef<HTMLDivElement>(null);

  // Close when clicking outside
  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  const cleanWa = (siteSettings.whatsappNumber || '').replace(/[^0-9]/g, '');
  const waDirectUrl = cleanWa
    ? `https://wa.me/${cleanWa}?text=${encodeURIComponent('Hello FF YT SHOP, I need help!')}`
    : '';
  const waGroupUrl = normalizeExternalUrl(siteSettings.whatsappGroupUrl);
  const tgDirectUrl = normalizeTelegramUrl(siteSettings.telegramContactUrl);
  const tgGroupUrl = normalizeTelegramUrl(
    siteSettings.telegramGroupUrl || siteSettings.telegramChannelUrl
  );

  const channels = [
    {
      id: 'wa-group',
      label: language === 'bn' ? 'হোয়াটসঅ্যাপ গ্রুপ' : 'WhatsApp Group',
      logo: OFFICIAL_SOCIAL_LOGOS.whatsapp,
      url: waGroupUrl,
      ringClass: 'ring-emerald-400/70 shadow-[0_0_24px_rgba(37,211,102,0.55)]',
      labelClass: 'border-emerald-300 text-emerald-800 shadow-[0_6px_18px_-4px_rgba(16,185,129,0.42)]',
      emptyMsg:
        language === 'bn'
          ? 'অ্যাডমিন প্যানেল থেকে WhatsApp Group লিংক এখনো যোগ করা হয়নি।'
          : 'WhatsApp Group link has not been added in Admin Panel yet.',
    },
    {
      id: 'wa-direct',
      label: language === 'bn' ? 'হোয়াটসঅ্যাপ' : 'WhatsApp',
      logo: OFFICIAL_SOCIAL_LOGOS.whatsapp,
      url: waDirectUrl,
      ringClass: 'ring-emerald-400/70 shadow-[0_0_24px_rgba(37,211,102,0.55)]',
      labelClass: 'border-emerald-300 text-emerald-800 shadow-[0_6px_18px_-4px_rgba(16,185,129,0.42)]',
      emptyMsg:
        language === 'bn'
          ? 'অ্যাডমিন প্যানেল থেকে WhatsApp নম্বর এখনো যোগ করা হয়নি।'
          : 'WhatsApp number has not been added in Admin Panel yet.',
    },
    {
      id: 'tg-group',
      label: language === 'bn' ? 'টেলিগ্রাম গ্রুপ' : 'Telegram Group',
      logo: OFFICIAL_SOCIAL_LOGOS.telegram,
      url: tgGroupUrl,
      ringClass: 'ring-sky-400/80 shadow-[0_0_24px_rgba(14,165,233,0.58)]',
      labelClass: 'border-sky-300 text-sky-800 shadow-[0_6px_18px_-4px_rgba(14,165,233,0.42)]',
      emptyMsg:
        language === 'bn'
          ? 'অ্যাডমিন প্যানেল থেকে Telegram Group লিংক এখনো যোগ করা হয়নি।'
          : 'Telegram Group link has not been added in Admin Panel yet.',
    },
    {
      id: 'tg-direct',
      label: language === 'bn' ? 'টেলিগ্রাম' : 'Telegram',
      logo: OFFICIAL_SOCIAL_LOGOS.telegram,
      url: tgDirectUrl,
      ringClass: 'ring-sky-400/80 shadow-[0_0_24px_rgba(14,165,233,0.58)]',
      labelClass: 'border-sky-300 text-sky-800 shadow-[0_6px_18px_-4px_rgba(14,165,233,0.42)]',
      emptyMsg:
        language === 'bn'
          ? 'অ্যাডমিন প্যানেল থেকে Telegram ইউজারনেম এখনো যোগ করা হয়নি।'
          : 'Telegram username has not been added in Admin Panel yet.',
    },
  ];

  const handleChannelClick = (
    e: React.MouseEvent,
    item: (typeof channels)[number]
  ) => {
    if (!item.url) {
      e.preventDefault();
      toast.info(item.emptyMsg);
      return;
    }
    setIsOpen(false);
  };

  return (
    <div
      ref={containerRef}
      className="fixed bottom-[78px] right-3.5 md:bottom-6 md:right-6 z-40 flex flex-col items-end"
    >
      {/* Vertical floating speed-dial stack shown right above the Help button */}
      {isOpen && (
        <div className="mb-3.5 flex flex-col items-end gap-3 animate-modal-pop">
          {channels.map((item, idx) => (
            <a
              key={item.id}
              href={item.url || '#'}
              target={item.url ? '_blank' : undefined}
              rel={item.url ? 'noopener noreferrer' : undefined}
              onClick={(e) => handleChannelClick(e, item)}
              style={{ animationDelay: `${idx * 35}ms` }}
              className="group flex flex-col items-center gap-1 cursor-pointer focus:outline-none"
            >
              {/* Small label sitting cleanly right above the official logo */}
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/95 backdrop-blur-md border text-[10px] font-extrabold tracking-tight whitespace-nowrap transition-transform group-hover:scale-105 ${item.labelClass}`}
              >
                <span>{item.label}</span>
                {item.url && <ExternalLink className="w-2.5 h-2.5 opacity-70" />}
              </span>

              {/* Official WhatsApp / Telegram glowing circle logo */}
              <div
                className={`w-12 h-12 rounded-full overflow-hidden bg-white ring-2 transition-transform duration-200 group-hover:scale-110 group-active:scale-95 ${item.ringClass}`}
              >
                <img
                  src={item.logo}
                  alt={item.label}
                  className="w-full h-full object-cover"
                />
              </div>
            </a>
          ))}
        </div>
      )}

      {/* Upgraded Pretty Glowing Corner Support Button */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-label={language === 'bn' ? 'সাপোর্ট মেনু খুলুন' : 'Open WhatsApp & Telegram support'}
        title={language === 'bn' ? 'WhatsApp ও Telegram সাপোর্ট' : 'WhatsApp & Telegram Support'}
        className="btn-tactile relative group cursor-pointer focus:outline-none"
      >
        {/* Outer soft pulsing halo */}
        {!isOpen && (
          <span className="pointer-events-none absolute -inset-1.5 rounded-full bg-gradient-to-tr from-blue-500 via-cyan-400 to-emerald-400 opacity-55 blur-md animate-pulse" />
        )}

        <div
          className={`relative flex items-center gap-2 rounded-full border-2 border-white text-white transition-all duration-300 ${
            isOpen
              ? 'w-12 h-12 justify-center bg-gradient-to-br from-rose-500 to-pink-600 shadow-[0_10px_28px_rgba(244,63,94,0.55)]'
              : 'h-12 px-3.5 sm:px-4 bg-gradient-to-br from-blue-600 via-cyan-500 to-emerald-500 shadow-[0_12px_32px_rgba(14,165,233,0.58),0_0_24px_rgba(16,185,129,0.38)] hover:brightness-110'
          }`}
        >
          {isOpen ? (
            <X className="w-5 h-5 stroke-[2.5]" />
          ) : (
            <>
              <div className="relative flex items-center justify-center">
                <Headset className="w-5 h-5 stroke-[2.2]" />
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-300 ring-2 ring-cyan-500 animate-ping" />
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-300 ring-2 ring-cyan-500" />
              </div>
              <span className="hidden sm:inline text-xs font-extrabold tracking-wide whitespace-nowrap">
                {language === 'bn' ? 'সাহায্য' : 'Help'}
              </span>
            </>
          )}
        </div>
      </button>
    </div>
  );
};
