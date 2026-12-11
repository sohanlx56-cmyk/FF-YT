import React, { useState } from 'react';
import { FileText, Plus, Save, Trash2, Eye, EyeOff } from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { CustomPageItem } from '../../types';

export const AdminPageBuilder: React.FC = () => {
  const { customPages, saveCustomPage, deleteCustomPage } = useAdmin();

  const [editingId, setEditingId] = useState<string>(customPages[0]?.id || 'new');
  const [title, setTitle] = useState(customPages[0]?.title || '');
  const [titleBn, setTitleBn] = useState(customPages[0]?.titleBn || '');
  const [slug, setSlug] = useState(customPages[0]?.slug || '');
  const [category, setCategory] = useState<CustomPageItem['category']>(customPages[0]?.category || 'guide');
  const [content, setContent] = useState(customPages[0]?.content || '');
  const [published, setPublished] = useState<boolean>(customPages[0]?.published ?? true);
  const [showInFooter, setShowInFooter] = useState<boolean>(customPages[0]?.showInFooter ?? true);
  const [saving, setSaving] = useState(false);

  const loadIntoForm = (page: CustomPageItem) => {
    setEditingId(page.id);
    setTitle(page.title);
    setTitleBn(page.titleBn || '');
    setSlug(page.slug);
    setCategory(page.category);
    setContent(page.content);
    setPublished(page.published);
    setShowInFooter(page.showInFooter ?? true);
  };

  const startNewPage = () => {
    setEditingId('new');
    setTitle('');
    setTitleBn('');
    setSlug('');
    setCategory('guide');
    setContent('');
    setPublished(true);
    setShowInFooter(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSaving(true);
    const id = editingId === 'new' ? `pg-${Date.now()}` : editingId;
    const computedSlug =
      (slug.trim() || title.trim())
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || id;

    await saveCustomPage({
      id,
      slug: computedSlug,
      title: title.trim(),
      titleBn: titleBn.trim() || undefined,
      category,
      content: content.trim(),
      published,
      showInFooter
    });
    setEditingId(id);
    setSlug(computedSlug);
    setSaving(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
            <FileText className="w-6 h-6 text-purple-400" />
            <span>Dynamic Page Builder</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Create & publish custom store guides, rules, or promo pages synced directly with Footer & Storefront.
          </p>
        </div>

        <button
          type="button"
          onClick={startNewPage}
          className="px-4 py-2.5 rounded-2xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Custom Page</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Existing Pages List */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1">
            Store Pages ({customPages.length})
          </h3>
          {customPages.map((pg) => {
            const active = editingId === pg.id;
            return (
              <div
                key={pg.id}
                onClick={() => loadIntoForm(pg)}
                className={`p-3.5 rounded-2xl border cursor-pointer flex items-center justify-between transition-all ${
                  active
                    ? 'bg-[#151c38] border-cyan-400'
                    : 'bg-[#101426] border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-white truncate">{pg.title}</span>
                    {pg.published ? (
                      <Eye className="w-3 h-3 text-emerald-400 shrink-0" />
                    ) : (
                      <EyeOff className="w-3 h-3 text-slate-500 shrink-0" />
                    )}
                  </div>
                  <p className="text-[10px] font-mono text-cyan-400 truncate">/{pg.slug} • {pg.category}</p>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteCustomPage(pg.id);
                    if (editingId === pg.id) startNewPage();
                  }}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                  title="Delete page"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Page Editor Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-2 bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Page Title (English)</label>
              <input
                type="text"
                required
                placeholder="e.g. Android Setup Guide"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white font-bold focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Bangla Title (Optional)</label>
              <input
                type="text"
                placeholder="সেটআপ গাইড"
                value={titleBn}
                onChange={(e) => setTitleBn(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">URL Slug</label>
              <input
                type="text"
                placeholder="auto-generated-from-title"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 font-mono text-cyan-300 focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Page Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CustomPageItem['category'])}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
              >
                <option value="guide">Setup Guide</option>
                <option value="rules">Store Rules / Policy</option>
                <option value="promo">Promo / Offer Page</option>
                <option value="info">General Info</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Page Content</label>
            <textarea
              rows={8}
              required
              placeholder="Write instructions, formatted paragraphs, or policy details..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white leading-relaxed focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
            <div className="flex items-center gap-4">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(e) => setPublished(e.target.checked)}
                  className="accent-cyan-500"
                />
                <span className="text-slate-300 font-semibold">Published Live</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showInFooter}
                  onChange={(e) => setShowInFooter(e.target.checked)}
                  className="accent-cyan-500"
                />
                <span className="text-slate-300 font-semibold">Link in Footer</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Publishing...' : 'Publish & Sync Page'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
