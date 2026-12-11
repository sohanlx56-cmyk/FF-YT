import React from 'react';
import { Home, Wallet, Bookmark, LayoutGrid, User } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useOrder } from '../../context/OrderContext';

export type ActiveTab = 'home' | 'add-fund' | 'my-orders' | 'my-keys' | 'account' | 'games' | 'track' | 'support' | 'game-detail' | 'reseller';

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
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#060A15]/84 backdrop-blur-xl border-t border-cyan-500/20 shadow-[0_-10px_30px_rgba(0,0,0,0.65)] px-2 py-1 safe-area-bottom">
      <div className="flex items-center justify-around max-w-md mx-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-lg transition-all relative select-none min-w-[54px] ${
                isActive ? 'text-[#00F0FF] font-extrabold' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {isActive && (
                <span className="absolute -top-1 left-3 right-3 h-[2px] rounded-full bg-[#00F0FF] shadow-[0_0_8px_#00F0FF]" />
              )}
              <div className="relative p-0.5">
                <Icon className="w-[18px] h-[18px]" />
                {item.badge && item.badge > 0 && (
                  <span className="absolute -top-1 -right-1.5 px-1 min-w-3.5 h-3.5 bg-rose-500 text-white text-[9px] font-black rounded-full flex items-center justify-center">
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="text-[10px] tracking-tight mt-0.5 font-bold whitespace-nowrap">
                {language === 'bn' ? item.labelBn : item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
