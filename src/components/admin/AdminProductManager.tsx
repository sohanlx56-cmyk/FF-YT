import React, { useState } from 'react';
import { useAdmin } from '../../context/AdminContext';
import { Game, TopUpPackage, GameCategory, PanelStatusType } from '../../types';
import { 
  Plus, 
  Edit, 
  Trash2, 
  Upload, 
  Clock, 
  Check, 
  X, 
  Flame, 
  CheckCircle2, 
  Image as ImageIcon,
  DollarSign,
  Layers,
  Sparkles,
  Download,
  FileText,
  Radio,
  Crown,
  PackageX,
  PackageCheck,
  Webhook
} from 'lucide-react';
import { calculatePackageSellingPrice, countAvailableKeysForPackage } from '../../utils/pricingAndStock';

export const AdminProductManager: React.FC = () => {
  const { 
    products, 
    addProduct, 
    updateProduct, 
    deleteProduct, 
    addCustomDuration, 
    updateDuration, 
    deleteDuration,
    togglePackageStock,
    setProductStockAll,
    keyStock,
    siteSettings,
    supplierApis
  } = useAdmin();

  const dynamicCategories = (siteSettings.categories || []).filter(c => c.id !== 'all');

  const [selectedProductId, setSelectedProductId] = useState<string>(() => {
    try {
      return sessionStorage.getItem('2xe_admin_selected_prod') || products[0]?.id || '';
    } catch {
      return products[0]?.id || '';
    }
  });

  const handleSelectProduct = (id: string) => {
    setSelectedProductId(id);
    try {
      sessionStorage.setItem('2xe_admin_selected_prod', id);
    } catch {
      // ignore
    }
  };

  const selectedProduct: Game = products.find(p => p.id === selectedProductId) || products[0] || ({} as Game);

  const [isAddingProduct, setIsAddingProduct] = useState(false);
  const [isEditingProduct, setIsEditingProduct] = useState(false);
  
  // Custom Duration State
  const [isAddingDuration, setIsAddingDuration] = useState(false);
  const [editingDurationPkg, setEditingDurationPkg] = useState<TopUpPackage | null>(null);
  const [durationPreset, setDurationPreset] = useState('1 Hour');
  const [customDurationText, setCustomDurationText] = useState('');
  const [pkgName, setPkgName] = useState('1 Hour Key');
  const [pkgBasePrice, setPkgBasePrice] = useState('14');
  const [pkgDiscountPercent, setPkgDiscountPercent] = useState('0');
  const [pkgCostPrice, setPkgCostPrice] = useState('');
  const [pkgResellerPrice, setPkgResellerPrice] = useState('');
  const [pkgBadge, setPkgBadge] = useState('');
  const [pkgDownloadUrl, setPkgDownloadUrl] = useState('');
  const [pkgSetupGuide, setPkgSetupGuide] = useState('');
  const [pkgFulfillmentMode, setPkgFulfillmentMode] = useState<'local_stock' | 'supplier_api'>('local_stock');
  const [pkgSupplierApiId, setPkgSupplierApiId] = useState('');
  const [pkgSupplierProductCode, setPkgSupplierProductCode] = useState('');
  const [pkgSupplierDurationCode, setPkgSupplierDurationCode] = useState('');

  // New Product Form State
  const [newTitle, setNewTitle] = useState('');
  const [newBanglaTitle, setNewBanglaTitle] = useState('');
  const [newCategory, setNewCategory] = useState<GameCategory>('non_root');
  const [newDesc, setNewDesc] = useState('');
  const [newDeliveryTime, setNewDeliveryTime] = useState('Instant License Key');
  const [newDownloadUrl, setNewDownloadUrl] = useState('');
  const [newSoldCount, setNewSoldCount] = useState('0');
  const [newImage, setNewImage] = useState('');
  const [newBanner, setNewBanner] = useState('');

  // Edit Product Form State
  const [editTitle, setEditTitle] = useState('');
  const [editBanglaTitle, setEditBanglaTitle] = useState('');
  const [editCategory, setEditCategory] = useState<GameCategory>('non_root');
  const [editDesc, setEditDesc] = useState('');
  const [editDeliveryTime, setEditDeliveryTime] = useState('Instant License Key');
  const [editSoldCount, setEditSoldCount] = useState('0');
  const [editImage, setEditImage] = useState('');
  const [editBanner, setEditBanner] = useState('');
  const [editPanelStatus, setEditPanelStatus] = useState<PanelStatusType>('safe');
  const [editPanelNote, setEditPanelNote] = useState('');
  const [editDownloadUrl, setEditDownloadUrl] = useState('');
  const [editSetupGuide, setEditSetupGuide] = useState('');

  const handleOpenEditProduct = (prod: Game) => {
    setEditTitle(prod.name);
    setEditBanglaTitle(prod.banglaName || '');
    setEditCategory(prod.category);
    setEditDesc(prod.description);
    setEditDeliveryTime(prod.deliveryTime || 'Instant License Key');
    setEditSoldCount(String(prod.soldCount ?? 0));
    setEditImage(prod.image);
    setEditBanner(prod.bannerImage || prod.image);
    setEditPanelStatus(prod.panelStatus || 'safe');
    setEditPanelNote(prod.panelStatusNote || '');
    setEditDownloadUrl(prod.downloadUrl || '');
    setEditSetupGuide(prod.setupGuide || '');
    setIsEditingProduct(true);
  };

  const handleSaveEditProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct || !editTitle.trim()) return;

    const parsedSold = Math.max(0, parseInt(editSoldCount, 10) || 0);
    const updatedData: Partial<Game> = {
      name: editTitle,
      banglaName: editBanglaTitle,
      category: editCategory,
      categoryLabel: editCategory.replace('_', ' ').toUpperCase(),
      description: editDesc,
      deliveryTime: editDeliveryTime,
      soldCount: parsedSold,
      image: editImage,
      bannerImage: editBanner || editImage,
      panelStatus: editPanelStatus,
      panelStatusNote: editPanelNote.trim() || undefined,
      panelStatusUpdatedAt: new Date().toISOString(),
      downloadUrl: editDownloadUrl.trim() || undefined,
      setupGuide: editSetupGuide.trim() || undefined
    };

    updateProduct(selectedProduct.id, updatedData);
    setIsEditingProduct(false);
  };

  const durationOptions = [
    '1 Hour', '2 Hours', '3 Hours', '4 Hours', '5 Hours', '6 Hours', 
    '7 Hours', '8 Hours', '9 Hours', '10 Hours', '12 Hours', '24 Hours',
    '1 Day', '2 Days', '3 Days', '7 Days', '15 Days', '30 Days', 'Custom Duration'
  ];

  const handleProductImageUpload = (e: React.ChangeEvent<HTMLInputElement>, target: 'image' | 'banner') => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (target === 'image') {
        setNewImage(reader.result as string);
      } else {
        setNewBanner(reader.result as string);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveNewProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const slug = newTitle.toLowerCase().replace(/[^a-z0-9]/g, '-');
    const createdProduct: Game = {
      id: `prod-${Date.now()}`,
      slug,
      name: newTitle,
      banglaName: newBanglaTitle,
      category: newCategory,
      categoryLabel: newCategory.replace('_', ' ').toUpperCase(),
      image: newImage || 'https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=600&q=80',
      bannerImage: newBanner || newImage || 'https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=1200&q=80',
      description: newDesc || 'Instant high-performance gaming product with automated key delivery.',
      deliveryTime: newDeliveryTime,
      downloadUrl: newDownloadUrl.trim() || undefined,
      soldCount: Math.max(0, parseInt(newSoldCount, 10) || 0),
      productType: 'game_key',
      verified: true,
      isNew: true,
      badge: 'NEW',
      fields: [],
      packages: [
        { id: `pkg-${Date.now()}-1`, name: '1 Hour Key', duration: '1 Hour', basePrice: 14, discountPercent: 0, price: 14, originalPrice: 14, inStock: true }
      ]
    };

    addProduct(createdProduct);
    handleSelectProduct(createdProduct.id);
    setIsAddingProduct(false);
    setNewTitle('');
    setNewBanglaTitle('');
    setNewDownloadUrl('');
    setNewSoldCount('0');
    setNewImage('');
  };

  const handleSaveDuration = (e: React.FormEvent) => {
    e.preventDefault();
    const finalDuration = durationPreset === 'Custom Duration' ? customDurationText : durationPreset;
    const baseNum = parseInt(pkgBasePrice, 10) || 10;
    const discNum = Math.max(0, Math.min(90, parseInt(pkgDiscountPercent, 10) || 0));
    const costNum = parseInt(pkgCostPrice, 10);
    const resellerPriceNum = parseInt(pkgResellerPrice, 10);
    const calc = calculatePackageSellingPrice(baseNum, discNum);

    const fulfillmentMeta: Partial<TopUpPackage> = {
      fulfillmentMode: pkgFulfillmentMode,
      supplierApiId: pkgFulfillmentMode === 'supplier_api' ? (pkgSupplierApiId.trim() || undefined) : undefined,
      supplierProductCode: pkgFulfillmentMode === 'supplier_api' ? (pkgSupplierProductCode.trim() || undefined) : undefined,
      supplierDurationCode: pkgFulfillmentMode === 'supplier_api' ? (pkgSupplierDurationCode.trim() || undefined) : undefined
    };

    if (editingDurationPkg) {
      updateDuration(selectedProduct.id, editingDurationPkg.id, {
        name: pkgName,
        duration: finalDuration,
        basePrice: calc.basePrice,
        discountPercent: calc.discountPercent,
        price: calc.sellingPrice,
        originalPrice: calc.discountPercent > 0 ? calc.basePrice : calc.sellingPrice,
        costPrice: !isNaN(costNum) && costNum >= 0 ? costNum : undefined,
        resellerPrice: !isNaN(resellerPriceNum) && resellerPriceNum > 0 ? resellerPriceNum : undefined,
        badge: pkgBadge || undefined,
        downloadUrl: pkgDownloadUrl.trim() || undefined,
        setupGuide: pkgSetupGuide.trim() || undefined,
        ...fulfillmentMeta
      });
      setEditingDurationPkg(null);
    } else {
      addCustomDuration(
        selectedProduct.id,
        finalDuration,
        pkgName,
        calc.basePrice,
        calc.basePrice,
        calc.discountPercent,
        !isNaN(costNum) && costNum >= 0 ? costNum : undefined,
        {
          resellerPrice: !isNaN(resellerPriceNum) && resellerPriceNum > 0 ? resellerPriceNum : undefined,
          badge: pkgBadge || undefined,
          downloadUrl: pkgDownloadUrl.trim() || undefined,
          setupGuide: pkgSetupGuide.trim() || undefined,
          ...fulfillmentMeta
        }
      );
      setIsAddingDuration(false);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Header with Add Product button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white">
            Product & Panel Catalog
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Manage games, VIP tools, custom durations (1H to 30D), and pricing.
          </p>
        </div>

        <button
          onClick={() => setIsAddingProduct(true)}
          className="px-4 py-2.5 rounded-2xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-cyan-950/40 transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Product</span>
        </button>
      </div>

      {/* Main Grid: Left Products List, Right Selected Product Durations & Packages */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column: Product Selector */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1">
            All Products ({products.length})
          </h3>

          <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
            {products.map(prod => {
              const isSelected = selectedProduct?.id === prod.id;
              const prodPrices = (prod.packages || []).map(p => p.price).filter(n => n > 0);
              const minP = prodPrices.length ? Math.min(...prodPrices) : 0;
              const maxP = prodPrices.length ? Math.max(...prodPrices) : 0;
              const apiLinkedCount = (prod.packages || []).filter(
                (p) => p.fulfillmentMode === 'supplier_api' && p.supplierApiId
              ).length;
              return (
                <div
                  key={prod.id}
                  onClick={() => handleSelectProduct(prod.id)}
                  className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between group ${
                    isSelected
                      ? 'bg-[#151c38] border-cyan-400 shadow-md ring-1 ring-cyan-400/50'
                      : 'bg-[#101426] border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={prod.image}
                      alt={prod.name}
                      className="w-12 h-12 rounded-xl object-cover border border-slate-700 shrink-0"
                    />
                    <div className="min-w-0">
                      <h4 className="text-xs sm:text-sm font-bold text-white line-clamp-1 group-hover:text-cyan-300">
                        {prod.name}
                      </h4>
                      <p className="text-[10px] text-slate-400 truncate">
                        {prod.categoryLabel} • {prod.packages?.length || 0} pkgs • ৳{minP}–৳{maxP}
                      </p>
                      <div className="mt-1 flex items-center gap-1.5 text-[10px]">
                        <span
                          className={`px-1.5 py-0.2 rounded font-bold ${
                            apiLinkedCount > 0
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {apiLinkedCount > 0 ? `${apiLinkedCount} API Linked` : 'Set API ID'}
                        </span>
                        <span className="px-1.5 py-0.2 rounded bg-cyan-500/10 text-cyan-300 font-semibold">
                          Sold {prod.soldCount ?? 0}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(`Are you sure you want to delete ${prod.name}?`)) {
                        deleteProduct(prod.id);
                      }
                    }}
                    className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-rose-950/40 transition-colors"
                    title="Delete product"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Manage Packages & Custom Durations (Requirements 3 & 4) */}
        {selectedProduct && selectedProduct.id && (
          <div className="lg:col-span-2 space-y-6">
            
            {/* Product Meta Card */}
            <div className="bg-[#101426] border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
                <div className="flex items-center gap-3.5">
                  <img
                    src={selectedProduct.image}
                    alt={selectedProduct.name}
                    className="w-16 h-16 rounded-2xl object-cover border-2 border-purple-500/50 shadow-md shrink-0"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 uppercase">
                        {selectedProduct.categoryLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !selectedProduct.isNew;
                          updateProduct(selectedProduct.id, { isNew: next, badge: next ? 'NEW' : '' });
                        }}
                        className={`text-[10px] font-black px-2 py-0.5 rounded cursor-pointer border ${
                          selectedProduct.isNew || selectedProduct.badge === 'NEW'
                            ? 'bg-rose-500/20 text-rose-300 border-rose-400'
                            : 'bg-slate-800 text-slate-400 border-slate-700'
                        }`}
                      >
                        NEW Badge
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !selectedProduct.isHot;
                          updateProduct(selectedProduct.id, { isHot: next });
                        }}
                        className={`text-[10px] font-black px-2 py-0.5 rounded cursor-pointer border ${
                          selectedProduct.isHot
                            ? 'bg-amber-500/20 text-amber-300 border-amber-400'
                            : 'bg-slate-800 text-slate-400 border-slate-700'
                        }`}
                      >
                        HOT
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !selectedProduct.isPopular;
                          updateProduct(selectedProduct.id, { isPopular: next });
                        }}
                        className={`text-[10px] font-black px-2 py-0.5 rounded cursor-pointer border ${
                          selectedProduct.isPopular
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400'
                            : 'bg-slate-800 text-slate-400 border-slate-700'
                        }`}
                      >
                        POPULAR
                      </button>
                      <select
                        value={selectedProduct.panelStatus || 'safe'}
                        onChange={(e) => {
                          const nextStatus = e.target.value as PanelStatusType;
                          updateProduct(selectedProduct.id, {
                            panelStatus: nextStatus,
                            panelStatusUpdatedAt: new Date().toISOString()
                          });
                        }}
                        className="text-[10px] font-black px-2 py-0.5 rounded bg-[#090c16] border border-emerald-500/40 text-emerald-300 cursor-pointer"
                        aria-label="Live Panel Status"
                      >
                        <option value="safe">● SAFE & UNDETECTED</option>
                        <option value="testing">● RISK / TESTING</option>
                        <option value="maintenance">● MAINTENANCE</option>
                      </select>
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-white mt-1">
                      {selectedProduct.name}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {selectedProduct.description}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setProductStockAll(selectedProduct.id, false)}
                    className="px-3 py-2 rounded-xl bg-rose-950/70 hover:bg-rose-900/70 text-rose-300 border border-rose-500/40 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Mark every duration package on this product as Stock Out"
                  >
                    <PackageX className="w-3.5 h-3.5" />
                    <span>Stock Out All</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductStockAll(selectedProduct.id, true)}
                    className="px-3 py-2 rounded-xl bg-emerald-950/70 hover:bg-emerald-900/70 text-emerald-300 border border-emerald-500/40 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Mark all duration packages back In Stock"
                  >
                    <PackageCheck className="w-3.5 h-3.5" />
                    <span>Restock All</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEditProduct(selectedProduct)}
                    className="px-3.5 py-2 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/30 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>Edit Product & Download Hub</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDurationPreset('1 Hour');
                      setPkgName('1 Hour Key');
                      setPkgBasePrice('14');
                      setPkgDiscountPercent('0');
                      setPkgCostPrice('');
                      setPkgResellerPrice('');
                      setPkgBadge('');
                      setPkgDownloadUrl('');
                      setPkgSetupGuide('');
                      setPkgFulfillmentMode('supplier_api');
                      setPkgSupplierApiId(supplierApis[0]?.id || '');
                      setPkgSupplierProductCode('');
                      setPkgSupplierDurationCode('');
                      setIsAddingDuration(true);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center gap-1 shadow-md shadow-purple-950/40 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Custom Duration</span>
                  </button>
                </div>
              </div>

              {/* Package Selectable Cards Grid */}
              <div className="mt-5">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Available Recharge Durations ({selectedProduct.packages?.length || 0})
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    Exact base prices & zero unintended auto-discounts
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {selectedProduct.packages?.map(pkg => {
                    const isStockOut = !pkg.inStock;
                    const discountPct = pkg.discountPercent || 0;

                    return (
                      <div
                        key={pkg.id}
                        className={`p-3.5 rounded-2xl border relative flex flex-col justify-between group transition-all ${
                          isStockOut
                            ? 'bg-rose-950/20 border-rose-500/50'
                            : 'bg-[#0b0f20] border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-1 mb-2">
                            <span className="text-xs sm:text-sm font-bold text-white leading-tight">
                              {pkg.name}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              {isStockOut && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 font-black uppercase">
                                  PAUSED
                                </span>
                              )}
                              {discountPct > 0 && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-black uppercase">
                                  -{discountPct}%
                                </span>
                              )}
                              {pkg.badge && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 font-bold uppercase">
                                  {pkg.badge}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span className="text-sm sm:text-base font-black text-emerald-400">
                              ৳{pkg.price}
                            </span>
                            {discountPct > 0 && (pkg.basePrice || pkg.originalPrice) > pkg.price && (
                              <span className="text-[11px] text-slate-500 line-through">
                                ৳{pkg.basePrice || pkg.originalPrice}
                              </span>
                            )}
                            {pkg.resellerPrice && (
                              <span className="text-[10px] font-bold text-amber-300 bg-amber-500/15 px-1.5 py-0.5 rounded">
                                Reseller: ৳{pkg.resellerPrice}
                              </span>
                            )}
                            {typeof pkg.costPrice === 'number' && pkg.costPrice > 0 && (
                              <span className="text-[10px] text-slate-400">
                                Cost: ৳{pkg.costPrice}
                              </span>
                            )}
                          </div>

                          {/* API Fulfillment Mapping Indicator (Per-Duration Product ID) */}
                          <div className="mt-2 text-[10px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                            {pkg.fulfillmentMode === 'supplier_api' && pkg.supplierApiId ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-500/15 text-[#00F0FF] border border-cyan-500/35 font-bold">
                                <Webhook className="w-3 h-3" />
                                <span>
                                  {supplierApis.find(s => s.id === pkg.supplierApiId)?.name || 'API'}
                                  {pkg.supplierProductCode ? ` · ID #${pkg.supplierProductCode}` : ''}
                                </span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
                                <Webhook className="w-3 h-3" />
                                <span>Click Edit to link API Product ID</span>
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Stock Out Toggle + Edit & Delete Controls */}
                        <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => togglePackageStock(selectedProduct.id, pkg.id, !pkg.inStock)}
                            className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer border transition-colors ${
                              pkg.inStock
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-500/40'
                                : 'bg-rose-500/25 text-rose-200 border-rose-500/50 hover:bg-emerald-500/20 hover:text-emerald-300 hover:border-emerald-500/40'
                            }`}
                          >
                            {pkg.inStock ? 'In Stock' : 'Stock Out'}
                          </button>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingDurationPkg(pkg);
                                setPkgName(pkg.name);
                                setDurationPreset(pkg.duration || '1 Hour');
                                setPkgBasePrice(String(pkg.basePrice || pkg.originalPrice || pkg.price));
                                setPkgDiscountPercent(String(pkg.discountPercent || 0));
                                setPkgCostPrice(typeof pkg.costPrice === 'number' ? String(pkg.costPrice) : '');
                                setPkgResellerPrice(pkg.resellerPrice ? pkg.resellerPrice.toString() : '');
                                setPkgBadge(pkg.badge || '');
                                setPkgDownloadUrl(pkg.downloadUrl || '');
                                setPkgSetupGuide(pkg.setupGuide || '');
                                setPkgFulfillmentMode(pkg.fulfillmentMode === 'supplier_api' ? 'supplier_api' : 'local_stock');
                                setPkgSupplierApiId(pkg.supplierApiId || '');
                                setPkgSupplierProductCode(pkg.supplierProductCode || '');
                                setPkgSupplierDurationCode(pkg.supplierDurationCode || '');
                              }}
                              className="text-[11px] font-semibold text-cyan-400 hover:underline cursor-pointer"
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`Delete duration ${pkg.name}?`)) {
                                  deleteDuration(selectedProduct.id, pkg.id);
                                }
                              }}
                              className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                              title="Delete duration"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

          </div>
        )}

      </div>

      {/* Add New Product Modal */}
      {isAddingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
          <div className="bg-[#101426] border border-cyan-500/40 rounded-3xl p-6 sm:p-7 max-w-lg w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white">Create New Game or Panel</h3>
              <button onClick={() => setIsAddingProduct(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNewProduct} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Product Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. BALA VIP PANEL"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Bangla Title (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. বালা ভিআইপি প্যানেল কি"
                  value={newBanglaTitle}
                  onChange={(e) => setNewBanglaTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Category</label>
                <select
                  value={newCategory}
                  onChange={(e: any) => setNewCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                >
                  {dynamicCategories.length > 0 ? (
                    dynamicCategories.map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.label}</option>
                    ))
                  ) : (
                    <>
                      <option value="non_root">Non Root Panels</option>
                      <option value="root">Root Panels</option>
                      <option value="pc">PC Software & Panels</option>
                      <option value="ios">iPhone & iOS</option>
                      <option value="services">Gaming Services</option>
                    </>
                  )}
                </select>
              </div>

              {/* Upload Product Image from Phone */}
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Product Image (Phone Gallery)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleProductImageUpload(e, 'image')}
                  className="w-full text-slate-400 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-cyan-600 file:text-white file:text-xs file:font-bold hover:file:bg-cyan-500 cursor-pointer"
                />
                {newImage && (
                  <img src={newImage} alt="Preview" className="w-16 h-16 rounded-xl object-cover mt-2 border border-slate-700" />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Delivery Time Text</label>
                  <input
                    type="text"
                    placeholder="Instant License Key"
                    value={newDeliveryTime}
                    onChange={(e) => setNewDeliveryTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Base Sold Count</label>
                  <input
                    type="number"
                    min="0"
                    value={newSoldCount}
                    onChange={(e) => setNewSoldCount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-cyan-300 font-bold focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">APK / Panel Download URL (Optional)</label>
                <input
                  type="url"
                  placeholder="https://... (shows Download button on storefront card)"
                  value={newDownloadUrl}
                  onChange={(e) => setNewDownloadUrl(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-cyan-300 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddingProduct(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold"
                >
                  Create Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Duration Modal (Requirement 4) */}
      {(isAddingDuration || editingDurationPkg) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
          <div className="bg-[#101426] border border-purple-500/40 rounded-3xl p-6 sm:p-7 max-w-md w-full max-h-[90vh] overflow-y-auto shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white">
                {editingDurationPkg ? 'Edit Duration & Price' : 'Add Custom Duration Package'}
              </h3>
              <button 
                onClick={() => {
                  setIsAddingDuration(false);
                  setEditingDurationPkg(null);
                }} 
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDuration} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Duration Preset</label>
                <select
                  value={durationPreset}
                  onChange={(e) => {
                    setDurationPreset(e.target.value);
                    if (e.target.value !== 'Custom Duration') {
                      setPkgName(`${e.target.value} Key`);
                    }
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-purple-400"
                >
                  {durationOptions.map(opt => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>

              {durationPreset === 'Custom Duration' && (
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Custom Duration Text</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 15 Days or Lifetime VIP"
                    value={customDurationText}
                    onChange={(e) => setCustomDurationText(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-purple-400"
                  />
                </div>
              )}

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Package Display Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 1 Hour Key"
                  value={pkgName}
                  onChange={(e) => setPkgName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-purple-400"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Base Price (৳)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="14"
                    value={pkgBasePrice}
                    onChange={(e) => setPkgBasePrice(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 font-bold text-white focus:outline-none focus:border-purple-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Discount (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="90"
                    placeholder="0"
                    value={pkgDiscountPercent}
                    onChange={(e) => setPkgDiscountPercent(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 font-bold text-amber-300 focus:outline-none focus:border-purple-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Cost Price (৳)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Opt."
                    value={pkgCostPrice}
                    onChange={(e) => setPkgCostPrice(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 font-bold text-slate-300 focus:outline-none focus:border-purple-400"
                  />
                </div>
              </div>

              {(() => {
                const preview = calculatePackageSellingPrice(
                  parseInt(pkgBasePrice, 10) || 1,
                  parseInt(pkgDiscountPercent, 10) || 0
                );
                return (
                  <div className="p-2.5 rounded-xl bg-[#090c16] border border-emerald-500/30 flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">Final Selling Price (Live Storefront):</span>
                    <span className="font-black text-emerald-400 text-sm">
                      ৳{preview.sellingPrice}
                      {preview.discountPercent > 0 && (
                        <span className="ml-1.5 text-[10px] text-amber-300">({preview.discountPercent}% OFF)</span>
                      )}
                    </span>
                  </div>
                );
              })()}

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Badge (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Popular, Best Seller, VIP"
                  value={pkgBadge}
                  onChange={(e) => setPkgBadge(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-purple-400"
                />
              </div>

              <div>
                <label className="block text-amber-300 font-semibold mb-1 flex items-center gap-1">
                  <Crown className="w-3.5 h-3.5" />
                  <span>Reseller Wholesale Price (৳, Optional)</span>
                </label>
                <input
                  type="number"
                  min="1"
                  placeholder="Leave blank to use reseller tier discount %"
                  value={pkgResellerPrice}
                  onChange={(e) => setPkgResellerPrice(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-amber-500/30 text-amber-300 font-bold focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-cyan-300 font-semibold mb-1 flex items-center gap-1">
                  <Download className="w-3.5 h-3.5" />
                  <span>Protected Package Download Link (Optional Override)</span>
                </label>
                <input
                  type="url"
                  placeholder="https://... (only unlocked for paid buyers)"
                  value={pkgDownloadUrl}
                  onChange={(e) => setPkgDownloadUrl(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-emerald-300 font-semibold mb-1 flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5" />
                  <span>Setup Guide Instructions (Optional Override)</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="1. Download APK, 2. Enter License Key..."
                  value={pkgSetupGuide}
                  onChange={(e) => setPkgSetupGuide(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-emerald-400"
                />
              </div>

              {/* Per-Duration Live Supplier API Product ID Mapping */}
              <div className="p-3.5 rounded-2xl bg-[#090c16] border border-cyan-500/45 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-[#00F0FF] font-bold flex items-center gap-1.5">
                    <Webhook className="w-3.5 h-3.5" />
                    <span>Live API Key Delivery (Per-Duration)</span>
                  </label>
                  <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    AUTO BUY
                  </span>
                </div>

                <select
                  value={pkgFulfillmentMode}
                  onChange={(e) => setPkgFulfillmentMode(e.target.value as 'local_stock' | 'supplier_api')}
                  className="w-full px-3 py-2 rounded-xl bg-[#101426] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                >
                  <option value="supplier_api">Auto-Buy via Supplier / Reseller API (Recommended)</option>
                  <option value="local_stock">Manual Admin Delivery</option>
                </select>

                {pkgFulfillmentMode === 'supplier_api' && (
                  <div className="space-y-2.5 pt-1">
                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">
                        Supplier API Provider
                      </label>
                      <select
                        value={pkgSupplierApiId}
                        onChange={(e) => setPkgSupplierApiId(e.target.value)}
                        required={pkgFulfillmentMode === 'supplier_api'}
                        className="w-full px-3 py-2 rounded-xl bg-[#101426] border border-cyan-500/40 text-cyan-200 focus:outline-none focus:border-cyan-400"
                      >
                        <option value="">-- Select Connected Supplier API --</option>
                        {supplierApis.map((api) => (
                          <option key={api.id} value={api.id}>
                            {api.name} {api.enabled ? '(Active)' : '(Paused)'}
                          </option>
                        ))}
                      </select>
                      {supplierApis.length === 0 && (
                        <p className="text-[10px] text-amber-300 mt-1">
                          Add your seller API first in Admin → API Auto-Buy &amp; Reseller Bots.
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-cyan-200 font-semibold mb-1">
                          Product ID (This Duration)
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. 483829"
                          value={pkgSupplierProductCode}
                          onChange={(e) => setPkgSupplierProductCode(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[#101426] border border-cyan-500/40 text-white font-mono focus:outline-none focus:border-cyan-400"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">Duration Code (Opt.)</label>
                        <input
                          type="text"
                          placeholder="e.g. 1h, 2h, 1d"
                          value={pkgSupplierDurationCode}
                          onChange={(e) => setPkgSupplierDurationCode(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[#101426] border border-slate-700 text-white font-mono focus:outline-none focus:border-cyan-400"
                        />
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      Set each duration&apos;s exact seller <code className="text-cyan-300">product_id</code> separately (e.g. 1 Hour → 483829, 2 Hours → 483830).
                    </p>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingDuration(false);
                    setEditingDurationPkg(null);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold"
                >
                  Save Duration
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Product Modal */}
      {isEditingProduct && selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#101426] border border-cyan-500/40 rounded-3xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl relative">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
                  <Edit className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Edit Product & Images</h3>
                  <p className="text-[11px] text-slate-400">Update image, banners, and panel details</p>
                </div>
              </div>
              <button
                onClick={() => setIsEditingProduct(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditProduct} className="space-y-4 mt-4 text-xs">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Product Title</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white font-bold focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Bangla Name (Optional)</label>
                  <input
                    type="text"
                    value={editBanglaTitle}
                    onChange={(e) => setEditBanglaTitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Category</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as GameCategory)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white font-semibold focus:outline-none focus:border-cyan-400"
                  >
                    {dynamicCategories.length > 0 ? (
                      dynamicCategories.map(cat => (
                        <option key={cat.id} value={cat.id}>{cat.label}</option>
                      ))
                    ) : (
                      <>
                        <option value="non_root">Non Root Panel</option>
                        <option value="root">Root Panel</option>
                        <option value="pc">PC Software</option>
                        <option value="ios">iPhone / iOS</option>
                        <option value="services">Gaming Service</option>
                      </>
                    )}
                  </select>
                </div>
              </div>

              {/* Product Thumbnail / Square Image */}
              <div className="p-3.5 rounded-2xl bg-[#090c16] border border-slate-800 space-y-2.5">
                <label className="block text-slate-300 font-semibold flex items-center justify-between">
                  <span>Product Card Image</span>
                  <span className="text-[10px] text-cyan-400">URL or Upload</span>
                </label>
                <div className="flex items-center gap-3">
                  {editImage ? (
                    <img
                      src={editImage}
                      alt="Thumbnail Preview"
                      className="w-12 h-12 rounded-xl object-cover border border-cyan-500/40 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-slate-800 flex items-center justify-center text-slate-500 shrink-0">
                      <ImageIcon className="w-5 h-5" />
                    </div>
                  )}
                  <div className="flex-1 space-y-1.5">
                    <input
                      type="text"
                      placeholder="https://... or choose file below"
                      value={editImage}
                      onChange={(e) => setEditImage(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-[#101426] border border-slate-700 text-white text-[11px] focus:outline-none focus:border-cyan-400"
                    />
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] cursor-pointer">
                      <Upload className="w-3 h-3 text-cyan-400" />
                      <span>Upload from Device Gallery</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = () => setEditImage(reader.result as string);
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Product Banner Image */}
              <div className="p-3.5 rounded-2xl bg-[#090c16] border border-slate-800 space-y-2.5">
                <label className="block text-slate-300 font-semibold flex items-center justify-between">
                  <span>Top Hero Banner Image</span>
                  <span className="text-[10px] text-purple-400">Wide Aspect (16:9)</span>
                </label>
                <div className="space-y-1.5">
                  <input
                    type="text"
                    placeholder="Banner Image URL..."
                    value={editBanner}
                    onChange={(e) => setEditBanner(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#101426] border border-slate-700 text-white text-[11px] focus:outline-none focus:border-purple-400"
                  />
                  <div className="flex items-center justify-between">
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] cursor-pointer">
                      <Upload className="w-3 h-3 text-purple-400" />
                      <span>Upload Banner from Device</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = () => setEditBanner(reader.result as string);
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                    </label>
                    {editBanner && (
                      <span className="text-[10px] text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Banner ready
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Delivery Time Guarantee</label>
                  <input
                    type="text"
                    value={editDeliveryTime}
                    onChange={(e) => setEditDeliveryTime(e.target.value)}
                    placeholder="Instant License Key (5 Seconds)"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Base / Historical Sold Count</label>
                  <input
                    type="number"
                    min="0"
                    value={editSoldCount}
                    onChange={(e) => setEditSoldCount(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-cyan-300 font-bold focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              {/* Protected Download Hub & Live Safety Status */}
              <div className="p-3.5 rounded-2xl bg-[#090c16] border border-emerald-500/30 space-y-3">
                <p className="text-[11px] font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Download className="w-3.5 h-3.5" />
                  <span>Protected Download Hub & Live Safety Status</span>
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Live Panel Status</label>
                    <select
                      value={editPanelStatus}
                      onChange={(e) => setEditPanelStatus(e.target.value as PanelStatusType)}
                      className="w-full px-3 py-2 rounded-xl bg-[#101426] border border-slate-700 text-white"
                    >
                      <option value="safe">Safe & Undetected</option>
                      <option value="testing">Risk / Testing</option>
                      <option value="maintenance">Under Maintenance</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Status Note</label>
                    <input
                      type="text"
                      placeholder="e.g. Anti-Ban v4 Active"
                      value={editPanelNote}
                      onChange={(e) => setEditPanelNote(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#101426] border border-slate-700 text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Protected APK / Panel Download URL</label>
                  <input
                    type="url"
                    placeholder="https://... (hidden from public, unlocked only after Admin approval)"
                    value={editDownloadUrl}
                    onChange={(e) => setEditDownloadUrl(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#101426] border border-slate-700 text-cyan-300"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Setup Guide & Installation Steps</label>
                  <textarea
                    rows={3}
                    placeholder="Step 1: Download & install APK&#10;Step 2: Copy your License Key & bind HWID..."
                    value={editSetupGuide}
                    onChange={(e) => setEditSetupGuide(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#101426] border border-slate-700 text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsEditingProduct(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold shadow-lg shadow-cyan-950/40"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
