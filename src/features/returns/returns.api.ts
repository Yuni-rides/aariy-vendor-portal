import { http } from "@/shared/api/http";
import type { ReturnDetail, ReturnMeta, ReturnRow, ReturnStatus } from "./returns.types";

/**
 * Returns screen APIs (permission RETURNS).
 *
 *   GET  /seller/returns?status&page&limit     one status per call, newest first
 *   GET  /seller/returns/:caseNumber           reason, items, messages and buyer photos
 *   POST /seller/returns/:caseNumber/respond   { body (2–4000), fileIds? (≤5, purpose RETURN_EVIDENCE) }
 *   POST /seller/returns/:caseNumber/restock   { items? }: {} adds back every approved piece
 */

type ApiResult<T> = { status: boolean; code?: string; message: string; data?: T };

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

const unwrap = <T>(res: ApiResult<T>): T => {
  if (!res.status) throw { response: { data: { message: res.message } } };
  return res.data as T;
};

const rowFrom = (r: any): ReturnRow => ({
  caseNumber: String(r?.caseNumber ?? ""),
  subOrderNumber: r?.subOrderNumber ?? "",
  status: r?.status,
  reason: r?.reason ?? "OTHER",
  responseDueAt: r?.responseDueAt ?? null,
  items: arr<any>(r?.items).map((i) => ({ name: i?.name ?? "", size: i?.size ?? null, quantity: num(i?.quantity) })),
});

const detailFrom = (d: any): ReturnDetail => ({
  caseNumber: String(d?.caseNumber ?? ""),
  subOrderNumber: d?.subOrderNumber ?? "",
  status: d?.status,
  reason: d?.reason ?? "OTHER",
  details: d?.details ?? null,
  requestedAt: d?.requestedAt ?? "",
  responseDueAt: d?.responseDueAt ?? null,
  respondedAt: d?.respondedAt ?? null,
  canRespond: !!d?.canRespond,
  decision: d?.decision ?? null,
  items: arr<any>(d?.items).map((i) => ({
    orderLineId: i?.orderLineId ?? "",
    name: i?.name ?? "",
    size: i?.size ?? null,
    color: i?.color ?? null,
    quantity: num(i?.quantity),
    unitPriceMinor: num(i?.unitPriceMinor),
  })),
  messages: arr<any>(d?.messages).map((m) => ({
    from: m?.from ?? "",
    body: m?.body ?? null,
    at: m?.at ?? "",
    attachments: arr<any>(m?.attachments).filter((a) => a?.url),
  })),
});

export const returnsApi = {
  list: async (q: { status?: ReturnStatus; page: number; limit: number }) => {
    const data = unwrap((await http.get<ApiResult<{ data: any[]; meta: ReturnMeta }>>("/seller/returns", { params: q })).data);
    return {
      rows: arr<any>(data?.data).map(rowFrom),
      meta: { page: num(data?.meta?.page) || q.page, limit: num(data?.meta?.limit) || q.limit, total: num(data?.meta?.total) },
    };
  },

  get: async (caseNumber: string) =>
    detailFrom(unwrap((await http.get<ApiResult<any>>(`/seller/returns/${encodeURIComponent(caseNumber)}`)).data)),

  respond: async (caseNumber: string, body: string, fileIds: string[]) => {
    const res = (
      await http.post<ApiResult<unknown>>(`/seller/returns/${encodeURIComponent(caseNumber)}/respond`, {
        body,
        ...(fileIds.length ? { fileIds } : {}),
      })
    ).data;
    unwrap(res);
    return res.message;
  },

  restock: async (caseNumber: string) => {
    const res = (await http.post<ApiResult<{ restocked?: unknown[] }>>(`/seller/returns/${encodeURIComponent(caseNumber)}/restock`, {}))
      .data;
    const data = unwrap(res);
    return { message: res.message, pieces: arr<{ quantity?: number }>(data?.restocked).reduce((n, r) => n + num(r?.quantity), 0) };
  },
};
