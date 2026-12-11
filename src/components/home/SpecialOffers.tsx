import React from 'react';
import { Clock, ArrowRight, Gift } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useAdmin } from '../../context/AdminContext';

interface SpecialOffersProps {
  onSelectGame: (gameId: string) => void;
}

export const SpecialOffers: React.FC<SpecialOffersProps> = ({ onSelectGame }) => {
  const { language, t } = useLanguage();
  const { siteSettings } = useAdmin();

  const sectionTitle = siteSettings.sections?.specialOffersTitle;
  const sectionSubtitle = siteSettings.sections?.specialOffersSubtitle;

  const offers = [
    {
      id: 'offer-1',
      title: 'Free Fire Weekly Pass',
      titleBn: 'ফ্রি ফায়ার উইকলি মেম্বারশিপ',
      badge: 'Save 30%',
      badgeBn: '৩০% সেভ',
      desc: 'Get 450 Diamonds equivalent value for only ৳180. Daily login rewards.',
      descBn: 'মাত্র ১৮০ টাকায় ৪৫০ ডায়মন্ডের ভ্যালু। প্রতিদিন লগইন রিওয়ার্ড।',
      price: '৳180',
      origPrice: '৳210',
      gameId: 'free-fire',
      badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
      borderColor: 'border-amber-500/40 hover:border-amber-400'
    },
    {
      id: 'offer-2',
      title: 'PUBG 325 UC + Bonus',
      titleBn: 'পাবজি ৩২৫ ইউসি বোনাস প্যাক',
      badge: 'Royale Pass Deal',
      badgeBn: 'রয়্যাল পাস অফার',
      desc: '300 + 25 UC instant bonus with instant UID credit.',
      descBn: '৩০০+২৫ বোনাস ইউসি সরাসরি অ্যাকাউন্টে ২ মিনিটে।',
      price: '৳460',
      origPrice: '৳510',
      gameId: 'pubg-mobile',
      badgeColor: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
      borderColor: 'border-cyan-500/40 hover:border-cyan-400'
    },
    {
      id: 'offer-3',
      title: 'MLBB Weekly Diamond Pass',
      titleBn: 'এমএলবিবি উইকলি ডায়মন্ড পাস',
      badge: 'Best Value',
      badgeBn: 'সেরা ডিল',
      desc: 'Best way to accumulate MLBB diamonds cheaply with bonus star protection.',
      descBn: 'সবচেয়ে কম খরচে এমএলবিবি ডায়মন্ড জমানোর সেরা অফার।',
      price: '৳195',
      origPrice: '৳220',
      gameId: 'mobile-legends',
      badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      borderColor: 'border-emerald-500/40 hover:border-emerald-400'
    }
  ];

  return (
    <section className="py-8 sm:py-12 bg-[#060914] border-y border-slate-800/80 relative">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 sm:mb-8 gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-amber-400 text-xs font-black uppercase tracking-wider mb-1">
              <Gift className="w-4 h-4 text-amber-400" />
              <span>LIMITED PROMOTIONS</span>
            </div>
            <h2 className="text-xl sm:text-3xl font-black text-white">
              {sectionTitle || (language === 'bn' ? 'টপ আপ স্পেশাল অফার' : 'Top Up Special Offers')}
            </h2>
          </div>

          <p className="text-xs sm:text-sm text-slate-400 font-medium">
            {sectionSubtitle || (language === 'bn' ? 'সীমিত সময়ের জন্য বিশেষ ছাড়কৃত প্যাকেজ' : 'Discounted membership and bonus currency packages')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          {offers.map(offer => (
            <div
              key={offer.id}
              onClick={() => onSelectGame(offer.gameId)}
              className={`p-5 rounded-3xl bg-gradient-to-b from-[#121938] via-[#0d132c] to-[#080d20] border ${offer.borderColor} shadow-xl hover:shadow-[0_12px_36px_rgba(0,0,0,0.8),0_0_25px_rgba(0,240,255,0.2)] transition-all duration-300 hover:-translate-y-2 cursor-pointer flex flex-col justify-between relative overflow-hidden group`}
            >
              {/* Top ambient highlight line */}
              <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent group-hover:via-cyan-300 transition-colors" />

              <div className="relative z-10">
                <div className="flex items-center justify-between mb-3">
                  <span className={`px-2.5 py-1 rounded-xl border text-[11px] font-black uppercase tracking-wider ${offer.badgeColor}`}>
                    {language === 'bn' ? offer.badgeBn : offer.badge}
                  </span>

                  <div className="flex items-baseline gap-1.5">
                    <span className="text-xs text-slate-500 line-through">{offer.origPrice}</span>
                    <span className="text-lg sm:text-xl font-black text-emerald-400 drop-shadow-[0_0_8px_rgba(16,185,129,0.5)]">
                      {offer.price}
                    </span>
                  </div>
                </div>

                <h3 className="text-base sm:text-lg font-black text-white group-hover:text-cyan-300 transition-colors">
                  {language === 'bn' ? offer.titleBn : offer.title}
                </h3>

                <p className="mt-1.5 text-xs text-slate-300 leading-relaxed font-medium">
                  {language === 'bn' ? offer.descBn : offer.desc}
                </p>
              </div>

              <div className="mt-5 pt-3.5 border-t border-slate-800/80 flex items-center justify-between relative z-10">
                <span className="text-[11px] text-slate-400 flex items-center gap-1 font-semibold">
                  <Clock className="w-3.5 h-3.5 text-cyan-400" />
                  Instant Activation
                </span>

                <button className="text-xs font-black text-cyan-400 group-hover:text-cyan-300 flex items-center gap-1 group-hover:translate-x-1 transition-all cursor-pointer">
                  <span>{t('Grab Offer', 'অফারটি নিন')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
};
