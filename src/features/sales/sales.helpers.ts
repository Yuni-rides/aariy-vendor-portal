import type { StatusTone } from "@/components/ui/StatusBadge";
import type { OwnSale, SaleState } from "./sales.types";

export const MIN_DISCOUNT = 1;
export const MAX_DISCOUNT = 90;

export const saleStateMap: Record<SaleState, { label: string; tone: StatusTone }> = {
  LIVE: { label: "Running", tone: "success" },
  UPCOMING: { label: "Coming up", tone: "info" },
  ENDED: { label: "Ended", tone: "neutral" },
  OFF: { label: "Off", tone: "neutral" },
};

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

/** Value for <input type="datetime-local">, in the browser's own time. */
export const toDateTimeLocal = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export const productsText = (n: number) => `${n} live ${n === 1 ? "product" : "products"}`;

export const coversText = (s: OwnSale) =>
  s.appliesTo === "ALL" ? `All products (${s.products} live)` : productsText(s.products);

export const errorOf = (e: any, fallback: string): string => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join(" ") : (m ?? fallback);
};
