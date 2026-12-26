import { format, parseISO } from "date-fns";
import type { StatusTone } from "@/components/ui/StatusBadge";
import { PayoutBlock, Statement, StatementStatus } from "./statements.types";

/** Like formatPKR but keeps the paisa, so it matches the bank transfer. */
export const formatAmount = (amount: number) =>
  `${amount < 0 ? "− " : ""}PKR ${Math.abs(amount).toLocaleString("en-PK", {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;

export const statementStatusLabelMap: Record<StatementStatus, string> = {
  PENDING: "Pending",
  HELD: "Held",
  PAID: "Paid",
  NOTHING_DUE: "Nothing due",
};

export const statementStatusToneMap: Record<StatementStatus, StatusTone> = {
  PENDING: "info",
  HELD: "warning",
  PAID: "success",
  NOTHING_DUE: "neutral",
};

const blockLabelMap: Record<PayoutBlock, string> = {
  SELLER_SUSPENDED: "an active seller account",
  TAX_ID_MISSING: "a verified NTN",
  BANK_NOT_VERIFIED: "a verified bank account",
};

/** "a verified NTN and a verified bank account" */
export const missingText = (blocks: PayoutBlock[]) => blocks.map((b) => blockLabelMap[b]).join(" and ");

/** "October 2026" */
export const monthLabel = (s: { month: string }) => format(parseISO(s.month), "MMMM yyyy");
/** "October" */
export const monthName = (s: { month: string }) => format(parseISO(s.month), "MMMM");

/** The oldest statement still to be paid: transfers pay the oldest month first. */
export const nextUnpaid = (statements: Statement[]) =>
  [...statements].sort((a, b) => a.month.localeCompare(b.month)).find((s) => s.due > 0);

/** Breakdown lines in the order they appear on the statement. */
export const breakdownLines = (s: Statement) => [
  { label: "Gross sales", amount: s.grossSales, deduct: false },
  { label: "Refunds", amount: s.refunds, deduct: true },
  { label: "Aariy commission", amount: s.commission, deduct: true },
  ...(s.serviceFee ? [{ label: "Service fee", amount: s.serviceFee, deduct: true }] : []),
  { label: "Tax", amount: s.tax, deduct: true },
];
