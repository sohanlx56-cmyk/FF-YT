import { TopUpPackage, UserProfile } from '../types';

export const TIER_DEFAULT_DISCOUNT: Record<'silver' | 'gold' | 'vip', number> = {
  silver: 10,
  gold: 18,
  vip: 25
};

export const getResellerUnitPrice = (
  pkg: TopUpPackage,
  user?: UserProfile | null,
  forceResellerRate = false
): number => {
  if (!pkg) return 0;
  const basePrice = pkg.price || 0;
  const isReseller = user?.role === 'reseller' || forceResellerRate;

  if (!isReseller) return basePrice;

  if (typeof pkg.resellerPrice === 'number' && pkg.resellerPrice > 0 && pkg.resellerPrice < basePrice) {
    return pkg.resellerPrice;
  }

  const tierDiscount = user?.resellerTier ? TIER_DEFAULT_DISCOUNT[user.resellerTier] : 10;
  const discountPct =
    typeof user?.resellerDiscountPercent === 'number' && user.resellerDiscountPercent > 0
      ? Math.min(80, user.resellerDiscountPercent)
      : tierDiscount;

  const discounted = Math.floor(basePrice * (1 - discountPct / 100));
  return Math.max(1, discounted);
};

export const getResellerSavingsPercent = (
  pkg: TopUpPackage,
  user?: UserProfile | null,
  forceResellerRate = false
): number => {
  if (!pkg || !pkg.price || pkg.price <= 0) return 0;
  const resellerUnit = getResellerUnitPrice(pkg, user, forceResellerRate);
  if (resellerUnit >= pkg.price) return 0;
  return Math.round(((pkg.price - resellerUnit) / pkg.price) * 100);
};
