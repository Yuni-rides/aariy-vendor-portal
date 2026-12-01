import { create } from "zustand";
import { AUTH_BYPASS } from "@/features/auth/auth.mock";
import { ensureBrandId } from "@/shared/lib/brand-id";
import { changesOf, isServerId, productBody, productsApi } from "./products.api";
import { rowOf } from "./products.helpers";
import { LEAF_CATEGORIES_MOCK, PRODUCTS_MOCK, SIZE_CHARTS_MOCK } from "./products.mock";
import {
  LeafCategory,
  Product,
  ProductCounts,
  ProductListMeta,
  ProductListQuery,
  ProductResult,
  ProductRow,
  SaveMode,
  SaveProductPayload,
  SizeChart,
  SizeChartResult,
  StockResult,
} from "./products.types";

type StockUpdate = { variantId: string; stock: number };
type LeadTimeUpdate = { productId: string; days: number };

type ProductsStore = {
  loading: boolean;
  saving: boolean;
  error: string | null;
  loaded: boolean;
  products: Product[];
  categories: LeafCategory[];
  /** The brand's size charts, shared by its products. */
  sizeCharts: SizeChart[];
  /** Categories and size charts for the product form. */
  optionsLoading: boolean;
  optionsLoaded: boolean;
  optionsError: string | null;
  /** Listing page (GET /seller/products). */
  list: ProductRow[];
  listMeta: ProductListMeta;
  counts: ProductCounts;
  listLoading: boolean;
  listError: string | null;

  fetchList: (q: ProductListQuery) => Promise<void>;
  /** GET /seller/products/:id; null when it is not found. */
  fetchProduct: (id: string) => Promise<{ product: Product | null; message?: string }>;
  archiveProduct: (id: string) => Promise<ProductResult>;
  submitProduct: (id: string) => Promise<ProductResult>;
  /** PATCH /seller/variants/:id/stock with an absolute value. */
  setVariantStock: (productId: string, variantId: string, value: number) => Promise<StockResult>;
  fetchProducts: () => Promise<void>;
  fetchFormOptions: () => Promise<void>;
  loadCategoryFields: (categoryId: string) => Promise<void>;
  saveProduct: (id: string | null, payload: SaveProductPayload, mode: SaveMode) => Promise<ProductResult>;
  updateStock: (stock: StockUpdate[], leadTimes: LeadTimeUpdate[]) => Promise<ProductResult>;
  createSizeChart: (chart: Omit<SizeChart, "id">) => Promise<SizeChartResult>;
};

const nowIso = () => new Date().toISOString();

const NO_BRAND = "Your brand was not found. Finish your brand profile first.";
const errorOf = (e: any, fallback: string): string => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join(" ") : m ?? fallback;
};

const EMPTY_COUNTS: ProductCounts = { ALL: 0, DRAFT: 0, SUBMITTED: 0, APPROVED: 0, REJECTED: 0, ARCHIVED: 0 };

/** Test mode: the listing made from the local products, same rules as the API. */
function localList(products: Product[], q: ProductListQuery) {
  const term = q.search?.trim().toLowerCase() ?? "";
  const matching = products.filter(
    (p) =>
      (!q.categoryId || p.categoryId === q.categoryId) &&
      (!term || p.name.toLowerCase().includes(term) || p.variants.some((v) => v.sku.toLowerCase().includes(term))),
  );
  const counts = { ...EMPTY_COUNTS, ALL: matching.length };
  matching.forEach((p) => (counts[p.status] += 1));
  const rows = matching
    .filter((p) => !q.status || p.status === q.status)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map(rowOf);
  const totalPages = Math.max(1, Math.ceil(rows.length / q.limit));
  return {
    list: rows.slice((q.page - 1) * q.limit, q.page * q.limit),
    listMeta: { total: rows.length, page: q.page, limit: q.limit, totalPages },
    counts,
  };
}

/** Only the newest list request may write its answer (filters can change while one is loading). */
let listRequest = 0;

type Get = () => ProductsStore;
type Set = (s: Partial<ProductsStore>) => void;

