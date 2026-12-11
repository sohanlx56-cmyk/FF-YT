import React from 'react';
import { X, Play, CheckCircle2, ShoppingCart, ShieldCheck, Zap, ArrowRight, ExternalLink } from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';

interface VideoGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const VideoGuideModal: React.FC<VideoGuideModalProps> = ({ isOpen, onClose }) => {
  const { siteSettings } = useAdmin();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-[#101426] border border-cyan-500/40 rounded-3xl p-5 sm:p-7 w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl relative">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-gray-800">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center text-white shadow-lg shadow-cyan-900/40">
              <Play className="w-5 h-5 fill-white" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-white">
                কিভাবে অর্ডার ও টপ-আপ করবেন?
              </h3>
              <p className="text-xs text-gray-400">
                সহজ ৩টি ধাপে ইনস্ট্যান্ট ডেলিভারি গাইড
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Video Player or Guide Frame */}
        <div className="mt-5 space-y-5">
          <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-black/90 border border-cyan-500/30 shadow-xl group">
            {siteSettings.youtubeUrl && siteSettings.youtubeUrl.includes('embed') ? (
              <iframe
                src={siteSettings.youtubeUrl}
                title="2XESHOP Order Guide"
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <div className="relative w-full h-full flex flex-col items-center justify-center text-center p-6 bg-gradient-to-br from-[#0c1022] via-[#101530] to-[#080a12]">
                <img
                  src="/assets/aistudio/Screenshot_20261106-144741_Chrome_0d3fc2fa.jpg"
                  alt="Order Guide Banner"
                  className="absolute inset-0 w-full h-full object-cover opacity-35"
                />
                <div className="relative z-10 space-y-3">
                  <a
                    href={siteSettings.youtubeUrl || 'https://youtube.com/@dripclient99-s2s'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-16 h-16 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center mx-auto shadow-xl shadow-rose-950/60 hover:scale-110 transition-transform cursor-pointer"
                  >
                    <Play className="w-7 h-7 fill-white ml-1" />
                  </a>
                  <h4 className="text-white font-black text-lg">
                    অর্ডার করার সম্পূর্ণ ভিডিও টিউটোরিয়াল
                  </h4>
                  <p className="text-xs text-slate-300 max-w-md mx-auto">
                    আমাদের অফিশিয়াল ইউটিউব চ্যানেলে ভিডিও দেখে ৫ সেকেন্ডে অর্ডার সম্পন্ন করুন
                  </p>
                  <a
                    href={siteSettings.youtubeUrl || 'https://youtube.com/@dripclient99-s2s'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors"
                  >
                    <span>Watch Full Tutorial on YouTube</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* 3 Step Instruction cards matching reference */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-[#090c16] border border-cyan-500/20 space-y-1.5">
              <span className="inline-block px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-bold text-[10px]">
                ধাপ ১
              </span>
              <h5 className="font-bold text-white flex items-center gap-1.5">
                <ShoppingCart className="w-3.5 h-3.5 text-cyan-400" />
                প্যাকেজ নির্বাচন
              </h5>
              <p className="text-[11px] text-gray-400 leading-relaxed">
                পছন্দের প্যানেল বা টপ-আপের সময়সীমা (১ ঘন্টা থেকে ৩০ দিন) সিলেক্ট করুন।
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#090c16] border border-cyan-500/20 space-y-1.5">
              <span className="inline-block px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 font-bold text-[10px]">
                ধাপ ২
              </span>
              <h5 className="font-bold text-white flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-purple-400" />
                পেমেন্ট সম্পন্ন
              </h5>
              <p className="text-[11px] text-gray-400 leading-relaxed">
                ওয়ালেট অথবা বিকাশ/নগদ কিউআর স্ক্যান করে পেমেন্টের স্ক্রিনশট আপলোড করুন।
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#090c16] border border-cyan-500/20 space-y-1.5">
              <span className="inline-block px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold text-[10px]">
                ধাপ ৩
              </span>
              <h5 className="font-bold text-white flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                কি ও টেলিগ্রাম গ্রুপ
              </h5>
              <p className="text-[11px] text-gray-400 leading-relaxed">
                মাই কোডস পেজে সাথে সাথে সিক্রেট লাইসেন্স কি এবং পেইড গ্রুপ লিংক পেয়ে যাবেন।
              </p>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow-lg shadow-cyan-950/40 transition-colors"
            >
              বুঝেছি, কেনাকাটা শুরু করুন
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
