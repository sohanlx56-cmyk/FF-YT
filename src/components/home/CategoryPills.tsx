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
    <section className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-6 pb-1">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-display text-sm sm:text-base font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
          <LayoutGrid className="w-4 h-4 text-[#00F0FF]" />
          <span>{language === 'bn' ? 'প্রোডাক্ট ক্যাটাগরি' : 'Product Categories'}</span>
        </h2>

        <span className="font-mono-num text-[11px] text-slate-400 font-semibold">
          {counts.all} {counts.all === 1 ? 'Panel' : 'Panels'}
        </span>
      </div>

      <div className="overflow-x-auto no-scrollbar pb-1">
        <div className="flex items-center gap-2 min-w-max">
          {categories.map((cat) => {
            const isActive = selectedCategory === cat.id;
            const Icon = ICON_MAP[cat.icon] || Sparkles;
            const itemCount = counts[cat.id] ?? 0;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all duration-200 cursor-pointer select-none whitespace-nowrap backdrop-blur-md ${
                  isActive
                    ? 'bg-[#0C243D]/90 text-white border border-[#00F0FF] shadow-[0_0_18px_rgba(0,240,255,0.24)]'
                    : 'bg-[#0B1122]/75 hover:bg-[#111A33]/90 text-slate-300 hover:text-white border border-[#1E2B4D] hover:border-cyan-500/45'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#00F0FF]' : 'text-slate-400'}`} />
                <span>{language === 'bn' && cat.labelBn ? cat.labelBn : cat.label}</span>
                <span
                  className={`font-mono-num text-[10px] px-1.5 py-0.5 rounded-md ${
                    isActive
                      ? 'bg-[#00F0FF]/20 text-[#00F0FF]'
                      : 'bg-[#121B33] text-slate-400'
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
