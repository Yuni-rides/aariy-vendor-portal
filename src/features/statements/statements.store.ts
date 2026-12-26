import { create } from "zustand";
import { AUTH_BYPASS } from "@/features/auth/auth.mock";
import { statementsApi } from "./statements.api";
import { PayoutState, Statement } from "./statements.types";

type StatementsStore = {
  loading: boolean;
  error: string | null;
  loaded: boolean;
  /** Newest month first. */
  statements: Statement[];
  payout: PayoutState;

  fetchStatements: () => Promise<void>;
};

export const useStatementsStore = create<StatementsStore>((set) => ({
  loading: false,
  error: null,
  loaded: false,
  statements: [],
  payout: { balance: 0, blockedBy: [] },

  fetchStatements: async () => {
    // Test mode has no server to read statements from.
    if (AUTH_BYPASS) return set({ loaded: true });
    set({ loading: true, error: null });
    try {
      const { statements, payout } = await statementsApi.list();
      set({ statements, payout, loading: false, loaded: true });
    } catch (e: any) {
      set({ error: e?.response?.data?.message ?? "Could not load your statements.", loading: false });
    }
  },
}));
