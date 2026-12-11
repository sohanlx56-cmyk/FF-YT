import React from 'react';
import cyberHackerBg from '../../assets/images/cyber_hacker_bg_1797013010917.jpg';
import cyberCircuitOverlay from '../../assets/images/cyber_circuit_overlay_1797013011482.jpg';

interface CyberAmbientBackdropProps {
  variant?: 'storefront' | 'admin';
}

export const CyberAmbientBackdrop: React.FC<CyberAmbientBackdropProps> = ({
  variant = 'storefront',
}) => {
  const isAdmin = variant === 'admin';

  return (
    <div
      aria-hidden="true"
      data-cyber-backdrop={variant}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none bg-[#040711]"
    >
      {/* Layer 1: Deep Cybersecurity Command Visual (4.8s smooth GPU pan/zoom loop) */}
      <img
        src={cyberHackerBg}
        alt=""
        decoding="async"
        className={`absolute inset-0 w-full h-full object-cover object-center will-change-transform cyber-drift-loop ${
          isAdmin ? 'opacity-[0.30]' : 'opacity-[0.34]'
        }`}
      />

      {/* Layer 2: Hexagonal Circuit Topology Crossfade (4.6s GPU opacity + counter-drift loop) */}
      <img
        src={cyberCircuitOverlay}
        alt=""
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover object-center mix-blend-screen will-change-transform cyber-circuit-loop"
      />

      {/* Layer 3: Precision Tactical Grid & Subtle Ambient Glows */}
      <div className="absolute inset-0 cyber-grid-bg opacity-70" />
      <div
        className="absolute -top-32 left-1/2 -translate-x-1/2 w-[900px] h-[420px] rounded-full blur-3xl cyber-glow-breath"
        style={{
          background: isAdmin
            ? 'radial-gradient(circle, rgba(0,240,255,0.13) 0%, rgba(37,99,235,0.06) 55%, transparent 75%)'
            : 'radial-gradient(circle, rgba(0,240,255,0.14) 0%, rgba(14,165,233,0.07) 55%, transparent 75%)',
        }}
      />

      {/* Layer 4: Smooth 4.8s Vertical Cyber Scanline Sweep (compositor-only transform) */}
      <div className="cyber-scanline-sweep" />

      {/* Layer 5: Dark Readability Scrim keeping foreground text >= 4.5:1 WCAG AA */}
      <div
        className={`absolute inset-0 ${
          isAdmin
            ? 'bg-gradient-to-b from-[#040711]/82 via-[#050916]/86 to-[#040711]/94'
            : 'bg-gradient-to-b from-[#040711]/76 via-[#050814]/82 to-[#040711]/92'
        }`}
      />
    </div>
  );
};
