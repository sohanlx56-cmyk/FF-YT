import React, { useState, useRef, useEffect } from 'react';
import { Send, MessageSquare, X, Headphones, ExternalLink, Sparkles } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useAdmin } from '../../context/AdminContext';
import { useOrder } from '../../context/OrderContext';
import { useAuth } from '../../context/AuthContext';
import { CustomerAiSpecialistChat } from '../common/CustomerAiSpecialistChat';
import {
  AiSupportTopic,
  OPEN_AI_SPECIALIST_EVENT,
  OpenAiSpecialistDetail,
} from '../../services/aiAssistantClient';

interface FloatingSupportProps {
  onOpenSupportModal?: () => void;
  onOpenAuth?: () => void;
}

export const FloatingSupport: React.FC<FloatingSupportProps> = ({
  onOpenSupportModal,
  onOpenAuth,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'ai' | 'chat' | 'links'>('ai');
  const [messageInput, setMessageInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [externalPromptRequest, setExternalPromptRequest] = useState<{
    prompt?: string;
    topic?: AiSupportTopic;
    autoSend?: boolean;
    useWebResearch?: boolean;
    nonce: number;
  } | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const { language } = useLanguage();
  const { siteSettings } = useAdmin();
  const { isAuthenticated } = useAuth();
  const { liveChatMessages, sendCustomerLiveMessage } = useOrder();

  const cleanWa = (siteSettings.whatsappNumber || '8801799882211').replace(/[^0-9]/g, '');
  const tgUrl = siteSettings.telegramContactUrl || siteSettings.telegramChannelUrl || 'https://t.me/official_2xe';

  useEffect(() => {
    if (isOpen && activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, activeTab, liveChatMessages.length]);

  useEffect(() => {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<OpenAiSpecialistDetail>;
      const detail = custom.detail || {};
      setIsOpen(true);
      setActiveTab('ai');
      if (detail.prompt || detail.topic) {
        setExternalPromptRequest({
          prompt: detail.prompt,
          topic: detail.topic,
          autoSend: detail.autoSend,
          useWebResearch: detail.useWebResearch,
          nonce: Date.now(),
        });
      }
    };
    window.addEventListener(OPEN_AI_SPECIALIST_EVENT, handler);
    return () => window.removeEventListener(OPEN_AI_SPECIALIST_EVENT, handler);
  }, []);

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = messageInput.trim();
    if (!text || isSending) return;
    setIsSending(true);
    try {
      const res = await sendCustomerLiveMessage(text);
      if (res.success) {
        setMessageInput('');
      }
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed bottom-[72px] right-3 md:bottom-6 md:right-5 z-30 flex flex-col items-end">
      {isOpen && (
        <div className="mb-2.5 w-[calc(100vw-24px)] max-w-[375px] bg-[#0D1426]/98 border border-[#1E2C4F] rounded-2xl shadow-2xl backdrop-blur-xl text-slate-100 overflow-hidden animate-modal-pop">
          <div className="h-[2px] bg-gradient-to-r from-transparent via-[#00F0FF] to-transparent" />

          {/* Drawer Header */}
          <div className="px-4 py-3 bg-[#080D1B] border-b border-[#18233F] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-[#00F0FF]">
                <Sparkles className="w-3.5 h-3.5" />
              </div>
              <div>
                <span className="text-xs font-black text-[#00F0FF] uppercase tracking-wider block">
                  {language === 'bn' ? '২৪/৭ AI ও সাপোর্ট ডেস্ক' : 'AI Specialist & 24/7 Desk'}
                </span>
                <span className="text-[10px] text-slate-400">
                  Instant panel troubleshooting, key help & admin chat
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Close support drawer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 3 Mode Tabs */}
          <div className="px-2.5 py-2 bg-[#090F1E] border-b border-[#18233F] grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('ai')}
              className={`py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                activeTab === 'ai'
                  ? 'bg-[#0C2138] text-[#00F0FF] border border-[#00F0FF]/50'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>AI Expert</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                activeTab === 'chat'
                  ? 'bg-[#0C2138] text-[#00F0FF] border border-[#00F0FF]/50'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Live Admin
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('links')}
              className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                activeTab === 'links'
                  ? 'bg-[#0C2138] text-[#00F0FF] border border-[#00F0FF]/50'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Channels
            </button>
          </div>

          {activeTab === 'ai' ? (
            <div className="p-3">
              <CustomerAiSpecialistChat
                compact
                externalPromptRequest={externalPromptRequest}
                onEscalateToLiveAdmin={() => setActiveTab('chat')}
              />
            </div>
          ) : activeTab === 'chat' ? (
            <div className="p-3 space-y-2.5">
              {!isAuthenticated ? (
                <div className="py-5 px-3 text-center space-y-2.5 bg-[#070B16] border border-[#18233F] rounded-xl">
                  <p className="text-xs text-slate-300">
                    Sign in to message Admin directly with your account & order context.
                  </p>
                  {onOpenAuth && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        onOpenAuth();
                      }}
                      className="btn-tactile px-3.5 py-1.5 rounded-lg bg-[#00D8F5] text-[#04101E] text-xs font-black uppercase tracking-wider cursor-pointer"
                    >
                      Sign In Now
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="h-44 overflow-y-auto space-y-2 p-2.5 rounded-xl bg-[#070B16] border border-[#18233F]">
                    {liveChatMessages.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-center text-[11px] text-slate-400 px-3">
                        Send a message below for manual TrxID review, HWID resets, or direct admin help.
                      </div>
                    ) : (
                      liveChatMessages.map((msg) => {
                        const isAdmin = msg.sender === 'admin';
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${isAdmin ? 'items-start' : 'items-end'}`}
                          >
                            <div
                              className={`max-w-[85%] px-3 py-1.5 rounded-xl text-xs leading-relaxed ${
                                isAdmin
                                  ? 'bg-[#121D38] border border-cyan-500/30 text-slate-100'
                                  : 'bg-[#00D8F5] text-[#04101E] font-semibold'
                              }`}
                            >
                              {msg.text}
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  <form onSubmit={handleSendChat} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={messageInput}
                      onChange={(e) => setMessageInput(e.target.value)}
                      placeholder="Write message to Admin..."
                      className="flex-1 px-3 py-2 rounded-xl bg-[#070B16] border border-[#1E2B4D] text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#00F0FF]"
                    />
                    <button
                      type="submit"
                      disabled={!messageInput.trim() || isSending}
                      aria-label="Send chat message"
                      className="btn-tactile w-9 h-9 rounded-xl bg-[#00D8F5] hover:bg-[#3CE9FF] text-[#04101E] flex items-center justify-center shrink-0 disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </>
              )}
            </div>
          ) : (
            <div className="p-3.5 space-y-2">
              <a
                href={`https://wa.me/${cleanWa}?text=Hello%202XESHOP%20Support,%20I%20need%20help%20with%20my%20panel%20key.`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between px-3 py-2.5 bg-emerald-950/50 hover:bg-emerald-900/50 border border-emerald-500/30 text-emerald-300 rounded-xl text-xs font-semibold transition-colors"
              >
                <span>WhatsApp Support</span>
                <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
              </a>

              <a
                href={tgUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between px-3 py-2.5 bg-sky-950/50 hover:bg-sky-900/50 border border-sky-500/30 text-sky-300 rounded-xl text-xs font-semibold transition-colors"
              >
                <span>Telegram Support</span>
                <Send className="w-3.5 h-3.5 text-sky-400" />
              </a>

              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  if (onOpenSupportModal) onOpenSupportModal();
                }}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 bg-[#111C38] hover:bg-[#17264A] border border-cyan-500/30 text-cyan-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'সাপোর্ট সেন্টার খুলুন' : 'Open Full Support Center'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="AI Panel Specialist and Customer Support"
        title="AI Support & 24/7 Desk"
        className="btn-tactile relative w-11 h-11 rounded-full bg-[#0D1426] hover:bg-[#131E3A] border border-cyan-400/70 text-[#00F0FF] shadow-[0_8px_24px_rgba(0,0,0,0.65)] flex items-center justify-center transition-colors cursor-pointer"
      >
        {isOpen ? (
          <X className="w-4 h-4 text-white" />
        ) : (
          <>
            <Headphones className="w-4 h-4" />
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-gradient-to-tr from-[#00F0FF] to-[#7000FF] text-[#04101E] flex items-center justify-center shadow">
              <Sparkles className="w-2.5 h-2.5 text-white" />
            </span>
          </>
        )}
      </button>
    </div>
  );
};
