import React from 'react';

interface CyberShieldCrestProps {
  className?: string;
}

export const CyberShieldCrest: React.FC<CyberShieldCrestProps> = ({ className = 'w-9 h-9' }) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="shieldRimGrad" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#00F0FF" />
        <stop offset="55%" stopColor="#38BDF8" />
        <stop offset="100%" stopColor="#10B981" />
      </linearGradient>
      <linearGradient id="shieldCoreGrad" x1="14" y1="10" x2="34" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0E2242" stopOpacity="0.95" />
        <stop offset="100%" stopColor="#071124" stopOpacity="0.98" />
      </linearGradient>
    </defs>
    <path
      d="M24 4L40 10.5V22.5C40 32.8 33.1 40.9 24 44C14.9 40.9 8 32.8 8 22.5V10.5L24 4Z"
      fill="url(#shieldCoreGrad)"
      stroke="url(#shieldRimGrad)"
      strokeWidth="2"
    />
    <path
      d="M24 8.5L35.5 13.2V22.2C35.5 30.1 30.5 36.4 24 39.2C17.5 36.4 12.5 30.1 12.5 22.2V13.2L24 8.5Z"
      stroke="#00F0FF"
      strokeOpacity="0.28"
      strokeWidth="1"
    />
    <path
      d="M25.8 14L18.5 24.5H24L22.2 34L29.5 23.5H24L25.8 14Z"
      fill="#00F0FF"
    />
  </svg>
);

interface PaymentRailGraphicProps {
  method: 'bkash' | 'nagad' | 'payhub' | 'upi' | 'wallet';
  className?: string;
}

export const PaymentRailGraphic: React.FC<PaymentRailGraphicProps> = ({ method, className = 'w-7 h-7' }) => {
  if (method === 'bkash') {
    return (
      <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
        <rect width="36" height="36" rx="10" fill="#E2136E" fillOpacity="0.16" />
        <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="9.25" stroke="#E2136E" strokeOpacity="0.55" strokeWidth="1.5" />
        <path d="M11 11L20 15.5L14.5 24.5L11 11Z" fill="#FB378A" />
        <path d="M20 15.5L26 14L21.5 21.5L14.5 24.5L20 15.5Z" fill="#F472B6" />
      </svg>
    );
  }
  if (method === 'nagad') {
    return (
      <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
        <rect width="36" height="36" rx="10" fill="#F97316" fillOpacity="0.16" />
        <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="9.25" stroke="#F97316" strokeOpacity="0.55" strokeWidth="1.5" />
        <circle cx="18" cy="18" r="7.5" stroke="#FB923C" strokeWidth="2.2" />
        <path d="M15.5 20.5C15.5 16.5 19.5 14 22 14.5C19.5 17.5 18 20.5 15.5 20.5Z" fill="#FDBA74" />
      </svg>
    );
  }
  if (method === 'payhub' || method === 'upi') {
    return (
      <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
        <rect width="36" height="36" rx="10" fill="#06B6D4" fillOpacity="0.16" />
        <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="9.25" stroke="#00F0FF" strokeOpacity="0.55" strokeWidth="1.5" />
        <path d="M12 24L18.5 11.5L21 18L12 24Z" fill="#38BDF8" />
        <path d="M16.5 24.5L23.5 12L25.5 18.5L16.5 24.5Z" fill="#34D399" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <rect width="36" height="36" rx="10" fill="#10B981" fillOpacity="0.16" />
      <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="9.25" stroke="#10B981" strokeOpacity="0.55" strokeWidth="1.5" />
      <rect x="10" y="12" width="16" height="12" rx="3" stroke="#34D399" strokeWidth="1.8" />
      <circle cx="22" cy="18" r="1.5" fill="#34D399" />
    </svg>
  );
};
