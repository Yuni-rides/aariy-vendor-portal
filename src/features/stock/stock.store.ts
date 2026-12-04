import { create } from "zustand";
import { AUTH_BYPASS } from "@/features/auth/auth.mock";
import { PRODUCTS_MOCK } from "@/features/products/products.mock";
import { stockApi } from "./stock.api";
import type { StockChange, StockItem, StockList, StockMeta, StockQuery, StockSaveResult, StockStatus, StockSummary } from "./stock.types";

type StockStore = {
  rows: StockItem[];
  meta: StockMeta;
  summary: StockSummary;
  defaultLowStockThreshold: number;
  loading: boolean;
  error: string | null;
  saving: boolean;

  fetchStock: (q: StockQuery) => Promise<void>;
  /** POST /seller/stock/bulk with the changed rows (absolute values). */
  saveStock: (changes: StockChange[], note?: string) => Promise<StockSaveResult>;
};

const errorOf = (e: any, fallback: string): string => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join(" ") : m ?? fallback;
};

/* ---------------- Test mode ---------------- */

const MOCK_THRESHOLD = 5;
const statusOf = (available: number, threshold: number | null): StockStatus =>
  available <= 0 ? "OUT" : available <= (threshold ?? MOCK_THRESHOLD) ? "LOW" : "IN_STOCK";

let mockRows: StockItem[] = PRODUCTS_MOCK.filter((p) => p.status === "APPROVED" || p.status === "SUBMITTED").flatMap((p) =>
  p.variants.map((v) => {
    const available = Math.max(0, v.stock - v.reserved);
    return {
      variantId: v.id,
      sku: v.sku,
      size: v.size || null,
      color: v.colour || null,
      product: { id: p.id, name: p.name, status: p.status },
      image: null,
      stockOnHand: v.stock,
      reserved: v.reserved,
      available,
      lowStockThreshold: null,
      status: statusOf(available, null),
      updatedAt: new Date().toISOString(),
    };
  }),
);

function mockList(q: StockQuery): StockList {
  const term = q.search?.trim().toLowerCase();
  const matched = mockRows.filter(
    (r) => !term || r.product.name.toLowerCase().includes(term) || r.sku.toLowerCase().includes(term),
  );
  const summary: StockSummary = {
    variants: matched.length,
    inStock: matched.filter((r) => r.status === "IN_STOCK").length,
    low: matched.filter((r) => r.status === "LOW").length,
    out: matched.filter((r) => r.status === "OUT").length,
    unitsOnHand: matched.reduce((n, r) => n + r.stockOnHand, 0),
    unitsReserved: matched.reduce((n, r) => n + r.reserved, 0),
  };
  const list = matched.filter((r) => !q.status || r.status === q.status);
  if (q.sort === "available_asc") list.sort((a, b) => a.available - b.available);
  if (q.sort === "available_desc") list.sort((a, b) => b.available - a.available);
  if (q.sort === "name") list.sort((a, b) => a.product.name.localeCompare(b.product.name));
  if (q.sort === "updated") list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return {
    rows: list.slice((q.page - 1) * q.limit, q.page * q.limit),
    meta: { page: q.page, limit: q.limit, total: list.length },
    summary,
    defaultLowStockThreshold: MOCK_THRESHOLD,
  };
}

/** Same rules as the API: all or nothing, errors name the line. */
function mockSave(changes: StockChange[]): string {
  changes.forEach((c, i) => {
    const row = mockRows.find((r) => r.variantId === c.variantId);
    if (!row) throw { response: { data: { message: `Line ${i + 1}: variant not found` } } };
    if (c.value < 0) throw { response: { data: { message: `Line ${i + 1}: stock cannot be negative` } } };
    if (c.value < row.reserved)
      throw {
        response: {
          status: 422,
          data: { message: `Line ${i + 1}: Stock cannot go below zero or below units already reserved by open orders` },
        },
      };
  });
  const byId = new Map(changes.map((c) => [c.variantId, c.value]));
  mockRows = mockRows.map((r) => {
    if (!byId.has(r.variantId)) return r;
    const stockOnHand = byId.get(r.variantId)!;
    const available = Math.max(0, stockOnHand - r.reserved);
    return { ...r, stockOnHand, available, status: statusOf(available, r.lowStockThreshold), updatedAt: new Date().toISOString() };
  });
  return `Stock updated for ${changes.length} variant${changes.length > 1 ? "s" : ""}`;
}

/* ---------------- Store ---------------- */

const EMPTY_SUMMARY: StockSummary = { variants: 0, inStock: 0, low: 0, out: 0, unitsOnHand: 0, unitsReserved: 0 };

/** Only the newest list request may write its answer. */
let listRequest = 0;

export const useStockStore = create<StockStore>((set) => ({
  rows: [],
  meta: { page: 1, limit: 50, total: 0 },
  summary: EMPTY_SUMMARY,
  defaultLowStockThreshold: MOCK_THRESHOLD,
  loading: false,
  error: null,
  saving: false,

  fetchStock: async (q) => {
    const req = ++listRequest;
    set({ loading: true, error: null });
    try {
      const res = AUTH_BYPASS ? mockList(q) : await stockApi.list(q);
      if (req !== listRequest) return;
      set({
        rows: res.rows,
        meta: res.meta,
        summary: res.summary,
        defaultLowStockThreshold: res.defaultLowStockThreshold,
        loading: false,
      });
    } catch (e) {
      if (req === listRequest) set({ loading: false, error: errorOf(e, "Could not load stock.") });
    }
  },

  saveStock: async (changes, note) => {
    if (!changes.length) return { success: false, message: "Nothing changed." };
    if (changes.length > 200) return { success: false, message: "Save at most 200 variants at a time." };
    set({ saving: true });
    try {
      let message: string;
      if (AUTH_BYPASS) message = mockSave(changes);
      else {
        const res = await stockApi.bulk(changes, note);
        if (!res.status) throw { response: { data: { message: res.message } } };
        message = res.message || `Stock updated for ${changes.length} variants`;
      }
      return { success: true, message };
    } catch (e) {
      const message = errorOf(e, "Could not save stock.");
      // "Line 2: ..." points at the second item sent.
      const line = Number(/line\s+(\d+)/i.exec(message)?.[1]);
      return { success: false, message, badVariantId: line ? changes[line - 1]?.variantId : undefined };
    } finally {
      set({ saving: false });
    }
  },
}));
