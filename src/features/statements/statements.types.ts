/** NOTHING_DUE: refunds and fees took the whole month, so there is nothing to transfer. */
export type StatementStatus = "PENDING" | "HELD" | "PAID" | "NOTHING_DUE";

/** What still stops payouts (from the API). */
export type PayoutBlock = "SELLER_SUSPENDED" | "TAX_ID_MISSING" | "BANK_NOT_VERIFIED";

/** Money in PKR, as Aariy worked it out; the portal never recalculates it. */
export type StatementTotals = {
  grossSales: number;
  refunds: number;
  commission: number;
  serviceFee: number;
  tax: number;
  netPayout: number;
};

/** A monthly statement Aariy has issued. */
export type Statement = StatementTotals & {
  id: string;
  /** First day of the month, e.g. "2026-10-01". */
  month: string;
  /** Orders delivered in the month. */
  orderCount: number;
  status: StatementStatus;
  /** What is still to be paid of it (less than netPayout after a part payment). */
  due: number;
  issuedAt: string;
  hasPdf: boolean;
  /** Once paid: the day and bank reference of the transfer that completed it. */
  paidOn: string | null;
  paymentReference: string | null;
};

export type PayoutState = {
  /** What Aariy owes today, including this month's deliveries. */
  balance: number;
  blockedBy: PayoutBlock[];
};

export type StatementList = { statements: Statement[]; payout: PayoutState };

/** The month so far; it can still change. */
export type MonthSoFar = StatementTotals & { month: string };
