import React from 'react';

interface BrandLogoMarkProps {
  size?: 'sm' | 'md' | 'lg';
  logoUrl?: string;
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-8 h-8 sm:w-9 sm:h-9',
  md: 'w-10 h-10',
  lg: 'w-16 h-16',
};

const DEFAULT_OFFICIAL_LOGO = '/assets/ffyt-logo-192.webp';

/**
 * Official FF YT SHOP glowing circular emblem mark.
 * Uses the store's official optimized WebP logo by default, or any custom logo uploaded in Admin settings.
 */
export const BrandLogoMark: React.FC<BrandLogoMarkProps> = ({
  size = 'sm',
  logoUrl,
  className = '',
}) => {
  const raw = (logoUrl && logoUrl.trim()) || DEFAULT_OFFICIAL_LOGO;
  const src = raw.includes('file_0000000012e88207a5e7b756e9875a68_bbbf3a12.png')
    ? DEFAULT_OFFICIAL_LOGO
    : raw;

  return (
    <div
      className={`${SIZE_CLASSES[size]} relative rounded-full overflow-hidden shrink-0 select-none bg-[#090A0F] ring-2 ring-red-500/75 shadow-[0_6px_18px_-3px_rgba(220,38,38,0.55),0_0_12px_-2px_rgba(245,158,11,0.35)] ${className}`}
    >
      <img
        src={src}
        alt="FF YT SHOP"
        className="w-full h-full object-cover scale-[1.06]"
        loading="eager"
        decoding="async"
        fetchPriority="high"
      />
    </div>
  );
};
