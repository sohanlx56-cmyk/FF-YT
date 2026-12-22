import React, { useState } from 'react';
import {
  Star,
  CheckCircle,
  ShieldCheck,
  Image as ImageIcon,
  Plus,
  X,
  ZoomIn
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useAdmin } from '../../context/AdminContext';
import { useAuth } from '../../context/AuthContext';
import { toast } from 'sonner';
import { SafeImage } from '../common/SafeImage';

export const CustomerReviews: React.FC = () => {
  const { language } = useLanguage();
  const { reviews, proofs, products, submitReview } = useAdmin();
  const { user, isAuthenticated } = useAuth();

  const [zoomedProofUrl, setZoomedProofUrl] = useState<string | null>(null);
  const [isWriteOpen, setIsWriteOpen] = useState(false);
  const [authorName, setAuthorName] = useState(user?.displayName || user?.name || '');
  const [selectedGame, setSelectedGame] = useState(products[0]?.name || 'DRIP WIRE - NON ROOT');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const approvedReviews = reviews.filter((r) => (r.status || 'APPROVED') === 'APPROVED');

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim()) {
      toast.warning('Please write your review comment.');
      return;
    }
    setSubmitting(true);
    try {
      await submitReview({
        author: authorName.trim() || user?.displayName || 'Verified Gamer',
        game: selectedGame,
        rating,
        comment
      });
      setComment('');
      setIsWriteOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="relative py-10 sm:py-14 bg-white/85 backdrop-blur-sm border-t border-blue-200/80 shadow-[0_-12px_36px_-20px_rgba(37,99,235,0.22)]">
      <div className="absolute top-0 inset-x-0 h-[3px] glow-top-bar" />
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5 text-blue-600 text-[11px] font-bold uppercase tracking-wider mb-1">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.7)]" />
              <span>VERIFIED PANEL BUYER REVIEWS</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {language === 'bn'
                ? 'গ্রাহকদের মতামত ও ভেরিফাইড প্রুফ'
                : 'Verified Buyer Feedback & Proofs'}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => {
                  setAuthorName(user?.displayName || user?.name || '');
                  setIsWriteOpen(true);
                }}
                className="glow-btn-blue btn-tactile px-4 py-2 rounded-xl text-white font-bold text-xs uppercase tracking-wide flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Write Review</span>
              </button>
            )}
          </div>
        </div>

        {/* Approved Customer Reviews Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {approvedReviews.slice(0, 8).map((rev) => (
            <div
              key={rev.id}
              className="glow-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 to-cyan-500 text-white font-bold text-xs flex items-center justify-center shadow-[0_4px_14px_-2px_rgba(37,99,235,0.55)]">
                      {rev.avatarLetter}
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-1">
                        {rev.author}
                      </h4>
                      <p className="text-[10px] text-slate-500">{rev.date}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 text-amber-400">
                    {[...Array(5)].map((_, i) => (
                      <Star
                        key={i}
                        className={`w-3 h-3 ${i < rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`}
                      />
                    ))}
                  </div>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed italic">"{rev.comment}"</p>
              </div>

              <div className="mt-4 pt-3 border-t border-blue-100 flex items-center justify-between text-[11px]">
                <span className="text-slate-600 font-medium truncate max-w-[120px]">{rev.game}</span>
                {rev.verifiedPurchase && (
                  <span className="text-emerald-700 flex items-center gap-1 font-semibold">
                    <CheckCircle className="w-3 h-3 text-emerald-600" />
                    Verified
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Verified Delivery & Payment Proofs Showcase */}
        {proofs.length > 0 && (
          <div className="pt-6 border-t border-blue-100">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Verified Delivery & Key Activation Proofs</span>
              </h3>
              <span className="text-[11px] text-blue-600 font-semibold">
                Tap screenshot to enlarge
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {proofs.slice(0, 6).map((prf) => (
                <button
                  key={prf.id}
                  type="button"
                  onClick={() => setZoomedProofUrl(prf.imageUrl)}
                  className="glow-card group text-left rounded-2xl overflow-hidden cursor-pointer"
                >
                  <div className="relative aspect-[16/9] bg-slate-100 overflow-hidden">
                    <SafeImage
                      src={prf.imageUrl}
                      alt={prf.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center gap-1 shadow-xs">
                      <ShieldCheck className="w-3 h-3" /> Verified Proof
                    </span>
                    <span className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-white/90 text-slate-800 opacity-0 group-hover:opacity-100 transition-opacity shadow-xs">
                      <ZoomIn className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <h4 className="font-bold text-slate-900 truncate">{prf.title}</h4>
                      <p className="text-[11px] text-slate-500 truncate">
                        {prf.productName} {prf.customerName ? `• ${prf.customerName}` : ''}
                      </p>
                    </div>
                    {prf.amountLabel && (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-xs shrink-0">
                        {prf.amountLabel}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Proof Zoom Lightbox Modal */}
      {zoomedProofUrl && (
        <div
          onClick={() => setZoomedProofUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-2xl w-full bg-white border border-slate-200 rounded-3xl p-3 shadow-2xl"
          >
            <button
              onClick={() => setZoomedProofUrl(null)}
              className="absolute top-4 right-4 p-2 rounded-full bg-white/90 border border-slate-200 text-slate-700 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer shadow-sm"
              aria-label="Close proof preview"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="w-full max-h-[80vh] overflow-hidden rounded-2xl flex items-center justify-center bg-slate-50">
              <SafeImage
                src={zoomedProofUrl}
                alt="Verified delivery proof"
                eager
                className="w-full max-h-[80vh] object-contain rounded-2xl"
              />
            </div>
          </div>
        </div>
      )}

      {/* Submit Review Modal */}
      {isWriteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <form
            onSubmit={handleReviewSubmit}
            className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-blue-600" />
                <span>Share Your FF YT SHOP Experience</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsWriteOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Your Name</label>
              <input
                type="text"
                required
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Purchased Panel / Game</label>
              <select
                value={selectedGame}
                onChange={(e) => setSelectedGame(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 focus:outline-none focus:border-blue-500"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Star Rating</label>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-1.5 rounded-lg bg-slate-50 border border-slate-200 hover:border-amber-300 cursor-pointer"
                    aria-label={`Rate ${star} stars`}
                  >
                    <Star
                      className={`w-5 h-5 ${
                        star <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Review Comment</label>
              <textarea
                rows={3}
                required
                placeholder="Tell others how fast your key or top-up arrived..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsWriteOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Submit Review'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
