import { http } from "@/shared/api/http";
import { fileUrl } from "@/shared/lib/file-url";
import type {
  AariySale,
  OwnSale,
  Paged,
  PickedProduct,
  SaleInput,
  SellerNotification,
} from "./sales.types";

/**
 * Sales screen and the bell (permission PRODUCTS).
 *
 *   GET    /seller/sales?type=OWN|AARIY      the vendor's sales / Aariy sales to apply to
 *   GET    /seller/sales/:id                 with pickedProducts, for the form
 *   POST   /seller/sales                     PATCH and DELETE /seller/sales/:id
 *   POST   /seller/sales/:id/apply           join an Aariy sale (DELETE leaves it)
 *   GET    /seller/notifications             POST /seller/notifications/read
 */

type ApiResult<T> = { status: boolean; message: string; data?: T };

const unwrap = <T>(res: { data: ApiResult<T> }): T => {
  if (!res.data?.status) throw { response: { data: res.data } };
  return res.data.data as T;
};

const pagedFrom = <T>(d: any, row: (r: any) => T): Paged<T> => {
  const rows = (Array.isArray(d?.data) ? d.data : []).map(row);
  return { rows, total: Number(d?.meta?.total ?? rows.length) };
};

const baseFrom = (r: any) => ({
  id: r.id as string,
  name: r.name ?? "",
  description: r.description ?? null,
  discountPercent: Number(r.discountPercent ?? 0),
  startsAt: r.startsAt,
  endsAt: r.endsAt,
  state: r.state,
  products: Number(r.products ?? 0),
});

const ownFrom = (r: any): OwnSale => ({ ...baseFrom(r), appliesTo: r.appliesTo, isActive: !!r.isActive });

const aariyFrom = (r: any): AariySale => ({
  ...baseFrom(r),
  image: fileUrl(r.image),
  joined: !!r.joined,
  canApply: !!r.canApply,
});

const pickFrom = (r: any): PickedProduct => ({ id: r.id, name: r.name ?? "", image: fileUrl(r.image) });

const list = async (type: "OWN" | "AARIY", page: number, limit: number) =>
  unwrap<any>(await http.get("/seller/sales", { params: { type, page, limit } }));

export const salesApi = {
  own: async (page: number, limit: number) => pagedFrom(await list("OWN", page, limit), ownFrom),
  aariy: async (page: number, limit: number) => pagedFrom(await list("AARIY", page, limit), aariyFrom),

  detail: async (id: string) => {
    const d = unwrap<any>(await http.get(`/seller/sales/${id}`));
    return { sale: ownFrom(d), picked: (d.pickedProducts ?? []).map(pickFrom) as PickedProduct[] };
  },
  create: async (body: SaleInput) => unwrap(await http.post<ApiResult<unknown>>("/seller/sales", body)),
  update: async (id: string, body: Partial<SaleInput> & { isActive?: boolean }) =>
    unwrap(await http.patch<ApiResult<unknown>>(`/seller/sales/${id}`, body)),
  remove: async (id: string) => unwrap(await http.delete<ApiResult<unknown>>(`/seller/sales/${id}`)),
  apply: async (id: string) => unwrap(await http.post<ApiResult<unknown>>(`/seller/sales/${id}/apply`)),
  leave: async (id: string) => unwrap(await http.delete<ApiResult<unknown>>(`/seller/sales/${id}/apply`)),

  /** Live products to choose from. */
  products: async (search: string): Promise<PickedProduct[]> => {
    const params = { status: "APPROVED", page: 1, limit: 50, ...(search ? { search } : {}) };
    return pagedFrom(unwrap<any>(await http.get("/seller/products", { params })), pickFrom).rows;
  },

  notifications: async (): Promise<{ rows: SellerNotification[]; unread: number }> => {
    const d = unwrap<any>(await http.get("/seller/notifications", { params: { page: 1, limit: 10 } }));
    return { rows: Array.isArray(d?.data) ? d.data : [], unread: Number(d?.unread ?? 0) };
  },
  markRead: async () => unwrap(await http.post<ApiResult<unknown>>("/seller/notifications/read", {})),
};
