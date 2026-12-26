import type { MonthSoFar } from "@/features/statements/statements.types";
import type { StockItem } from "@/features/stock/stock.types";

export type StockAlerts = {
  /** Variants that are low or sold out, same count as the Stock page. */
  count: number;
  /** The first few, lowest first. */
  items: StockItem[];
};

/** null = this person's role or plan has no Stock / Statements. */
export type DashboardData = {
  stock: StockAlerts | null;
  month: MonthSoFar | null;
};
