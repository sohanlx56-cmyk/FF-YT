import React, { useState } from 'react';
import {
  Star,
  CheckCircle2,
  XCircle,
  Trash2,
  Upload,
  ShieldCheck,
  Image as ImageIcon,
  Plus,
  MessageSquareHeart
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { compressImage } from '../../utils/imageCompressor';
import { toast } from 'sonner';

export const AdminReviewsManager: React.FC = () => {
  const { reviews, updateReviewStatus, deleteReview, proofs, addProof, deleteProof, products } =
    useAdmin();

  const [activeSubTab, setActiveSubTab] = useState<'reviews' | 'proofs'>('reviews');

  // Upload Verified Proof Form
  const [proofTitle, setProofTitle] = useState('');
  const [proofProduct, setProofProduct] = useState(products[0]?.name || 'DRIP WIRE - NON ROOT');
  const [proofAmount, setProofAmount] = useState('৳140');
  const [proofMethod, setProofMethod] = useState('bKash QR');
  const [proofCustomer, setProofCustomer] = useState('');
  const [proofImage, setProofImage] = useState('');
  const [isCompressing, setIsCompressing] = useState(false);

  const pendingReviews = reviews.filter((r) => r.status === 'PENDING');

  const handleUploadProofImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsCompressing(true);
    try {
      const compressed = await compressImage(file, 760, 760, 0.7);
      setProofImage(compressed);
    } catch (err: any) {
      toast.error('Image Error', { description: err?.message || 'Failed to read screenshot.' });
    } finally {
      setIsCompressing(false);
    }
  };

  const handlePublishProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofImage) {
      toast.warning('Please upload a verified proof screenshot first.');
      return;
    }
    await addProof({
      title: proofTitle.trim() || `Verified Delivery — ${proofProduct}`,
      productName: proofProduct,
      amountLabel: proofAmount.trim() || '৳100',
      paymentMethod: proofMethod.trim() || 'bKash',
      customerName: proofCustomer.trim() || 'Verified Buyer',
      imageUrl: proofImage
    });
    setProofTitle('');
    setProofCustomer('');
    setProofImage('');
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
            <MessageSquareHeart className="w-6 h-6 text-purple-400" />
            <span>Verified Reviews & Delivery Proofs</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Moderate customer feedback before publishing and upload verified payment/key delivery screenshots.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveSubTab('reviews')}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
              activeSubTab === 'reviews'
                ? 'bg-purple-600 text-white'
                : 'bg-[#101426] border border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            Customer Reviews ({reviews.length})
            {pendingReviews.length > 0 && (
              <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px]">
                {pendingReviews.length} New
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveSubTab('proofs')}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
              activeSubTab === 'proofs'
                ? 'bg-cyan-600 text-white'
                : 'bg-[#101426] border border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            Delivery Proofs ({proofs.length})
          </button>
        </div>
      </div>

      {activeSubTab === 'reviews' ? (
        <div className="space-y-3">
          {reviews.map((rev) => {
            const st = rev.status || 'APPROVED';
            return (
              <div
                key={rev.id}
                className="bg-[#101426] border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg"
              >
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-white text-sm">{rev.author}</span>
                    <span className="text-[11px] text-cyan-300 font-semibold">{rev.game}</span>
                    <div className="flex items-center gap-0.5 text-amber-400">
                      {[...Array(5)].map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3 h-3 ${i < rev.rating ? 'fill-amber-400' : 'text-slate-600'}`}
                        />
                      ))}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        st === 'APPROVED'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : st === 'REJECTED'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      }`}
                    >
                      {st}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 italic">"{rev.comment}"</p>
                  <p className="text-[10px] text-slate-500">{rev.date}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {st !== 'APPROVED' && (
                    <button
                      onClick={() => updateReviewStatus(rev.id, 'APPROVED')}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                  )}
                  {st !== 'REJECTED' && (
                    <button
                      onClick={() => updateReviewStatus(rev.id, 'REJECTED')}
                      className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Hide</span>
                    </button>
                  )}
                  <button
                    onClick={() => deleteReview(rev.id)}
                    className="p-2 rounded-xl bg-rose-950/50 hover:bg-rose-900 text-rose-400 transition-colors cursor-pointer"
                    title="Delete review"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Upload Proof Form */}
          <form
            onSubmit={handlePublishProof}
            className="bg-[#101426] border border-cyan-500/30 rounded-3xl p-5 shadow-xl space-y-3.5 text-xs h-fit"
          >
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-cyan-400" />
              <span>Upload Verified Delivery Proof</span>
            </h3>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Proof Title</label>
              <input
                type="text"
                placeholder="e.g. Order #7842 Instant Key Delivered"
                value={proofTitle}
                onChange={(e) => setProofTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Product Name</label>
              <select
                value={proofProduct}
                onChange={(e) => setProofProduct(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Amount</label>
                <input
                  type="text"
                  value={proofAmount}
                  onChange={(e) => setProofAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-emerald-400 font-bold"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Method</label>
                <input
                  type="text"
                  value={proofMethod}
                  onChange={(e) => setProofMethod(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Customer Mask Name</label>
              <input
                type="text"
                placeholder="e.g. Shakib H."
                value={proofCustomer}
                onChange={(e) => setProofCustomer(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Proof Screenshot</label>
              <label className="border-2 border-dashed border-cyan-500/40 rounded-2xl p-4 flex flex-col items-center justify-center cursor-pointer bg-[#090c16] hover:border-cyan-400">
                {proofImage ? (
                  <img
                    src={proofImage}
                    alt="Proof preview"
                    className="w-full h-32 object-cover rounded-xl mb-2"
                  />
                ) : (
                  <Upload className="w-6 h-6 text-cyan-400 mb-1" />
                )}
                <span className="text-[11px] font-bold text-slate-300">
                  {isCompressing ? 'Compressing...' : proofImage ? 'Change Screenshot' : 'Tap to Upload Screenshot'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadProofImage}
                  className="hidden"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={isCompressing}
              className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer"
            >
              Publish Proof to Storefront
            </button>
          </form>

          {/* Published Proofs Gallery */}
          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {proofs.map((prf) => (
              <div
                key={prf.id}
                className="bg-[#101426] border border-slate-800 rounded-2xl overflow-hidden shadow-lg flex flex-col"
              >
                <div className="relative aspect-video bg-black">
                  <img
                    src={prf.imageUrl}
                    alt={prf.title}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-emerald-950/90 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> Verified
                  </span>
                </div>
                <div className="p-3.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <h4 className="font-bold text-white truncate">{prf.title}</h4>
                    <p className="text-[11px] text-slate-400 truncate">
                      {prf.productName} • {prf.amountLabel} ({prf.paymentMethod})
                    </p>
                  </div>
                  <button
                    onClick={() => deleteProof(prf.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                    title="Delete proof"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
