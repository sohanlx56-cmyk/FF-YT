import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  PAYHUB_CREATE_ORDER_URL,
  PAYHUB_CHECK_STATUS_URL,
  DEFAULT_INR_TO_BDT_RATE,
  PayhubLedgerRecord,
  PayhubTxnStatus,
  isValidPayhubOrderId,
  generatePayhubOrderId,
  parseAndFormatInrAmount,
  convertInrToBdt,
  buildSafeRedirectUrl,
  validatePayhubPaymentUrl,
  normalizePayhubTxnStatus,
  canCreateOrReopenPayhubOrder
} from '../utils/payhub';
import {
  fulfillDepositViaFirestoreAdmin,
  fulfillOrderViaFirestoreAdmin,
  getFirestoreDocAdmin,
  hasServiceAccountConfigured,
  patchFirestoreDocAdmin
} from './firebaseRestAdmin';

const LEDGER_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'ffyt-payhub-data')
  : path.resolve(process.cwd(), 'data');
const LEDGER_FILE = path.join(LEDGER_DIR, 'payhub-ledger.json');

// Per-order mutex map so concurrent redirect / verification calls cannot double-credit
const orderLocks = new Map<string, Promise<unknown>>();

async function withOrderLock<T>(orderId: string, task: () => Promise<T>): Promise<T> {
  const previous = orderLocks.get(orderId) || Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  orderLocks.set(orderId, gate);

  try {
    await previous.catch(() => {});
    return await task();
  } finally {
    release();
    if (orderLocks.get(orderId) === gate) {
      orderLocks.delete(orderId);
    }
  }
}

