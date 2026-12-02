import { create } from "zustand";
import { AUTH_BYPASS } from "@/features/auth/auth.mock";
import { collectionsApi } from "./collections.api";
import type {
  Collection,
  CollectionListMeta,
  CollectionListQuery,
  CollectionRequest,
  CollectionRequestForm,
  CollectionResult,
  RequestListQuery,
} from "./collections.types";

type CollectionsStore = {
  list: Collection[];
  meta: CollectionListMeta;
  loading: boolean;
  error: string | null;

  requests: CollectionRequest[];
  requestsMeta: CollectionListMeta;
  requestsLoading: boolean;
  requestsError: string | null;

  saving: boolean;
  /** Every collection the vendor can pick in the product form. */
  options: Collection[];
  optionsLoaded: boolean;

  fetchList: (q: CollectionListQuery) => Promise<void>;
  fetchRequests: (q: RequestListQuery) => Promise<void>;
  fetchOptions: (force?: boolean) => Promise<void>;
  sendRequest: (form: CollectionRequestForm) => Promise<CollectionResult>;
};

const errorOf = (e: any, fallback: string): string => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join(" ") : m ?? fallback;
};

const now = () => new Date().toISOString();
const EMPTY_META: CollectionListMeta = { total: 0, page: 1, limit: 20, totalPages: 1 };

/** Test mode data. */
const mockCollections: Collection[] = [
  { id: "c-winter", name: "Winter Edit", slug: "winter-edit", description: "Warm layers for the cold months", image: null, productCount: 42, myProducts: 3, mine: false, updatedAt: now() },
  { id: "c-eid", name: "Eid Festive", slug: "eid-festive", description: "", image: null, productCount: 18, myProducts: 2, mine: true, updatedAt: now() },
  { id: "c-lawn", name: "Lawn 2027", slug: "lawn-2027", description: "", image: null, productCount: 65, myProducts: 0, mine: false, updatedAt: now() },
];
let mockRequests: CollectionRequest[] = [
  { id: "r-bridal", name: "Bridal Couture", description: "Shaadi season ke liye", status: "PENDING", rejectionReason: null, productIds: [], productCount: 4, collection: null, createdAt: now() },
  { id: "r-eid", name: "Eid Festive", description: "", status: "APPROVED", rejectionReason: null, productIds: [], productCount: 2, collection: { id: "c-eid", name: "Eid Festive", slug: "eid-festive" }, createdAt: now() },
  { id: "r-sale", name: "Sale", description: "", status: "REJECTED", rejectionReason: "Sale collections Aariy campaigns ke saath banti hain.", productIds: [], productCount: 0, collection: null, createdAt: now() },
];

function pageOf<T>(all: T[], q: CollectionListQuery) {
  return {
    rows: all.slice((q.page - 1) * q.limit, q.page * q.limit),
    meta: { total: all.length, page: q.page, limit: q.limit, totalPages: Math.max(1, Math.ceil(all.length / q.limit)) },
  };
}
const matches = (name: string, search?: string) => !search?.trim() || name.toLowerCase().includes(search.trim().toLowerCase());

/** Same rules as the API (409 / 422 messages included). */
function mockSend(f: CollectionRequestForm): CollectionResult {
  const name = f.name.trim();
  const same = (n: string) => n.trim().toLowerCase() === name.toLowerCase();
  const existing = mockCollections.find((c) => same(c.name));
  if (existing) throw { response: { data: { message: `"${existing.name}" already exists: pick it from the list instead` } } };
  if (mockRequests.some((r) => r.status === "PENDING" && same(r.name)))
    throw { response: { data: { message: "You already asked for this collection" } } };
  if (mockRequests.filter((r) => r.status === "PENDING").length >= 20)
    throw { response: { data: { message: "You already have 20 requests waiting. Wait for Aariy to answer them first." } } };
  const id = `r-${Date.now()}`;
  mockRequests = [
    { id, name, description: f.description.trim(), status: "PENDING", rejectionReason: null, productIds: f.productIds, productCount: f.productIds.length, collection: null, createdAt: now() },
    ...mockRequests,
  ];
  return { success: true, message: "Request sent to Aariy. You will get an email when it is decided.", id };
}

/** Only the newest request of each list may write its answer. */
let listRequest = 0;
let requestsRequest = 0;

export const useCollectionsStore = create<CollectionsStore>((set, get) => ({
  list: [],
  meta: EMPTY_META,
  loading: false,
  error: null,
  requests: [],
  requestsMeta: EMPTY_META,
  requestsLoading: false,
  requestsError: null,
  saving: false,
  options: [],
  optionsLoaded: false,

  fetchList: async (q) => {
    const req = ++listRequest;
    set({ loading: true, error: null });
    try {
      const { rows, meta } = AUTH_BYPASS
        ? pageOf(mockCollections.filter((c) => matches(c.name, q.search)), q)
        : await collectionsApi.list(q);
      if (req === listRequest) set({ list: rows, meta, loading: false });
    } catch (e) {
      if (req === listRequest) set({ loading: false, error: errorOf(e, "Could not load collections.") });
    }
  },

  fetchRequests: async (q) => {
    const req = ++requestsRequest;
    set({ requestsLoading: true, requestsError: null });
    try {
      const { rows, meta } = AUTH_BYPASS
        ? pageOf(mockRequests.filter((r) => matches(r.name, q.search) && (!q.status || r.status === q.status)), q)
        : await collectionsApi.requests(q);
      if (req === requestsRequest) set({ requests: rows, requestsMeta: meta, requestsLoading: false });
    } catch (e) {
      if (req === requestsRequest) set({ requestsLoading: false, requestsError: errorOf(e, "Could not load your requests.") });
    }
  },

  fetchOptions: async (force) => {
    if (get().optionsLoaded && !force) return;
    try {
      // Take up to 500 collections in pages of 100.
      const all: Collection[] = [];
      for (let page = 1; page <= 5; page++) {
        const { rows, meta } = AUTH_BYPASS
          ? pageOf(mockCollections, { page, limit: 100 })
          : await collectionsApi.list({ page, limit: 100 });
        all.push(...rows);
        if (page >= meta.totalPages) break;
      }
      set({ options: all, optionsLoaded: true });
    } catch {
      set({ optionsLoaded: false });
    }
  },

  sendRequest: async (form) => {
    set({ saving: true });
    try {
      let result: CollectionResult;
      if (AUTH_BYPASS) result = mockSend(form);
      else {
        const res = await collectionsApi.request(form);
        result = { success: true, message: res.message || "Request sent to Aariy.", id: res.id };
      }
      set({ saving: false });
      return result;
    } catch (e) {
      set({ saving: false });
      return { success: false, message: errorOf(e, "Could not send the request.") };
    }
  },
}));
