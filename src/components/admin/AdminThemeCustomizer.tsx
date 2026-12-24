import React, { useState, useEffect } from 'react';
import { useAdmin } from '../../context/AdminContext';
import { DEFAULT_SITE_SETTINGS } from '../../config/storeCatalog';
import { ThemeSettings } from '../../types';
import {
  Palette,
  Sparkles,
  RotateCcw,
  Save,
  CheckCircle2,
  Upload,
  Image as ImageIcon,
  Type,
  Sliders,
  Eye
} from 'lucide-react';
import { toast } from 'sonner';

interface ThemePreset {
  id: string;
  name: string;
  badge: string;
  colors: Partial<ThemeSettings>;
}

const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'cyber-cyan',
    name: 'Cyber Neon (Default)',
    badge: 'DEFAULT',
    colors: {
      primaryColor: '#00f0ff',
      secondaryColor: '#7000ff',
      accentColor: '#2563eb',
      successColor: '#10b981',
      bgColor: '#080A12',
      surfaceColor: '#0c1020',
      cardColor: '#101630',
      textColor: '#f1f5f9',
      borderColor: '#1e293b',
      bgMode: 'solid',
      bgGradient: 'linear-gradient(135deg, #060914 0%, #0f172a 50%, #090d1e 100%)',
    }
  },
  {
    id: 'crimson-esports',
    name: 'Crimson Esports',
    badge: 'PRO',
    colors: {
      primaryColor: '#ff2e63',
      secondaryColor: '#f97316',
      accentColor: '#e11d48',
      successColor: '#10b981',
      bgColor: '#0c070b',
      surfaceColor: '#160b12',
      cardColor: '#1d0f18',
      textColor: '#fff1f2',
      borderColor: '#3f1628',
      bgMode: 'gradient',
      bgGradient: 'linear-gradient(135deg, #0c070b 0%, #1c0b16 55%, #0a0608 100%)',
    }
  },
  {
    id: 'royal-gold',
    name: 'Royal Gold VIP',
    badge: 'LUXURY',
    colors: {
      primaryColor: '#fbbf24',
      secondaryColor: '#f59e0b',
      accentColor: '#d97706',
      successColor: '#10b981',
      bgColor: '#09090d',
      surfaceColor: '#13121a',
      cardColor: '#1b1824',
      textColor: '#fefce8',
      borderColor: '#3a3018',
      bgMode: 'gradient',
      bgGradient: 'linear-gradient(135deg, #09090d 0%, #191510 50%, #0b0a0f 100%)',
    }
  },
  {
    id: 'emerald-matrix',
    name: 'Emerald Matrix',
    badge: 'HACKER',
    colors: {
      primaryColor: '#10b981',
      secondaryColor: '#06b6d4',
      accentColor: '#059669',
      successColor: '#34d399',
      bgColor: '#050c0a',
      surfaceColor: '#091612',
      cardColor: '#0d201a',
      textColor: '#ecfdf5',
      borderColor: '#163b2f',
      bgMode: 'gradient',
      bgGradient: 'linear-gradient(135deg, #050c0a 0%, #081e17 50%, #040907 100%)',
    }
  },
  {
    id: 'neon-violet',
    name: 'Neon Violet',
    badge: 'GAMING',
    colors: {
      primaryColor: '#c084fc',
      secondaryColor: '#ec4899',
      accentColor: '#7c3aed',
      successColor: '#10b981',
      bgColor: '#090714',
      surfaceColor: '#120d26',
      cardColor: '#181135',
      textColor: '#faf5ff',
      borderColor: '#31215e',
      bgMode: 'gradient',
      bgGradient: 'linear-gradient(135deg, #090714 0%, #190e33 50%, #0c0817 100%)',
    }
  },
  {
    id: 'midnight-obsidian',
    name: 'Midnight Obsidian',
    badge: 'STEALTH',
    colors: {
      primaryColor: '#38bdf8',
      secondaryColor: '#6366f1',
      accentColor: '#0284c7',
      successColor: '#22c55e',
      bgColor: '#050608',
      surfaceColor: '#0b0e14',
      cardColor: '#111622',
      textColor: '#f8fafc',
      borderColor: '#1e293b',
      bgMode: 'solid',
      bgGradient: 'linear-gradient(135deg, #050608 0%, #0e131f 50%, #050608 100%)',
    }
  }
];

