import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Sparkles,
  Send,
  Globe,
  RotateCcw,
  Key,
  CreditCard,
  Cpu,
  Lightbulb,
  Headphones,
  AlertCircle,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useAdmin } from '../../context/AdminContext';
import { useOrder } from '../../context/OrderContext';
import { useAuth } from '../../context/AuthContext';
import {
  AiGroundedSource,
  AiSupportTopic,
  buildSafeCatalogSummary,
  buildSafeCustomerContext,
  requestCustomerAiSupport,
} from '../../services/aiAssistantClient';
import { AiFormattedMessage } from './AiFormattedMessage';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sources?: AiGroundedSource[];
  isError?: boolean;
  errorCode?: string;
}

interface CustomerAiSpecialistChatProps {
  compact?: boolean;
  externalPromptRequest?: {
    prompt?: string;
    topic?: AiSupportTopic;
    autoSend?: boolean;
    useWebResearch?: boolean;
    nonce: number;
  } | null;
  onEscalateToLiveAdmin?: () => void;
}

export const CustomerAiSpecialistChat: React.FC<CustomerAiSpecialistChatProps> = ({
  compact = false,
  externalPromptRequest,
  onEscalateToLiveAdmin,
}) => {
  const { language } = useLanguage();
  const { products, keyStock } = useAdmin();
  const { orders, deposits, digitalKeys } = useOrder();
  const { user, isAuthenticated } = useAuth();

  const [topic, setTopic] = useState<AiSupportTopic>('general');
  const [useWebResearch, setUseWebResearch] = useState(false);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const lastHandledNonceRef = useRef<number>(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const initialGreeting = useMemo(() => {
    const firstName = user?.displayName || user?.name;
    if (language === 'bn') {
      return `হ্যালো${firstName ? ` ${firstName}` : ''}! আমি **FF YT SHOP AI Support & Panel Specialist**।\n\n• **Key / HWID বা অর্ডার সমস্যা** সমাধান\n• **bKash, Nagad বা UPI / Paytm (INR)** পেমেন্ট গাইড\n• **যেকোনো প্যানেল সেটআপ ও কম্পারিজন** নিয়ে আমাকে যেকোনো প্রশ্ন করতে পারেন!`;
    }
    return `Hey${firstName ? ` ${firstName}` : ''}! I'm the **FF YT SHOP AI Support & Panel Specialist**.\n\nAsk me anything about:\n• **Buying, Key Delivery & HWID** fixes\n• **bKash, Nagad & UPI / Paytm (INR)** payment verification\n• **Panel setup guides, comparisons & optimization tips**`;
  }, [language, user?.displayName, user?.name]);

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      role: 'assistant',
      text: initialGreeting,
    },
  ]);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome') {
        return [{ id: 'welcome', role: 'assistant', text: initialGreeting }];
      }
      return prev;
    });
  }, [initialGreeting]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isLoading]);

  const catalogSummary = useMemo(
    () => buildSafeCatalogSummary(products, keyStock),
    [products, keyStock]
  );

  const customerContext = useMemo(
    () =>
      buildSafeCustomerContext({
        isAuthenticated,
        user,
        orders,
        deposits,
        digitalKeys,
        language,
      }),
    [isAuthenticated, user, orders, deposits, digitalKeys, language]
  );

  const sendPrompt = async (
    rawText: string,
    overrideTopic?: AiSupportTopic,
    overrideResearch?: boolean
  ) => {
    const text = rawText.trim();
    if (!text || isLoading) return;

    const activeTopic = overrideTopic || topic;
    const researchEnabled =
      typeof overrideResearch === 'boolean' ? overrideResearch : useWebResearch;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setIsLoading(true);

    try {
      const historyPayload = nextMessages
        .filter((m) => !m.isError && m.id !== 'welcome')
        .slice(-8)
        .map((m) => ({ role: m.role, text: m.text }));

      const res = await requestCustomerAiSupport({
        prompt: text,
        history: historyPayload,
        topic: activeTopic,
        language,
        catalogSummary,
        customerContext,
        useWebResearch: researchEnabled,
      });

      if (!res.ok || !res.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'assistant',
            text:
              res.error ||
              'Gemini AI Support could not answer right now. You can retry or contact Live Admin Desk.',
            isError: true,
            errorCode: res.errorCode,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: res.reply!,
            sources: res.groundedSources,
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: 'Network error while reaching AI Support server. Please retry in a moment.',
          isError: true,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!externalPromptRequest || externalPromptRequest.nonce === lastHandledNonceRef.current) {
      return;
    }
    lastHandledNonceRef.current = externalPromptRequest.nonce;
    if (externalPromptRequest.topic) {
      setTopic(externalPromptRequest.topic);
    }
    if (typeof externalPromptRequest.useWebResearch === 'boolean') {
      setUseWebResearch(externalPromptRequest.useWebResearch);
    }
    if (externalPromptRequest.prompt) {
      if (externalPromptRequest.autoSend) {
        sendPrompt(
          externalPromptRequest.prompt,
          externalPromptRequest.topic,
          externalPromptRequest.useWebResearch
        );
      } else {
        setInput(externalPromptRequest.prompt);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalPromptRequest?.nonce]);

  const quickPrompts: Array<{
    label: string;
    topic: AiSupportTopic;
    icon: React.ComponentType<any>;
    prompt: string;
  }> = [
    {
      label: language === 'bn' ? 'Key / HWID সমস্যা' : 'Key / HWID Fix',
      topic: 'buying-keys',
      icon: Key,
      prompt:
        language === 'bn'
          ? 'আমার কেনা কি (Key) বা HWID অ্যাক্টিভেশন কাজ না করলে বা মেয়াদ শেষ দেখালে ধাপে ধাপে কী করব?'
          : 'My license key or HWID binding has an issue or shows expired. How do I check and fix it step-by-step?',
    },
    {
      label: language === 'bn' ? 'Payment / TrxID' : 'Payment / TrxID',
      topic: 'buying-keys',
      icon: CreditCard,
      prompt:
        language === 'bn'
          ? 'bKash, Nagad বা PayHub UPI/Paytm পেমেন্ট পেন্ডিং থাকলে বা TrxID ভুলে হলে কী করণীয়?'
          : 'My bKash, Nagad, or PayHub UPI/Paytm payment is pending or failed. How can I verify or resolve it safely?',
    },
    {
      label: language === 'bn' ? 'Panel সেটআপ' : 'Panel Guide',
      topic: 'panel-guide',
      icon: Cpu,
      prompt:
        language === 'bn'
          ? 'নতুন ইউজার হিসেবে Free Fire / গেমিং প্যানেল কীভাবে কাজ করে এবং সেটআপ করতে কী কী লাগে?'
          : 'Explain clearly how PC/Mobile gaming panels work, beginner setup steps, and safety best practices.',
    },
    {
      label: language === 'bn' ? 'Compare & টিপস' : 'Ideas & Compare',
      topic: 'research-tips',
      icon: Lightbulb,
      prompt:
        language === 'bn'
          ? 'এই স্টোরের কোন প্যানেলটি আমার ডিভাইস ও বাজেটের জন্য সেরা হবে? প্রোস/কনস সহ তুলনা করে বলুন।'
          : 'Compare the best panel options currently in stock on FF YT SHOP with pros, cons, and setup tips for my budget.',
    },
  ];

  const handleReset = () => {
    setMessages([{ id: 'welcome', role: 'assistant', text: initialGreeting }]);
    setInput('');
  };

  return (
    <div className="space-y-2.5">
      {/* Topic / Quick Diagnostic Chips + Research Switch */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap gap-1.5">
          {quickPrompts.map((qp) => {
            const Icon = qp.icon;
            const active = topic === qp.topic;
            return (
              <button
                key={qp.label}
                type="button"
                onClick={() => {
                  setTopic(qp.topic);
                  sendPrompt(qp.prompt, qp.topic);
                }}
                disabled={isLoading}
                className={`btn-tactile inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                  active
                    ? 'bg-blue-50 border-blue-300 text-blue-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                <span>{qp.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setUseWebResearch((v) => !v)}
            title="Toggle Web & Tutorial Research Grounding"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition-colors ${
              useWebResearch
                ? 'bg-violet-50 border-violet-300 text-violet-700'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
          >
            <Globe className="w-3 h-3" />
            <span>{useWebResearch ? 'Web Research ON' : 'Web Research'}</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            title="Clear AI chat"
            aria-label="Clear AI conversation"
            className="p-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Chat Stream */}
      <div
        className={`${
          compact ? 'h-56' : 'h-72 sm:h-80'
        } overflow-y-auto space-y-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200`}
      >
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 mb-0.5 flex items-center gap-1">
                {!isUser && <Sparkles className="w-2.5 h-2.5 text-blue-600" />}
                <span>{isUser ? (user?.name || 'You') : 'FF YT SHOP AI Specialist'}</span>
              </span>

              <div
                className={`max-w-[92%] px-3 py-2 rounded-2xl ${
                  isUser
                    ? 'bg-blue-600 text-white text-xs font-semibold shadow-sm'
                    : msg.isError
                    ? 'bg-rose-50 border border-rose-200 text-rose-700 text-xs'
                    : 'bg-white border border-slate-200 text-slate-800 shadow-sm'
                }`}
              >
                {isUser ? (
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                ) : msg.isError ? (
                  <div className="space-y-2">
                    <div className="flex items-start gap-1.5 text-[11px] leading-relaxed">
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                      <span>{msg.text}</span>
                    </div>
                    {onEscalateToLiveAdmin && (
                      <button
                        type="button"
                        onClick={onEscalateToLiveAdmin}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-[10px] font-bold cursor-pointer"
                      >
                        <Headphones className="w-3 h-3" />
                        <span>Open Live Admin Chat</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <AiFormattedMessage text={msg.text} sources={msg.sources} compact={compact} />
                )}
              </div>
            </div>
          );
        })}

        {isLoading && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-slate-200 w-fit text-[11px] text-blue-600 shadow-sm">
            <Sparkles className="w-3.5 h-3.5 animate-spin" />
            <span>
              {useWebResearch
                ? 'Researching guides & checking catalog...'
                : 'Analyzing panel & account context...'}
            </span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendPrompt(input);
        }}
        className="flex items-center gap-1.5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            language === 'bn'
              ? 'Key, পেমেন্ট (bKash/Nagad/UPI) বা প্যানেল নিয়ে প্রশ্ন করুন...'
              : 'Ask about keys, bKash/Nagad/UPI, or panel setup...'
          }
          className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
        />
        <button
          type="submit"
          disabled={!input.trim() || isLoading}
          aria-label="Ask AI Specialist"
          className="btn-tactile h-9 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1 shrink-0 disabled:opacity-50 cursor-pointer shadow-sm"
        >
          <Send className="w-3.5 h-3.5" />
          {!compact && <span className="hidden sm:inline">Ask AI</span>}
        </button>
      </form>

      {onEscalateToLiveAdmin && (
        <div className="flex items-center justify-between text-[10px] text-slate-500 pt-0.5">
          <span>Need manual TrxID approval or HWID reset?</span>
          <button
            type="button"
            onClick={onEscalateToLiveAdmin}
            className="text-blue-600 hover:underline font-bold cursor-pointer"
          >
            Message Live Admin →
          </button>
        </div>
      )}
    </div>
  );
};
