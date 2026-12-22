import React from 'react';
import { Zap, ShieldCheck, Headphones, Lock } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { OFFICIAL_PAYMENT_LOGOS } from '../../utils/paymentLogos';

export const TrustGuaranteeStrip: React.FC = () => {
  const { language } = useLanguage();

  const items = [
    {
      icon: Zap,
      title: language === 'bn' ? 'ইনস্ট্যান্ট অটো ডেলিভারি' : 'Instant Auto Delivery',
      desc:
        language === 'bn'
          ? 'পেমেন্ট কনফার্ম হওয়ার সাথে সাথেই লাইসেন্স কি ডেলিভারি।'
          : 'Fresh license keys unlocked immediately after checkout.',
      accent: 'from-red-600 to-rose-600',
      halo: 'shadow-[0_10px_28px_-12px_rgba(220,38,38,0.2)] border-rose-200/85 hover:border-red-400',
      iconGlow: 'shadow-[0_6px_18px_-3px_rgba(220,38,38,0.45)]',
    },
    {
      icon: ShieldCheck,
      title: language === 'bn' ? '১০০% ভেরিফাইড ও সেফ' : '100% Verified & Safe',
      desc:
        language === 'bn'
          ? 'প্রতিটি প্যানেল ও কি লাইভ স্ট্যাটাসসহ চেক করে দেওয়া হয়।'
          : 'Every panel is verified with live status & safe stock tracking.',
      accent: 'from-emerald-500 to-teal-500',
      halo: 'shadow-[0_10px_28px_-12px_rgba(16,185,129,0.2)] border-emerald-200/85 hover:border-emerald-400',
      iconGlow: 'shadow-[0_6px_18px_-3px_rgba(16,185,129,0.45)]',
    },
    {
      icon: Lock,
      title: language === 'bn' ? 'নিরাপদ পেমেন্ট সিস্টেম' : 'Trusted Payment Gateways',
      desc:
        language === 'bn'
          ? 'bKash, Nagad এবং UPI/Paytm দিয়ে নিরাপদ ওয়ালেট ও অর্ডার।'
          : 'Protected checkout via bKash, Nagad & UPI/Paytm.',
      accent: 'from-slate-800 to-red-700',
      halo: 'shadow-[0_10px_28px_-12px_rgba(15,23,42,0.18)] border-rose-200/85 hover:border-red-400',
      iconGlow: 'shadow-[0_6px_18px_-3px_rgba(15,23,42,0.4)]',
      showLogos: true,
    },
    {
      icon: Headphones,
      title: language === 'bn' ? '২৪/৭ হোয়াটসঅ্যাপ ও টেলিগ্রাম' : '24/7 WhatsApp & Telegram',
      desc:
        language === 'bn'
          ? 'যেকোনো কি বা পেমেন্ট সাহায্য সরাসরি হোয়াটসঅ্যাপ ও টেলিগ্রামে পান।'
          : 'Fast direct help anytime on WhatsApp & Telegram channels.',
      accent: 'from-amber-500 to-orange-500',
      halo: 'shadow-[0_10px_28px_-12px_rgba(245,158,11,0.24)] border-amber-200/90 hover:border-amber-400',
      iconGlow: 'shadow-[0_8px_22px_-3px_rgba(245,158,11,0.5)]',
    },
  ];

  return (
    <section className="py-4 sm:py-6">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className={`gaming-card-interactive bg-white rounded-2xl border p-4 sm:p-5 flex flex-col gap-2.5 ${item.halo}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`w-10 h-10 rounded-xl bg-gradient-to-br ${item.accent} text-white flex items-center justify-center shrink-0 ${item.iconGlow}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  {item.showLogos && (
                    <div className="flex items-center gap-1">
                      <img
                        src={OFFICIAL_PAYMENT_LOGOS.bkash}
                        alt="bKash"
                        className="w-6 h-6 rounded-md object-cover border border-slate-200 shadow-xs"
                      />
                      <img
                        src={OFFICIAL_PAYMENT_LOGOS.nagad}
                        alt="Nagad"
                        className="w-6 h-6 rounded-md object-cover border border-slate-200 shadow-xs"
                      />
                      <img
                        src={OFFICIAL_PAYMENT_LOGOS.upi}
                        alt="UPI"
                        className="w-6 h-6 rounded-md object-cover border border-slate-200 shadow-xs"
                      />
                    </div>
                  )}
                </div>
                <div>
                  <h3 className="font-display text-sm font-extrabold text-slate-900 leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed mt-1">
                    {item.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
