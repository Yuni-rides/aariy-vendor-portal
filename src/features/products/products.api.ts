import { http } from "@/shared/api/http";
import { fileUrl } from "@/shared/lib/file-url";
import { productCollectionsFrom } from "@/features/collections/collections.api";
import type {
  AttributeValue,
  CategoryField,
  CategoryFieldType,
  LeafCategory,
  Product,
  ProductCounts,
  ProductListMeta,
  ProductListQuery,
  ProductRow,
  ProductStatus,
  SaveProductPayload,
  SizeChart,
} from "./products.types";
import { colourIsVariant, needsSizeChart, variantFieldsOf } from "./products.helpers";

/**
 * Seller product APIs (Postman: aariy-products, folders 1 and 2).
 *
 *   GET  /seller/categories?page=1&limit=100   category tree; only acceptsProducts: true can be picked
 *   GET  /seller/categories/:id/fields         { fields, variantFields }
 *   GET  /seller/size-charts                   the brand's charts
 *   POST /seller/size-charts                   { brandId, name, unit, columns, rows }
 *   POST /seller/products                      save (status DRAFT)
 *   POST /seller/products/:id/submit           send for review (422 lists what is missing)
 *   GET  /seller/products                      the vendor's list, with counts per status
 *   GET  /seller/products/:id                  one product with variants, images and checklist
 *   PATCH /seller/products/:id                 only the changed fields
 *   PATCH /seller/variants/:id/stock           { mode: "absolute" | "delta", value }
 *   POST /seller/products/:id/archive          hide from the store (never deleted)
 *
 * collectionIds (POST / PATCH): Aariy collections (GET /seller/collections?view=all); the list replaces the old one,
 * [] removes all, leaving it out changes nothing. Max 20.
 *
 * Prices go out in paisa (Rs × 100) and come back in paisa.
 */

type ApiResult<T> = { status: boolean; code?: string; message: string; data?: T };

/** Throws the API answer so callers show its message as is. */
const unwrap = <T>(res: { data: ApiResult<T> }): T => {
  if (!res.data?.status) throw { response: { data: res.data } };
  return res.data.data as T;
};

/** Lists may come as an array or inside items / data / rows. */
const listOf = (d: any): any[] => {
  if (Array.isArray(d)) return d;
  for (const k of ["items", "data", "rows", "results", "categories", "sizeCharts", "charts"]) {
    if (Array.isArray(d?.[k])) return d[k];
  }
  return [];
};

const toMinor = (rs?: number) => (rs ? Math.round(rs * 100) : undefined);

/** True for ids made by the server (uuid); rows added in the form have local ids. */
export const isServerId = (id?: string | null) =>
  !!id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

/* ---------------- categories ---------------- */

const leaf = (n: any, path: string[]): LeafCategory => ({
  id: n.id,
  name: n.name,
  path: path.join(" › "),
  fields: [],
  fieldsLoaded: false,
  requiresSizeChart: n.requiresSizeChart !== false,
});

/** Flattens the tree to the categories a seller can list in, with their full path. */
export function leafCategoriesFrom(data: any): LeafCategory[] {
  const nodes = listOf(data);
  const out: LeafCategory[] = [];
  const childrenOf = (n: any): any[] => listOf(n?.children ?? n?.subcategories ?? n?.subCategories ?? []);

  // Tree shape: each node has its children.
  const walk = (n: any, trail: string[]) => {
    const path = [...trail, n.name];
    const kids = childrenOf(n);
    // Only the last level (no sub-categories) takes products.
    if (kids.length === 0) out.push(leaf(n, path));
    kids.forEach((k) => walk(k, path));
  };

  const isFlat = nodes.some((n) => n?.parentId) && !nodes.some((n) => childrenOf(n).length);
  if (!isFlat) {
    nodes.forEach((n) => walk(n, []));
    return out;
  }

  // Flat shape: rows point to their parent.
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const pathOf = (n: any): string[] => {
    const names: string[] = [];
    for (let cur = n, guard = 0; cur && guard < 20; cur = byId.get(cur.parentId), guard++) names.unshift(cur.name);
    return names;
  };
  const parents = new Set(nodes.map((n) => n.parentId).filter(Boolean));
  return nodes.filter((n) => !parents.has(n.id)).map((n) => leaf(n, pathOf(n)));
}

