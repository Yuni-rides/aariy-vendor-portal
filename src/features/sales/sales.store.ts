import { create } from "zustand";
import { AUTH_BYPASS } from "@/features/auth/auth.mock";
import { salesApi } from "./sales.api";
import { errorOf } from "./sales.helpers";
import type { AariySale, OwnSale, Paged, SaleInput, SaleResult } from "./sales.types";

export const PAGE_SIZE = 10;

type ListState<T> = Paged<T> & { page: number; loading: boolean; error: string | null };

type SalesStore = {
  own: ListState<OwnSale>;
  aariy: ListState<AariySale>;
  saving: boolean;

  fetchOwn: (page?: number) => Promise<void>;
  fetchAariy: (page?: number) => Promise<void>;
  saveSale: (id: string | null, input: SaleInput) => Promise<SaleResult>;
  setActive: (id: string, isActive: boolean) => Promise<SaleResult>;
  deleteSale: (id: string) => Promise<SaleResult>;
  applyTo: (id: string) => Promise<SaleResult>;
  leave: (id: string) => Promise<SaleResult>;
};

const EMPTY = { rows: [], total: 0, page: 1, loading: false, error: null };

/** Only the newest request of each list may write its answer. */
const newest = { own: 0, aariy: 0 };

export const useSalesStore = create<SalesStore>((set, get) => {
  const load = async <K extends "own" | "aariy">(
    key: K,
    page: number,
    call: (page: number, limit: number) => Promise<Paged<unknown>>,
  ): Promise<void> => {
    // Test mode has no server to read sales from.
    if (AUTH_BYPASS) return;
    const patch = (p: object) => set((s) => ({ [key]: { ...s[key], ...p } }) as Partial<SalesStore>);
    const req = ++newest[key];
    patch({ loading: true, error: null, page });
    try {
      const { rows, total } = await call(page, PAGE_SIZE);
      if (req !== newest[key]) return;
      // The last row of the last page is gone: show the page before it.
      if (!rows.length && total > 0 && page > 1) return load(key, Math.ceil(total / PAGE_SIZE), call);
      patch({ rows, total, loading: false });
    } catch (e) {
      if (req === newest[key]) patch({ loading: false, error: errorOf(e, "Could not load sales.") });
    }
  };

  const change = async (call: () => Promise<unknown>, done: string, reload: () => Promise<void>): Promise<SaleResult> => {
    if (AUTH_BYPASS) return { success: false, message: "Sales need the server; test mode has none." };
    set({ saving: true });
    try {
      await call();
      await reload();
      return { success: true, message: done };
    } catch (e) {
      return { success: false, message: errorOf(e, "Could not save. Try again.") };
    } finally {
      set({ saving: false });
    }
  };

  const reloadOwn = () => get().fetchOwn(get().own.page);
  const reloadAariy = () => get().fetchAariy(get().aariy.page);

  return {
    own: EMPTY,
    aariy: EMPTY,
    saving: false,

    fetchOwn: (page = 1) => load("own", page, salesApi.own),
    fetchAariy: (page = 1) => load("aariy", page, salesApi.aariy),

    saveSale: (id, input) =>
      change(() => (id ? salesApi.update(id, input) : salesApi.create(input)), "Sale saved", reloadOwn),
    setActive: (id, isActive) =>
      change(() => salesApi.update(id, { isActive }), isActive ? "Sale is on" : "Sale is off", reloadOwn),
    deleteSale: (id) => change(() => salesApi.remove(id), "Sale deleted", reloadOwn),
    applyTo: (id) => change(() => salesApi.apply(id), "You are in the sale", reloadAariy),
    leave: (id) => change(() => salesApi.leave(id), "You left the sale", reloadAariy),
  };
});
