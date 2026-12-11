import React from 'react';
import { useLanguage } from '../../context/LanguageContext';

export const TrustSection: React.FC = () => {
  const { language } = useLanguage();

  const trustItems = [
    {
      title: 'Fast Delivery',
      titleBn: 'দ্রুত ডেলিভারি',
      desc: 'Top-ups and digital keys delivered within 2 to 5 minutes after verification.',
      descBn: 'অর্ডার কনফার্মেশনের পর ২ থেকে ৫ মিনিটের মধ্যে দ্রুত ডেলিভারি।',
      border: 'hover:border-amber-400/60',
      accent: 'text-amber-300'
    },
    {
      title: 'Secure Payments',
      titleBn: '১০০% নিরাপদ পেমেন্ট',
      desc: 'bKash, Nagad, Rocket, and Wallet checkout with zero password risk.',
      descBn: 'বিকাশ, নগদ ও রকেটে সম্পূর্ণ নিরাপদ লেনদেন। কোনো পাসওয়ার্ড প্রয়োজন নেই।',
      border: 'hover:border-emerald-400/60',
      accent: 'text-emerald-300'
    },
    {
      title: '24/7 Live Support',
      titleBn: 'সার্বক্ষণিক কাস্টমার কেয়ার',
      desc: 'Friendly human support via Live Chat, WhatsApp, Telegram, and tickets.',
      descBn: 'লাইভ চ্যাট, হোয়াটসঅ্যাপ ও টেলিগ্রামে সার্বক্ষণিক সহায়তা।',
      border: 'hover:border-cyan-400/60',
      accent: 'text-cyan-300'
    },
    {
      title: 'Trusted Gaming Store',
      titleBn: 'নির্ভরযোগ্য গেমিং শপ',
      desc: 'Verified digital panels and keys tailored for Bangladeshi gamers.',
      descBn: 'বাংলাদেশী গেমারদের জন্য নির্ভরযোগ্য ও আসল ডিজিটাল প্রোডাক্ট।',
      border: 'hover:border-purple-400/60',
      accent: 'text-purple-300'
    }
  ];

  return (
    <section className="py-5 sm:py-7 bg-[#070a16] border-b border-slate-800/80 relative">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          {trustItems.map((item, idx) => (
            <div
              key={idx}
              className={`p-4 sm:p-5 rounded-2xl bg-[#0c1124] border border-slate-800/90 ${item.border} transition-all duration-200 hover:-translate-y-1 shadow-md`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <h3 className={`text-xs sm:text-sm font-black tracking-wide ${item.accent}`}>
                  {language === 'bn' ? item.titleBn : item.title}
                </h3>
                <span className="text-[10px] font-mono text-slate-500 font-bold">
                  0{idx + 1}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-400 leading-relaxed font-medium">
                {language === 'bn' ? item.descBn : item.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