const FIELD_TYPES: CategoryFieldType[] = ["TEXT", "NUMBER", "DROPDOWN", "YES_NO", "MULTI_SELECT"];

/** { fields: [{ code, name, type, options, isRequired, isVariant }], variantFields: ["size"] } -> form fields. */
export function categoryFieldsFrom(data: any): CategoryField[] {
  const variantCodes: string[] = Array.isArray(data?.variantFields) ? data.variantFields : [];
  return listOf(data?.fields ?? data).map((f: any) => {
    const key = f.code ?? f.key ?? f.id;
    const type = String(f.type ?? "TEXT").toUpperCase() as CategoryFieldType;
    return {
      key,
      label: f.name ?? f.label ?? key,
      type: FIELD_TYPES.includes(type) ? type : "TEXT",
      required: !!(f.isRequired ?? f.required),
      options: Array.isArray(f.options) ? f.options.map(String) : undefined,
      isVariant: !!f.isVariant || variantCodes.includes(key),
      unit: f.unit ?? null,
    };
  });
}

/* ---------------- size charts ---------------- */

const sizeChartFrom = (c: any): SizeChart => ({
  id: c.id,
  name: c.name ?? "",
  unit: c.unit === "IN" ? "IN" : "CM",
  columns: Array.isArray(c.columns) ? c.columns.map(String) : [],
  rows: Array.isArray(c.rows) ? c.rows.map((r: any[]) => (Array.isArray(r) ? r.map(String) : [])) : [],
});

/* ---------------- products ---------------- */

const text = (s?: string) => (s?.trim() ? s.trim() : undefined);

const isEmpty = (v: AttributeValue | undefined) =>
  v === undefined || v === null || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && v.length === 0);

/** Form values -> POST /seller/products body. */
export function productBody(p: SaveProductPayload, brandId: string, category?: LeafCategory | null) {
  const vFields = variantFieldsOf(category);
  const colourField = colourIsVariant(category);
  const attributes = Object.fromEntries(Object.entries(p.attributes).filter(([, v]) => !isEmpty(v)));
  return {
    brandId,
    categoryId: p.categoryId,
    name: p.name.trim(),
    description: p.description.trim(),
    material: text(p.material),
    care: text(p.care),
    metaTitle: text(p.metaTitle),
    metaDescription: text(p.metaDescription),
    attributes,
    dispatchMinDays: p.dispatchMinDays,
    dispatchMaxDays: p.dispatchMaxDays,
    sizeChartId: needsSizeChart(category) ? p.sizeChartId || undefined : undefined,
    hsCode: text(p.hsCode),
    fibreContent: text(p.fibreContent),
    countryOfOrigin: text(p.countryOfOrigin),
    declaredValueMinor: toMinor(p.declaredValue),
    variants: p.variants.map((v) => ({
      ...(isServerId(v.id) ? { id: v.id } : {}),
      sku: v.sku.trim(),
      // Categories with variant fields send every value in options; others send a plain size.
      ...(vFields.length
        ? { options: Object.fromEntries(vFields.map((f) => [f.key, (v.options?.[f.key] ?? "").trim()])) }
        : { size: v.size.trim() }),
      // A free colour only when colour is not a variant field.
      color: colourField ? undefined : text(v.colour),
      priceMinor: Math.round(v.price * 100),
      compareAtMinor: toMinor(v.compareAt),
      stockOnHand: v.stock,
      barcode: text(v.barcode),
    })),
    imageKeys: p.images,
    // The full list: the collections the product was already in come along, or they would be removed.
    collectionIds: p.collectionIds,
  };
}

export type SavedProduct = { id: string; slug?: string; status: ProductStatus; message?: string };

const savedFrom = (d: any): SavedProduct => ({ id: d?.id, slug: d?.slug ?? undefined, status: d?.status ?? "DRAFT" });

/** Like unwrap, but keeps the API message (e.g. "Saved. Changes to a live product go back to review."). */
const withMessage = (res: { data: ApiResult<any> }): SavedProduct => ({ ...savedFrom(unwrap(res)), message: res.data.message });