/**
 * Save draft: POST /seller/products (or PATCH an already saved one).
 * Submit: save first, then POST /seller/products/:id/submit.
 * If the save works but the submit fails, the draft is kept and returned, so the form moves to it.
 */
async function saveToApi(id: string | null, payload: SaveProductPayload, mode: SaveMode, get: Get, set: Set): Promise<ProductResult> {
  set({ saving: true });
  const category = get().categories.find((c) => c.id === payload.categoryId) ?? null;
  const existing = id ? get().products.find((p) => p.id === id) : undefined;
  const reservedById = new Map(existing?.variants.map((v) => [v.id, v.reserved]) ?? []);

  const keep = (serverId: string, status: Product["status"], slug?: string): Product => {
    const product: Product = {
      ...payload,
      variants: payload.variants.map((v) => ({ ...v, reserved: reservedById.get(v.id) ?? 0 })),
      id: serverId,
      slug: slug ?? existing?.slug,
      categoryName: category?.name ?? existing?.categoryName ?? "",
      addedBy: existing?.addedBy ?? "SELLER",
      collections: existing?.collections,
      status,
      rejectionReason: status === "SUBMITTED" ? null : existing?.rejectionReason ?? null,
      updatedAt: nowIso(),
    };
    const others = get().products.filter((p) => p.id !== serverId && p.id !== id);
    set({ products: [product, ...others] });
    return product;
  };

  let saved: Product | undefined;
  try {
    const brandId = await ensureBrandId();
    if (!brandId) throw { response: { data: { message: NO_BRAND } } };
    const body = productBody(payload, brandId, category);
    let message = "Draft saved.";
    if (id && isServerId(id) && existing) {
      const before = productBody(existing, brandId, get().categories.find((c) => c.id === existing.categoryId) ?? category);
      const { patch, stock } = changesOf(before, body);
      for (const s of stock) await productsApi.setStock(s.variantId, s.value);
      let status = existing.status;
      if (Object.keys(patch).length) {
        const res = await productsApi.update(id, patch);
        status = res.status ?? status;
        if (res.message) message = res.message;
      } else if (stock.length) message = "Stock updated.";
      else message = "No changes to save.";
      saved = keep(id, status, existing.slug);
    } else {
      const res = await productsApi.create(body);
      saved = keep(res.id, res.status ?? "DRAFT", res.slug);
    }

    if (mode === "DRAFT") {
      set({ saving: false });
      return { success: true, message, product: saved };
    }
    const sub = await productsApi.submit(saved.id);
    saved = keep(saved.id, sub.status ?? "SUBMITTED", sub.slug ?? saved.slug);
    set({ saving: false });
    return { success: true, message: "Submitted for approval. You'll get an email after review.", product: saved };
  } catch (e: any) {
    set({ saving: false });
    return {
      success: false,
      message: errorOf(e, mode === "SUBMIT" && saved ? "Saved as a draft, but could not submit it." : "Could not save product"),
      product: saved,
    };
  }
}

