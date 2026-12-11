import React, { useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, PlayCircle, LayoutGrid, Wallet } from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { useLanguage } from '../../context/LanguageContext';
import { DEFAULT_SITE_SETTINGS } from '../../data/mockData';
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
    <section className="pt-2.5 sm:pt-4 pb-1">
      <div className="max-w-3xl lg:max-w-6xl mx-auto px-3 sm:px-6 lg:px-8">
        {/* Crisp 16:9 Rounded Graphic Thumbnail Hero Slider with Keyboard Navigation */}
        <div
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') goPrev();
            if (e.key === 'ArrowRight') goNext();
          }}
          className="cyber-rim-glow relative w-full aspect-[16/9] lg:aspect-[21/9] rounded-2xl overflow-hidden border border-cyan-400/45 bg-[#050914]/90 backdrop-blur-md shadow-[0_18px_45px_rgba(0,0,0,0.75),0_0_36px_rgba(0,240,255,0.18)] select-none group"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          {/* Sliding Track */}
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
                className="w-full h-full shrink-0 block focus:outline-none cursor-pointer bg-[#050914] relative"
              >
                <img
                  src={slide.imageUrl}
                  alt={slide.title || `Featured Graphic ${idx + 1}`}
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  draggable={false}
                  className="w-full h-full object-cover object-center"
                />
                <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#050914]/75 to-transparent pointer-events-none" />
              </button>
            ))}
          </div>

          {/* Left / Right Navigation Arrows */}
          {totalSlides > 1 && (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous slide"
                className="btn-tactile absolute left-1.5 sm:left-3 top-1/2 -translate-y-1/2 z-10 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-black/50 hover:bg-black/80 border border-cyan-400/25 text-orange-400 hover:text-white flex items-center justify-center cursor-pointer backdrop-blur-sm"
              >
                <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.5]" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next slide"
                className="btn-tactile absolute right-1.5 sm:right-3 top-1/2 -translate-y-1/2 z-10 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-black/50 hover:bg-black/80 border border-cyan-400/25 text-orange-400 hover:text-white flex items-center justify-center cursor-pointer backdrop-blur-sm"
              >
                <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.5]" />
              </button>
            </>
          )}
        </div>

        {/* Dots + Compact Quick-Action Launch Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 pb-0.5">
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
                        ? 'w-6 bg-[#00F0FF] shadow-[0_0_8px_rgba(0,240,255,0.75)]'
                        : 'w-2 bg-slate-600/80 hover:bg-slate-400'
                    }`}
                  />
                );
              })}
              {activeSlide?.title && (
                <span className="hidden md:inline text-[11px] text-slate-400 font-medium ml-2 truncate max-w-xs">
                  {activeSlide.title}
                </span>
              )}
            </div>
          ) : (
            <span />
          )}

          {/* Fast Quick-Action Shortcuts */}
          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={() => setIsVideoModalOpen(true)}
              className="btn-tactile inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B1224]/80 backdrop-blur-md hover:bg-[#111C38] border border-cyan-500/20 text-[11px] font-bold text-slate-300 hover:text-white cursor-pointer"
            >
              <PlayCircle className="w-3.5 h-3.5 text-rose-400" />
              <span>{language === 'bn' ? 'ভিডিও গাইড' : 'How to Buy'}</span>
            </button>

            {onAddFunds && (
              <button
                type="button"
                onClick={onAddFunds}
                className="btn-tactile inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#09202B]/85 backdrop-blur-md hover:bg-[#0C2B3A] border border-cyan-400/45 text-[11px] font-bold text-[#00F0FF] cursor-pointer shadow-[0_0_12px_rgba(0,240,255,0.12)]"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'অ্যাড ফান্ড' : 'Top-Up Wallet'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onExploreGames}
              className="btn-tactile hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B1224]/80 backdrop-blur-md hover:bg-[#111C38] border border-cyan-500/20 text-[11px] font-bold text-slate-200 hover:text-[#00F0FF] cursor-pointer"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[#00F0FF]" />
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