function readLedger(): Record<string, PayhubLedgerRecord> {
  try {
    if (!fs.existsSync(LEDGER_FILE)) return {};
    const raw = fs.readFileSync(LEDGER_FILE, 'utf8');
    if (!raw.trim()) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLedger(ledger: Record<string, PayhubLedgerRecord>): void {
  try {
    fs.mkdirSync(LEDGER_DIR, { recursive: true });
    const tmp = `${LEDGER_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(ledger, null, 2), 'utf8');
    fs.renameSync(tmp, LEDGER_FILE);
  } catch (err) {
    console.warn('[PayHub Ledger Write Warn]:', err);
  }
}

export function getPayhubKey(): string {
  return (process.env.PAYHUB_KEY || '').trim();
}

export function isPayhubConfigured(): boolean {
  const key = getPayhubKey();
  return Boolean(key && key.length >= 6);
}

async function postPayhubForm(url: string, params: Record<string, string>): Promise<any> {
  const body = new URLSearchParams(params).toString();
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 15000);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json'
      },
      body,
      signal: ctrl.signal
    });

    const text = await res.text();
    let parsed: any;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(`PayHub gateway returned an invalid non-JSON response (HTTP ${res.status}).`);
    }

    return parsed;
  } finally {
    clearTimeout(timeout);
  }
}

export interface CreatePayhubOrderInput {
  uid: string;
  customerEmail?: string;
  kind: 'deposit' | 'order';
  amountInr: string | number;
  amountBdt?: number;
  inrToBdtRate?: number;
  order_id?: string;
  depositId?: string;
  orderDocId?: string;
  orderNumber?: string;
  gameId?: string;
  gameName?: string;
  packageId?: string;
  packageName?: string;
  duration?: string;
  quantity?: number;
  baseOrigin: string;
  customRedirectUrl?: string;
}

export interface CreatePayhubOrderOutput {
  status: boolean;
  httpStatus: number;
  message?: string;
  order_id?: string;
  amountInr?: number;
  amountInrFormatted?: string;
  amountBdt?: number;
  payment_url?: string;
  redirect_url?: string;
}

export async function createPayhubOrder(input: CreatePayhubOrderInput): Promise<CreatePayhubOrderOutput> {
  const userToken = getPayhubKey();
  if (!userToken) {
    return {
      status: false,
      httpStatus: 503,
      message: 'PayHub gateway is not configured yet. Admin: set PAYHUB_KEY in server environment variables.'
    };
  }

  const parsedAmt = parseAndFormatInrAmount(input.amountInr);
  if (!parsedAmt.ok) {
    return { status: false, httpStatus: 400, message: parsedAmt.error };
  }

  let orderId = (input.order_id || '').trim();
  if (orderId) {
    if (!isValidPayhubOrderId(orderId)) {
      return {
        status: false,
        httpStatus: 400,
        message: 'order_id must be 4-64 characters using only letters, numbers, underscores (_), or hyphens (-).'
      };
    }
  } else {
    orderId = generatePayhubOrderId('2XE');
  }

  return await withOrderLock(orderId, async () => {
    const ledger = readLedger();
    let existing = ledger[orderId];
    if (!existing && hasServiceAccountConfigured()) {
      const remote = await getFirestoreDocAdmin(`payhubOrders/${orderId}`).catch(() => null);
      if (remote?.exists) {
        existing = remote.data as PayhubLedgerRecord;
      }
    }

    const eligibility = canCreateOrReopenPayhubOrder(existing, input.uid, parsedAmt.formatted);
    if (!eligibility.allowed) {
      return { status: false, httpStatus: 409, message: eligibility.error };
    }

    let redirectUrl: string;
    try {
      const envRedirect = (process.env.PAYHUB_REDIRECT_URL || '').trim();
      redirectUrl = buildSafeRedirectUrl(
        input.baseOrigin,
        orderId,
        envRedirect || input.customRedirectUrl
      );
    } catch (err: any) {
      return { status: false, httpStatus: 400, message: err?.message || 'Invalid redirect_url domain.' };
    }

    const rate =
      typeof input.inrToBdtRate === 'number' && Number.isFinite(input.inrToBdtRate) && input.inrToBdtRate > 0
        ? input.inrToBdtRate
        : DEFAULT_INR_TO_BDT_RATE;

    const computedBdt =
      typeof input.amountBdt === 'number' && Number.isFinite(input.amountBdt) && input.amountBdt > 0
        ? Math.round(input.amountBdt * 100) / 100
        : convertInrToBdt(parsedAmt.numeric, rate);

    let gatewayRes: any;
    try {
      gatewayRes = await postPayhubForm(PAYHUB_CREATE_ORDER_URL, {
        user_token: userToken,
        amount: parsedAmt.formatted,
        order_id: orderId,
        redirect_url: redirectUrl
      });
    } catch (err: any) {
      return {
        status: false,
        httpStatus: 502,
        message: err?.name === 'AbortError'
          ? 'PayHub payment gateway timed out. Please retry.'
          : err?.message || 'Could not reach PayHub gateway.'
      };
    }

    const isSuccess = gatewayRes?.status === true || gatewayRes?.status === 'true' || gatewayRes?.status === 1;
    const rawPaymentUrl = gatewayRes?.result?.payment_url || gatewayRes?.payment_url;
    const safePaymentUrl = validatePayhubPaymentUrl(rawPaymentUrl);

    if (!isSuccess || !safePaymentUrl) {
      return {
        status: false,
        httpStatus: 400,
        message:
          gatewayRes?.message ||
          gatewayRes?.result?.message ||
          'PayHub declined order creation. Confirm PAYHUB_KEY and Connected sites domain settings.'
      };
    }

    const now = new Date().toISOString();
    ledger[orderId] = {
      order_id: orderId,
      uid: input.uid,
      customerEmail: input.customerEmail,
      kind: input.kind,
      amountInr: parsedAmt.numeric,
      amountInrFormatted: parsedAmt.formatted,
      amountBdt: computedBdt,
      inrToBdtRate: rate,
      depositId: input.depositId || existing?.depositId,
      orderDocId: input.orderDocId || existing?.orderDocId,
      orderNumber: input.orderNumber || existing?.orderNumber,
      gameId: input.gameId || existing?.gameId,
      gameName: input.gameName || existing?.gameName,
      packageId: input.packageId || existing?.packageId,
      packageName: input.packageName || existing?.packageName,
      duration: input.duration || existing?.duration,
      quantity: input.quantity || existing?.quantity,
      txnStatus: 'PENDING',
      fulfilled: false,
      serverFulfilled: false,
      paymentUrl: safePaymentUrl,
      redirectUrl,
      createdAt: existing?.createdAt || now,
      updatedAt: now
    };
    writeLedger(ledger);
    if (hasServiceAccountConfigured()) {
      await patchFirestoreDocAdmin(`payhubOrders/${orderId}`, ledger[orderId]).catch(() => {});
    }

    return {
      status: true,
      httpStatus: 200,
      order_id: orderId,
      amountInr: parsedAmt.numeric,
      amountInrFormatted: parsedAmt.formatted,
      amountBdt: computedBdt,
      payment_url: safePaymentUrl,
      redirect_url: redirectUrl
    };
  });
}

export interface CheckPayhubStatusOutput {
  status: boolean;
  httpStatus: number;
  order_id: string;
  txnStatus: PayhubTxnStatus;
  verified: boolean;
  alreadyFulfilled: boolean;
  serverFulfilled: boolean;
  kind?: 'deposit' | 'order';
  amountInr?: number;
  amountBdt?: number;
  depositId?: string;
  orderDocId?: string;
  orderNumber?: string;
  deliveredKeys?: string[];
  newWalletBalance?: number;
  creditedAmount?: number;
  paymentUrl?: string;
  message?: string;
}

export async function checkPayhubOrderStatus(params: {
  order_id: string;
  uid: string;
  isAdmin?: boolean;
}): Promise<CheckPayhubStatusOutput> {
  const orderId = (params.order_id || '').trim();
  if (!isValidPayhubOrderId(orderId)) {
    return {
      status: false,
      httpStatus: 400,
      order_id: orderId,
      txnStatus: 'UNKNOWN',
      verified: false,
      alreadyFulfilled: false,
      serverFulfilled: false,
      message: 'Invalid PayHub order_id.'
    };
  }

  const userToken = getPayhubKey();
  if (!userToken) {
    return {
      status: false,
      httpStatus: 503,
      order_id: orderId,
      txnStatus: 'UNKNOWN',
      verified: false,
      alreadyFulfilled: false,
      serverFulfilled: false,
      message: 'PAYHUB_KEY is not configured on the server.'
    };
  }

  return await withOrderLock(orderId, async () => {
    const ledger = readLedger();
    let record = ledger[orderId];
    if (!record && hasServiceAccountConfigured()) {
      const remote = await getFirestoreDocAdmin(`payhubOrders/${orderId}`).catch(() => null);
      if (remote?.exists) {
        record = remote.data as PayhubLedgerRecord;
      }
    }

    if (record && record.uid && record.uid !== params.uid && !params.isAdmin) {
      return {
        status: false,
        httpStatus: 403,
        order_id: orderId,
        txnStatus: 'UNKNOWN',
        verified: false,
        alreadyFulfilled: false,
        serverFulfilled: false,
        message: 'You are not authorized to verify this payment order.'
      };
    }

    // Strict idempotency guard: never re-credit or double-deliver an already fulfilled order_id
    if (record?.fulfilled) {
      return {
        status: true,
        httpStatus: 200,
        order_id: orderId,
        txnStatus: 'SUCCESS',
        verified: true,
        alreadyFulfilled: true,
        serverFulfilled: record.serverFulfilled,
        kind: record.kind,
        amountInr: record.amountInr,
        amountBdt: record.amountBdt,
        depositId: record.depositId,
        orderDocId: record.orderDocId,
        orderNumber: record.orderNumber,
        deliveredKeys: record.deliveredKeys,
        paymentUrl: record.paymentUrl,
        message: 'Payment already verified and fulfilled (duplicate credit prevented).'
      };
    }

    let gatewayRes: any;
    try {
      gatewayRes = await postPayhubForm(PAYHUB_CHECK_STATUS_URL, {
        user_token: userToken,
        order_id: orderId
      });
    } catch (err: any) {
      return {
        status: false,
        httpStatus: 502,
        order_id: orderId,
        txnStatus: 'UNKNOWN',
        verified: false,
        alreadyFulfilled: false,
        serverFulfilled: false,
        message:
          err?.name === 'AbortError'
            ? 'PayHub status check timed out. Please retry.'
            : err?.message || 'Unable to contact PayHub status server.'
      };
    }

    const rawTxnStatus = gatewayRes?.result?.txnStatus ?? gatewayRes?.txnStatus;
    const txnStatus = normalizePayhubTxnStatus(rawTxnStatus);
    const now = new Date().toISOString();

    if (txnStatus === 'SUCCESS') {
      // Optional gateway amount sanity check when PayHub includes amount in result
      const reportedRawAmt = gatewayRes?.result?.amount ?? gatewayRes?.result?.txnAmount;
      if (record && reportedRawAmt !== undefined && reportedRawAmt !== null) {
        const reportedNum = Number(reportedRawAmt);
        if (Number.isFinite(reportedNum) && reportedNum + 0.01 < record.amountInr) {
          return {
            status: false,
            httpStatus: 400,
            order_id: orderId,
            txnStatus: 'FAILED',
            verified: false,
            alreadyFulfilled: false,
            serverFulfilled: false,
            message: 'Paid amount mismatch detected during server verification.'
          };
        }
      }

      let serverFulfilled = false;
      let deliveredKeys: string[] | undefined;
      let newWalletBalance: number | undefined;
      let creditedAmount: number | undefined;

      if (record && hasServiceAccountConfigured()) {
        try {
          if (record.kind === 'deposit') {
            const depRes = await fulfillDepositViaFirestoreAdmin({
              uid: record.uid,
              depositId: record.depositId,
              amountInr: record.amountInr,
              amountBdt: record.amountBdt,
              payhubOrderId: orderId
            });
            serverFulfilled = depRes.fulfilled;
            newWalletBalance = depRes.newBalance;
            creditedAmount = depRes.creditedAmount;
          } else if (record.kind === 'order') {
            const ordRes = await fulfillOrderViaFirestoreAdmin({
              uid: record.uid,
              orderDocId: record.orderDocId,
              gameId: record.gameId,
              packageId: record.packageId,
              duration: record.duration,
              quantity: record.quantity,
              amountInr: record.amountInr,
              amountBdt: record.amountBdt,
              payhubOrderId: orderId
            });
            serverFulfilled = ordRes.fulfilled;
            deliveredKeys = ordRes.deliveredKeys;
          }
        } catch (adminErr: any) {
          console.error('[PayHub Firestore Admin Fulfillment Error]:', adminErr?.message || adminErr);
        }
      }

      if (record) {
        ledger[orderId] = {
          ...record,
          txnStatus: 'SUCCESS',
          fulfilled: true,
          serverFulfilled,
          deliveredKeys: deliveredKeys || record.deliveredKeys,
          fulfilledAt: now,
          updatedAt: now
        };
        writeLedger(ledger);
        if (hasServiceAccountConfigured()) {
          await patchFirestoreDocAdmin(`payhubOrders/${orderId}`, ledger[orderId]).catch(() => {});
        }
      }

      return {
        status: true,
        httpStatus: 200,
        order_id: orderId,
        txnStatus: 'SUCCESS',
        verified: true,
        alreadyFulfilled: false,
        serverFulfilled,
        kind: record?.kind,
        amountInr: record?.amountInr,
        amountBdt: record?.amountBdt,
        depositId: record?.depositId,
        orderDocId: record?.orderDocId,
        orderNumber: record?.orderNumber,
        deliveredKeys,
        newWalletBalance,
        creditedAmount,
        message: serverFulfilled
          ? 'Payment verified via PayHub API and fulfilled atomically.'
          : 'Payment verified as SUCCESS via PayHub API.'
      };
    }

    // Handle PENDING, FAILED, EXPIRED cleanly without marking fulfilled
    if (record) {
      ledger[orderId] = {
        ...record,
        txnStatus,
        fulfilled: false,
        updatedAt: now
      };
      writeLedger(ledger);
      if (hasServiceAccountConfigured()) {
        await patchFirestoreDocAdmin(`payhubOrders/${orderId}`, ledger[orderId]).catch(() => {});
      }
    }

    return {
      status: true,
      httpStatus: 200,
      order_id: orderId,
      txnStatus,
      verified: false,
      alreadyFulfilled: false,
      serverFulfilled: false,
      kind: record?.kind,
      amountInr: record?.amountInr,
      amountBdt: record?.amountBdt,
      depositId: record?.depositId,
      orderDocId: record?.orderDocId,
      orderNumber: record?.orderNumber,
      paymentUrl: record?.paymentUrl,
      message:
        gatewayRes?.message ||
        (txnStatus === 'PENDING'
          ? 'Payment is still pending on UPI / Paytm. Refresh status after completing payment.'
          : txnStatus === 'EXPIRED'
          ? 'This PayHub payment link expired (~10 min limit). You can re-open checkout with the same order_id.'
          : txnStatus === 'FAILED'
          ? 'Payment failed or was cancelled. No balance or key was charged.'
          : 'Unable to confirm payment status yet.')
    };
  });
}
