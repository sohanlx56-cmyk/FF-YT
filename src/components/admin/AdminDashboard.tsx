import React, { useState } from 'react';
import { useAdmin } from '../../context/AdminContext';
import { useOrder } from '../../context/OrderContext';
import { 
  DollarSign, 
  ShoppingBag, 
  Users, 
  Clock, 
  CheckCircle2, 
  Key, 
  AlertTriangle, 
  ArrowUpRight, 
  Eye, 
  Check, 
  X,
  Sparkles,
  ExternalLink,
  ShieldAlert,
  TrendingUp,
  Palette,
  Gift,
  ShieldCheck,
  BarChart3,
  SlidersHorizontal,
  Activity
} from 'lucide-react';
import { DashboardWidgetPrefs, Order } from '../../types';
import { DEFAULT_SITE_SETTINGS } from '../../data/mockData';
import { countAvailableKeysForPackage } from '../../utils/pricingAndStock';

interface AdminDashboardProps {
  onNavigateTab: (tab: string) => void;
  onPreviewScreenshot: (imgUrl: string, orderId: string) => void;
}

const WIDGET_LABELS: { key: keyof DashboardWidgetPrefs; label: string }[] = [
  { key: 'revenue', label: 'KPI Metrics Row' },
  { key: 'lowStockAlerts', label: 'Low Stock Alerts' },
  { key: 'analyticsChart', label: '7-Day Revenue Chart' },
  { key: 'paymentSplit', label: 'Payment Split' },
  { key: 'quickLinks', label: 'Quick Studio Links' },
  { key: 'liveFeed', label: 'Live Feed Monitor' },
  { key: 'pendingQueue', label: 'Pending Order Queue' }
];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onNavigateTab,
  onPreviewScreenshot
}) => {
  const { 
    products, 
    keyStock, 
    approveOrder, 
    rejectOrder, 
    siteSettings,
    updateSiteSettings,
    supportTickets,
    liveChats
  } = useAdmin();
  const { orders, deposits, liveFeed } = useOrder();

  const [rejectModalOrder, setRejectModalOrder] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState('Payment screenshot invalid or amount mismatch.');
  const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);

  const widgets: DashboardWidgetPrefs = {
    ...DEFAULT_SITE_SETTINGS.sections!.dashboardWidgets!,
    ...(siteSettings.sections?.dashboardWidgets || {})
  };

  const toggleWidget = (key: keyof DashboardWidgetPrefs) => {
    const nextWidgets: DashboardWidgetPrefs = {
      ...widgets,
      [key]: !widgets[key]
    };
    updateSiteSettings({
      sections: {
        ...(siteSettings.sections || DEFAULT_SITE_SETTINGS.sections!),
        dashboardWidgets: nextWidgets
      }
    });
  };

  // Metric Computations
  const totalSales = orders
    .filter(o => o.orderStatus === 'Completed' || o.orderStatus === 'Approved' || o.orderStatus === 'Delivered')
    .reduce((sum, o) => sum + o.totalPrice, 0);

  const pendingOrders = orders.filter(o => o.orderStatus === 'Payment Verification' || o.orderStatus === 'Pending');
  const pendingDeposits = deposits.filter(d => d.status === 'VERIFICATION_PENDING' || d.status === 'UNPAID');
  const approvedOrders = orders.filter(o => o.orderStatus === 'Completed' || o.orderStatus === 'Approved' || o.orderStatus === 'Delivered');
  
  const availableKeys = keyStock.filter(k => k.status === 'AVAILABLE').length;
  const soldKeys = keyStock.filter(k => k.status === 'DELIVERED').length;
  const totalVaultKeys = availableKeys + soldKeys;
  const vaultAvailPct = totalVaultKeys > 0 ? Math.round((availableKeys / totalVaultKeys) * 100) : 0;

  const todayIso = new Date().toISOString().slice(0, 10);
  const todayRevenue = approvedOrders
    .filter(o => (o.createdAt || '').slice(0, 10) === todayIso)
    .reduce((sum, o) => sum + (o.totalPrice || 0), 0);

  const openSupportTickets = (supportTickets || []).filter(t => t.status !== 'RESOLVED').length;
  const openLiveChats = (liveChats || []).filter(c => c.status === 'OPEN').length;

  // Low stock packages: key-backed packages with < 3 available keys
  const lowStockAlerts = (products || []).flatMap(prod => 
    (prod.packages || []).map(pkg => ({
      gameName: prod.name,
      packageName: pkg.name,
      duration: pkg.duration,
      count: countAvailableKeysForPackage(keyStock, prod.id, pkg.id, pkg.duration || pkg.name)
    })).filter(item => item.count < 3)
  );

  const handleApprove = async (orderId: string) => {
    await approveOrder(orderId);
  };

  const handleConfirmReject = () => {
    if (!rejectModalOrder) return;
    rejectOrder(rejectModalOrder.orderId, rejectReason);
    setRejectModalOrder(null);
  };

  return (
    <div className="space-y-6">
      
      {/* Top Banner Notice if Maintenance is active */}
      {siteSettings.isMaintenanceMode && (
        <div className="p-4 rounded-2xl bg-amber-950/60 border border-amber-500/40 text-amber-200 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <span><strong>Maintenance Mode Active:</strong> Customer store displays maintenance notice.</span>
          </div>
          <button
            onClick={() => onNavigateTab('security')}
            className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 font-bold hover:bg-amber-500/30 cursor-pointer"
          >
            Manage
          </button>
        </div>
      )}

      {/* Dashboard Header + Customize Widgets Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white">Executive Overview</h2>
          <p className="text-xs text-slate-400">Real-time revenue, inventory health, and verification desk</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {pendingDeposits.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigateTab('customers')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/45 text-xs font-bold text-emerald-300 cursor-pointer transition-colors"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{pendingDeposits.length} Pending Deposit{pendingDeposits.length > 1 ? 's' : ''}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsCustomizeOpen(!isCustomizeOpen)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl glass-panel hover:border-cyan-400/50 text-xs font-bold text-cyan-300 cursor-pointer transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Customize Dashboard</span>
          </button>
        </div>
      </div>

      {isCustomizeOpen && (
        <div className="p-4 rounded-2xl glass-floating space-y-2.5 animate-in fade-in">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white uppercase tracking-wider">Show / Hide Dashboard Widgets (Saved to Cloud)</span>
            <button type="button" onClick={() => setIsCustomizeOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {WIDGET_LABELS.map(w => {
              const active = widgets[w.key];
              return (
                <button
                  key={w.key}
                  type="button"
                  onClick={() => toggleWidget(w.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50'
                      : 'bg-[#090c16] text-slate-500 border-slate-800 hover:text-slate-300'
                  }`}
                >
                  <span>{active ? '✓' : '○'}</span>
                  <span>{w.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Operations Command Jump Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={() => onNavigateTab('orders')}
          className="btn-tactile glass-panel hover:border-amber-400/50 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Order Queue</span>
            <span className={`font-mono-num text-sm font-black ${pendingOrders.length > 0 ? 'text-amber-300' : 'text-emerald-400'}`}>
              {pendingOrders.length > 0 ? `${pendingOrders.length} Waiting` : 'All Clear'}
            </span>
          </div>
          <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('customers')}
          className="btn-tactile glass-panel hover:border-emerald-400/50 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Deposits Queue</span>
            <span className={`font-mono-num text-sm font-black ${pendingDeposits.length > 0 ? 'text-emerald-300' : 'text-slate-300'}`}>
              {pendingDeposits.length > 0 ? `${pendingDeposits.length} Pending` : '0 Pending'}
            </span>
          </div>
          <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('keys')}
          className="btn-tactile glass-panel hover:border-cyan-400/50 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Restock Alerts</span>
            <span className={`font-mono-num text-sm font-black ${lowStockAlerts.length > 0 ? 'text-rose-300' : 'text-emerald-400'}`}>
              {lowStockAlerts.length} Package{lowStockAlerts.length === 1 ? '' : 's'}
            </span>
          </div>
          <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab(openLiveChats > 0 ? 'crm' : 'support')}
          className="btn-tactile glass-panel hover:border-purple-400/50 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Support &amp; Chat</span>
            <span className="font-mono-num text-sm font-black text-cyan-300">
              {openSupportTickets + openLiveChats} Active
            </span>
          </div>
          <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      </div>

      {/* Metric Cards Grid */}
      {widgets.revenue && (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        
        {/* Total Sales */}
        <div className="glass-floating cyber-rim-glow rounded-2xl p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden group hover:border-emerald-500/50 transition-all">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Total Revenue
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white font-mono-num">
            ৳<span className="text-emerald-400">{totalSales}</span>
          </div>
          <span className="text-[10px] text-emerald-300/90 mt-1 font-mono-num">
            Today: ৳{todayRevenue}
          </span>
        </div>

        {/* Total Orders */}
        <div className="glass-floating cyber-rim-glow rounded-2xl p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden group hover:border-blue-500/50 transition-all">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Total Orders
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white font-mono-num">
            {orders.length}
          </div>
          <span className="text-[10px] text-cyan-400 mt-1 tabular-nums">{approvedOrders.length} Completed</span>
        </div>

        {/* Pending Verification */}
        <div 
          onClick={() => onNavigateTab('orders')}
          className="glass-floating cyber-rim-glow border-amber-500/35 hover:border-amber-400 rounded-2xl p-4 sm:p-5 flex flex-col justify-between cursor-pointer group transition-all"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1">
              <span>Pending Action</span>
              {pendingOrders.length > 0 && (
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping"></span>
              )}
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-amber-400 font-mono-num">
            {pendingOrders.length}
          </div>
          <span className="text-[10px] text-slate-400 mt-1 group-hover:text-amber-300 transition-colors">
            Tap to verify orders →
          </span>
        </div>

        {/* Available Keys Stock */}
        <div 
          onClick={() => onNavigateTab('keys')}
          className="glass-floating cyber-rim-glow hover:border-cyan-400/55 rounded-2xl p-4 sm:p-5 flex flex-col justify-between cursor-pointer group transition-all"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Secret Keys Stock
            </span>
            <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-[#00F0FF] flex items-center justify-center">
              <Key className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white font-mono-num">
            <span className="text-[#00F0FF]">{availableKeys}</span>{' '}
            <span className="text-xs text-slate-400 font-sans font-normal">available</span>
          </div>
          <div className="mt-1.5 space-y-1">
            <div className="h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
              <div
                style={{ width: `${vaultAvailPct}%` }}
                className="h-full rounded-full bg-gradient-to-r from-[#00F0FF] to-emerald-400"
              />
            </div>
            <span className="text-[10px] text-slate-400 block tabular-nums">
              {soldKeys} Delivered · {vaultAvailPct}% Ready
            </span>
          </div>
        </div>

      </div>
      )}

      {/* Low Stock Warning Callout if any */}
      {widgets.lowStockAlerts && lowStockAlerts.length > 0 && (
        <div className="p-4 rounded-2xl bg-[#191428] border border-purple-500/40 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                Low Stock Alert ({lowStockAlerts.length} items low)
              </h4>
              <p className="text-xs text-slate-300 mt-0.5">
                Packages below 3 available keys: {lowStockAlerts.slice(0, 3).map(a => `${a.gameName} - ${a.packageName} (${a.count} left)`).join(', ')}
              </p>
            </div>
          </div>

          <button
            onClick={() => onNavigateTab('keys')}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shrink-0 transition-colors"
          >
            Stock Keys Now
          </button>
        </div>
      )}

      {/* Quick Action Studio Bar + 7-Day Revenue Analytics */}
      {(widgets.analyticsChart || widgets.paymentSplit || widgets.quickLinks) && (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 7-Day Revenue Chart */}
        {widgets.analyticsChart && (
        <div className="lg:col-span-2 glass-floating rounded-3xl p-5">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-bold text-white">7-Day Revenue & Order Volume</h3>
            </div>
            <span className="text-[11px] font-bold text-emerald-400">Live Analytics</span>
          </div>

          {(() => {
            const days: { label: string; amount: number; count: number }[] = [];
            for (let i = 6; i >= 0; i--) {
              const d = new Date();
              d.setDate(d.getDate() - i);
              const key = d.toISOString().slice(0, 10);
              const label = d.toLocaleDateString('en-US', { weekday: 'short' });
              const dayOrders = approvedOrders.filter(o => (o.createdAt || '').slice(0, 10) === key);
              days.push({
                label,
                amount: dayOrders.reduce((s, o) => s + (o.totalPrice || 0), 0),
                count: dayOrders.length
              });
            }
            const maxAmt = Math.max(...days.map(d => d.amount), 100);

            return (
              <div className="grid grid-cols-7 gap-2 items-end h-36 pt-4">
                {days.map((d, idx) => {
                  const pct = Math.max(8, Math.round((d.amount / maxAmt) * 100));
                  return (
                    <div key={idx} className="flex flex-col items-center justify-end h-full gap-1.5 group">
                      <span className="text-[10px] font-bold text-cyan-300 opacity-80 group-hover:opacity-100">
                        ৳{d.amount}
                      </span>
                      <div className="w-full max-w-[34px] flex-1 flex items-end bg-slate-900/70 rounded-xl p-0.5 overflow-hidden border border-slate-800/70">
                        <div
                          style={{ height: `${pct}%` }}
                          className="w-full rounded-lg bg-gradient-to-t from-blue-600 via-cyan-500 to-emerald-400 transition-all duration-500"
                          title={`${d.label}: ৳${d.amount} (${d.count} orders)`}
                        />
                      </div>
                      <span className="text-[10px] font-semibold text-slate-400">{d.label}</span>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
        )}

        {/* Payment Method Split & Quick Studio Links */}
        {(widgets.paymentSplit || widgets.quickLinks) && (
        <div className="glass-floating rounded-3xl p-5 flex flex-col justify-between gap-4">
          {widgets.paymentSplit && (
          <div>
            <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-800">
              <BarChart3 className="w-4 h-4 text-purple-400" />
              <h3 className="text-sm font-bold text-white">Payment Split</h3>
            </div>
            <div className="space-y-2 text-xs">
              {(['wallet', 'bkash', 'nagad', 'payhub', 'upi'] as const).map(method => {
                const count = orders.filter(o => o.paymentMethod === method).length;
                const pct = orders.length > 0 ? Math.round((count / orders.length) * 100) : 0;
                return (
                  <div key={method} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="uppercase font-bold text-slate-300">{method}</span>
                      <span className="text-slate-400">{count} ({pct}%)</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-purple-500"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          )}

          {widgets.quickLinks && (
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800 text-[11px]">
            <button
              onClick={() => onNavigateTab('theme')}
              className="p-2 rounded-xl bg-[#090d1c] hover:bg-cyan-950/50 border border-slate-800 hover:border-cyan-500/40 text-cyan-300 font-bold flex flex-col items-center gap-1 cursor-pointer"
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Theme</span>
            </button>
            <button
              onClick={() => onNavigateTab('marketing')}
              className="p-2 rounded-xl bg-[#090d1c] hover:bg-amber-950/50 border border-slate-800 hover:border-amber-500/40 text-amber-300 font-bold flex flex-col items-center gap-1 cursor-pointer"
            >
              <Gift className="w-3.5 h-3.5" />
              <span>Promo</span>
            </button>
            <button
              onClick={() => onNavigateTab('security')}
              className="p-2 rounded-xl bg-[#090d1c] hover:bg-emerald-950/50 border border-slate-800 hover:border-emerald-500/40 text-emerald-300 font-bold flex flex-col items-center gap-1 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Auth Fix</span>
            </button>
          </div>
          )}
        </div>
        )}
      </div>
      )}

      {/* Live Feed Mini-Monitor */}
      {widgets.liveFeed && (
        <div className="glass-floating rounded-3xl p-5">
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-800">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              <span>Recent Public Live Feed ({liveFeed.length} active items)</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('builder')}
              className="text-[11px] font-bold text-cyan-400 hover:underline cursor-pointer"
            >
              Configure Storefront Feed →
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            {liveFeed.slice(0, 4).map(item => (
              <div key={item.id} className="p-3 rounded-xl bg-[#090d18] border border-slate-800 flex flex-col justify-between gap-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-200">{item.maskedCustomer}</span>
                  <span className="font-black text-emerald-400">৳{item.amount}</span>
                </div>
                <span className="text-[11px] text-cyan-300 truncate">{item.gameName} ({item.packageName})</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pending Orders Action Queue */}
      {widgets.pendingQueue && (
      <div className="glass-floating rounded-3xl p-5 sm:p-7">
        <div className="flex items-center justify-between mb-5 pb-3 border-b border-slate-800">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-amber-400" />
              <span>Pending Order Verification Queue</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Customers waiting for payment screenshot verification & key dispatch.
            </p>
          </div>

          <span className="px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-xs font-bold">
            {pendingOrders.length} Pending
          </span>
        </div>

        {pendingOrders.length === 0 ? (
          <div className="py-10 text-center text-slate-500 text-xs">
            <CheckCircle2 className="w-10 h-10 text-emerald-500/60 mx-auto mb-2" />
            <p className="text-slate-300 font-bold">Queue is clear!</p>
            <p>No orders are currently waiting for payment approval.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {pendingOrders.map(order => (
              <div
                key={order.id}
                className="p-4 rounded-2xl bg-[#090d18] border border-slate-800/90 hover:border-slate-700 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                {/* Order Information */}
                <div className="flex items-start gap-3.5">
                  {/* Screenshot Thumbnail */}
                  {order.paymentScreenshot ? (
                    <button
                      type="button"
                      onClick={() => onPreviewScreenshot(order.paymentScreenshot!, order.orderId)}
                      className="w-16 h-16 rounded-xl overflow-hidden border-2 border-cyan-500/50 hover:border-cyan-400 relative group shrink-0 bg-black cursor-pointer shadow-md"
                      title="Click to zoom screenshot"
                    >
                      <img
                        src={order.paymentScreenshot}
                        alt="Payment Proof"
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                      />
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <Eye className="w-4 h-4 text-white" />
                      </div>
                    </button>
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-slate-800 text-slate-500 border border-slate-700 flex flex-col items-center justify-center shrink-0 text-[10px] text-center p-1">
                      <span>No Proof</span>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-white text-sm">
                        {order.orderId}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 text-[10px] font-bold uppercase">
                        {order.paymentMethod}
                      </span>
                    </div>

                    <h4 className="font-bold text-white text-xs sm:text-sm mt-0.5">
                      {order.gameName} — <span className="text-cyan-300">{order.packageName}</span> {order.duration ? `(${order.duration})` : ''}
                    </h4>

                    <p className="text-[11px] text-slate-400">
                      Customer: <strong className="text-slate-200">{order.customerName}</strong> ({order.customerEmail})
                    </p>

                    {order.playerId && (
                      <p className="text-[11px] text-slate-400 font-mono">
                        UID: <strong className="text-cyan-400">{order.playerId}</strong>
                      </p>
                    )}
                  </div>
                </div>

                {/* Amount & Actions */}
                <div className="flex items-center justify-between md:justify-end gap-3 pt-3 md:pt-0 border-t md:border-t-0 border-slate-800">
                  <div className="text-left md:text-right mr-2">
                    <span className="text-[10px] text-slate-400 block">Amount</span>
                    <span className="text-lg font-black text-emerald-400">৳{order.totalPrice}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {order.paymentScreenshot && (
                      <button
                        type="button"
                        onClick={() => onPreviewScreenshot(order.paymentScreenshot!, order.orderId)}
                        className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Proof</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleApprove(order.orderId)}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-950/40 transition-all cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Accept</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRejectModalOrder(order)}
                      className="px-3 py-2 rounded-xl bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/40 text-rose-300 font-bold text-xs transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>

              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* Reject Modal */}
      {rejectModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[#101426] border border-rose-500/50 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white">
              Reject Order {rejectModalOrder.orderId}
            </h3>
            <p className="text-xs text-slate-300">
              Please enter the reason for rejecting this order (will be visible in order status):
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="w-full p-3 rounded-xl bg-[#090c16] border border-slate-700 text-white text-xs focus:outline-none focus:border-rose-400"
            ></textarea>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectModalOrder(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
