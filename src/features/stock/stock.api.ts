import { http } from "@/shared/api/http";
import { fileUrl } from "@/shared/lib/file-url";
import type { StockItem, StockList, StockQuery, StockStatus, StockSummary } from "./stock.types";

/**
 * Stock screen APIs (permission STOCK). Stock changes go live at once; no review.
 *
 *   GET  /seller/stock          table, filters, search and the summary cards
 *   POST /seller/stock/bulk     "Save changes": only the changed rows, mode "absolute".
 *                               All or nothing; errors name the line ("Line 2: ...").
 */

type ApiResult<T> = { status: boolean; code?: string; message: string; data?: T };

const num = (v: unknown, fallback = 0) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || fallback);
const STATUSES: StockStatus[] = ["IN_STOCK", "LOW", "OUT"];

const itemFrom = (r: any): StockItem => {
  const stockOnHand = num(r?.stockOnHand);
  const reserved = num(r?.reserved);
  return {
    variantId: String(r?.variantId ?? r?.id ?? ""),
    sku: r?.sku ?? "",
    size: r?.size ?? r?.options?.size ?? null,
    color: r?.color ?? r?.colour ?? r?.options?.color ?? null,
    product: { id: r?.product?.id ?? "", name: r?.product?.name ?? "", status: r?.product?.status ?? "" },
    image: fileUrl(r?.image),
    stockOnHand,
    reserved,
    available: r?.available != null ? num(r.available) : Math.max(0, stockOnHand - reserved),
    lowStockThreshold: r?.lowStockThreshold ?? null,
    status: STATUSES.includes(r?.status) ? r.status : "IN_STOCK",
    updatedAt: r?.updatedAt ?? "",
  };
};

const EMPTY_SUMMARY: StockSummary = { variants: 0, inStock: 0, low: 0, out: 0, unitsOnHand: 0, unitsReserved: 0 };

export const stockApi = {
  list: async (q: StockQuery): Promise<StockList> => {
    const params: Record<string, string | number> = { page: q.page, limit: q.limit };
    if (q.search) params.search = q.search;
    if (q.status) params.status = q.status;
    if (q.sort) params.sort = q.sort;
    if (q.productId) params.productId = q.productId;
    if (q.categoryId) params.categoryId = q.categoryId;
    const res = await http.get<ApiResult<any>>("/seller/stock", { params });
    if (!res.data?.status) throw { response: { data: { message: res.data?.message ?? "Could not load stock." } } };
    const d = res.data.data ?? {};
    const rows: StockItem[] = (Array.isArray(d.data) ? d.data : []).map(itemFrom);
    return {
      rows,
      meta: { page: num(d.meta?.page, q.page), limit: num(d.meta?.limit, q.limit), total: num(d.meta?.total, rows.length) },
      summary: { ...EMPTY_SUMMARY, ...(d.summary ?? {}) },
      defaultLowStockThreshold: num(d.defaultLowStockThreshold, 5),
    };
  },

  bulk: async (items: { variantId: string; value: number }[], note?: string) => {
    const body = {
      items: items.map((i) => ({ variantId: i.variantId, mode: "absolute" as const, value: i.value })),
      ...(note?.trim() ? { note: note.trim() } : {}),
    };
    const res = await http.post<ApiResult<{ updated: number }>>("/seller/stock/bulk", body);
    return res.data;
  },
};
