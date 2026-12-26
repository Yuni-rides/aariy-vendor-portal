import { create } from "zustand";
import { AUTH_BYPASS } from "@/features/auth/auth.mock";
import { stockApi } from "@/features/stock/stock.api";
import { statementsApi } from "@/features/statements/statements.api";
import { DashboardData, StockAlerts } from "./dashboard.types";

const ALERTS_SHOWN = 5;

type DashboardStore = {
  loading: boolean;
  error: string | null;
  data: DashboardData | null;

  /** Only asks for what this person may open. */
  fetchDashboard: (can: { stock: boolean; statements: boolean }) => Promise<void>;
};

const stockAlerts = async (): Promise<StockAlerts> => {
  const { rows, summary } = await stockApi.list({ page: 1, limit: ALERTS_SHOWN, sort: "available_asc" });
  return { count: summary.low + summary.out, items: rows.filter((r) => r.status !== "IN_STOCK") };
};

export const useDashboardStore = create<DashboardStore>((set) => ({
  loading: false,
  error: null,
  data: null,

  fetchDashboard: async (can) => {
    // Test mode has no server to read these from.
    if (AUTH_BYPASS) return set({ data: { stock: null, month: null } });
    set({ loading: true, error: null });
    try {
      const [stock, month] = await Promise.all([
        can.stock ? stockAlerts() : null,
        can.statements ? statementsApi.monthSoFar() : null,
      ]);
      set({ data: { stock, month }, loading: false });
    } catch (e: any) {
      set({ error: e?.response?.data?.message ?? "Could not load the dashboard.", loading: false });
    }
  },
}));
