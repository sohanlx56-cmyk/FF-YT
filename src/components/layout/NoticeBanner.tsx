import React, { useState } from 'react';
import { X, Zap } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useAdmin } from '../../context/AdminContext';

export const NoticeBanner: React.FC = () => {
  const [isVisible, setIsVisible] = useState(true);
  const { language } = useLanguage();
  const { siteSettings } = useAdmin();

  if (!isVisible || !siteSettings.isNoticeActive) return null;

  return (
    <div className="bg-gradient-to-r from-red-700 via-red-600 to-rose-600 text-white py-1.5 px-3 sm:px-4 relative shadow-xs">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 text-[11px] sm:text-xs">
        <div className="flex items-center gap-2 overflow-hidden min-w-0">
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/20 text-white font-bold text-[10px] uppercase tracking-wider shrink-0">
            <Zap className="w-3 h-3" />
            <span>Notice</span>
          </span>
          <span className="truncate font-medium text-white/95">
            {(language === 'bn'
              ? siteSettings.noticeTextBn || siteSettings.noticeMarquee
              : siteSettings.noticeText || siteSettings.noticeMarquee) ||
              (language === 'bn'
                ? '২৪/৭ ইনস্ট্যান্ট প্যানেল কি ডেলিভারি চালু রয়েছে'
                : '24/7 Automated Panel Key Delivery · Instant Wallet Fulfillment')}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsVisible(false)}
          className="text-white/80 hover:text-white p-0.5 rounded transition-colors shrink-0 cursor-pointer"
          aria-label="Dismiss notice"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
