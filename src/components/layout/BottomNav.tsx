import React from 'react';
import { Home, Wallet, Bookmark, LayoutGrid, User } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useOrder } from '../../context/OrderContext';

export type ActiveTab =
  | 'home'
  | 'add-fund'
  | 'my-orders'
  | 'my-keys'
  | 'account'
  | 'games'
  | 'track'
  | 'support'
  | 'game-detail'
  | 'reseller';

interface BottomNavProps {
  currentTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ currentTab, onSelectTab }) => {
  const { language } = useLanguage();
  const { digitalKeys, orders } = useOrder();

  const pendingOrdersCount = orders.filter(
    (o) => o.orderStatus === 'Payment Verification' || o.orderStatus === 'Processing'
  ).length;
  const keysCount = digitalKeys.length;

  const navItems = [
    { id: 'home' as ActiveTab, label: 'Home', labelBn: 'হোম', icon: Home },
    { id: 'add-fund' as ActiveTab, label: 'Add Fund', labelBn: 'ফান্ড', icon: Wallet },
    {
      id: 'my-orders' as ActiveTab,
      label: 'Orders',
      labelBn: 'অর্ডার',
      icon: Bookmark,
      badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
    },
    {
      id: 'my-keys' as ActiveTab,
      label: 'My Keys',
      labelBn: 'কিজ',
      icon: LayoutGrid,
      badge: keysCount > 0 ? keysCount : undefined,
    },
    { id: 'account' as ActiveTab, label: 'Account', labelBn: 'প্রোফাইল', icon: User },
  ];

  return (
    <div className="md:hidden fixed bottom-0 inset-x-0 z-40 px-2.5 pb-2.5 pt-1 pointer-events-none safe-area-bottom">
      <nav
        aria-label="Mobile navigation"
        className="pointer-events-auto max-w-md mx-auto rounded-2xl bg-[#0B0C12]/95 backdrop-blur-xl border border-red-500/45 shadow-[0_14px_38px_-6px_rgba(15,23,42,0.7),0_0_22px_-4px_rgba(220,38,38,0.4)] px-1.5 py-1.5 relative overflow-hidden"
      >
        {/* Top radiant crimson-gold shimmer hairline matching FF YT logo */}
        <div className="absolute top-0 inset-x-4 h-[2px] rounded-full bg-gradient-to-r from-red-500 via-amber-400 to-rose-500 opacity-95" />

        <div className="flex items-center justify-around gap-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`btn-tactile flex flex-col items-center justify-center py-1.5 px-2.5 rounded-xl relative select-none min-w-[56px] cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-br from-red-500 via-red-600 to-rose-700 text-white shadow-[0_6px_20px_-2px_rgba(220,38,38,0.72),0_0_12px_-2px_rgba(245,158,11,0.35)] -translate-y-0.5'
                    : 'text-slate-300 hover:text-amber-300 hover:bg-white/5'
                }`}
              >
                <div className="relative">
                  <Icon className="w-[18px] h-[18px]" />
                  {item.badge && item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2 px-1 min-w-3.5 h-3.5 bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-[9px] font-black rounded-full flex items-center justify-center shadow-[0_0_10px_rgba(245,158,11,0.85)]">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className={`text-[10px] tracking-tight mt-0.5 whitespace-nowrap ${isActive ? 'font-black' : 'font-semibold'}`}>
                  {language === 'bn' ? item.labelBn : item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
