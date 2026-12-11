import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  Wallet,
  Receipt,
  PieChart,
  Download,
  Plus,
  Trash2,
  DollarSign
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { useOrder } from '../../context/OrderContext';
import { ExpenseRecord } from '../../types';
import { computeFinanceSummary } from '../../utils/pricingAndStock';

const CATEGORY_LABELS: Record<ExpenseRecord['category'], string> = {
  stock_purchase: 'Key / Stock Purchase',
  marketing: 'Marketing & Ads',
  gateway_fee: 'Gateway / Merchant Fee',
  hosting: 'Server & Hosting',
  other: 'Other Operating Cost'
};

export const AdminFinanceManager: React.FC = () => {
  const { products, paymentMethods, expenses, addExpense, deleteExpense } = useAdmin();
  const { orders } = useOrder();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseRecord['category']>('stock_purchase');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const summary = useMemo(
    () => computeFinanceSummary(orders, products, expenses, paymentMethods),
    [orders, products, expenses, paymentMethods]
  );

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.round(Number(amount));
    if (!title.trim() || !Number.isFinite(num) || num <= 0) return;
    setIsSaving(true);
    await addExpense({
      title: title.trim(),
      category,
      amount: num,
      date: date || new Date().toISOString().slice(0, 10),
      note: note.trim() || undefined
    });
    setTitle('');
    setAmount('');
    setNote('');
    setIsSaving(false);
  };

  const handleDownloadCsv = () => {
    const rows: string[] = [
      ['Type', 'Date', 'Reference / Title', 'Category / Method', 'Amount (BDT)', 'Note'].join(',')
    ];

    orders
      .filter(o => o.orderStatus === 'Completed' || o.orderStatus === 'Approved' || o.orderStatus === 'Delivered')
      .forEach(o => {
        rows.push(
          [
            'REVENUE',
            (o.createdAt || '').slice(0, 10),
            `"${(o.orderId || o.id).replace(/"/g, '""')}"`,
            `"${(o.paymentMethod || 'wallet').toUpperCase()}"`,
            String(o.totalPrice || 0),
            `"${(o.gameName + ' - ' + o.packageName).replace(/"/g, '""')}"`
          ].join(',')
        );
      });

    expenses.forEach(exp => {
      rows.push(
        [
          'EXPENSE',
          exp.date || (exp.createdAt || '').slice(0, 10),
          `"${exp.title.replace(/"/g, '""')}"`,
          `"${CATEGORY_LABELS[exp.category] || exp.category}"`,
          `-${exp.amount}`,
          `"${(exp.note || '').replace(/"/g, '""')}"`
        ].join(',')
      );
    });

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `2xeshop-accounting-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
            <PieChart className="w-6 h-6 text-emerald-400" />
            <span>Financial & Accounting Ledger</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Track gross sales, wholesale COGS, gateway fees, operating expenses & real-time net profit.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadCsv}
          className="px-4 py-2.5 rounded-2xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 font-bold text-xs flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <Download className="w-4 h-4" />
          <span>Export Accounting CSV</span>
        </button>
      </div>

      {/* P&L KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="bg-[#101426] border border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase">Gross Revenue</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-400">৳{summary.grossRevenue.toLocaleString()}</div>
          <p className="text-[10px] text-slate-500 mt-1">{summary.completedOrdersCount} completed orders</p>
        </div>

        <div className="bg-[#101426] border border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase">Est. COGS + Fees</span>
            <Receipt className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-black text-amber-300">
            ৳{(summary.estimatedCogs + summary.gatewayFees).toLocaleString()}
          </div>
          <p className="text-[10px] text-slate-500 mt-1">
            COGS: ৳{summary.estimatedCogs} • Fees: ৳{summary.gatewayFees}
          </p>
        </div>

        <div className="bg-[#101426] border border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase">Operating Expenses</span>
            <Wallet className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl font-black text-rose-400">৳{summary.operatingExpenses.toLocaleString()}</div>
          <p className="text-[10px] text-slate-500 mt-1">{expenses.length} recorded entries</p>
        </div>

        <div className="bg-[#101426] border border-cyan-500/40 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-cyan-300 uppercase">Net Profit</span>
            <TrendingUp className="w-4 h-4 text-cyan-400" />
          </div>
          <div className={`text-2xl font-black ${summary.netProfit >= 0 ? 'text-cyan-300' : 'text-rose-400'}`}>
            ৳{summary.netProfit.toLocaleString()}
          </div>
          <p className="text-[10px] text-slate-400 mt-1">Net Margin: {summary.profitMarginPct}%</p>
        </div>
      </div>

      {/* Add Expense + Ledger Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleAddExpense}
          className="bg-[#101426] border border-slate-800 rounded-3xl p-5 space-y-3.5 text-xs h-fit"
        >
          <h3 className="text-sm font-bold text-white flex items-center gap-2 pb-2.5 border-b border-slate-800">
            <Plus className="w-4 h-4 text-cyan-400" />
            <span>Record Business Expense</span>
          </h3>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Expense Title</label>
            <input
              type="text"
              required
              placeholder="e.g. Bought 50 Drip Wire Keys"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseRecord['category'])}
                className="w-full px-3 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Amount (৳ BDT)</label>
              <input
                type="number"
                required
                min="1"
                placeholder="500"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#090c16] border border-slate-700 text-rose-300 font-bold focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Expense Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Note (Optional)</label>
            <input
              type="text"
              placeholder="Supplier or transaction ref..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold cursor-pointer disabled:opacity-60"
          >
            {isSaving ? 'Recording...' : 'Add Expense Entry'}
          </button>
        </form>

        <div className="lg:col-span-2 bg-[#101426] border border-slate-800 rounded-3xl p-5 shadow-xl overflow-hidden">
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-800">
            <h3 className="text-sm font-bold text-white">Operating Expenses Ledger</h3>
            <span className="text-xs text-slate-400">{expenses.length} entries</span>
          </div>

          {expenses.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              No operating expenses recorded yet. Add stock purchases, ad spend, or server costs on the left.
            </div>
          ) : (
            <div className="space-y-2.5">
              {expenses.map((exp) => (
                <div
                  key={exp.id}
                  className="p-3.5 rounded-2xl bg-[#090c16] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-white">{exp.title}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300 text-[10px] font-bold">
                        {CATEGORY_LABELS[exp.category] || exp.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {exp.date} {exp.note ? `• ${exp.note}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <span className="text-sm font-black text-rose-400">-৳{exp.amount.toLocaleString()}</span>
                    <button
                      type="button"
                      onClick={() => deleteExpense(exp.id)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                      title="Delete expense"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
