import React from 'react';
import { Gamepad2, CreditCard, Sparkles, CheckCircle2, ArrowRight } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export const HowToOrderSection: React.FC = () => {
  const { language } = useLanguage();

  const steps = [
    {
      num: '01',
      icon: Gamepad2,
      title: 'Select Your Game',
      titleBn: 'আপনার গেম নির্বাচন করুন',
      desc: 'Pick from Free Fire, PUBG Mobile, MLBB, Steam Wallet, or VIP Panels.',
      descBn: 'ফ্রি ফায়ার, পাবজি, মোবাইল লিজেন্ডস বা আপনার পছন্দের গেমটি পছন্দ করুন।'
    },
    {
      num: '02',
      icon: Sparkles,
      title: 'Enter Player ID & Package',
      titleBn: 'প্লেয়ার আইডি দিন ও প্যাকেজ বেছে নিন',
      desc: 'Provide your in-game UID and select the diamond or UC quantity.',
      descBn: 'আপনার গেমের প্লেয়ার আইডি (UID) দিন এবং কাঙ্ক্ষিত প্যাকেজটি বেছে নিন।'
    },
    {
      num: '03',
      icon: CreditCard,
      title: 'Pay & Instant Delivery',
      titleBn: 'পেমেন্ট সম্পন্ন ও দ্রুত ডেলিভারি',
      desc: 'Pay easily with bKash, Nagad, Rocket, or Wallet. Receive items in 2-5 mins.',
      descBn: 'বিকাশ, নগদ বা ওয়ালেটে পেমেন্ট করুন। ২ থেকে ৫ মিনিটে গেমে আইটেম চলে আসবে।'
    }
  ];

  return (
    <section className="py-10 sm:py-16 bg-[#080A12] border-b border-slate-800/60">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        <div className="text-center max-w-2xl mx-auto mb-10">
          <span className="text-xs font-bold text-cyan-400 uppercase tracking-widest bg-cyan-950/40 border border-cyan-500/20 px-3 py-1 rounded-full">
            EASY 3-STEP PROCESS
          </span>
          <h2 className="text-2xl sm:text-4xl font-black text-white mt-3">
            {language === 'bn' ? 'কীভাবে অর্ডার করবেন?' : 'How To Order on FF YT SHOP'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-2">
            {language === 'bn' 
              ? 'খুব সহজেই মাত্র ১ মিনিটে আপনার পছন্দের গেম টপ-আপ সম্পন্ন করুন'
              : 'Complete your top-up within minutes with zero hassle and instant verification'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
          {steps.map((step, idx) => {
            const Icon = step.icon;
            return (
              <div
                key={idx}
                className="relative bg-[#101426] border border-slate-800 rounded-3xl p-6 sm:p-7 shadow-xl hover:border-purple-500/40 transition-all duration-300 flex flex-col justify-between group"
              >
                <div className="flex items-center justify-between mb-6">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-purple-600 to-cyan-500 p-0.5 shadow-md group-hover:scale-105 transition-transform">
                    <div className="w-full h-full bg-[#0d1222] rounded-[14px] flex items-center justify-center">
                      <Icon className="w-6 h-6 text-cyan-300" />
                    </div>
                  </div>

                  <span className="text-3xl font-black text-slate-700/60 group-hover:text-purple-400/50 transition-colors">
                    {step.num}
                  </span>
                </div>

                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white mb-2 group-hover:text-cyan-300 transition-colors">
                    {language === 'bn' ? step.titleBn : step.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                    {language === 'bn' ? step.descBn : step.desc}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center text-xs font-semibold text-emerald-400">
                  <CheckCircle2 className="w-4 h-4 mr-1.5" />
                  <span>100% Safe & Automated</span>
                </div>
              </div>
            );
          })}
        </div>

      </div>
    </section>
  );
};
