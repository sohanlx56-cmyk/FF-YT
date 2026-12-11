import { Deposit, Order } from '../types';

export interface DepositBonusConfig {
  enabled: boolean;
  bonusPercent: number;
  minAmount: number;
}

export const resolveWalletBalance = (data: Record<string, any> | null | undefined): number => {
  if (!data) return 0;
  if (typeof data.walletBalance === 'number' && Number.isFinite(data.walletBalance)) {
    return Math.max(0, data.walletBalance);
  }
  if (typeof data.balance === 'number' && Number.isFinite(data.balance)) {
    return Math.max(0, data.balance);
  }
  return 0;
};

export const isDepositApprovedStatus = (status?: string | null): boolean => {
  const normalized = String(status || '').trim().toUpperCase();
  return normalized === 'COMPLETED' || normalized === 'APPROVED';
};

export const isDepositAlreadyCredited = (
  deposit: Pick<Partial<Deposit>, 'status' | 'credited' | 'approved'> | null | undefined
): boolean => {
  if (!deposit) return false;
  if (deposit.credited === true || deposit.approved === true) return true;
  return isDepositApprovedStatus(deposit.status);
};

export const calculateDepositCredit = (
  amount: number,
  bonusCfg?: DepositBonusConfig | null
): { baseAmount: number; bonusAmount: number; totalCredit: number } => {
  const baseAmount = Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : 0;
  if (baseAmount <= 0) {
    return { baseAmount: 0, bonusAmount: 0, totalCredit: 0 };
  }

  let bonusAmount = 0;
  if (
    bonusCfg &&
    bonusCfg.enabled &&
    bonusCfg.bonusPercent > 0 &&
    baseAmount >= (bonusCfg.minAmount || 0)
  ) {
    bonusAmount = Math.floor((baseAmount * bonusCfg.bonusPercent) / 100);
  }

  return {
    baseAmount,
    bonusAmount,
    totalCredit: baseAmount + bonusAmount
  };
};

const DEPOSIT_STATUS_RANK: Record<string, number> = {
  UNPAID: 1,
  VERIFICATION_PENDING: 2,
  REJECTED: 3,
  APPROVED: 4,
  COMPLETED: 4
};

const ORDER_STATUS_RANK: Record<string, number> = {
  Pending: 1,
  'Payment Verification': 2,
  Processing: 3,
  Rejected: 4,
  Cancelled: 4,
  Approved: 5,
  Delivered: 5,
  Completed: 6
};

const toTimestamp = (iso?: string): number => {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : 0;
};

export const mergeDepositRecords = (primary: Deposit[], secondary: Deposit[]): Deposit[] => {
  const byId = new Map<string, Deposit>();

  const upsert = (item: Deposit) => {
    if (!item || !item.id) return;
    const existing = byId.get(item.id);
    if (!existing) {
      byId.set(item.id, item);
      return;
    }

    const existingRank = DEPOSIT_STATUS_RANK[String(existing.status || '').toUpperCase()] || 0;
    const incomingRank = DEPOSIT_STATUS_RANK[String(item.status || '').toUpperCase()] || 0;
    const existingTs = Math.max(toTimestamp(existing.updatedAt), toTimestamp(existing.verifiedAt));
    const incomingTs = Math.max(toTimestamp(item.updatedAt), toTimestamp(item.verifiedAt));

    if (incomingRank > existingRank || (incomingRank === existingRank && incomingTs >= existingTs)) {
      byId.set(item.id, { ...existing, ...item });
    } else {
      byId.set(item.id, { ...item, ...existing });
    }
  };

  secondary.forEach(upsert);
  primary.forEach(upsert);

  return Array.from(byId.values()).sort(
    (a, b) => toTimestamp(b.createdAt) - toTimestamp(a.createdAt)
  );
};

export const mergeOrderRecords = (primary: Order[], secondary: Order[]): Order[] => {
  const byId = new Map<string, Order>();

  const upsert = (item: Order) => {
    if (!item || !item.id) return;
    const existing = byId.get(item.id);
    if (!existing) {
      byId.set(item.id, item);
      return;
    }

    const existingRank = ORDER_STATUS_RANK[String(existing.orderStatus || '')] || 0;
    const incomingRank = ORDER_STATUS_RANK[String(item.orderStatus || '')] || 0;
    const existingTs = Math.max(toTimestamp(existing.updatedAt), toTimestamp(existing.approvedAt));
    const incomingTs = Math.max(toTimestamp(item.updatedAt), toTimestamp(item.approvedAt));

    if (incomingRank > existingRank || (incomingRank === existingRank && incomingTs >= existingTs)) {
      byId.set(item.id, { ...existing, ...item });
    } else {
      byId.set(item.id, { ...item, ...existing });
    }
  };

  secondary.forEach(upsert);
  primary.forEach(upsert);

  return Array.from(byId.values()).sort(
    (a, b) => toTimestamp(b.createdAt) - toTimestamp(a.createdAt)
  );
};
