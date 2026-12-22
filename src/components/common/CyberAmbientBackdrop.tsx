import React from 'react';

interface CyberAmbientBackdropProps {
  variant?: 'storefront' | 'admin';
}

export const CyberAmbientBackdrop: React.FC<CyberAmbientBackdropProps> = ({
  variant = 'storefront',
}) => {
  const isAdmin = variant === 'admin';

  if (isAdmin) {
    return (
      <div
        aria-hidden="true"
        data-cyber-backdrop="admin"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none bg-[#070B16]"
      >
        <div
          className="absolute -top-32 right-0 w-[680px] h-[360px] rounded-full blur-3xl opacity-65 animate-aura-slow"
          style={{
            background: 'radial-gradient(circle, rgba(6,182,212,0.22) 0%, transparent 70%)',
          }}
        />
        <div
          className="absolute bottom-0 left-0 w-[560px] h-[360px] rounded-full blur-3xl opacity-55 animate-aura-alt"
          style={{
            background: 'radial-gradient(circle, rgba(59,130,246,0.2) 0%, transparent 70%)',
          }}
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      data-cyber-backdrop="storefront"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none bg-white"
    />
  );
};