export const useProductsStore = create<ProductsStore>((set, get) => ({
  loading: false,
  saving: false,
  error: null,
  loaded: false,
  products: [],
  categories: [],
  sizeCharts: [],
  optionsLoading: false,
  optionsLoaded: false,
  optionsError: null,
  list: [],
  listMeta: { total: 0, page: 1, limit: 20, totalPages: 1 },
  counts: EMPTY_COUNTS,
  listLoading: false,
  listError: null,

  fetchList: async (q) => {
    if (AUTH_BYPASS) {
      await get().fetchProducts();
      set({ ...localList(get().products, q), listLoading: false, listError: null });
      return;
    }
    const mine = ++listRequest;
    set({ listLoading: true, listError: null });
    try {
      const { rows, meta, counts } = await productsApi.list(q);
      if (mine === listRequest) set({ list: rows, listMeta: meta, counts, listLoading: false });
    } catch (e: any) {
      if (mine === listRequest) set({ listError: errorOf(e, "Could not load products."), listLoading: false });
    }
  },

  fetchProduct: async (id) => {
    if (AUTH_BYPASS) {
      await get().fetchProducts();
      return { product: get().products.find((p) => p.id === id) ?? null };
    }
    try {
      const product = await productsApi.detail(id);
      set({ products: [product, ...get().products.filter((p) => p.id !== id)] });
      return { product };
    } catch (e: any) {
      const status = e?.response?.status ?? e?.response?.data?.statusCode;
      if (status === 404) return { product: null };
      return { product: null, message: errorOf(e, "Could not load this product.") };
    }
  },

  archiveProduct: async (id) => {
    set({ saving: true });
    try {
      const res = AUTH_BYPASS ? { status: "ARCHIVED" as const, message: "Product archived" } : await productsApi.archive(id);
      const status = res.status ?? "ARCHIVED";
      set({
        saving: false,
        products: get().products.map((p) => (p.id === id ? { ...p, status } : p)),
        list: get().list.map((r) => (r.id === id ? { ...r, status } : r)),
      });
      return { success: true, message: res.message || "Product archived" };
    } catch (e: any) {
      set({ saving: false });
      return { success: false, message: errorOf(e, "Could not archive the product.") };
    }
  },

  submitProduct: async (id) => {
    set({ saving: true });
    try {
      const res = AUTH_BYPASS ? { status: "SUBMITTED" as const, message: "" } : await productsApi.submit(id);
      const status = res.status ?? "SUBMITTED";
      set({
        saving: false,
        products: get().products.map((p) => (p.id === id ? { ...p, status, rejectionReason: null } : p)),
        list: get().list.map((r) => (r.id === id ? { ...r, status, rejectionReason: null } : r)),
      });
      return { success: true, message: res.message || "Submitted for approval. You'll get an email after review." };
    } catch (e: any) {
      set({ saving: false });
      return { success: false, message: errorOf(e, "Could not submit the product.") };
    }
  },

  setVariantStock: async (productId, variantId, value) => {
    if (!Number.isInteger(value) || value < 0) return { success: false, message: "Stock cannot be negative." };
    try {
      const stockOnHand = AUTH_BYPASS ? value : (await productsApi.setStock(variantId, value)).stockOnHand;
      const products = get().products.map((p) =>
        p.id === productId ? { ...p, variants: p.variants.map((v) => (v.id === variantId ? { ...v, stock: stockOnHand } : v)) } : p,
      );
      const product = products.find((p) => p.id === productId);
      set({
        products,
        list: get().list.map((r) =>
          r.id === productId && product ? { ...r, stock: product.variants.reduce((n, v) => n + v.stock, 0) } : r,
        ),
      });
      return { success: true, message: "Stock updated.", stockOnHand };
    } catch (e: any) {
      return { success: false, message: errorOf(e, "Could not update stock.") };
    }
  },

  fetchProducts: async () => {
    // Keep local edits for the session (mock data has no server to re-read from).
    if (get().loaded) return;
    set({ loading: true, error: null });
    try {
      // TODO(api): GET /seller/products for the listing. Categories and size charts come from fetchFormOptions.
      const have = new Set(get().products.map((p) => p.id));
      set({
        // TODO(api): the dashboard and stock screens still read these mock products.
        products: [...get().products, ...PRODUCTS_MOCK.filter((p) => !have.has(p.id))],
        ...(AUTH_BYPASS ? { categories: LEAF_CATEGORIES_MOCK, sizeCharts: SIZE_CHARTS_MOCK, optionsLoaded: true } : {}),
        loading: false,
        loaded: true,
      });
    } catch (e: any) {
      set({ error: e?.response?.data?.message ?? "Something went wrong", loading: false });
    }
  },

  fetchFormOptions: async () => {
    if (AUTH_BYPASS || get().optionsLoaded || get().optionsLoading) return;
    set({ optionsLoading: true, optionsError: null });
    try {
      const [categories, sizeCharts] = await Promise.all([productsApi.leafCategories(), productsApi.sizeCharts()]);
      set({ categories, sizeCharts, optionsLoading: false, optionsLoaded: true });
    } catch (e: any) {
      set({ optionsError: errorOf(e, "Could not load categories and size charts."), optionsLoading: false });
    }
  },

  loadCategoryFields: async (categoryId) => {
    const category = get().categories.find((c) => c.id === categoryId);
    if (AUTH_BYPASS || !category || category.fieldsLoaded !== false) return;
    try {
      const { fields, requiresSizeChart } = await productsApi.categoryFields(categoryId);
      set({
        categories: get().categories.map((c) =>
          c.id === categoryId ? { ...c, fields, fieldsLoaded: true, requiresSizeChart: requiresSizeChart ?? c.requiresSizeChart } : c,
        ),
      });
    } catch {
      // Show the plain size and colour boxes rather than blocking the form.
      set({ categories: get().categories.map((c) => (c.id === categoryId ? { ...c, fields: [], fieldsLoaded: true } : c)) });
    }
  },

  saveProduct: async (id, payload, mode) => {
    if (!AUTH_BYPASS) return saveToApi(id, payload, mode, get, set);
    set({ saving: true });
    try {
      const categoryName = get().categories.find((c) => c.id === payload.categoryId)?.name ?? "";
      const existing = id ? get().products.find((p) => p.id === id) : undefined;
      const reservedById = new Map(existing?.variants.map((v) => [v.id, v.reserved]) ?? []);

      const product: Product = {
        ...payload,
        // Reserved stock is owned by the backend; keep what it last told us.
        variants: payload.variants.map((v) => ({ ...v, reserved: reservedById.get(v.id) ?? 0 })),
        id: existing?.id ?? `p-${Date.now()}`,
        categoryName,
        addedBy: existing?.addedBy ?? "SELLER",
        // Approved products go back to review when edited and submitted.
        status: mode === "SUBMIT" ? "SUBMITTED" : existing?.status === "APPROVED" ? "APPROVED" : "DRAFT",
        rejectionReason: mode === "SUBMIT" ? null : existing?.rejectionReason ?? null,
        updatedAt: nowIso(),
      };

      set({
        products: existing
          ? get().products.map((p) => (p.id === product.id ? product : p))
          : [product, ...get().products],
        saving: false,
      });
      return {
        success: true,
        message: mode === "SUBMIT" ? "Submitted for approval. You'll get an email after review." : "Draft saved.",
        product,
      };
    } catch (e: any) {
      set({ saving: false });
      return { success: false, message: e?.response?.data?.message ?? "Could not save product" };
    }
  },

  updateStock: async (stock, leadTimes) => {
    if (stock.some((s) => !Number.isInteger(s.stock) || s.stock < 0)) {
      return { success: false, message: "Stock cannot go below zero." };
    }
    if (leadTimes.some((l) => !Number.isInteger(l.days) || l.days < 0)) {
      return { success: false, message: "Lead time must be 0 days or more." };
    }
    set({ saving: true });
    try {
      // TODO(api): await stockApi.update({ stock, leadTimes });
      const stockById = new Map(stock.map((s) => [s.variantId, s.stock]));
      const leadById = new Map(leadTimes.map((l) => [l.productId, l.days]));
      set({
        products: get().products.map((p) => ({
          ...p,
          // The stock screen edits the longest dispatch time; "from" never goes above it.
          dispatchMaxDays: leadById.get(p.id) ?? p.dispatchMaxDays,
          dispatchMinDays: Math.min(p.dispatchMinDays, leadById.get(p.id) ?? p.dispatchMaxDays),
          variants: p.variants.map((v) =>
            stockById.has(v.id) ? { ...v, stock: stockById.get(v.id)! } : v,
          ),
        })),
        saving: false,
      });
      return { success: true, message: "Stock updated." };
    } catch (e: any) {
      set({ saving: false });
      return { success: false, message: e?.response?.data?.message ?? "Could not update stock" };
    }
  },

  createSizeChart: async (chart) => {
    set({ saving: true });
    try {
      let saved: SizeChart;
      if (AUTH_BYPASS) saved = { ...chart, id: `sc-${Date.now()}` };
      else {
        const brandId = await ensureBrandId();
        if (!brandId) throw { response: { data: { message: NO_BRAND } } };
        saved = await productsApi.createSizeChart(brandId, chart);
      }
      set({ sizeCharts: [...get().sizeCharts, saved], saving: false });
      return { success: true, message: "Size chart saved.", chart: saved };
    } catch (e: any) {
      set({ saving: false });
      return { success: false, message: errorOf(e, "Could not save the size chart") };
    }
  },
}));
