import React, { useState } from 'react';
import { FAQS } from '../../config/storeCatalog';
import { useLanguage } from '../../context/LanguageContext';
import { useOrder } from '../../context/OrderContext';
import { useAdmin } from '../../context/AdminContext';
import {
  MessageCircle,
  Send,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  SendHorizontal,
  CheckCircle2,
  Sparkles
} from 'lucide-react';
import { CustomerAiSpecialistChat } from '../common/CustomerAiSpecialistChat';

export const SupportPage: React.FC = () => {
  const { language } = useLanguage();
  const { submitSupportTicket, liveChatMessages, sendCustomerLiveMessage } = useOrder();
  const { siteSettings } = useAdmin();

  const [expandedFaq, setExpandedFaq] = useState<number | null>(0);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [orderId, setOrderId] = useState('');
  const [subject, setSubject] = useState('Top-up Delay / Verification');
  const [message, setMessage] = useState('');
  const [isSent, setIsSent] = useState(false);

  const [chatText, setChatText] = useState('');
  const [isSendingChat, setIsSendingChat] = useState(false);
  const liveChatSectionRef = React.useRef<HTMLDivElement>(null);

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim() || isSendingChat) return;
    setIsSendingChat(true);
    try {
      const res = await sendCustomerLiveMessage(chatText);
      if (res.success) setChatText('');
    } finally {
      setIsSendingChat(false);
    }
  };

  const cleanWa = (siteSettings.whatsappNumber || '8801799882211').replace(/[^0-9]/g, '');

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !phone || !message) return;

    await submitSupportTicket({
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim() || `${phone.trim()}@customer.local`,
      orderId: orderId.trim() || undefined,
      subject,
      message: message.trim()
    });
    setIsSent(true);
  };

  return (
    <div className="py-6 sm:py-12 max-w-4xl mx-auto px-4 sm:px-6">
      <div className="text-center max-w-2xl mx-auto mb-10">
        <span className="text-xs font-bold text-blue-700 uppercase tracking-widest bg-blue-50 border border-blue-200 px-3 py-1 rounded-full">
          24/7 CUSTOMER CARE
        </span>
        <h1 className="text-2xl sm:text-4xl font-black text-slate-900 mt-3">
          {language === 'bn' ? 'কাস্টমার সাপোর্ট ও হেল্প ডেস্ক' : 'Customer Support & Help Center'}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-2">
          {language === 'bn'
            ? 'টপ-আপ, ওয়ালেট রিচার্জ বা যেকোনো সমস্যায় আমাদের বন্ধুত্বপূর্ণ টিম ও AI স্পেশালিস্ট সার্বক্ষণিক প্রস্তুত।'
            : 'Get instant panel setup & key troubleshooting from our AI Specialist or message our live team directly.'}
        </p>
      </div>

      {/* Contact Channels */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-10">
        <a
          href={`https://wa.me/${cleanWa}?text=Hello%20Support,%20I%20need%20help%20with%20my%20order.`}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-white border border-slate-200 hover:border-emerald-400 rounded-2xl p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between group"
        >
          <div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
              <MessageCircle className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-base">WhatsApp Support</h3>
            <p className="text-xs text-slate-500 mt-1">Direct chat with our top-up department. Average reply: 2 mins.</p>
          </div>
          <span className="mt-4 text-xs font-bold text-emerald-700 flex items-center gap-1">
            <span>Open WhatsApp Chat</span>
            <span>→</span>
          </span>
        </a>

        <a
          href={siteSettings.telegramContactUrl || siteSettings.telegramChannelUrl || 'https://t.me/official_2xe'}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-white border border-slate-200 hover:border-sky-400 rounded-2xl p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between group"
        >
          <div>
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-200 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
              <Send className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-base">Telegram Channel</h3>
            <p className="text-xs text-slate-500 mt-1">Join official community, promo code giveaways, and live agent chat.</p>
          </div>
          <span className="mt-4 text-xs font-bold text-sky-700 flex items-center gap-1">
            <span>Join Telegram</span>
            <span>→</span>
          </span>
        </a>

        <a
          href={siteSettings.facebookUrl || 'https://facebook.com'}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-white border border-slate-200 hover:border-blue-400 rounded-2xl p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between group"
        >
          <div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform font-black">
              fb
            </div>
            <h3 className="font-bold text-slate-900 text-base">Facebook Page</h3>
            <p className="text-xs text-slate-500 mt-1">Send a direct Facebook message or check customer feedback posts.</p>
          </div>
          <span className="mt-4 text-xs font-bold text-blue-700 flex items-center gap-1">
            <span>Visit Facebook</span>
            <span>→</span>
          </span>
        </a>
      </div>

      {/* Gemini AI Specialist */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-sm mb-8">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900">
                {language === 'bn' ? 'FF YT SHOP AI সাপোর্ট ও প্যানেল স্পেশালিস্ট' : 'FF YT SHOP AI Support & Panel Specialist'}
              </h2>
              <p className="text-xs text-slate-500">
                Instant key diagnostics, bKash/Nagad/PayHub payment help & panel setup guides
              </p>
            </div>
          </div>
          <span className="text-[10px] font-black uppercase tracking-wider text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-full">
            AI Specialist
          </span>
        </div>

        <CustomerAiSpecialistChat
          onEscalateToLiveAdmin={() => {
            liveChatSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
          }}
        />
      </div>

      {/* Real-Time Live Chat */}
      <div ref={liveChatSectionRef} className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-sm mb-8">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>Real-Time Live Support Chat</span>
            </h2>
            <p className="text-xs text-slate-500">Chat directly with an online FF YT SHOP agent inside the website.</p>
          </div>
          <span className="text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-full">
            {liveChatMessages.length} messages
          </span>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 h-56 overflow-y-auto space-y-2.5 mb-3">
          {liveChatMessages.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500 text-center">
              Start a conversation below — our support desk replies in real time.
            </div>
          ) : (
            liveChatMessages.map((msg) => {
              const isCustomer = msg.sender === 'customer';
              return (
                <div key={msg.id} className={`flex flex-col ${isCustomer ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs ${
                      isCustomer
                        ? 'bg-blue-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-800 shadow-xs'
                    }`}
                  >
                    <span className="block text-[10px] font-bold opacity-80 mb-0.5">{msg.senderName}</span>
                    <p>{msg.text}</p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <form onSubmit={handleSendChat} className="flex gap-2">
          <input
            type="text"
            value={chatText}
            onChange={(e) => setChatText(e.target.value)}
            placeholder="Type your message to support agent..."
            className="flex-1 px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={isSendingChat || !chatText.trim()}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <SendHorizontal className="w-3.5 h-3.5" />
            <span>{isSendingChat ? 'Sending...' : 'Send'}</span>
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Support Ticket Form */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 shadow-sm">
          <h2 className="text-lg font-extrabold text-slate-900 mb-1">Send Us a Message</h2>
          <p className="text-xs text-slate-500 mb-5">Fill this form and our support executive will respond promptly.</p>

          {isSent ? (
            <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-2xl text-center space-y-3 animate-in fade-in">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <h3 className="text-base font-bold text-slate-900">Message Received!</h3>
              <p className="text-xs text-slate-600">
                Thank you, {name}. We will review your query regarding "{subject}" and contact you at {phone}.
              </p>
              <button
                onClick={() => setIsSent(false)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                Send Another Query
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmitTicket} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Your Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Sk Sohan"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone / WhatsApp <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="01XXXXXXXXX"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Order ID (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. #6832"
                    value={orderId}
                    onChange={(e) => setOrderId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 text-xs focus:outline-none focus:bg-white focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Issue Category</label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 text-xs focus:outline-none focus:border-blue-500"
                  >
                    <option value="Top-up Delay / Verification">Top-up Delay / Verification</option>
                    <option value="Wallet Balance Deposit">Wallet Balance Deposit</option>
                    <option value="Incorrect Player ID">Incorrect Player ID Correction</option>
                    <option value="Digital Key Assistance">Digital Key / Code Help</option>
                    <option value="Refund Request">Refund Request</option>
                    <option value="Other">Other Inquiry</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Message Details <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="Describe your issue or provide transaction details..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 text-xs focus:outline-none focus:bg-white focus:border-blue-500 resize-none"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs uppercase tracking-wider shadow-sm flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <SendHorizontal className="w-4 h-4" />
                <span>Submit Ticket</span>
              </button>
            </form>
          )}
        </div>

        {/* FAQs */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 shadow-sm">
          <h2 className="text-lg font-extrabold text-slate-900 mb-1 flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-blue-600" />
            <span>Frequently Asked Questions</span>
          </h2>
          <p className="text-xs text-slate-500 mb-5">Quick answers to common questions about top-ups & payments.</p>

          <div className="space-y-3">
            {FAQS.map((faq, index) => {
              const isOpen = expandedFaq === index;
              return (
                <div key={index} className="rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden">
                  <button
                    onClick={() => setExpandedFaq(isOpen ? null : index)}
                    className="w-full p-3.5 text-left flex items-center justify-between text-xs font-bold text-slate-900 hover:text-blue-700 transition-colors cursor-pointer"
                  >
                    <span>{language === 'bn' ? faq.qBn : faq.q}</span>
                    {isOpen ? <ChevronUp className="w-4 h-4 text-blue-600 shrink-0" /> : <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />}
                  </button>
                  {isOpen && (
                    <div className="p-3.5 pt-2.5 text-xs text-slate-600 leading-relaxed border-t border-slate-200 bg-white">
                      {language === 'bn' ? faq.aBn : faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
