import { http } from "@/shared/api/http";
import { fileUrl } from "@/shared/lib/file-url";
import type {
  Collection,
  CollectionForm,
  CollectionListMeta,
  CollectionListQuery,
  CollectionOwner,
  ProductCollectionRef,
} from "./collections.types";

/**
 * Seller collections (a group of products shown on the storefront, e.g. "Eid Edit").
 *
 *   GET    /seller/collections?page&limit&search&isActive   own collections (inactive too) + active Aariy ones
 *   POST   /seller/collections                              create; brandId is set by the backend
 *   PATCH  /seller/collections/:id                          changed fields only; imageKey: null removes the banner
 *   DELETE /seller/collections/:id                          products stay, they only leave the collection
 *
 * Banner: POST /media/upload with purpose COLLECTION_IMAGE, then send data[0].key as imageKey.
 * Products join collections through collectionIds on POST / PATCH /seller/products.
 */

type ApiResult<T> = { status: boolean; code?: string; message: string; data?: T };

export const NAME_MIN = 2;
export const NAME_MAX = 120;
export const DESCRIPTION_MAX = 2000;
export const META_TITLE_MAX = 70;
export const META_DESCRIPTION_MAX = 160;
/** A product can be in at most this many collections (Aariy ones included). */
export const MAX_COLLECTIONS_PER_PRODUCT = 20;

const unwrap = <T>(res: { data: ApiResult<T> }): T => {
  if (!res.data?.status) throw { response: { data: res.data } };
  return res.data.data as T;
};

const ownerOf = (o: any): CollectionOwner => (o === "AARIY" ? "AARIY" : "BRAND");

export function collectionFrom(c: any): Collection {
  const owner = ownerOf(c?.owner);
  return {
    id: c.id,
    name: c.name ?? "",
    slug: c.slug ?? "",
    description: c.description ?? "",
    image: fileUrl(c.image) ?? fileUrl(c.imageKey),
    imageKey: c.imageKey ?? null,
    isActive: c.isActive !== false,
    sortOrder: Number(c.sortOrder ?? 0),
    metaTitle: c.metaTitle ?? "",
    metaDescription: c.metaDescription ?? "",
    owner,
    brandName: c.brand?.name ?? undefined,
    productCount: Number(c.productCount ?? 0),
    canEdit: typeof c.canEdit === "boolean" ? c.canEdit : owner === "BRAND",
    updatedAt: c.updatedAt ?? "",
  };
}

/** The answer is { data: rows, meta } (rows may also come as a bare array). */
export function collectionListFrom(d: any, q: CollectionListQuery) {
  const rows = (Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : Array.isArray(d?.items) ? d.items : []).map(
    collectionFrom,
  );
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

export const productCollectionsFrom = (list: any): ProductCollectionRef[] =>
  (Array.isArray(list) ? list : [])
    .filter((c) => c?.id)
    .map((c) => ({ id: c.id, name: c.name ?? "", slug: c.slug ?? undefined, owner: ownerOf(c.owner) }));

export const formOf = (c?: Collection | null): CollectionForm => ({
  name: c?.name ?? "",
  slug: c?.slug ?? "",
  description: c?.description ?? "",
  imageKey: c?.imageKey ?? null,
  isActive: c?.isActive ?? true,
  sortOrder: c?.sortOrder ?? 0,
  metaTitle: c?.metaTitle ?? "",
  metaDescription: c?.metaDescription ?? "",
});

const text = (s: string) => (s.trim() ? s.trim() : undefined);

/** POST body. Empty optional fields are left out (slug then comes from the name). */
export const createBody = (f: CollectionForm) => ({
  name: f.name.trim(),
  slug: text(f.slug),
  description: text(f.description),
  imageKey: f.imageKey ?? undefined,
  isActive: f.isActive,
  sortOrder: f.sortOrder,
  metaTitle: text(f.metaTitle),
  metaDescription: text(f.metaDescription),
});

/** PATCH body: only what changed. Cleared text goes as null, a removed banner as imageKey: null. */
export function collectionChanges(before: CollectionForm, after: CollectionForm) {
  const patch: Record<string, unknown> = {};
  (Object.keys(after) as (keyof CollectionForm)[]).forEach((k) => {
    const a = typeof after[k] === "string" ? (after[k] as string).trim() : after[k];
    const b = typeof before[k] === "string" ? (before[k] as string).trim() : before[k];
    if (a === b) return;
    // An emptied slug is not sent: the backend keeps the one it has.
    if (k === "slug" && a === "") return;
    patch[k] = a === "" ? null : a;
  });
  return patch;
}

export function validateCollection(f: CollectionForm): Partial<Record<keyof CollectionForm, string>> {
  const e: Partial<Record<keyof CollectionForm, string>> = {};
  const name = f.name.trim();
  if (name.length < NAME_MIN) e.name = `Enter a name of at least ${NAME_MIN} characters.`;
  else if (name.length > NAME_MAX) e.name = `Use at most ${NAME_MAX} characters.`;
  if (f.slug.trim() && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(f.slug.trim()))
    e.slug = "Use small letters, numbers and dashes only, e.g. eid-edit-2026.";
  if (f.description.length > DESCRIPTION_MAX) e.description = `Use at most ${DESCRIPTION_MAX} characters.`;
  if (f.metaTitle.length > META_TITLE_MAX) e.metaTitle = `Use at most ${META_TITLE_MAX} characters.`;
  if (f.metaDescription.length > META_DESCRIPTION_MAX) e.metaDescription = `Use at most ${META_DESCRIPTION_MAX} characters.`;
  if (!Number.isInteger(f.sortOrder) || f.sortOrder < 0) e.sortOrder = "Use a whole number, 0 or more.";
  return e;
}

/** "Eid Edit 2026" -> "eid-edit-2026" (preview only; the backend makes the real slug). */
export const slugOf = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const collectionsApi = {
  list: async (q: CollectionListQuery) => {
    const params = Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== ""));
    return collectionListFrom(unwrap(await http.get<ApiResult<any>>("/seller/collections", { params })), q);
  },

  create: async (f: CollectionForm) => {
    const res = await http.post<ApiResult<any>>("/seller/collections", createBody(f));
    const d = unwrap(res);
    return { id: d?.id as string, slug: d?.slug as string | undefined, message: res.data.message };
  },

  update: async (id: string, patch: Record<string, unknown>) => {
    const res = await http.patch<ApiResult<any>>(`/seller/collections/${id}`, patch);
    const d = unwrap(res);
    return { id: (d?.id as string) ?? id, slug: d?.slug as string | undefined, message: res.data.message };
  },

  remove: async (id: string) => {
    const res = await http.delete<ApiResult<any>>(`/seller/collections/${id}`);
    unwrap(res);
    return { message: res.data.message };
  },
};