const fromMinor = (m?: number | null) => (typeof m === "number" ? m / 100 : undefined);
const addedByFrom = (a: any): Product["addedBy"] => (a === "STAFF" ? "STAFF" : "SELLER");

/** "women/clothing/eastern-ready-to-wear/kurta-set" -> "Women › Clothing › Eastern Ready To Wear › Kurta Set". */
const pathLabel = (p?: string) =>
  p ? p.split("/").map((s) => s.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())).join(" › ") : "";

export function productRowFrom(r: any): ProductRow {
  return {
    id: r.id,
    slug: r.slug ?? undefined,
    name: r.name ?? "",
    status: r.status ?? "DRAFT",
    rejectionReason: r.rejectionReason ?? null,
    categoryId: r.category?.id ?? r.categoryId,
    categoryName: r.category?.name ?? pathLabel(r.category?.path),
    variants: typeof r.variants === "number" ? r.variants : Array.isArray(r.variants) ? r.variants.length : 0,
    stock: Number(r.stock ?? 0),
    addedBy: addedByFrom(r.addedBy),
    updatedAt: r.updatedAt ?? "",
  };
}

const EMPTY_COUNTS: ProductCounts = { ALL: 0, DRAFT: 0, SUBMITTED: 0, APPROVED: 0, REJECTED: 0, ARCHIVED: 0 };

/** GET /seller/products answer: { data: rows, meta, counts }. */
export function productListFrom(d: any, q: ProductListQuery) {
  const rows = listOf(d).map(productRowFrom);
  const m = d?.meta ?? {};
  const meta: ProductListMeta = {
    total: Number(m.total ?? rows.length),
    page: Number(m.page ?? q.page),
    limit: Number(m.limit ?? q.limit),
    totalPages: Number(m.totalPages ?? 1),
  };
  return { rows, meta, counts: { ...EMPTY_COUNTS, ...(d?.counts ?? {}) } as ProductCounts };
}

/** GET /seller/products/:id -> the form's product. */
export function productFrom(d: any): Product {
  const images = (Array.isArray(d?.images) ? d.images : [])
    .map((i: any, n: number) => (typeof i === "string" ? { key: i, url: undefined, position: n } : i))
    .sort((a: any, b: any) => (a.position ?? 0) - (b.position ?? 0));
  const collections = productCollectionsFrom(d?.collections);
  // Removed variants still come back with isActive: false (past orders use them). Keep them out of the form:
  // they would show as if never removed, and sending them in a save would turn them on again.
  const variants = (Array.isArray(d.variants) ? d.variants : []).filter((v: any) => v?.isActive !== false);
  return {
    id: d.id,
    slug: d.slug ?? undefined,
    name: d.name ?? "",
    categoryId: d.category?.id ?? d.categoryId ?? "",
    categoryName: d.category?.name ?? "",
    description: d.description ?? "",
    material: d.material ?? undefined,
    care: d.care ?? undefined,
    dispatchMinDays: Number(d.dispatchMinDays ?? 2),
    dispatchMaxDays: Number(d.dispatchMaxDays ?? 4),
    attributes: d.attributes && typeof d.attributes === "object" ? d.attributes : {},
    variants: variants.map((v: any) => ({
      id: v.id,
      size: v.size ?? "",
      colour: v.color ?? v.colour ?? "",
      options: v.options && typeof v.options === "object" && Object.keys(v.options).length ? v.options : undefined,
      sku: v.sku ?? "",
      barcode: v.barcode ?? undefined,
      price: fromMinor(v.priceMinor) ?? 0,
      compareAt: fromMinor(v.compareAtMinor),
      stock: Number(v.stockOnHand ?? v.stock ?? 0),
      reserved: Number(v.reserved ?? 0),
    })),
    images: images.map((i: any) => i.key),
    // url may come as a bare key ("sellers/.../photo.png"): fileUrl adds NEXT_PUBLIC_S3_BASE_URL.
    imageUrls: Object.fromEntries(
      images
        .map((i: any) => [i.key, fileUrl(i.url) ?? fileUrl(i.key)])
        .filter(([, url]: [string, string | null]) => !!url),
    ),
    sizeChartId: d.sizeChartId ?? d.sizeChart?.id ?? undefined,
    hsCode: d.hsCode ?? undefined,
    fibreContent: d.fibreContent ?? undefined,
    countryOfOrigin: d.countryOfOrigin ?? undefined,
    declaredValue: fromMinor(d.declaredValueMinor),
    metaTitle: d.metaTitle ?? undefined,
    metaDescription: d.metaDescription ?? undefined,
    collections,
    collectionIds: collections.map((c) => c.id),
    addedBy: addedByFrom(d.addedBy),
    status: d.status ?? "DRAFT",
    rejectionReason: d.rejectionReason ?? null,
    updatedAt: d.updatedAt ?? "",
  };
}

