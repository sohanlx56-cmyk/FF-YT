import React, { useState } from 'react';
import { X, ZoomIn, ZoomOut, RotateCw, ExternalLink, Download } from 'lucide-react';

interface ScreenshotModalProps {
  isOpen: boolean;
  onClose: () => void;
  imageUrl: string;
  title?: string;
  referenceId?: string;
  amount?: number;
  customer?: string;
}

export const ScreenshotModal: React.FC<ScreenshotModalProps> = ({
  isOpen,
  onClose,
  imageUrl,
  title = 'Payment Screenshot Verification',
  referenceId,
  amount,
  customer
}) => {
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);

  if (!isOpen) return null;

  const handleZoomIn = () => setScale(prev => Math.min(prev + 0.3, 3));
  const handleZoomOut = () => setScale(prev => Math.max(prev - 0.3, 0.7));
  const handleRotate = () => setRotation(prev => (prev + 90) % 360);
  const handleReset = () => {
    setScale(1);
    setRotation(0);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className="relative flex flex-col w-full max-w-4xl max-h-[92vh] bg-[#101426] border border-cyan-500/30 rounded-2xl shadow-2xl shadow-cyan-950/50 overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800 bg-[#0d1020]">
          <div className="flex items-center space-x-3">
            <div className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse" />
            <div>
              <h3 className="text-base font-bold text-white tracking-wide">{title}</h3>
              {(referenceId || amount) && (
                <p className="text-xs text-gray-400 mt-0.5">
                  {referenceId && <span className="text-cyan-400 font-mono font-medium mr-2">{referenceId}</span>}
                  {amount !== undefined && <span className="text-emerald-400 font-semibold mr-2">৳{amount}</span>}
                  {customer && <span className="text-gray-400">({customer})</span>}
                </p>
              )}
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex items-center space-x-1.5 sm:space-x-2">
            <button
              onClick={handleZoomOut}
              title="Zoom Out"
              className="p-2 rounded-lg bg-gray-800/80 hover:bg-gray-700 text-gray-300 hover:text-white transition-colors"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-xs text-gray-400 font-mono px-1 min-w-[42px] text-center">
              {Math.round(scale * 100)}%
            </span>
            <button
              onClick={handleZoomIn}
              title="Zoom In"
              className="p-2 rounded-lg bg-gray-800/80 hover:bg-gray-700 text-gray-300 hover:text-white transition-colors"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              onClick={handleRotate}
              title="Rotate 90°"
              className="p-2 rounded-lg bg-gray-800/80 hover:bg-gray-700 text-gray-300 hover:text-white transition-colors"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <a
              href={imageUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open full size in new tab"
              className="p-2 rounded-lg bg-gray-800/80 hover:bg-gray-700 text-cyan-400 hover:text-cyan-300 transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
            <button
              onClick={onClose}
              title="Close"
              className="p-2 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-400 hover:text-red-300 transition-colors ml-2"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Image Display Area */}
        <div className="relative flex-1 min-h-[350px] max-h-[68vh] overflow-auto flex items-center justify-center p-4 bg-[#080a12]/90 select-none">
          {imageUrl ? (
            <div 
              className="transition-transform duration-150 ease-out origin-center cursor-grab active:cursor-grabbing"
              style={{
                transform: `scale(${scale}) rotate(${rotation}deg)`
              }}
            >
              <img
                src={imageUrl}
                alt="Payment proof screenshot"
                className="max-h-[64vh] max-w-full rounded-lg shadow-xl object-contain border border-gray-800 pointer-events-auto"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=600&auto=format&fit=crop&q=80';
                }}
              />
            </div>
          ) : (
            <div className="text-center py-12 text-gray-500">
              <p>No screenshot available for this transaction.</p>
            </div>
          )}
        </div>

        {/* Footer info bar */}
        <div className="flex flex-wrap items-center justify-between px-5 py-3 border-t border-gray-800 bg-[#0d1020] text-xs text-gray-400">
          <div className="flex items-center space-x-2">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400"></span>
            <span>Verify transfer amount & bank transaction timestamp carefully before approving.</span>
          </div>
          <div className="flex items-center space-x-3 mt-1 sm:mt-0">
            <button 
              onClick={handleReset} 
              className="text-gray-400 hover:text-white underline underline-offset-2"
            >
              Reset View
            </button>
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-white font-medium"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
