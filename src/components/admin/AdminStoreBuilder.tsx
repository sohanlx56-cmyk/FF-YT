import React, { useState, useEffect } from 'react';
import { useAdmin } from '../../context/AdminContext';
import { DEFAULT_SITE_SETTINGS } from '../../config/storeCatalog';
import { CategoryConfig, SectionToggles } from '../../types';
import {
  LayoutGrid,
  Save,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Sparkles,
  Type
} from 'lucide-react';
import { toast } from 'sonner';

const ICON_OPTIONS: CategoryConfig['icon'][] = [
  'sparkles',
  'shield',
  'flame',
  'laptop',
  'apple',
  'zap',
  'gamepad',
  'star',
  'cpu'
];

export const AdminStoreBuilder: React.FC = () => {
  const { siteSettings, updateSiteSettings } = useAdmin();

  const [sections, setSections] = useState<SectionToggles>(() => ({
    ...DEFAULT_SITE_SETTINGS.sections!,
    ...(siteSettings.sections || {})
  }));

  const [heroButtons, setHeroButtons] = useState(() => ({
    ...DEFAULT_SITE_SETTINGS.heroButtons!,
    ...(siteSettings.heroButtons || {})
  }));

  const [categories, setCategories] = useState<CategoryConfig[]>(
    siteSettings.categories && siteSettings.categories.length > 0
      ? siteSettings.categories
      : DEFAULT_SITE_SETTINGS.categories!
  );

  // Add New Category state
  const [newCatId, setNewCatId] = useState('');
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatLabelBn, setNewCatLabelBn] = useState('');
  const [newCatIcon, setNewCatIcon] = useState<CategoryConfig['icon']>('gamepad');

  useEffect(() => {
    if (siteSettings.sections) {
      setSections({ ...DEFAULT_SITE_SETTINGS.sections!, ...siteSettings.sections });
    }
    if (siteSettings.heroButtons) {
      setHeroButtons({ ...DEFAULT_SITE_SETTINGS.heroButtons!, ...siteSettings.heroButtons });
    }
    if (siteSettings.categories && siteSettings.categories.length > 0) {
      setCategories(siteSettings.categories);
    }
  }, [siteSettings]);

  const toggleSection = (key: keyof SectionToggles) => {
    setSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleAddCategory = () => {
    const cleanId = (newCatId || newCatLabel)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_');

    if (!cleanId || !newCatLabel.trim()) {
      toast.error('Please enter a category name.');
      return;
    }

    if (categories.some(c => c.id === cleanId)) {
      toast.error('Category ID already exists.');
      return;
    }

    const next: CategoryConfig = {
      id: cleanId,
      label: newCatLabel.trim().toUpperCase(),
      labelBn: newCatLabelBn.trim() || newCatLabel.trim(),
      icon: newCatIcon,
      visible: true,
      order: categories.length + 1
    };

    setCategories(prev => [...prev, next]);
    setNewCatId('');
    setNewCatLabel('');
    setNewCatLabelBn('');
    toast.success(`Category "${next.label}" added! Click Save Storefront Layout to publish.`);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSiteSettings({
      sections,
      heroButtons,
      categories
    });
    toast.success('Storefront sections, hero buttons & categories saved live!');
  };

  const sectionSwitchList: { key: keyof SectionToggles; label: string; desc: string }[] = [
    { key: 'showNoticeBar', label: 'Top Blue Notice Bar', desc: 'Announcement ticker above navbar' },
    { key: 'showHeroSlider', label: 'Hero Banner Slider', desc: 'Large rotating promo banners on Home' },
    { key: 'showQuickSupportButtons', label: 'Hero Support Buttons', desc: 'WhatsApp / Messenger / Telegram quick bar' },
    { key: 'showTrustPillars', label: 'Trust Badges Strip', desc: 'Instant delivery / verified trust cards' },
    { key: 'showCategories', label: 'Category Pills Row', desc: 'Filter buttons (Non Root, Root, PC, iOS...)' },
    { key: 'showFeaturedCatalog', label: 'Main Product Catalog Grid', desc: 'Homepage panel cards grid' },
    { key: 'showSpecialOffers', label: 'Special Offers Section', desc: 'Discounted promotional deals row' },
    { key: 'showHowToOrder', label: '3-Step Order Guide', desc: 'Step-by-step instructions for new buyers' },
    { key: 'showWhyChooseUs', label: 'Why Choose Us Section', desc: 'Store guarantees and highlights' },
    { key: 'showReviews', label: 'Customer Reviews Section', desc: 'Verified buyer testimonials' },
    { key: 'showLiveFeed', label: 'Live Recent Purchases Feed', desc: 'Public real-time purchase ticker near bottom' },
    { key: 'guestBrowseEnabled', label: 'Allow Guest Browsing', desc: 'Show "Explore Store First" on login gate' },
  ];

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
            <LayoutGrid className="w-6 h-6 text-purple-400" />
            <span>Storefront & Category Builder</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Toggle any homepage feature on/off, customize section titles, hero buttons & product categories.
          </p>
        </div>

        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500 text-white font-black text-xs flex items-center gap-1.5 shadow-lg cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>Save Storefront Layout</span>
        </button>
      </div>

      {/* 1. Feature / Section Toggles */}
      <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
          <Sparkles className="w-4 h-4 text-cyan-400" />
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">Homepage Features On / Off</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {sectionSwitchList.map(item => {
            const enabled = Boolean(sections[item.key]);
            return (
              <div
                key={item.key}
                onClick={() => toggleSection(item.key)}
                className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer transition-all ${
                  enabled
                    ? 'bg-[#0c162d] border-cyan-500/40'
                    : 'bg-[#090c16] border-slate-800 opacity-70'
                }`}
              >
                <div>
                  <p className="font-bold text-white">{item.label}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{item.desc}</p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black shrink-0 ${
                    enabled
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {enabled ? 'ON' : 'OFF'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Section Titles & Hero Support Buttons */}
      <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
          <Type className="w-4 h-4 text-purple-400" />
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">Section Headings & Hero Buttons</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Featured Grid Title (ALL view)</label>
            <input
              type="text"
              value={sections.featuredSectionTitle}
              onChange={(e) => setSections(prev => ({ ...prev, featuredSectionTitle: e.target.value }))}
              placeholder="NON ROOT PANEL"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white font-bold focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Featured Grid Subtitle (Optional)</label>
            <input
              type="text"
              value={sections.featuredSectionSubtitle}
              onChange={(e) => setSections(prev => ({ ...prev, featuredSectionSubtitle: e.target.value }))}
              placeholder="Instant verified keys & panels..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Special Offers Section Title</label>
            <input
              type="text"
              value={sections.specialOffersTitle}
              onChange={(e) => setSections(prev => ({ ...prev, specialOffersTitle: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Special Offers Subtitle</label>
            <input
              type="text"
              value={sections.specialOffersSubtitle}
              onChange={(e) => setSections(prev => ({ ...prev, specialOffersSubtitle: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Live Purchases Feed Title</label>
            <input
              type="text"
              value={sections.liveFeedTitle ?? 'Live Recent Purchases'}
              onChange={(e) => setSections(prev => ({ ...prev, liveFeedTitle: e.target.value }))}
              placeholder="Live Recent Purchases"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-800">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">WhatsApp Button Text</label>
            <input
              type="text"
              value={heroButtons.whatsappLabel}
              onChange={(e) => setHeroButtons(prev => ({ ...prev, whatsappLabel: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-emerald-400"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Messenger Button Text</label>
            <input
              type="text"
              value={heroButtons.messengerLabel}
              onChange={(e) => setHeroButtons(prev => ({ ...prev, messengerLabel: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-blue-400"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Messenger / Page URL</label>
            <input
              type="text"
              value={heroButtons.messengerUrl}
              onChange={(e) => setHeroButtons(prev => ({ ...prev, messengerUrl: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-blue-400"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Telegram Button Text</label>
            <input
              type="text"
              value={heroButtons.telegramLabel}
              onChange={(e) => setHeroButtons(prev => ({ ...prev, telegramLabel: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
        </div>
      </div>

      {/* 3. Dynamic Categories Manager */}
      <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Storefront Categories Manager</h3>
            <p className="text-[11px] text-slate-400">Rename, hide, or add custom product categories dynamically</p>
          </div>
        </div>

        <div className="space-y-2.5 text-xs">
          {categories.map((cat, idx) => (
            <div
              key={cat.id}
              className="p-3 rounded-2xl bg-[#090c16] border border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
            >
              <div className="sm:col-span-2 font-mono text-[11px] text-cyan-400 truncate">
                #{cat.id}
              </div>
              <div className="sm:col-span-3">
                <input
                  type="text"
                  value={cat.label}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCategories(prev => prev.map((c, i) => (i === idx ? { ...c, label: val } : c)));
                  }}
                  placeholder="English Label"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#101426] border border-slate-700 text-white font-bold"
                />
              </div>
              <div className="sm:col-span-3">
                <input
                  type="text"
                  value={cat.labelBn}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCategories(prev => prev.map((c, i) => (i === idx ? { ...c, labelBn: val } : c)));
                  }}
                  placeholder="Bangla Label"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#101426] border border-slate-700 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <select
                  value={cat.icon}
                  onChange={(e) => {
                    const val = e.target.value as CategoryConfig['icon'];
                    setCategories(prev => prev.map((c, i) => (i === idx ? { ...c, icon: val } : c)));
                  }}
                  className="w-full px-2 py-1.5 rounded-lg bg-[#101426] border border-slate-700 text-slate-200"
                >
                  {ICON_OPTIONS.map(ic => (
                    <option key={ic} value={ic}>{ic}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setCategories(prev =>
                      prev.map((c, i) => (i === idx ? { ...c, visible: !c.visible } : c))
                    )
                  }
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    cat.visible ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-500'
                  }`}
                  title={cat.visible ? 'Visible' : 'Hidden'}
                >
                  {cat.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
                {cat.id !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setCategories(prev => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 rounded-lg bg-rose-950/40 text-rose-400 hover:bg-rose-900/50 cursor-pointer"
                    title="Delete Category"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Add Category Row */}
        <div className="p-4 rounded-2xl bg-[#0c1226] border border-dashed border-cyan-500/40 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end text-xs">
          <div className="sm:col-span-3">
            <label className="block text-slate-400 mb-1">Slug ID (optional)</label>
            <input
              type="text"
              value={newCatId}
              onChange={(e) => setNewCatId(e.target.value)}
              placeholder="e.g. emulator"
              className="w-full px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-slate-400 mb-1">Category Label</label>
            <input
              type="text"
              value={newCatLabel}
              onChange={(e) => setNewCatLabel(e.target.value)}
              placeholder="EMULATOR"
              className="w-full px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-slate-400 mb-1">Bangla Label</label>
            <input
              type="text"
              value={newCatLabelBn}
              onChange={(e) => setNewCatLabelBn(e.target.value)}
              placeholder="এমুলেটর"
              className="w-full px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white"
            />
          </div>
          <div className="sm:col-span-3 flex gap-2">
            <select
              value={newCatIcon}
              onChange={(e) => setNewCatIcon(e.target.value as CategoryConfig['icon'])}
              className="px-2.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white"
            >
              {ICON_OPTIONS.map(ic => (
                <option key={ic} value={ic}>{ic}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAddCategory}
              className="flex-1 px-3 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </div>
      </div>
    </form>
  );
};
