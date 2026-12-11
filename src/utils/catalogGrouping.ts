import { CategoryConfig, Game, GameCategory } from '../types';

export interface ProductCategorySection {
  id: string;
  title: string;
  titleBn: string;
  subtitle: string;
  accent: 'cyan' | 'rose' | 'purple' | 'emerald' | 'amber';
  items: Game[];
}

export const CORE_CATEGORY_ORDER = ['non_root', 'root', 'pc', 'ios', 'services'] as const;

export const CATEGORY_SECTION_META: Record<
  string,
  {
    title: string;
    titleBn: string;
    subtitle: string;
    accent: ProductCategorySection['accent'];
  }
> = {
  non_root: {
    title: 'NON-ROOT PANELS',
    titleBn: 'নন-রুট প্যানেলস',
    subtitle: 'Safe Android No-Root Panels & Bypass Keys',
    accent: 'cyan',
  },
  root: {
    title: 'ROOT PANELS',
    titleBn: 'রুট প্যানেলস',
    subtitle: 'KernelSU & Magisk Rooted Modules',
    accent: 'rose',
  },
  pc: {
    title: 'PC PANELS',
    titleBn: 'পিসি প্যানেলস',
    subtitle: 'Windows Emulator & Native PC Tools',
    accent: 'purple',
  },
  ios: {
    title: 'iOS / iPHONE PANELS',
    titleBn: 'আইওএস / আইফোন প্যানেলস',
    subtitle: 'Signed IPA & No-Jailbreak iPhone Panels',
    accent: 'emerald',
  },
  services: {
    title: 'GAMING SERVICES',
    titleBn: 'গেমিং সার্ভিসেস',
    subtitle: 'Authorized Tournament Passes & Services',
    accent: 'amber',
  },
};

export function normalizeCategoryKey(category: GameCategory | string | undefined | null): string {
  const raw = (category || '').toString().trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!raw) return 'other';
  if (raw === 'non_root' || raw === 'nonroot' || raw === 'no_root') return 'non_root';
  if (raw === 'root' || raw === 'rooted') return 'root';
  if (raw === 'pc' || raw === 'pc_panel' || raw === 'pc_software' || raw === 'windows') return 'pc';
  if (raw === 'ios' || raw === 'iphone' || raw === 'iphone_ios' || raw === 'iphone_/_ios') return 'ios';
  if (raw === 'service' || raw === 'services' || raw === 'gaming_services') return 'services';
  return raw;
}

function resolveSectionMeta(
  normalizedId: string,
  customCategories?: CategoryConfig[],
  sampleItem?: Game
): Omit<ProductCategorySection, 'items'> {
  const core = CATEGORY_SECTION_META[normalizedId];
  if (core) {
    return {
      id: normalizedId,
      ...core,
    };
  }

  const custom = (customCategories || []).find(
    (c) => normalizeCategoryKey(c.id) === normalizedId
  );
  if (custom) {
    return {
      id: normalizedId,
      title: custom.label.toUpperCase(),
      titleBn: custom.labelBn || custom.label,
      subtitle: 'Curated Digital Collection',
      accent: 'cyan',
    };
  }

  const fallbackLabel = sampleItem?.categoryLabel
    ? sampleItem.categoryLabel.toUpperCase()
    : normalizedId.replace(/_/g, ' ').toUpperCase();

  return {
    id: normalizedId,
    title: fallbackLabel,
    titleBn: sampleItem?.categoryLabelBn || fallbackLabel,
    subtitle: 'Verified Digital Panels & Tools',
    accent: 'cyan',
  };
}

/**
 * Groups products cleanly into ordered category sections for vertical scroll display.
 * - Never outputs empty sections (if a category has 0 products, its header is omitted).
 * - When selectedCategory !== 'all', returns only that category's section (if non-empty).
 */
export function groupProductsByCategory(
  products: Game[],
  selectedCategory: GameCategory = 'all',
  customCategories?: CategoryConfig[]
): ProductCategorySection[] {
  if (!Array.isArray(products) || products.length === 0) {
    return [];
  }

  const normalizedFilter = normalizeCategoryKey(selectedCategory);

  if (normalizedFilter !== 'all' && normalizedFilter !== 'other') {
    const filtered = products.filter(
      (p) => normalizeCategoryKey(p.category) === normalizedFilter
    );
    if (filtered.length === 0) return [];
    const meta = resolveSectionMeta(normalizedFilter, customCategories, filtered[0]);
    return [{ ...meta, items: filtered }];
  }

  // Group all products by normalized category ID
  const buckets = new Map<string, Game[]>();
  for (const product of products) {
    const key = normalizeCategoryKey(product.category);
    const list = buckets.get(key) || [];
    list.push(product);
    buckets.set(key, list);
  }

  const orderedIds: string[] = [...CORE_CATEGORY_ORDER];

  // Append custom visible categories from Admin Storefront Builder (skipping 'all' and duplicates)
  if (Array.isArray(customCategories)) {
    const sortedCustom = [...customCategories]
      .filter((c) => c.visible !== false && normalizeCategoryKey(c.id) !== 'all')
      .sort((a, b) => (a.order || 0) - (b.order || 0));
    for (const c of sortedCustom) {
      const k = normalizeCategoryKey(c.id);
      if (!orderedIds.includes(k)) {
        orderedIds.push(k);
      }
    }
  }

  // Append any remaining unknown product categories
  for (const key of buckets.keys()) {
    if (!orderedIds.includes(key)) {
      orderedIds.push(key);
    }
  }

  const sections: ProductCategorySection[] = [];
  for (const id of orderedIds) {
    const items = buckets.get(id);
    if (items && items.length > 0) {
      const meta = resolveSectionMeta(id, customCategories, items[0]);
      sections.push({ ...meta, items });
    }
  }

  return sections;
}
