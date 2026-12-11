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
    <div className="bg-[#0A1326] text-slate-200 py-1.5 px-3 sm:px-4 border-b border-[#182544] relative">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 text-[11px] sm:text-xs">
        <div className="flex items-center gap-2 overflow-hidden min-w-0">
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/35 text-[#00F0FF] font-extrabold text-[10px] uppercase tracking-wider shrink-0">
            <Zap className="w-3 h-3" />
            <span>Notice</span>
          </span>
          <span className="truncate font-medium text-slate-300">
            {(language === 'bn'
              ? siteSettings.noticeTextBn || siteSettings.noticeMarquee
              : siteSettings.noticeText || siteSettings.noticeMarquee) ||
              (language === 'bn'
                ? '২৪/৭ ইনস্ট্যান্ট প্যানেল কি ডেলিভারি চালু রয়েছে • প্রি-স্টকড অরিজিনাল লাইসেন্স কি'
                : '24/7 Automated Free Fire Panel Key Delivery • Real Pre-Stocked Inventory')}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsVisible(false)}
          className="text-slate-400 hover:text-white p-0.5 rounded transition-colors shrink-0 cursor-pointer"
          aria-label="Dismiss notice"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
