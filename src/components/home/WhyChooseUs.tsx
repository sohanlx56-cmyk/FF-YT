import React from 'react';
import { Clock, DollarSign, ShieldAlert, HeartHandshake } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export const WhyChooseUs: React.FC = () => {
  const { language } = useLanguage();

  const features = [
    {
      icon: Clock,
      title: 'Fast Delivery',
      titleBn: 'দ্রুততম ডেলিভারি',
      desc: 'Our direct top-up pipeline delivers game credits in an average of under 3 minutes.',
      descBn: 'আমাদের অটোমেটেড সিস্টেমে গড়ে ৩ মিনিটের মধ্যে গেমে টপ-আপ চলে যায়।'
    },
    {
      icon: DollarSign,
      title: 'Affordable Prices',
      titleBn: 'সাশ্রয়ী মূল্য ও সেরা রেট',
      desc: 'Direct wholesale rates in Bangladeshi Taka (৳). No hidden international transaction fees.',
      descBn: 'কোনো গোপন বা বাড়তি ফি ছাড়া সরাসরি বিডিটি মূল্যে সেরা রেটে কেনাকাটা করুন।'
    },
    {
      icon: ShieldAlert,
      title: 'Secure Transactions',
      titleBn: 'নিরাপদ লেনদেন',
      desc: 'We never request game passwords or bank PINs. Complete privacy guaranteed.',
      descBn: 'আমরা কখনোই পাসওয়ার্ড বা পিন চাই না। আপনার অ্যাকাউন্টের সম্পূর্ণ নিরাপত্তা নিশ্চিত।'
    },
    {
      icon: HeartHandshake,
      title: 'Friendly Support',
      titleBn: 'বন্ধুত্বপূর্ণ গ্রাহক সেবা',
      desc: 'Bangladeshi support specialists available directly on WhatsApp and Telegram.',
      descBn: 'হোয়াটসঅ্যাপ ও টেলিগ্রামে আমাদের বাংলাভাষী এক্সপার্ট টিম সার্বক্ষণিক সাহায্য করবে।'
    }
  ];

  return (
    <section className="py-10 sm:py-16 bg-[#0a0d18] border-b border-slate-800/60">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        <div className="text-center max-w-2xl mx-auto mb-10">
          <span className="text-xs font-bold text-purple-400 uppercase tracking-widest bg-purple-950/40 border border-purple-500/20 px-3 py-1 rounded-full">
            OUR PROMISE
          </span>
          <h2 className="text-2xl sm:text-4xl font-black text-white mt-3">
            {language === 'bn' ? 'কেন FF YT SHOP বেছে নেবেন?' : 'Why Choose FF YT SHOP?'}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          {features.map((feat, idx) => {
            const Icon = feat.icon;
            return (
              <div
                key={idx}
                className="bg-[#101426] border border-slate-800/80 rounded-2xl p-5 hover:border-cyan-500/40 transition-all duration-300 hover:-translate-y-1 group"
              >
                <div className="w-10 h-10 rounded-xl bg-slate-800/80 flex items-center justify-center text-cyan-400 mb-4 group-hover:bg-cyan-500/20 group-hover:text-cyan-300 transition-colors">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-white mb-1.5 group-hover:text-cyan-300 transition-colors">
                  {language === 'bn' ? feat.titleBn : feat.title}
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {language === 'bn' ? feat.descBn : feat.desc}
                </p>
              </div>
            );
          })}
        </div>

      </div>
    </section>
  );
};
