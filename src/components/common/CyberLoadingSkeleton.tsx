import React from 'react';
import { Zap } from 'lucide-react';

export const CyberLoadingSkeleton: React.FC = () => {
  return (
    <div className="min-h-[50vh] flex flex-col items-center justify-center p-6 text-center animate-in fade-in duration-300">
      <div className="relative mb-4">
        <div className="w-14 h-14 rounded-2xl bg-[#101426] border border-cyan-500/50 flex items-center justify-center text-cyan-400 shadow-lg shadow-cyan-950/60 animate-pulse">
          <Zap className="w-7 h-7 fill-cyan-400/20" />
        </div>
        <div className="absolute -inset-1 rounded-2xl bg-cyan-500/20 blur-md -z-10 animate-ping" />
      </div>

      <div className="space-y-2 max-w-xs w-full">
        <div className="h-4 bg-slate-800 rounded-full animate-pulse w-3/4 mx-auto" />
        <div className="h-3 bg-slate-800/60 rounded-full animate-pulse w-1/2 mx-auto" />
      </div>

      <span className="text-[11px] font-mono text-cyan-400 mt-4 tracking-widest uppercase">
        Loading 2XESHOP Engine...
      </span>
    </div>
  );
};
