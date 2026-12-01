import { create } from "zustand";
import { AUTH_BYPASS } from "@/features/auth/auth.mock";
import { collectionChanges, collectionsApi, formOf, slugOf } from "./collections.api";
import type {
  Collection,
  CollectionForm,
  CollectionListMeta,
  CollectionListQuery,
  CollectionResult,
} from "./collections.types";

type CollectionsStore = {
  list: Collection[];
  meta: CollectionListMeta;
  loading: boolean;
  error: string | null;
  saving: boolean;
  /** Every collection the vendor sees (own + Aariy), for the product form. Only own ones can be edited. */
  options: Collection[];
  optionsLoaded: boolean;

  fetchList: (q: CollectionListQuery) => Promise<void>;
  fetchOptions: (force?: boolean) => Promise<void>;
  /** POST when there is no collection yet, otherwise PATCH with the changed fields. */
  save: (existing: Collection | null, form: CollectionForm) => Promise<CollectionResult>;
  remove: (id: string) => Promise<CollectionResult>;
};

const errorOf = (e: any, fallback: string): string => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join(" ") : m ?? fallback;
};

const now = () => new Date().toISOString();

/** Test mode collections. */
let mock: Collection[] = [
  {
    id: "c-eid",
    name: "Eid Edit 2026",
    slug: "eid-edit-2026",
    description: "Festive picks for Eid",
    image: null,
    imageKey: null,
    isActive: true,
    sortOrder: 1,
    metaTitle: "",
    metaDescription: "",
    owner: "BRAND",
    productCount: 3,
    canEdit: true,
    updatedAt: now(),
  },
  {
    id: "c-lawn",
    name: "Lawn 2026",
    slug: "lawn-2026",
    description: "",
    image: null,
    imageKey: null,
    isActive: false,
    sortOrder: 2,
    metaTitle: "",
    metaDescription: "",
    owner: "BRAND",
    productCount: 0,
    canEdit: true,
    updatedAt: now(),
  },
  {
    id: "c-aariy-picks",
    name: "Aariy Picks",
    slug: "aariy-picks",
    description: "Chosen by the Aariy team",
    image: null,
    imageKey: null,
    isActive: true,
    sortOrder: 0,
    metaTitle: "",
    metaDescription: "",
    owner: "AARIY",
    productCount: 1,
    canEdit: false,
    updatedAt: now(),
  },
];

const byOrder = (a: Collection, b: Collection) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);

function mockList(q: CollectionListQuery) {
  const term = q.search?.trim().toLowerCase() ?? "";
  const rows = mock
    .filter((c) => c.owner === "BRAND" || c.isActive)
    .filter((c) => !term || c.name.toLowerCase().includes(term))
    .filter((c) => q.isActive === undefined || c.isActive === q.isActive)
    .sort(byOrder);
  return {
    rows: rows.slice((q.page - 1) * q.limit, q.page * q.limit),
    meta: { total: rows.length, page: q.page, limit: q.limit, totalPages: Math.max(1, Math.ceil(rows.length / q.limit)) },
  };
}

/** Only the newest list request may write its answer. */
let listRequest = 0;

export const useCollectionsStore = create<CollectionsStore>((set, get) => ({
  list: [],
  meta: { total: 0, page: 1, limit: 20, totalPages: 1 },
  loading: false,
  error: null,
  saving: false,
  options: [],
  optionsLoaded: false,

  fetchList: async (q) => {
    const req = ++listRequest;
    set({ loading: true, error: null });
    try {
      const { rows, meta } = AUTH_BYPASS ? mockList(q) : await collectionsApi.list(q);
      if (req === listRequest) set({ list: rows, meta, loading: false });
    } catch (e) {
      if (req === listRequest) set({ loading: false, error: errorOf(e, "Could not load collections.") });
    }
  },

  fetchOptions: async (force) => {
    if (get().optionsLoaded && !force) return;
    try {
      // Vendors have a handful of collections; take up to 100 in pages of 100.
      const all: Collection[] = [];
      for (let page = 1; page <= 5; page++) {
        const { rows, meta } = AUTH_BYPASS
          ? mockList({ page, limit: 100 })
          : await collectionsApi.list({ page, limit: 100 });
        all.push(...rows);
        if (page >= meta.totalPages) break;
      }
      set({ options: all, optionsLoaded: true });
    } catch {
      set({ optionsLoaded: false });
    }
  },

  save: async (existing, form) => {
    set({ saving: true });
    try {
      let result: CollectionResult;
      if (AUTH_BYPASS) {
        const values = { ...form, name: form.name.trim(), slug: form.slug.trim() || slugOf(form.name) };
        if (existing) {
          mock = mock.map((c) => (c.id === existing.id ? { ...c, ...values, updatedAt: now() } : c));
          result = { success: true, message: "Collection saved", id: existing.id };
        } else {
          const id = `c-${Date.now()}`;
          mock = [...mock, { ...values, id, image: null, owner: "BRAND", productCount: 0, canEdit: true, updatedAt: now() }];
          result = { success: true, message: "Collection saved", id };
        }
      } else if (existing) {
        const patch = collectionChanges(formOf(existing), form);
        if (!Object.keys(patch).length) result = { success: true, message: "No changes to save.", id: existing.id };
        else {
          const res = await collectionsApi.update(existing.id, patch);
          result = { success: true, message: res.message || "Collection saved", id: res.id };
        }
      } else {
        const res = await collectionsApi.create(form);
        result = { success: true, message: res.message || "Collection saved", id: res.id };
      }
      set({ saving: false, optionsLoaded: false });
      return result;
    } catch (e) {
      set({ saving: false });
      return { success: false, message: errorOf(e, "Could not save the collection.") };
    }
  },

  remove: async (id) => {
    set({ saving: true });
    try {
      let message = "Collection deleted";
      if (AUTH_BYPASS) mock = mock.filter((c) => c.id !== id);
      else message = (await collectionsApi.remove(id)).message || message;
      set({ saving: false, optionsLoaded: false });
      return { success: true, message, id };
    } catch (e) {
      set({ saving: false });
      return { success: false, message: errorOf(e, "Could not delete the collection.") };
    }
  },
}));
