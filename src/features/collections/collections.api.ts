import { http } from "@/shared/api/http";
import { fileUrl } from "@/shared/lib/file-url";
import type {
  Collection,
  CollectionListMeta,
  CollectionListQuery,
  CollectionRequest,
  CollectionRequestForm,
  CollectionRequestStatus,
  ProductCollectionRef,
  RequestListQuery,
} from "./collections.types";

/**
 * Collections (made by Aariy only).
 *
 *   GET  /seller/collections?view=all&page&limit&search                    active collections of the vendor's market
 *   GET  /seller/collections?view=requested&status&page&limit&search       the vendor's requests, newest first
 *   POST /seller/collections/requests  { name, description?, productIds? }  ask Aariy for a new collection
 *
 * Products join collections through collectionIds on POST / PATCH /seller/products
 * (the list replaces the old one, [] removes all, max 20).
 */

type ApiResult<T> = { status: boolean; code?: string; message: string; data?: T };

export const NAME_MIN = 2;
export const NAME_MAX = 120;
export const DESCRIPTION_MAX = 2000;
/** A request can carry at most this many products. */
export const MAX_REQUEST_PRODUCTS = 100;
/** A product can be in at most this many collections. */
export const MAX_COLLECTIONS_PER_PRODUCT = 20;

const unwrap = <T>(res: { data: ApiResult<T> }): T => {
  if (!res.data?.status) throw { response: { data: res.data } };
  return res.data.data as T;
};

export function collectionFrom(c: any): Collection {
  return {
    id: c.id,
    name: c.name ?? "",
    slug: c.slug ?? "",
    description: c.description ?? "",
    image: fileUrl(c.image) ?? fileUrl(c.imageKey),
    productCount: Number(c.productCount ?? 0),
    myProducts: Number(c.myProducts ?? 0),
    mine: c.mine === true,
    updatedAt: c.updatedAt ?? "",
  };
}

const STATUSES: CollectionRequestStatus[] = ["PENDING", "APPROVED", "REJECTED"];

export function requestFrom(r: any): CollectionRequest {
  const productIds = Array.isArray(r.productIds) ? r.productIds.filter((x: any) => typeof x === "string") : [];
  return {
    id: r.id,
    name: r.name ?? "",
    description: r.description ?? "",
    status: STATUSES.includes(r.status) ? r.status : "PENDING",
    rejectionReason: r.rejectionReason ?? null,
    productIds,
    productCount: Number(r.productCount ?? productIds.length),
    collection: r.collection?.id ? { id: r.collection.id, name: r.collection.name ?? "", slug: r.collection.slug ?? "" } : null,
    createdAt: r.createdAt ?? "",
  };
}

/** The answer is { data: rows, meta } (rows may also come as a bare array). */
function pageFrom<T>(d: any, q: CollectionListQuery, map: (x: any) => T) {
  const rows = (Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : Array.isArray(d?.items) ? d.items : []).map(map);
  const m = d?.meta ?? {};
  const total = Number(m.total ?? rows.length);
  const limit = Number(m.limit ?? q.limit) || q.limit;
  const meta: CollectionListMeta = {
    total,
    page: Number(m.page ?? q.page),
    limit,
    // The answer may leave totalPages out: work it out from total and limit.
    totalPages: Number(m.totalPages ?? Math.max(1, Math.ceil(total / limit))),
  };
  return { rows, meta };
}

export const collectionListFrom = (d: any, q: CollectionListQuery) => pageFrom(d, q, collectionFrom);
export const requestListFrom = (d: any, q: CollectionListQuery) => pageFrom(d, q, requestFrom);

export const productCollectionsFrom = (list: any): ProductCollectionRef[] =>
  (Array.isArray(list) ? list : [])
    .filter((c) => c?.id)
    .map((c) => ({ id: c.id, name: c.name ?? "", slug: c.slug ?? undefined }));

/** POST body. An empty description and an empty product list are left out. */
export const requestBody = (f: CollectionRequestForm) => ({
  name: f.name.trim(),
  description: f.description.trim() || undefined,
  productIds: f.productIds.length ? f.productIds : undefined,
});

export function validateRequest(f: CollectionRequestForm): Partial<Record<keyof CollectionRequestForm, string>> {
  const e: Partial<Record<keyof CollectionRequestForm, string>> = {};
  const name = f.name.trim();
  if (name.length < NAME_MIN) e.name = `Enter a name of at least ${NAME_MIN} characters.`;
  else if (name.length > NAME_MAX) e.name = `Use at most ${NAME_MAX} characters.`;
  if (f.description.length > DESCRIPTION_MAX) e.description = `Use at most ${DESCRIPTION_MAX} characters.`;
  if (f.productIds.length > MAX_REQUEST_PRODUCTS) e.productIds = `Pick at most ${MAX_REQUEST_PRODUCTS} products.`;
  return e;
}

const paramsOf = (q: object) => Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== ""));

export const collectionsApi = {
  list: async (q: CollectionListQuery) =>
    collectionListFrom(
      unwrap(await http.get<ApiResult<any>>("/seller/collections", { params: paramsOf({ view: "all", ...q }) })),
      q,
    ),

  requests: async (q: RequestListQuery) =>
    requestListFrom(
      unwrap(await http.get<ApiResult<any>>("/seller/collections", { params: paramsOf({ view: "requested", ...q }) })),
      q,
    ),

  request: async (f: CollectionRequestForm) => {
    const res = await http.post<ApiResult<any>>("/seller/collections/requests", requestBody(f));
    const d = unwrap(res);
    return { id: d?.id as string | undefined, message: res.data.message };
  },
};