type Body = ReturnType<typeof productBody>;
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const withoutStock = (vs: Body["variants"]) => vs.map(({ stockOnHand: _s, ...rest }) => rest);

/**
 * PATCH body with only the changed fields. When variants differ only in stock of saved variants,
 * they are left out and returned as stock changes (PATCH /seller/variants/:id/stock), so a live product
 * does not go back to review for a stock change.
 */
export function changesOf(before: Body, after: Body) {
  const patch: Partial<Body> = {};
  for (const k of Object.keys(after) as (keyof Body)[]) {
    if (k === "brandId" || k === "variants") continue;
    if (!same(before[k], after[k])) (patch as any)[k] = after[k] ?? null;
  }
  const stock: { variantId: string; value: number }[] = [];
  if (!same(before.variants, after.variants)) {
    const onlyStock =
      same(withoutStock(before.variants), withoutStock(after.variants)) && after.variants.every((v) => "id" in v);
    if (onlyStock) {
      after.variants.forEach((v, i) => {
        if (v.stockOnHand !== before.variants[i].stockOnHand) stock.push({ variantId: (v as any).id, value: v.stockOnHand });
      });
    } else patch.variants = after.variants;
  }
  return { patch, stock };
}

export const productsApi = {
  leafCategories: async () =>
    leafCategoriesFrom(unwrap(await http.get<ApiResult<any>>("/seller/categories", { params: { page: 1, limit: 100 } }))),

  /** Fields plus category.requiresSizeChart when the answer has it. */
  categoryFields: async (categoryId: string) => {
    const d = unwrap(await http.get<ApiResult<any>>(`/seller/categories/${categoryId}/fields`));
    const r = d?.category?.requiresSizeChart;
    return { fields: categoryFieldsFrom(d), requiresSizeChart: typeof r === "boolean" ? r : undefined };
  },

  sizeCharts: async () => listOf(unwrap(await http.get<ApiResult<any>>("/seller/size-charts"))).map(sizeChartFrom),

  createSizeChart: async (brandId: string, chart: Omit<SizeChart, "id">) =>
    sizeChartFrom(unwrap(await http.post<ApiResult<any>>("/seller/size-charts", { brandId, ...chart }))),

  create: async (body: ReturnType<typeof productBody>) =>
    savedFrom(unwrap(await http.post<ApiResult<any>>("/seller/products", body))),

  list: async (q: ProductListQuery) => {
    const params = Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== ""));
    return productListFrom(unwrap(await http.get<ApiResult<any>>("/seller/products", { params })), q);
  },

  detail: async (id: string) => productFrom(unwrap(await http.get<ApiResult<any>>(`/seller/products/${id}`))),

  /** Only the changed fields (create body shape, without brandId). */
  update: async (id: string, patch: Partial<Body>) => {
    const saved = withMessage(await http.patch<ApiResult<any>>(`/seller/products/${id}`, patch));
    return { ...saved, id: saved.id ?? id };
  },

  /** absolute sets the stock; delta adds (or takes away, with a minus value). */
  setStock: async (variantId: string, value: number, mode: "absolute" | "delta" = "absolute") => {
    const d = unwrap(await http.patch<ApiResult<any>>(`/seller/variants/${variantId}/stock`, { mode, value }));
    return { stockOnHand: Number(d?.stockOnHand ?? value), reserved: Number(d?.reserved ?? 0), available: Number(d?.available ?? value) };
  },

  archive: async (id: string) => withMessage(await http.post<ApiResult<any>>(`/seller/products/${id}/archive`)),

  submit: async (id: string) => withMessage(await http.post<ApiResult<any>>(`/seller/products/${id}/submit`)),
};
