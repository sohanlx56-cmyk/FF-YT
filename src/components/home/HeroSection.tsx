import React, { useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, PlayCircle, LayoutGrid, Wallet } from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { useLanguage } from '../../context/LanguageContext';
import { DEFAULT_SITE_SETTINGS } from '../../config/storeCatalog';
import { VideoGuideModal } from '../modals/VideoGuideModal';

interface HeroSectionProps {
  onExploreGames: () => void;
  onAddFunds?: () => void;
  onViewOffers?: () => void;
  onSelectGame: (gameId: string) => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  onExploreGames,
  onAddFunds,
  onSelectGame,
}) => {
  const { siteSettings, products } = useAdmin();
  const { language } = useLanguage();
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  const touchStartXRef = useRef<number | null>(null);
  const touchEndXRef = useRef<number | null>(null);

  const heroCfg = siteSettings.heroBanner;
  const activeBanners = (siteSettings.banners || [])
    .filter((b) => b.active !== false && b.imageUrl && b.imageUrl.trim().length > 0)
    .sort((a, b) => (a.order || 0) - (b.order || 0));

  const slides = activeBanners.length > 0 ? activeBanners : DEFAULT_SITE_SETTINGS.banners;
  const totalSlides = slides.length;
  const safeIndex = totalSlides > 0 ? currentSlide % totalSlides : 0;
  const autoSlideEnabled = heroCfg?.autoSlide !== false;
  const autoSlideInterval = Math.max(2500, heroCfg?.autoSlideIntervalMs || 4800);

  useEffect(() => {
    if (totalSlides <= 1 || !autoSlideEnabled || isPaused) return;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % totalSlides);
    }, autoSlideInterval);
    return () => clearInterval(timer);
  }, [totalSlides, autoSlideEnabled, autoSlideInterval, isPaused]);

  if (heroCfg?.showHeroBanner === false || siteSettings.sections?.showHeroSlider === false) {
    return null;
  }

  const goPrev = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setCurrentSlide((prev) => (prev - 1 + totalSlides) % totalSlides);
  };

  const goNext = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setCurrentSlide((prev) => (prev + 1) % totalSlides);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setIsPaused(true);
    touchEndXRef.current = null;
    touchStartXRef.current = e.targetTouches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndXRef.current = e.targetTouches[0].clientX;
  };

  const handleTouchEnd = () => {
    setIsPaused(false);
    if (touchStartXRef.current === null || touchEndXRef.current === null) return;
    const distance = touchStartXRef.current - touchEndXRef.current;
    if (distance > 40) {
      goNext();
    } else if (distance < -40) {
      goPrev();
    }
    touchStartXRef.current = null;
    touchEndXRef.current = null;
  };

  const handleSlideClick = (linkUrl?: string) => {
    const link = (linkUrl || '').trim();
    if (!link) {
      onExploreGames();
      return;
    }
    if (link === '#video-guide') {
      setIsVideoModalOpen(true);
      return;
    }
    if (link.startsWith('http://') || link.startsWith('https://')) {
      const matched = products.find((p) => p.id === link || p.slug === link);
      if (matched) {
        onSelectGame(matched.id);
      } else {
        window.open(link, '_blank', 'noopener,noreferrer');
      }
      return;
    }
    const matchedProd = products.find((p) => p.id === link || p.slug === link);
    if (matchedProd) {
      onSelectGame(matchedProd.id);
    } else {
      onExploreGames();
    }
  };

  const activeSlide = slides[safeIndex];

  return (
    <section className="pt-3 sm:pt-5 pb-1">
      <div className="max-w-3xl lg:max-w-6xl mx-auto px-3 sm:px-6 lg:px-8">
        {/* Crisp Rounded Light-Theme Banner Slider */}
        <div
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') goPrev();
            if (e.key === 'ArrowRight') goNext();
          }}
          className="relative w-full aspect-[16/9] lg:aspect-[21/9] rounded-2xl overflow-hidden border border-rose-200/90 bg-white shadow-[0_18px_46px_-14px_rgba(220,38,38,0.22),0_4px_16px_rgba(15,23,42,0.06)] select-none group"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div
            className="flex h-full w-full transition-transform duration-500 ease-out"
            style={{ transform: `translateX(-${safeIndex * 100}%)` }}
          >
            {slides.map((slide, idx) => (
              <button
                key={slide.id || idx}
                type="button"
                onClick={() => handleSlideClick(slide.linkUrl)}
                aria-label={slide.title || `Promo Banner ${idx + 1}`}
                className="w-full h-full shrink-0 block focus:outline-none cursor-pointer bg-slate-100 relative"
              >
                <img
                  src={slide.imageUrl}
                  alt={slide.title || `Featured Graphic ${idx + 1}`}
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  draggable={false}
                  className="w-full h-full object-cover object-center"
                />
                <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-slate-900/35 to-transparent pointer-events-none" />
              </button>
            ))}
          </div>

          {totalSlides > 1 && (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous slide"
                className="btn-tactile absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 z-10 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white/95 hover:bg-white border border-rose-200 text-slate-700 hover:text-red-600 flex items-center justify-center cursor-pointer shadow-md backdrop-blur-sm"
              >
                <ChevronLeft className="w-5 h-5 stroke-[2.5]" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next slide"
                className="btn-tactile absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 z-10 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white/95 hover:bg-white border border-rose-200 text-slate-700 hover:text-red-600 flex items-center justify-center cursor-pointer shadow-md backdrop-blur-sm"
              >
                <ChevronRight className="w-5 h-5 stroke-[2.5]" />
              </button>
            </>
          )}
        </div>

        {/* Dots + Clean Light Quick-Action Launch Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 pb-1">
          {totalSlides > 1 ? (
            <div className="flex items-center gap-1.5">
              {slides.map((slide, idx) => {
                const isActive = safeIndex === idx;
                return (
                  <button
                    key={slide.id || idx}
                    type="button"
                    onClick={() => setCurrentSlide(idx)}
                    aria-label={`Go to slide ${idx + 1}`}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      isActive
                        ? 'w-7 bg-gradient-to-r from-red-600 to-amber-500 shadow-[0_0_12px_rgba(220,38,38,0.5)]'
                        : 'w-2 bg-rose-200 hover:bg-red-300'
                    }`}
                  />
                );
              })}
              {activeSlide?.title && (
                <span className="hidden md:inline text-[11px] text-slate-600 font-medium ml-2 truncate max-w-xs">
                  {activeSlide.title}
                </span>
              )}
            </div>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={() => setIsVideoModalOpen(true)}
              className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-[11px] font-bold text-slate-700 hover:text-slate-900 shadow-xs cursor-pointer"
            >
              <PlayCircle className="w-3.5 h-3.5 text-rose-500" />
              <span>{language === 'bn' ? 'ভিডিও গাইড' : 'How to Buy'}</span>
            </button>

            {onAddFunds && (
              <button
                type="button"
                onClick={onAddFunds}
                className="glow-btn-emerald btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[11px] font-bold text-white cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'অ্যাড মানি' : 'Add Money'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onExploreGames}
              className="glow-btn-crimson btn-tactile hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[11px] font-bold text-white cursor-pointer"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'সকল প্যানেল' : 'All Catalog'}</span>
            </button>
          </div>
        </div>
      </div>

      <VideoGuideModal
        isOpen={isVideoModalOpen}
        onClose={() => setIsVideoModalOpen(false)}
      />
    </section>
  );
};