const GRADIENT_PRESETS = [
  { name: 'Cyber Night', value: 'linear-gradient(135deg, #060914 0%, #0f172a 50%, #090d1e 100%)' },
  { name: 'Aurora Violet', value: 'linear-gradient(135deg, #090714 0%, #1d103b 50%, #0a1428 100%)' },
  { name: 'Blood Moon', value: 'linear-gradient(135deg, #0e060b 0%, #240c18 50%, #090609 100%)' },
  { name: 'Ocean Abyss', value: 'linear-gradient(135deg, #040d18 0%, #0a223b 50%, #050b14 100%)' },
];

export const AdminThemeCustomizer: React.FC = () => {
  const { siteSettings, updateSiteSettings, resetThemeToDefault } = useAdmin();

  const [brandPrefix, setBrandPrefix] = useState(siteSettings.brandPrefix || 'FF YT ');
  const [brandHighlight, setBrandHighlight] = useState(siteSettings.brandHighlight || 'SHOP');
  const [brandBadge, setBrandBadge] = useState(siteSettings.brandBadge || 'PRO');
  const [brandTagline, setBrandTagline] = useState(siteSettings.brandTagline || 'PREMIUM GAMING MARKETPLACE');
  const [logoUrl, setLogoUrl] = useState(siteSettings.logoUrl || '');
  const [welcomeBannerText, setWelcomeBannerText] = useState(siteSettings.welcomeBannerText || '');
  const [authSubtitle, setAuthSubtitle] = useState(siteSettings.authSubtitle || '');
  const [footerDescription, setFooterDescription] = useState(siteSettings.footerDescription || '');
  const [footerDescriptionBn, setFooterDescriptionBn] = useState(siteSettings.footerDescriptionBn || '');
  const [copyrightText, setCopyrightText] = useState(siteSettings.copyrightText || '');
  const [seoTitle, setSeoTitle] = useState(siteSettings.seoTitle || '');
  const [seoDescription, setSeoDescription] = useState(siteSettings.seoDescription || '');

  const [theme, setTheme] = useState<ThemeSettings>(() => ({
    ...DEFAULT_SITE_SETTINGS.theme!,
    ...(siteSettings.theme || {})
  }));

  useEffect(() => {
    setBrandPrefix(siteSettings.brandPrefix || 'FF YT ');
    setBrandHighlight(siteSettings.brandHighlight || 'SHOP');
    setBrandBadge(siteSettings.brandBadge || 'PRO');
    setBrandTagline(siteSettings.brandTagline || 'PREMIUM GAMING MARKETPLACE');
    setLogoUrl(siteSettings.logoUrl || '');
    setWelcomeBannerText(siteSettings.welcomeBannerText || '');
    setAuthSubtitle(siteSettings.authSubtitle || '');
    setFooterDescription(siteSettings.footerDescription || '');
    setFooterDescriptionBn(siteSettings.footerDescriptionBn || '');
    setCopyrightText(siteSettings.copyrightText || '');
    setSeoTitle(siteSettings.seoTitle || '');
    setSeoDescription(siteSettings.seoDescription || '');
    if (siteSettings.theme) {
      setTheme({ ...DEFAULT_SITE_SETTINGS.theme!, ...siteSettings.theme });
    }
  }, [siteSettings]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>, target: 'logo' | 'bg') => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024 * 1.5) {
      toast.error('Please pick an image under 1.5 MB for fast loading.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      if (target === 'logo') {
        setLogoUrl(dataUrl);
      } else {
        setTheme(prev => ({ ...prev, bgMode: 'image', bgImageUrl: dataUrl }));
      }
    };
    reader.readAsDataURL(file);
  };

  const applyPreset = (preset: ThemePreset) => {
    setTheme(prev => ({
      ...prev,
      ...preset.colors,
      presetId: preset.id
    }));
    toast.info(`Applied "${preset.name}" preview — click Save All Changes to publish live!`);
  };

  const handleSaveAll = (e: React.FormEvent) => {
    e.preventDefault();
    updateSiteSettings({
      brandPrefix: brandPrefix.trim() ? `${brandPrefix.trim()}${brandPrefix.endsWith(' ') ? ' ' : ''}` : 'FF YT ',
      brandHighlight: brandHighlight.trim() || 'SHOP',
      brandBadge: brandBadge.trim(),
      brandTagline: brandTagline.trim(),
      logoUrl: logoUrl.trim(),
      welcomeBannerText: welcomeBannerText.trim(),
      authSubtitle: authSubtitle.trim(),
      footerDescription: footerDescription.trim(),
      footerDescriptionBn: footerDescriptionBn.trim(),
      copyrightText: copyrightText.trim(),
      seoTitle: seoTitle.trim(),
      seoDescription: seoDescription.trim(),
      theme
    });
    toast.success('Brand identity & live theme published to storefront!');
  };

  const handleReset = () => {
    resetThemeToDefault();
    toast.success('Theme reset to default Cyber Neon style.');
  };

  return (
    <form onSubmit={handleSaveAll} className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
            <Palette className="w-6 h-6 text-cyan-400" />
            <span>Brand & Theme Studio</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Change website name, logo, colors, backgrounds, gradients, footer & SEO live across every device.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Theme</span>
          </button>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-black text-xs flex items-center gap-1.5 shadow-lg shadow-cyan-950/50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Save & Publish Live</span>
          </button>
        </div>
      </div>

      {/* Live Preview Strip */}
      <div
        className="rounded-3xl p-5 border border-slate-700/70 shadow-2xl overflow-hidden relative"
        style={{
          background:
            theme.bgMode === 'gradient'
              ? theme.bgGradient
              : theme.bgMode === 'image' && theme.bgImageUrl
              ? `linear-gradient(rgba(8,10,18,${theme.bgOverlayOpacity}), rgba(8,10,18,${theme.bgOverlayOpacity})), url("${theme.bgImageUrl}") center/cover`
              : theme.bgColor
        }}
      >
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            {logoUrl ? (
              <img src={logoUrl} alt="Logo" className="w-10 h-10 rounded-xl object-cover border border-white/20" />
            ) : (
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center font-black text-white text-sm shadow-lg"
                style={{ background: `linear-gradient(135deg, ${theme.primaryColor}, ${theme.secondaryColor})` }}
              >
                {brandPrefix.slice(0, 3)}
              </div>
            )}
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-lg font-black tracking-tight" style={{ color: theme.textColor }}>
                  {brandPrefix}
                  <span style={{ color: theme.primaryColor }}>{brandHighlight}</span>
                </span>
                {brandBadge && (
                  <span
                    className="px-1.5 py-0.5 rounded text-[9px] font-black border"
                    style={{
                      color: theme.primaryColor,
                      borderColor: `${theme.primaryColor}66`,
                      backgroundColor: `${theme.primaryColor}22`
                    }}
                  >
                    {brandBadge}
                  </span>
                )}
              </div>
              <span className="text-[10px] text-slate-400 uppercase tracking-widest block">
                {brandTagline}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10px] text-slate-400 flex items-center gap-1">
              <Eye className="w-3 h-3" /> Live Button Preview:
            </span>
            <span
              className="px-4 py-2 rounded-xl text-xs font-black text-white shadow-lg"
              style={{
                background: `linear-gradient(90deg, ${theme.accentColor}, ${theme.secondaryColor})`
              }}
            >
              BUY NOW • ৳150
            </span>
          </div>
        </div>
      </div>

      {/* 1. Brand Identity & Copy */}
      <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
          <Type className="w-4 h-4 text-cyan-400" />
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">Website Name, Logo & Texts</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Brand Prefix</label>
            <input
              type="text"
              value={brandPrefix}
              onChange={(e) => setBrandPrefix(e.target.value)}
              placeholder="2XE"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white font-bold focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Brand Highlight</label>
            <input
              type="text"
              value={brandHighlight}
              onChange={(e) => setBrandHighlight(e.target.value)}
              placeholder="SHOP"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-cyan-300 font-bold focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Brand Badge</label>
            <input
              type="text"
              value={brandBadge}
              onChange={(e) => setBrandBadge(e.target.value)}
              placeholder="PRO"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Tagline</label>
            <input
              type="text"
              value={brandTagline}
              onChange={(e) => setBrandTagline(e.target.value)}
              placeholder="PREMIUM GAMING MARKETPLACE"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-3.5 rounded-2xl bg-[#090c16] border border-slate-800 space-y-2">
            <label className="block text-slate-300 font-semibold">Custom Store Logo (URL or Upload)</label>
            <div className="flex items-center gap-3">
              {logoUrl ? (
                <img src={logoUrl} alt="Logo preview" className="w-11 h-11 rounded-xl object-cover border border-cyan-500/40 shrink-0" />
              ) : (
                <div className="w-11 h-11 rounded-xl bg-slate-800 flex items-center justify-center text-slate-500 shrink-0">
                  <ImageIcon className="w-5 h-5" />
                </div>
              )}
              <div className="flex-1 space-y-1.5">
                <input
                  type="text"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://... (leave blank for gradient badge)"
                  className="w-full px-3 py-1.5 rounded-lg bg-[#101426] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                />
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] cursor-pointer">
                    <Upload className="w-3 h-3 text-cyan-400" />
                    <span>Upload Logo</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, 'logo')} />
                  </label>
                  {logoUrl && (
                    <button
                      type="button"
                      onClick={() => setLogoUrl('')}
                      className="text-[11px] text-rose-400 hover:underline cursor-pointer"
                    >
                      Clear Logo
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Welcome Top Banner (Login Screen)</label>
              <input
                type="text"
                value={welcomeBannerText}
                onChange={(e) => setWelcomeBannerText(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Auth Portal Subtitle</label>
              <input
                type="text"
                value={authSubtitle}
                onChange={(e) => setAuthSubtitle(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Footer Description (English)</label>
            <textarea
              rows={2}
              value={footerDescription}
              onChange={(e) => setFooterDescription(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Footer Description (Bangla)</label>
            <textarea
              rows={2}
              value={footerDescriptionBn}
              onChange={(e) => setFooterDescriptionBn(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Copyright Text</label>
            <input
              type="text"
              value={copyrightText}
              onChange={(e) => setCopyrightText(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Browser Tab / SEO Title</label>
            <input
              type="text"
              value={seoTitle}
              onChange={(e) => setSeoTitle(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">SEO Meta Description</label>
            <input
              type="text"
              value={seoDescription}
              onChange={(e) => setSeoDescription(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
        </div>
      </div>

      {/* 2. One-Click Gaming Theme Presets */}
      <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
          <Sparkles className="w-4 h-4 text-purple-400" />
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">1-Click Gaming Theme Presets</h3>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {THEME_PRESETS.map(preset => {
            const isSelected = theme.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'border-cyan-400 bg-[#151e3d] ring-2 ring-cyan-400/30'
                    : 'border-slate-800 bg-[#090c16] hover:border-slate-600'
                }`}
              >
                <div className="flex items-center gap-1.5 mb-2">
                  <span className="w-4 h-4 rounded-full border border-white/20" style={{ backgroundColor: preset.colors.primaryColor }} />
                  <span className="w-4 h-4 rounded-full border border-white/20" style={{ backgroundColor: preset.colors.secondaryColor }} />
                  <span className="w-4 h-4 rounded-full border border-white/20" style={{ backgroundColor: preset.colors.bgColor }} />
                </div>
                <p className="text-xs font-bold text-white line-clamp-1">{preset.name}</p>
                <span className="text-[9px] font-black text-cyan-400 uppercase">{preset.badge}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Custom Colors & Background Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Color Palette */}
        <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
            <Sliders className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Custom Color Palette</h3>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            {[
              { key: 'primaryColor', label: 'Primary Accent' },
              { key: 'secondaryColor', label: 'Secondary Glow' },
              { key: 'accentColor', label: 'Button Highlight' },
              { key: 'successColor', label: 'Price / Verified' },
              { key: 'bgColor', label: 'Page Background' },
              { key: 'surfaceColor', label: 'Header / Surface' },
              { key: 'cardColor', label: 'Product Cards' },
              { key: 'textColor', label: 'Main Text' },
            ].map(item => (
              <div key={item.key} className="p-2.5 rounded-xl bg-[#090c16] border border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <span className="block font-semibold text-slate-200">{item.label}</span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {(theme as any)[item.key]}
                  </span>
                </div>
                <input
                  type="color"
                  value={(theme as any)[item.key] || '#00f0ff'}
                  onChange={(e) => setTheme(prev => ({ ...prev, [item.key]: e.target.value, presetId: 'custom' }))}
                  className="w-9 h-9 rounded-lg border-0 bg-transparent cursor-pointer"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Background Studio */}
        <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
            <ImageIcon className="w-4 h-4 text-purple-400" />
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Background Mode & Effects</h3>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            {(['solid', 'gradient', 'image'] as const).map(mode => (
              <button
                key={mode}
                type="button"
                onClick={() => setTheme(prev => ({ ...prev, bgMode: mode }))}
                className={`py-2.5 rounded-xl font-bold uppercase cursor-pointer border transition-all ${
                  theme.bgMode === mode
                    ? 'bg-cyan-600/20 border-cyan-400 text-cyan-300'
                    : 'bg-[#090c16] border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          {theme.bgMode === 'gradient' && (
            <div className="space-y-2 text-xs">
              <label className="block text-slate-300 font-semibold">CSS Background Gradient</label>
              <input
                type="text"
                value={theme.bgGradient}
                onChange={(e) => setTheme(prev => ({ ...prev, bgGradient: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white font-mono text-[11px]"
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {GRADIENT_PRESETS.map(gp => (
                  <button
                    key={gp.name}
                    type="button"
                    onClick={() => setTheme(prev => ({ ...prev, bgGradient: gp.value }))}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                  >
                    {gp.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {theme.bgMode === 'image' && (
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Wallpaper URL or Device Upload</label>
                <input
                  type="text"
                  value={theme.bgImageUrl}
                  onChange={(e) => setTheme(prev => ({ ...prev, bgImageUrl: e.target.value }))}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white text-[11px]"
                />
                <label className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-purple-400" />
                  <span>Upload Wallpaper Image</span>
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, 'bg')} />
                </label>
              </div>
              <div>
                <div className="flex justify-between text-slate-300 mb-1">
                  <span>Dark Overlay Opacity</span>
                  <span className="font-mono text-cyan-400">{Math.round((theme.bgOverlayOpacity ?? 0.84) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.2"
                  max="0.96"
                  step="0.02"
                  value={theme.bgOverlayOpacity ?? 0.84}
                  onChange={(e) => setTheme(prev => ({ ...prev, bgOverlayOpacity: parseFloat(e.target.value) }))}
                  className="w-full accent-cyan-400"
                />
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
            <div>
              <p className="font-bold text-white">Cyber Grid Overlay</p>
              <p className="text-[11px] text-slate-400">Subtle futuristic neon grid lines on background</p>
            </div>
            <button
              type="button"
              onClick={() => setTheme(prev => ({ ...prev, showGridBg: !prev.showGridBg }))}
              className={`px-3.5 py-1.5 rounded-xl font-bold cursor-pointer ${
                theme.showGridBg
                  ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-slate-800 text-slate-400 border border-slate-700'
              }`}
            >
              {theme.showGridBg ? 'ENABLED' : 'OFF'}
            </button>
          </div>

          <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-[11px] text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Every color, logo, and background syncs instantly via Cloud Firestore.</span>
          </div>
        </div>
      </div>
    </form>
  );
};
