import React from 'react';
import { Game, GameCategory, CategoryConfig } from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import { useAdmin } from '../../context/AdminContext';
import { getCategoryCounts } from '../../utils/marketplaceHelpers';
import {
  Flame,
  Shield,
  Laptop,
  Apple,
  Zap,
  Sparkles,
  Gamepad2,
  Star,
  Cpu,
  LayoutGrid,
} from 'lucide-react';

interface CategoryPillsProps {
  selectedCategory: GameCategory;
  onSelectCategory: (category: GameCategory) => void;
  products?: Game[];
}

const ICON_MAP: Record<CategoryConfig['icon'], React.ElementType> = {
  sparkles: Sparkles,
  shield: Shield,
  flame: Flame,
  laptop: Laptop,
  apple: Apple,
  zap: Zap,
  gamepad: Gamepad2,
  star: Star,
  cpu: Cpu,
};

const DEFAULT_CATEGORIES: CategoryConfig[] = [
  { id: 'all', label: 'ALL', labelBn: 'সকল', icon: 'sparkles', visible: true, order: 1 },
  { id: 'non_root', label: 'NON ROOT', labelBn: 'নন রুট', icon: 'shield', visible: true, order: 2 },
  { id: 'root', label: 'ROOT', labelBn: 'রুট', icon: 'flame', visible: true, order: 3 },
  { id: 'pc', label: 'PC', labelBn: 'পিসি', icon: 'laptop', visible: true, order: 4 },
  { id: 'ios', label: 'IPHONE / IOS', labelBn: 'আইওএস', icon: 'apple', visible: true, order: 5 },
  { id: 'services', label: 'SERVICES', labelBn: 'সার্ভিস', icon: 'zap', visible: true, order: 6 },
];

export const CategoryPills: React.FC<CategoryPillsProps> = ({
  selectedCategory,
  onSelectCategory,
  products = [],
}) => {
  const { language } = useLanguage();
  const { siteSettings } = useAdmin();

  const configured =
    siteSettings.categories && siteSettings.categories.length > 0
      ? siteSettings.categories
      : DEFAULT_CATEGORIES;

  const categories = [...configured]
    .filter((c) => c.visible !== false)
    .sort((a, b) => (a.order || 0) - (b.order || 0));

  const counts = getCategoryCounts(products, categories);

  return (
    <section className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-6 pb-2">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-display text-sm sm:text-base font-extrabold text-slate-900 uppercase tracking-wide flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-red-600 via-rose-600 to-amber-500 text-white flex items-center justify-center shadow-[0_6px_16px_-2px_rgba(220,38,38,0.48)] shrink-0">
            <LayoutGrid className="w-4 h-4" />
          </span>
          <span>{language === 'bn' ? 'প্রোডাক্ট ক্যাটাগরি' : 'Product Categories'}</span>
        </h2>

        <span className="font-mono-num text-[11px] text-red-700 font-bold bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-full shadow-[0_2px_10px_-3px_rgba(220,38,38,0.2)]">
          {counts.all} {counts.all === 1 ? 'Panel' : 'Panels'}
        </span>
      </div>

      {/* Extra vertical padding prevents mobile Chrome from clipping icons or hover lift shadows */}
      <div className="overflow-x-auto no-scrollbar pt-2 pb-3 -my-1 px-0.5">
        <div className="flex items-center gap-2.5 min-w-max">
          {categories.map((cat) => {
            const isActive = selectedCategory === cat.id;
            const Icon = ICON_MAP[cat.icon] || Sparkles;
            const itemCount = counts[cat.id] ?? 0;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className={`btn-tactile inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wide cursor-pointer select-none whitespace-nowrap border leading-none ${
                  isActive
                    ? 'glow-btn-crimson text-white border-transparent'
                    : 'bg-white hover:bg-rose-50/90 text-slate-800 hover:text-red-700 border-rose-200/90 hover:border-red-400 shadow-[0_4px_14px_-6px_rgba(220,38,38,0.18)] hover:shadow-[0_12px_24px_-6px_rgba(220,38,38,0.32)]'
                }`}
              >
                <span className="w-4 h-4 flex items-center justify-center shrink-0">
                  <Icon className={`w-4 h-4 block ${isActive ? 'text-white' : 'text-red-600'}`} />
                </span>
                <span className="leading-none">
                  {language === 'bn' && cat.labelBn ? cat.labelBn : cat.label}
                </span>
                <span
                  className={`font-mono-num text-[10px] px-1.5 py-1 rounded-md font-bold leading-none ${
                    isActive
                      ? 'bg-white/25 text-white'
                      : 'bg-rose-50 text-red-700 border border-rose-100'
                  }`}
                >
                  {itemCount}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
