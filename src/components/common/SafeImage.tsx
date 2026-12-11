import React, { useState, useEffect } from 'react';
import { Gamepad2 } from 'lucide-react';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  eager?: boolean;
}

/**
 * Memory-safe Image component for mobile browsers:
 * - Uses decoding="async" and loading="lazy" so heavy Base64 / remote textures don't freeze main thread.
 * - Tracks failed src cleanly in React state to prevent infinite onError loops.
 * - Renders a polished dark CSS+SVG fallback when an image is unavailable or fails to decode.
 */
export const SafeImage: React.FC<SafeImageProps> = React.memo(({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackLabel,
  eager = false,
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (!src || hasError) {
    return (
      <div
        role="img"
        aria-label={alt}
        className="w-full h-full bg-gradient-to-br from-[#131d3b] via-[#0e152d] to-[#090d1e] flex flex-col items-center justify-center p-3 text-center select-none"
      >
        <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center mb-1.5 text-cyan-400">
          <Gamepad2 className="w-5 h-5" />
        </div>
        <span className="text-[10px] font-bold text-slate-400 line-clamp-2 max-w-[90%]">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
    />
  );
});

SafeImage.displayName = 'SafeImage';
