import React, { useState } from 'react';
import { useAdmin } from '../../context/AdminContext';
import { SupportTicket } from '../../types';
import {
  MessageSquare,
  CheckCircle2,
  Clock,
  Send,
  Trash2,
  Phone,
  Mail,
  Hash
} from 'lucide-react';
import { toast } from 'sonner';

export const AdminSupportManager: React.FC = () => {
  const { supportTickets, replySupportTicket, updateTicketStatus, deleteSupportTicket } = useAdmin();
  const [filter, setFilter] = useState<'ALL' | 'OPEN' | 'RESOLVED'>('ALL');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const filtered = supportTickets.filter(t => {
    if (filter === 'ALL') return true;
    if (filter === 'OPEN') return t.status !== 'RESOLVED';
    return t.status === 'RESOLVED';
  });

  const openCount = supportTickets.filter(t => t.status !== 'RESOLVED').length;

  const handleSendReply = (ticket: SupportTicket) => {
    const text = (replyDrafts[ticket.id] || '').trim();
    if (!text) {
      toast.error('Please write a reply first.');
      return;
    }
    replySupportTicket(ticket.id, text);
    setReplyDrafts(prev => ({ ...prev, [ticket.id]: '' }));
    toast.success('Reply saved & ticket marked as Resolved!');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
            <MessageSquare className="w-6 h-6 text-cyan-400" />
            <span>Customer Support Ticket Desk</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Real-time tickets submitted by shoppers on the Support page ({openCount} waiting).
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-[#0c1020] p-1 rounded-xl border border-slate-800 text-xs">
          {(['ALL', 'OPEN', 'RESOLVED'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition-colors ${
                filter === tab ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[#101426] border border-slate-800 rounded-3xl p-12 text-center text-slate-400 text-xs">
          <MessageSquare className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="font-bold text-slate-300">No tickets in this filter</p>
          <p className="mt-1">Tickets submitted via the customer Support Desk appear here automatically in real time.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map(ticket => (
            <div
              key={ticket.id}
              className="bg-[#101426] border border-slate-800 rounded-3xl p-5 space-y-4 text-xs shadow-xl"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-slate-800">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                        ticket.status === 'RESOLVED'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      }`}
                    >
                      {ticket.status === 'RESOLVED' ? (
                        <span className="inline-flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> RESOLVED</span>
                      ) : (
                        <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> {ticket.status}</span>
                      )}
                    </span>
                    <span className="font-bold text-white text-sm">{ticket.subject || 'Support Inquiry'}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 pt-1">
                    <span className="text-slate-200 font-semibold">{ticket.name}</span>
                    {ticket.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3 h-3 text-emerald-400" /> {ticket.phone}
                      </span>
                    )}
                    {ticket.email && (
                      <span className="inline-flex items-center gap-1">
                        <Mail className="w-3 h-3 text-cyan-400" /> {ticket.email}
                      </span>
                    )}
                    {ticket.orderId && (
                      <span className="inline-flex items-center gap-1 font-mono text-amber-300">
                        <Hash className="w-3 h-3" /> {ticket.orderId}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[10px] text-slate-500">
                    {new Date(ticket.createdAt).toLocaleString()}
                  </span>
                  {ticket.status === 'RESOLVED' ? (
                    <button
                      onClick={() => updateTicketStatus(ticket.id, 'OPEN')}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold cursor-pointer"
                    >
                      Reopen
                    </button>
                  ) : (
                    <button
                      onClick={() => updateTicketStatus(ticket.id, 'RESOLVED')}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold cursor-pointer"
                    >
                      Mark Resolved
                    </button>
                  )}
                  <button
                    onClick={() => {
                      deleteSupportTicket(ticket.id);
                      toast.success('Ticket deleted');
                    }}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                    title="Delete ticket"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#090c16] border border-slate-800 text-slate-200 leading-relaxed whitespace-pre-wrap">
                {ticket.message}
              </div>

              {ticket.reply && (
                <div className="p-3.5 rounded-2xl bg-emerald-950/30 border border-emerald-500/30 text-emerald-200">
                  <span className="text-[10px] font-black uppercase text-emerald-400 block mb-1">Admin Reply:</span>
                  {ticket.reply}
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={replyDrafts[ticket.id] || ''}
                  onChange={(e) => setReplyDrafts(prev => ({ ...prev, [ticket.id]: e.target.value }))}
                  placeholder="Write admin response or resolution note..."
                  className="flex-1 px-3.5 py-2 rounded-xl bg-[#090c16] border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                />
                <button
                  onClick={() => handleSendReply(ticket)}
                  className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Reply & Resolve</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
