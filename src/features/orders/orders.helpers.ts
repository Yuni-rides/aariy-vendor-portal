import { format, parseISO } from "date-fns";
import type { StatusTone } from "@/components/ui/StatusBadge";
import { OrderDetail, OrderTab, SubOrderStatus } from "./orders.types";

export const orderStatusLabelMap: Record<SubOrderStatus, string> = {
  PENDING_ACCEPTANCE: "New",
  ACCEPTED: "To pack",
  REJECTED_BY_SELLER: "Rejected",
  AT_HUB: "At Aariy hub",
  QC_FAILED: "QC failed",
  READY_TO_SHIP: "Ready to ship",
  AWAITING_LABEL: "Awaiting tracking",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  DELIVERY_FAILED: "Delivery failed",
  RETURNED_TO_ORIGIN: "Returned to you",
  CANCELLED: "Cancelled",
  COMPLETED: "Completed",
};

export const orderStatusToneMap: Record<SubOrderStatus, StatusTone> = {
  PENDING_ACCEPTANCE: "info",
  ACCEPTED: "warning",
  REJECTED_BY_SELLER: "danger",
  AT_HUB: "info",
  QC_FAILED: "danger",
  READY_TO_SHIP: "info",
  AWAITING_LABEL: "warning",
  SHIPPED: "success",
  DELIVERED: "success",
  DELIVERY_FAILED: "danger",
  RETURNED_TO_ORIGIN: "danger",
  CANCELLED: "danger",
  COMPLETED: "success",
};

/** The API filters one status at a time; tabs with several are one call per status. */
export const TAB_STATUSES: Record<OrderTab, SubOrderStatus[]> = {
  NEW: ["PENDING_ACCEPTANCE"],
  TO_PACK: ["ACCEPTED"],
  SHIPPED: ["AWAITING_LABEL", "SHIPPED", "AT_HUB", "READY_TO_SHIP"],
  DELIVERED: ["DELIVERED", "COMPLETED"],
  CANCELLED: ["REJECTED_BY_SELLER", "CANCELLED", "QC_FAILED", "DELIVERY_FAILED", "RETURNED_TO_ORIGIN"],
};

export const ORDER_TABS: { value: OrderTab; label: string; showCount?: boolean }[] = [
  { value: "NEW", label: "New", showCount: true },
  { value: "TO_PACK", label: "To pack", showCount: true },
  { value: "SHIPPED", label: "Shipped" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "CANCELLED", label: "Cancelled" },
];

export const tabForStatus = (status: SubOrderStatus): OrderTab =>
  (Object.keys(TAB_STATUSES) as OrderTab[]).find((t) => TAB_STATUSES[t].includes(status)) ?? "NEW";

/** 500000, "PKR" → "PKR 5,000". */
export const formatMoney = (minor: number, currency = "PKR") =>
  `${currency || "PKR"} ${(minor / 100).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;

/** "12 Nov" */
export const formatShortDate = (iso: string) => format(parseISO(iso), "dd MMM");
/** "12 Nov 2026" */
export const formatLongDate = (iso: string) => format(parseISO(iso), "dd MMM yyyy");
/** "12 Nov 2026, 3:40 pm" */
export const formatDateTime = (iso: string) => format(parseISO(iso), "dd MMM yyyy, h:mm a");

/** Today in the browser's time zone (YYYY-MM-DD), for date inputs. */
export const todayIso = () => format(new Date(), "yyyy-MM-dd");

/** Aariy commission: Σ unitPrice × qty × bps / 10000, and the rate in percent. */
export function commissionOf(o: OrderDetail): { amountMinor: number; percent: string } {
  const amountMinor = Math.round(
    o.lines.reduce((n, l) => n + (l.unitPriceMinor * l.quantity * l.commissionRateBps) / 10000, 0),
  );
  const rates = Array.from(new Set(o.lines.map((l) => l.commissionRateBps / 100)));
  return { amountMinor, percent: rates.length === 1 ? `${rates[0]}%` : rates.map((r) => `${r}%`).join(" / ") };
}

/** No couriers API yet: PK orders go with PKCOURIER, US orders with XBORDER. */
export const courierFor = (country?: string | null) => (country === "US" ? "XBORDER" : "PKCOURIER");
export const courierLabel = (code: string) =>
  code === "XBORDER" ? "Cross-border courier (XBORDER)" : code === "PKCOURIER" ? "Pakistan courier (PKCOURIER)" : code;

export const TRACKING_RE = /^[A-Za-z0-9-]{4,64}$/;
export const trackingError = (v: string, required: boolean): string | undefined => {
  const t = v.trim();
  if (!t) return required ? "Enter the tracking number." : undefined;
  return TRACKING_RE.test(t) ? undefined : "4 to 64 letters, numbers or dashes.";
};

export const REJECT_MIN = 5;
export const REJECT_MAX = 1000;
