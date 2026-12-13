import type { StatusTone } from "@/components/ui/StatusBadge";
import type { ReturnStatus, ReturnTab } from "./returns.types";

export const returnStatusLabelMap: Record<ReturnStatus, string> = {
  REQUESTED: "Requested",
  AWAITING_SELLER_RESPONSE: "Needs response",
  AWAITING_HUB_CHECK: "Awaiting hub check",
  AWAITING_DECISION: "Awaiting decision",
  APPROVED_FULL: "Approved",
  APPROVED_PARTIAL: "Partly approved",
  REJECTED: "Rejected",
  REFUNDED: "Refunded",
  CLOSED: "Closed",
  CANCELLED: "Cancelled",
};

export const returnStatusToneMap: Record<ReturnStatus, StatusTone> = {
  REQUESTED: "info",
  AWAITING_SELLER_RESPONSE: "warning",
  AWAITING_HUB_CHECK: "info",
  AWAITING_DECISION: "info",
  APPROVED_FULL: "success",
  APPROVED_PARTIAL: "success",
  REJECTED: "danger",
  REFUNDED: "success",
  CLOSED: "neutral",
  CANCELLED: "neutral",
};

export const reasonLabel = (r: string) =>
  ({ WRONG_SIZE: "Wrong size", DAMAGED: "Damaged", NOT_AS_DESCRIBED: "Not as described", OTHER: "Other" })[r] ?? r;

/** Who wrote a message. */
export const authorLabel = (from: string) =>
  from === "BUYER" ? "Buyer" : from === "SELLER_MEMBER" ? "You" : from === "STAFF" || from === "SYSTEM" ? "Aariy" : from;

/** The API filters one status at a time; tabs with several are one call per status. */
export const TAB_STATUSES: Record<ReturnTab, ReturnStatus[]> = {
  NEEDS_RESPONSE: ["AWAITING_SELLER_RESPONSE"],
  OPEN: ["REQUESTED", "AWAITING_HUB_CHECK", "AWAITING_DECISION"],
  APPROVED: ["APPROVED_FULL", "APPROVED_PARTIAL", "REFUNDED"],
  CLOSED: ["REJECTED", "CLOSED", "CANCELLED"],
};

export const RETURN_TABS: { value: ReturnTab; label: string; showCount?: boolean }[] = [
  { value: "NEEDS_RESPONSE", label: "Needs response", showCount: true },
  { value: "OPEN", label: "Open" },
  { value: "APPROVED", label: "Approved" },
  { value: "CLOSED", label: "Closed" },
];

export const tabForReturnStatus = (s: ReturnStatus): ReturnTab =>
  (Object.keys(TAB_STATUSES) as ReturnTab[]).find((t) => TAB_STATUSES[t].includes(s)) ?? "OPEN";

/** "Add back to stock" shows on these only (else 422). */
export const RESTOCK_STATUSES: ReturnStatus[] = ["APPROVED_FULL", "APPROVED_PARTIAL", "REFUNDED", "CLOSED"];

/** "Respond by" turns red within this many hours. */
const DUE_SOON_HOURS = 48;
export const isDueSoon = (iso: string | null) =>
  !!iso && new Date(iso).getTime() - Date.now() < DUE_SOON_HOURS * 3_600_000;

export const MAX_EVIDENCE = 5;
export const RESPONSE_MIN = 2;
export const RESPONSE_MAX = 4000;
