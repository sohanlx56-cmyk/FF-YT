import React, { useState, useEffect } from 'react';
import { ShieldCheck, FileText, RefreshCcw, Lock, ChevronLeft, BookOpen } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useAdmin } from '../../context/AdminContext';

interface LegalPageProps {
  initialTab?: string;
  onBack: () => void;
}

export const LegalPage: React.FC<LegalPageProps> = ({ initialTab = 'terms', onBack }) => {
  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const { language } = useLanguage();
  const { customPages } = useAdmin();

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  const publishedPages = customPages.filter(p => p.published);
  const activeCustomPage = publishedPages.find(p => p.slug === activeTab || p.id === activeTab);

  return (
    <div className="py-6 sm:py-12 max-w-4xl mx-auto px-4 sm:px-6">
      
      <button
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-400 hover:text-white mb-6 group cursor-pointer"
      >
        <ChevronLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
        <span>Back to Home</span>
      </button>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-4 mb-6 border-b border-slate-800">
        {[
          { id: 'terms', label: 'Terms & Conditions', icon: FileText },
          { id: 'privacy', label: 'Privacy Policy', icon: Lock },
          { id: 'refund', label: 'Refund Policy', icon: RefreshCcw },
          { id: 'about', label: 'About 2XESHOP', icon: ShieldCheck },
          ...publishedPages.map((p) => ({
            id: p.slug,
            label: language === 'bn' && p.titleBn ? p.titleBn : p.title,
            icon: BookOpen
          }))
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#00D8F5] text-[#04101E] font-extrabold'
                  : 'bg-[#0B1120] border border-[#1A2542] text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Content Container */}
      <div className="bg-[#0B1120] border border-[#1A2542] rounded-2xl p-6 sm:p-8 shadow-xl text-slate-300 text-xs sm:text-sm leading-relaxed space-y-4">
        
        {activeTab === 'terms' && (
          <div className="space-y-4">
            <h2 className="text-xl sm:text-2xl font-black text-white">Terms & Conditions</h2>
            <p className="text-slate-400 text-xs">Last updated: November 2026</p>

            <h3 className="text-sm font-bold text-white pt-2">1. Acceptance of Terms</h3>
            <p>
              By accessing and purchasing from 2XESHOP, you acknowledge and agree to comply with all applicable terms, conditions, and payment procedures outlined herein.
            </p>

            <h3 className="text-sm font-bold text-white pt-2">2. License Key & Device Binding</h3>
            <p>
              Customers are responsible for selecting the correct platform (Non-Root, Root, iOS, or PC) before purchasing. Once a pre-stocked license key is issued and delivered to your account, it is bound exclusively to your device HWID and cannot be resold or transferred without admin reset approval.
            </p>

            <h3 className="text-sm font-bold text-white pt-2">3. Mobile Payment Procedures</h3>
            <p>
              All payments through bKash, Nagad, or UPI must include a genuine payment confirmation screenshot corresponding to the exact order amount. Submitting fraudulent or duplicate screenshots will result in immediate permanent account termination.
            </p>

            <h3 className="text-sm font-bold text-white pt-2">4. Zero Account Password Policy</h3>
            <p>
              2XESHOP strictly operates on automated license key delivery and verified setup downloads. Under no circumstances will 2XESHOP representatives request your game password, Facebook credentials, or mobile wallet PIN.
            </p>
          </div>
        )}

        {activeTab === 'privacy' && (
          <div className="space-y-4">
            <h2 className="text-xl sm:text-2xl font-black text-white">Privacy Policy</h2>
            <p className="text-slate-400 text-xs">Your data security is our highest priority</p>

            <h3 className="text-sm font-bold text-white pt-2">1. Information We Collect</h3>
            <p>
              We collect minimal necessary details required to deliver your panel license keys: your account email, display name, WhatsApp contact number, and transaction verification receipts.
            </p>

            <h3 className="text-sm font-bold text-white pt-2">2. How We Protect Your Data</h3>
            <p>
              All customer sessions and orders are encrypted via SSL protocols and stored in secure Firebase database structures with strict role-based access controls. We never sell or share customer contact numbers with third parties.
            </p>

            <h3 className="text-sm font-bold text-white pt-2">3. Storage of Payment Data</h3>
            <p>
              We do not collect or store sensitive financial instruments like credit card CVV codes or mobile banking PINs. All transfers are executed directly through authorized payment apps.
            </p>
          </div>
        )}

        {activeTab === 'refund' && (
          <div className="space-y-4">
            <h2 className="text-xl sm:text-2xl font-black text-white">Refund Policy</h2>
            <p className="text-slate-400 text-xs">Clear, honest guidelines for digital license keys</p>

            <h3 className="text-sm font-bold text-white pt-2">1. Non-Refundable Scenarios</h3>
            <p>
              Because digital license keys, VIP panel builds, and executable files are consumable instant digital products delivered directly to your My Keys dashboard, completed orders are strictly non-refundable once the key is disclosed.
            </p>

            <h3 className="text-sm font-bold text-white pt-2">2. Eligible Refund Cases</h3>
            <p>
              A full refund or wallet credit will be issued promptly under the following conditions:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>Key stock is depleted before fulfillment and cannot be restocked within 24 hours.</li>
              <li>Customer made an accidental duplicate deposit/payment and contacted support prior to key delivery.</li>
              <li>A verified technical issue prevented key delivery after wallet deduction.</li>
            </ul>

            <h3 className="text-sm font-bold text-white pt-2">3. Refund Processing Times</h3>
            <p>
              Eligible refunds are credited to your 2XESHOP wallet balance immediately (0% fee), or returned to your original bKash/Nagad number within 12–24 business hours.
            </p>
          </div>
        )}

        {activeTab === 'about' && (
          <div className="space-y-4">
            <h2 className="text-xl sm:text-2xl font-black text-white">About 2XESHOP</h2>
            <p className="text-[#00F0FF] text-xs font-semibold">Premier Free Fire Panel Marketplace & Digital Store</p>

            <p>
              2XESHOP is built specifically for players seeking verified Free Fire Non-Root, Root, iOS, and PC panels alongside tested APK installers and instant license key fulfillment.
            </p>

            <p>
              With real-time pre-stocked key inventory, atomic 2XESHOP Wallet checkout, and bKash, Nagad, and UPI support, every verified purchase delivers your license key and Download Hub links automatically.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
              <div className="p-4 rounded-xl bg-[#060A15] border border-[#1A2542] text-center">
                <div className="font-mono-num text-2xl font-black text-[#00F0FF]">Instant</div>
                <div className="text-xs text-slate-400 mt-1">Automated Wallet Delivery</div>
              </div>

              <div className="p-4 rounded-xl bg-[#060A15] border border-[#1A2542] text-center">
                <div className="font-mono-num text-2xl font-black text-emerald-400">100%</div>
                <div className="text-xs text-slate-400 mt-1">Pre-Stocked Real Keys</div>
              </div>

              <div className="p-4 rounded-xl bg-[#060A15] border border-[#1A2542] text-center">
                <div className="font-mono-num text-2xl font-black text-sky-400">24/7</div>
                <div className="text-xs text-slate-400 mt-1">Bangla & English Support</div>
              </div>
            </div>
          </div>
        )}

        {activeCustomPage && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl sm:text-2xl font-black text-white">
                {language === 'bn' && activeCustomPage.titleBn ? activeCustomPage.titleBn : activeCustomPage.title}
              </h2>
              <span className="px-2.5 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[10px] font-bold uppercase">
                {activeCustomPage.category}
              </span>
            </div>
            <div className="whitespace-pre-line text-slate-300 text-xs sm:text-sm leading-relaxed">
              {activeCustomPage.content}
            </div>
          </div>
        )}

      </div>

    </div>
  );
};
