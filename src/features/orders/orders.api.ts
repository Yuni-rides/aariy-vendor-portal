import { http } from "@/shared/api/http";
import type {
  DispatchInput,
  OrderDetail,
  OrderEvent,
  OrderLine,
  OrderMeta,
  OrderRow,
  Shipment,
  SubOrderStatus,
} from "./orders.types";

/**
 * Orders screen APIs (permission ORDERS). The seller sees only its own sub-orders.
 *
 *   GET  /seller/orders?status&page&limit     one status per call, earliest dueDispatch first
 *   GET  /seller/orders/:n                    detail (full address only after accepting)
 *   POST /seller/orders/:n/accept             { dispatchDate }            → ACCEPTED
 *   POST /seller/orders/:n/reject             { reason } (5–1000)         → REJECTED_BY_SELLER
 *   POST /seller/orders/:n/dispatch           { courierCode, trackingNumber? } → SHIPPED / AWAITING_LABEL
 *   POST /seller/orders/:n/tracking           { courierCode, trackingNumber }  → SHIPPED
 */

type ApiResult<T> = { status: boolean; code?: string; message: string; data?: T };
export type ActionAnswer = { message: string };

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
const day = (v: unknown) => (typeof v === "string" ? v.slice(0, 10) : "");

const rowFrom = (r: any): OrderRow => ({
  subOrderNumber: String(r?.subOrderNumber ?? ""),
  status: r?.status,
  items: num(r?.items),
  amountMinor: num(r?.amountMinor),
  currency: r?.currency ?? "PKR",
  dueDispatch: day(r?.dueDispatch),
  placedAt: r?.placedAt ?? "",
  destination: r?.destination ?? "PK",
});

const lineFrom = (l: any): OrderLine => ({
  name: l?.name ?? "",
  sku: l?.sku ?? "",
  size: l?.size ?? null,
  color: l?.color ?? null,
  quantity: num(l?.quantity),
  unitPriceMinor: num(l?.unitPriceMinor),
  commissionRateBps: num(l?.commissionRateBps),
});

const detailFrom = (d: any): OrderDetail => ({
  subOrderNumber: String(d?.subOrderNumber ?? ""),
  status: d?.status,
  dueDispatch: day(d?.dueDispatch),
  sellerDispatchDate: d?.sellerDispatchDate ? day(d.sellerDispatchDate) : null,
  lines: Array.isArray(d?.lines) ? d.lines.map(lineFrom) : [],
  totals: { itemsMinor: num(d?.totals?.itemsMinor), currency: d?.totals?.currency ?? "PKR" },
  shipTo: { city: null, region: null, country: null, ...(d?.shipTo ?? {}) },
  shipments: Array.isArray(d?.shipments) ? (d.shipments as Shipment[]) : [],
  events: Array.isArray(d?.events) ? (d.events as OrderEvent[]) : [],
});

/** Envelope with status false → thrown like an HTTP error, so callers handle one shape. */
const unwrap = <T>(res: ApiResult<T>): T => {
  if (!res.status) throw { response: { data: { message: res.message } } };
  return res.data as T;
};

export const ordersApi = {
  list: async (q: { status?: SubOrderStatus; page: number; limit: number }) => {
    const res = await http.get<ApiResult<{ data: any[]; meta: OrderMeta }>>("/seller/orders", { params: q });
    const data = unwrap(res.data);
    return {
      rows: (data?.data ?? []).map(rowFrom),
      meta: { page: num(data?.meta?.page) || q.page, limit: num(data?.meta?.limit) || q.limit, total: num(data?.meta?.total) },
    };
  },

  get: async (n: string) =>
    detailFrom(unwrap((await http.get<ApiResult<any>>(`/seller/orders/${encodeURIComponent(n)}`)).data)),

  accept: async (n: string, dispatchDate: string): Promise<ActionAnswer> => {
    const res = (await http.post<ApiResult<unknown>>(`/seller/orders/${encodeURIComponent(n)}/accept`, { dispatchDate })).data;
    unwrap(res);
    return { message: res.message };
  },

  reject: async (n: string, reason: string): Promise<ActionAnswer> => {
    const res = (await http.post<ApiResult<unknown>>(`/seller/orders/${encodeURIComponent(n)}/reject`, { reason })).data;
    unwrap(res);
    return { message: res.message };
  },

  dispatch: async (n: string, input: DispatchInput): Promise<ActionAnswer & { status?: SubOrderStatus }> => {
    const body = { courierCode: input.courierCode, ...(input.trackingNumber ? { trackingNumber: input.trackingNumber } : {}) };
    const res = (await http.post<ApiResult<{ status?: SubOrderStatus }>>(`/seller/orders/${encodeURIComponent(n)}/dispatch`, body)).data;
    const data = unwrap(res);
    return { message: res.message, status: data?.status };
  },

  addTracking: async (n: string, input: Required<DispatchInput>): Promise<ActionAnswer> => {
    const res = (await http.post<ApiResult<unknown>>(`/seller/orders/${encodeURIComponent(n)}/tracking`, input)).data;
    unwrap(res);
    return { message: res.message };
  },
};
