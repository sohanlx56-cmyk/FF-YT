import React, { useEffect, useState } from 'react';
import { useAdmin } from '../../context/AdminContext';
import { DEFAULT_SITE_SETTINGS } from '../../config/storeCatalog';
import { BannerItem } from '../../types';
import {
  Image as ImageIcon,
  Plus,
  Trash2,
  ExternalLink,
  X,
  Radio,
  Save,
  ArrowUp,
  ArrowDown,
  Edit,
  Megaphone,
  RotateCcw,
  SlidersHorizontal
} from 'lucide-react';

function compressImageTo16x9DataUrl(file: File, maxWidth = 1280): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(raw);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => resolve(raw);
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
}

export const AdminBannerManager: React.FC = () => {
  const {
    siteSettings,
    products,
    updateSiteSettings,
    addBanner,
    updateBanner,
    deleteBanner,
    reorderBanner,
    replaceBanners
  } = useAdmin();

  const defaultHero = DEFAULT_SITE_SETTINGS.heroBanner!;
  const defaultTicker = DEFAULT_SITE_SETTINGS.liveTicker!;

  const [showSlider, setShowSlider] = useState<boolean>(
    siteSettings.heroBanner?.showHeroBanner !== false &&
      siteSettings.sections?.showHeroSlider !== false
  );
  const [autoSlide, setAutoSlide] = useState<boolean>(
    siteSettings.heroBanner?.autoSlide !== false
  );
  const [autoSlideIntervalMs, setAutoSlideIntervalMs] = useState<number>(
    siteSettings.heroBanner?.autoSlideIntervalMs || 4500
  );

  // Notice bar text state
  const [noticeText, setNoticeText] = useState<string>(siteSettings.noticeText || '');
  const [noticeTextBn, setNoticeTextBn] = useState<string>(
    siteSettings.noticeTextBn || siteSettings.noticeMarquee || ''
  );
  const [showNoticeBar, setShowNoticeBar] = useState<boolean>(
    siteSettings.sections?.showNoticeBar !== false && siteSettings.isNoticeActive !== false
  );

  // Live ticker state
  const [tickerEnabled, setTickerEnabled] = useState<boolean>(
    siteSettings.liveTicker?.enabled ?? defaultTicker.enabled
  );
  const [includeLiveOrders, setIncludeLiveOrders] = useState<boolean>(
    siteSettings.liveTicker?.includeLiveOrders ?? defaultTicker.includeLiveOrders
  );
  const [customTickerItems, setCustomTickerItems] = useState(
    siteSettings.liveTicker?.customItems ?? defaultTicker.customItems
  );
  const [newTickerGame, setNewTickerGame] = useState('');
  const [newTickerDuration, setNewTickerDuration] = useState('1 Day');
  const [newTickerBadge, setNewTickerBadge] = useState('INSTANT');

  // Slide Add / Edit modal state
  const [isSlideModalOpen, setIsSlideModalOpen] = useState(false);
  const [editingSlide, setEditingSlide] = useState<BannerItem | null>(null);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerLink, setBannerLink] = useState('#video-guide');
  const [bannerImage, setBannerImage] = useState('');

  useEffect(() => {
    setShowSlider(
      siteSettings.heroBanner?.showHeroBanner !== false &&
        siteSettings.sections?.showHeroSlider !== false
    );
    setAutoSlide(siteSettings.heroBanner?.autoSlide !== false);
    setAutoSlideIntervalMs(siteSettings.heroBanner?.autoSlideIntervalMs || 4500);
    setNoticeText(siteSettings.noticeText || '');
    setNoticeTextBn(siteSettings.noticeTextBn || siteSettings.noticeMarquee || '');
    setShowNoticeBar(
      siteSettings.sections?.showNoticeBar !== false && siteSettings.isNoticeActive !== false
    );
    setTickerEnabled(siteSettings.liveTicker?.enabled ?? defaultTicker.enabled);
    setIncludeLiveOrders(siteSettings.liveTicker?.includeLiveOrders ?? defaultTicker.includeLiveOrders);
    setCustomTickerItems(siteSettings.liveTicker?.customItems ?? defaultTicker.customItems);
  }, [siteSettings]);

  const handleSaveSliderSettings = (nextShow = showSlider, nextAuto = autoSlide, nextMs = autoSlideIntervalMs) => {
    updateSiteSettings({
      heroBanner: {
        ...defaultHero,
        ...(siteSettings.heroBanner || {}),
        showHeroBanner: nextShow,
        autoSlide: nextAuto,
        autoSlideIntervalMs: nextMs
      },
      sections: {
        ...(siteSettings.sections || DEFAULT_SITE_SETTINGS.sections!),
        showHeroSlider: nextShow
      }
    });
  };

  const handleSaveNotice = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedMarquee = noticeTextBn.trim() || noticeText.trim();
    updateSiteSettings({
      noticeText: noticeText.trim(),
      noticeTextBn: noticeTextBn.trim(),
      noticeMarquee: resolvedMarquee,
      isNoticeActive: showNoticeBar,
      sections: {
        ...(siteSettings.sections || DEFAULT_SITE_SETTINGS.sections!),
        showNoticeBar
      }
    });
  };

  const handleSaveTicker = (
    nextEnabled = tickerEnabled,
    nextIncludeLive = includeLiveOrders,
    nextItems = customTickerItems
  ) => {
    updateSiteSettings({
      liveTicker: {
        enabled: nextEnabled,
        includeLiveOrders: nextIncludeLive,
        customItems: nextItems
      }
    });
  };

  const handleAddTickerItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTickerGame.trim()) return;
    const item = {
      id: `tk-${Date.now()}`,
      gameName: newTickerGame.trim().toUpperCase(),
      duration: newTickerDuration.trim() || '1 Day',
      badgeText: newTickerBadge.trim().toUpperCase() || 'VERIFIED'
    };
    const next = [item, ...customTickerItems];
    setCustomTickerItems(next);
    handleSaveTicker(tickerEnabled, includeLiveOrders, next);
    setNewTickerGame('');
  };

  const handleRemoveTickerItem = (id: string) => {
    const next = customTickerItems.filter((item) => item.id !== id);
    setCustomTickerItems(next);
    handleSaveTicker(tickerEnabled, includeLiveOrders, next);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageTo16x9DataUrl(file, 1280);
    setBannerImage(compressed);
  };

  const openAddSlideModal = () => {
    setEditingSlide(null);
    setBannerTitle('');
    setBannerLink(products[0]?.id || '#video-guide');
    setBannerImage('');
    setIsSlideModalOpen(true);
  };

  const openEditSlideModal = (slide: BannerItem) => {
    setEditingSlide(slide);
    setBannerTitle(slide.title || '');
    setBannerLink(slide.linkUrl || '');
    setBannerImage(slide.imageUrl || '');
    setIsSlideModalOpen(true);
  };

  const handleSaveSlide = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerImage.trim()) return;

    if (editingSlide) {
      updateBanner(editingSlide.id, {
        title: bannerTitle.trim() || 'Promo Slide',
        linkUrl: bannerLink.trim() || '#video-guide',
        imageUrl: bannerImage.trim()
      });
    } else {
      addBanner({
        title: bannerTitle.trim() || 'Promo Slide',
        linkUrl: bannerLink.trim() || '#video-guide',
        imageUrl: bannerImage.trim(),
        active: true,
        order: (siteSettings.banners || []).length + 1
      });
    }

    setBannerTitle('');
    setBannerLink('#video-guide');
    setBannerImage('');
    setEditingSlide(null);
    setIsSlideModalOpen(false);
  };

  const sortedBanners = [...(siteSettings.banners || [])].sort(
    (a, b) => (a.order || 0) - (b.order || 0)
  );

  return (
    <div className="space-y-6">
      {/* HERO GRAPHIC THUMBNAIL SLIDER MANAGER */}
      <div className="bg-[#101426] border border-cyan-500/30 rounded-3xl p-5 sm:p-6 shadow-xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
              <ImageIcon className="w-5 h-5 text-cyan-400" />
              <span>Hero Graphic Thumbnail Slider (16:9)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Upload crisp 16:9 thumbnail images, paste direct URLs, reorder slides, configure click destinations, and control auto-slide.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => replaceBanners(DEFAULT_SITE_SETTINGS.banners)}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              title="Reset to built-in 16:9 high-res graphic promo banners"
            >
              <RotateCcw className="w-3.5 h-3.5 text-cyan-400" />
              <span>Default 16:9 Pack</span>
            </button>

            <button
              type="button"
              onClick={openAddSlideModal}
              className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Slide</span>
            </button>
          </div>
        </div>

        {/* Slider Playback Controls */}
        <div className="flex flex-wrap items-center gap-3 p-3.5 rounded-2xl bg-[#090c16] border border-slate-800 text-xs">
          <div className="flex items-center gap-1.5 text-slate-400 font-bold mr-1">
            <SlidersHorizontal className="w-4 h-4 text-cyan-400" />
            <span>Slider Options:</span>
          </div>

          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#101426] border border-slate-700 text-slate-200 font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={showSlider}
              onChange={(e) => {
                const v = e.target.checked;
                setShowSlider(v);
                handleSaveSliderSettings(v, autoSlide, autoSlideIntervalMs);
              }}
              className="accent-cyan-400"
            />
            <span>Show Top Slider</span>
          </label>

          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#101426] border border-slate-700 text-slate-200 font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={autoSlide}
              onChange={(e) => {
                const v = e.target.checked;
                setAutoSlide(v);
                handleSaveSliderSettings(showSlider, v, autoSlideIntervalMs);
              }}
              className="accent-emerald-400"
            />
            <span>Auto-Slide</span>
          </label>

          <div className="flex items-center gap-2">
            <span className="text-slate-400 font-semibold">Interval:</span>
            <select
              value={autoSlideIntervalMs}
              onChange={(e) => {
                const v = Number(e.target.value) || 4500;
                setAutoSlideIntervalMs(v);
                handleSaveSliderSettings(showSlider, autoSlide, v);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-[#101426] border border-slate-700 text-cyan-300 font-bold cursor-pointer"
            >
              <option value={3000}>3.0 Seconds</option>
              <option value={4500}>4.5 Seconds</option>
              <option value={6500}>6.5 Seconds</option>
              <option value={8000}>8.0 Seconds</option>
            </select>
          </div>
        </div>

        {/* Slides Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sortedBanners.map((banner, idx) => (
            <div
              key={banner.id}
              className="bg-[#090c16] border border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between group hover:border-cyan-500/40 transition-colors"
            >
              <div>
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-black">
                  <img
                    src={banner.imageUrl}
                    alt={banner.title}
                    className="w-full h-full object-cover"
                  />

                  <div className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-black/70 backdrop-blur-md text-[10px] font-black text-white border border-slate-700">
                    Slide #{idx + 1}
                  </div>

                  <button
                    type="button"
                    onClick={() => updateBanner(banner.id, { active: !banner.active })}
                    className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-black border transition-colors cursor-pointer ${
                      banner.active
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                    }`}
                  >
                    {banner.active ? 'ACTIVE' : 'HIDDEN'}
                  </button>
                </div>

                <div className="p-3.5 space-y-1">
                  <h4 className="font-bold text-white text-xs sm:text-sm line-clamp-1">
                    {banner.title || `Promo Slide #${idx + 1}`}
                  </h4>
                  <div className="flex items-center gap-1.5 text-[11px] text-cyan-400 font-mono truncate">
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span className="truncate">{banner.linkUrl || 'No click action'}</span>
                  </div>
                </div>
              </div>

              <div className="px-3.5 py-2.5 bg-[#0d1222] border-t border-slate-800/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => reorderBanner(banner.id, 'UP')}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 cursor-pointer"
                    title="Move Left / Earlier"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sortedBanners.length - 1}
                    onClick={() => reorderBanner(banner.id, 'DOWN')}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 cursor-pointer"
                    title="Move Right / Later"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditSlideModal(banner)}
                    className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Edit className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm('Delete this slide?')) {
                        deleteBanner(banner.id);
                      }
                    }}
                    className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-rose-950/40 transition-colors cursor-pointer"
                    title="Delete slide"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* TOP ANNOUNCEMENT NOTICE BAR EDITOR */}
      <form
        onSubmit={handleSaveNotice}
        className="bg-[#101426] border border-purple-500/30 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div>
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-purple-400" />
              <span>Top Announcement Notice Bar</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Edit the scrolling/pinned notice displayed above the header bar in English & Bangla.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-xs font-bold text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={showNoticeBar}
                onChange={(e) => setShowNoticeBar(e.target.checked)}
                className="accent-purple-400"
              />
              <span>Show Notice</span>
            </label>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Notice</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Notice Text (English)</label>
            <input
              type="text"
              value={noticeText}
              onChange={(e) => setNoticeText(e.target.value)}
              placeholder="24/7 Service Active • Instant Top-Up & Automated Keys"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-purple-400"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Notice Text (Bangla)</label>
            <input
              type="text"
              value={noticeTextBn}
              onChange={(e) => setNoticeTextBn(e.target.value)}
              placeholder="আমাদের সার্ভিস চালু আছে ২৪ ঘণ্টা • যেকোনো সমস্যায় মেসেজ দিন"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-purple-400"
            />
          </div>
        </div>
      </form>

      {/* LIVE ACTIVITY TICKER CONTROL */}
      <div className="bg-[#101426] border border-emerald-500/30 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div>
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              <Radio className="w-5 h-5 text-emerald-400" />
              <span>Live Activity Ticker Control</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Customize live ticker messages shown directly underneath the 16:9 Hero Thumbnail Slider.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-slate-200 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={tickerEnabled}
                onChange={(e) => {
                  const val = e.target.checked;
                  setTickerEnabled(val);
                  handleSaveTicker(val, includeLiveOrders, customTickerItems);
                }}
                className="accent-emerald-400"
              />
              <span>Ticker Enabled</span>
            </label>

            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-slate-200 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={includeLiveOrders}
                onChange={(e) => {
                  const val = e.target.checked;
                  setIncludeLiveOrders(val);
                  handleSaveTicker(tickerEnabled, val, customTickerItems);
                }}
                className="accent-cyan-400"
              />
              <span>Stream Live Orders</span>
            </label>
          </div>
        </div>

        <form onSubmit={handleAddTickerItem} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
          <input
            type="text"
            required
            placeholder="Panel name (e.g. DRIP CLIENT VIP)"
            value={newTickerGame}
            onChange={(e) => setNewTickerGame(e.target.value)}
            className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-emerald-400"
          />
          <input
            type="text"
            placeholder="Duration (e.g. 1 DAY)"
            value={newTickerDuration}
            onChange={(e) => setNewTickerDuration(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-emerald-400"
          />
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Badge (e.g. INSTANT)"
              value={newTickerBadge}
              onChange={(e) => setNewTickerBadge(e.target.value)}
              className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-cyan-300 font-mono focus:outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shrink-0 cursor-pointer"
            >
              Add
            </button>
          </div>
        </form>

        <div className="flex flex-wrap gap-2">
          {customTickerItems.map((item) => (
            <div
              key={item.id}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#090c16] border border-slate-800 text-xs"
            >
              <span className="font-extrabold text-white">{item.gameName}</span>
              {item.duration && <span className="text-slate-400">{item.duration}</span>}
              <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-mono text-[10px] font-bold">
                {item.badgeText}
              </span>
              <button
                type="button"
                onClick={() => handleRemoveTickerItem(item.id)}
                className="text-slate-500 hover:text-rose-400 cursor-pointer"
                aria-label="Remove ticker item"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* ADD / EDIT SLIDE MODAL */}
      {isSlideModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
          <div className="bg-[#101426] border border-cyan-500/40 rounded-3xl p-6 sm:p-7 max-w-lg w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white">
                {editingSlide ? 'Edit 16:9 Thumbnail Slide' : 'Add New 16:9 Thumbnail Slide'}
              </h3>
              <button
                type="button"
                onClick={() => setIsSlideModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSlide} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Slide Label (Internal / Alt Text)</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. How to Buy Guide or VIP Panel Offer"
                  value={bannerTitle}
                  onChange={(e) => setBannerTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Click Destination (Product ID, `#video-guide`, or External URL)
                </label>
                <input
                  type="text"
                  placeholder="e.g. bala-mods or #video-guide or https://..."
                  value={bannerLink}
                  onChange={(e) => setBannerLink(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-cyan-300 focus:outline-none focus:border-cyan-400 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Image URL or Upload 16:9 Thumbnail
                </label>
                <input
                  type="text"
                  required
                  placeholder="https://... or /assets/banners/thumb-howto.svg"
                  value={bannerImage}
                  onChange={(e) => setBannerImage(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400 font-mono mb-2"
                />
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="w-full text-slate-400 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-cyan-600 file:text-white file:text-xs file:font-bold hover:file:bg-cyan-500 cursor-pointer"
                />
                {bannerImage && (
                  <div className="mt-2 rounded-xl overflow-hidden aspect-[16/9] border border-slate-700">
                    <img src={bannerImage} alt="Preview" className="w-full h-full object-cover" />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSlideModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer"
                >
                  {editingSlide ? 'Save Slide Changes' : 'Add Slide'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
