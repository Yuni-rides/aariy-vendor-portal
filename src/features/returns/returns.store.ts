import { create } from "zustand";
import { AUTH_BYPASS } from "@/features/auth/auth.mock";
import { mediaApi, uploadErrorMessage } from "@/shared/api/media.api";
import { returnsApi } from "./returns.api";
import { RETURNS_MOCK } from "./returns.mock";
import { MAX_EVIDENCE, RESPONSE_MAX, RESPONSE_MIN, RESTOCK_STATUSES, TAB_STATUSES } from "./returns.helpers";
import type { ReturnDetail, ReturnMeta, ReturnResult, ReturnRow, ReturnStatus, ReturnTab } from "./returns.types";

export const PAGE_SIZE = 20;
/** A tab with several statuses loads each status's first page (the API's largest) and pages here. */
const MULTI_LIMIT = 100;

type ReturnsStore = {
  rows: ReturnRow[];
  meta: ReturnMeta;
  loading: boolean;
  error: string | null;
  /** "Needs response · 3" */
  needsResponse: number | null;
  details: Record<string, ReturnDetail>;
  detailLoading: boolean;
  detailError: string | null;
  saving: boolean;

  fetchList: (tab: ReturnTab, page: number) => Promise<void>;
  fetchCount: () => Promise<void>;
  fetchDetail: (caseNumber: string) => Promise<ReturnDetail | null>;
  /** Uploads the photos (RETURN_EVIDENCE), then POST /respond. */
  respond: (caseNumber: string, body: string, photos: File[]) => Promise<ReturnResult>;
  restock: (caseNumber: string) => Promise<ReturnResult>;
};

const errorOf = (e: any, fallback = "Something went wrong"): string => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join(" ") : m ?? fallback;
};
const fail = (message: string, status?: number) => ({ response: { status, data: { message } } });

/* ---------------- Test mode ---------------- */

let mockCases = RETURNS_MOCK.map((c) => ({ ...c }));

const mockRow = (c: ReturnDetail): ReturnRow => ({
  caseNumber: c.caseNumber,
  subOrderNumber: c.subOrderNumber,
  status: c.status,
  reason: c.reason,
  responseDueAt: c.responseDueAt,
  items: c.items.map((i) => ({ name: i.name, size: i.size, quantity: i.quantity })),
});

function mockList(status: ReturnStatus | undefined, page: number, limit: number) {
  const all = mockCases
    .filter((c) => !status || c.status === status)
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))
    .map(mockRow);
  return { rows: all.slice((page - 1) * limit, page * limit), meta: { page, limit, total: all.length } };
}

/* ---------------- Store ---------------- */

let listRequest = 0;

export const useReturnsStore = create<ReturnsStore>((set, get) => {
  const list = (status: ReturnStatus | undefined, page: number, limit: number) =>
    AUTH_BYPASS ? Promise.resolve(mockList(status, page, limit)) : returnsApi.list({ status, page, limit });

  const run = async (fn: () => Promise<string>): Promise<ReturnResult> => {
    set({ saving: true });
    try {
      return { success: true, message: await fn() };
    } catch (e) {
      return { success: false, message: errorOf(e) };
    } finally {
      set({ saving: false });
    }
  };

  return {
    rows: [],
    meta: { page: 1, limit: PAGE_SIZE, total: 0 },
    loading: false,
    error: null,
    needsResponse: null,
    details: {},
    detailLoading: false,
    detailError: null,
    saving: false,

    fetchList: async (tab, page) => {
      const req = ++listRequest;
      set({ loading: true, error: null });
      try {
        const statuses = TAB_STATUSES[tab];
        let rows: ReturnRow[];
        let meta: ReturnMeta;
        if (statuses.length === 1) {
          ({ rows, meta } = await list(statuses[0], page, PAGE_SIZE));
        } else {
          // Each call is newest first; the case numbers rise with time, so they sort the merged list.
          const parts = await Promise.all(statuses.map((s) => list(s, 1, MULTI_LIMIT)));
          const all = parts.flatMap((p) => p.rows).sort((a, b) => b.caseNumber.localeCompare(a.caseNumber, undefined, { numeric: true }));
          rows = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
          meta = { page, limit: PAGE_SIZE, total: all.length };
        }
        if (req !== listRequest) return;
        set({ rows, meta, loading: false, ...(tab === "NEEDS_RESPONSE" ? { needsResponse: meta.total } : {}) });
      } catch (e) {
        if (req === listRequest) set({ loading: false, error: errorOf(e, "Could not load returns.") });
      }
    },

    fetchCount: async () => {
      try {
        const r = await list("AWAITING_SELLER_RESPONSE", 1, 1);
        set({ needsResponse: r.meta.total });
      } catch {
        // The list shows its own error.
      }
    },

    fetchDetail: async (caseNumber) => {
      set({ detailLoading: true, detailError: null });
      try {
        let d: ReturnDetail;
        if (AUTH_BYPASS) {
          const c = mockCases.find((x) => x.caseNumber === caseNumber);
          if (!c) throw fail("Return case not found", 404);
          d = c;
        } else d = await returnsApi.get(caseNumber);
        set({ details: { ...get().details, [caseNumber]: d }, detailLoading: false });
        return d;
      } catch (e) {
        set({ detailLoading: false, detailError: errorOf(e, "Could not load this return.") });
        return null;
      }
    },

    respond: (caseNumber, body, photos) =>
      run(async () => {
        const text = body.trim();
        if (text.length < RESPONSE_MIN || text.length > RESPONSE_MAX)
          throw fail(`Write ${RESPONSE_MIN} to ${RESPONSE_MAX} characters.`);
        if (photos.length > MAX_EVIDENCE) throw fail(`Attach at most ${MAX_EVIDENCE} photos.`);

        let uploaded: { fileId: string; url: string; contentType: string }[] = [];
        try {
          uploaded = await mediaApi.upload(photos, { purpose: "RETURN_EVIDENCE" });
        } catch (e) {
          throw fail(uploadErrorMessage(e));
        }

        if (AUTH_BYPASS) {
          const c = mockCases.find((x) => x.caseNumber === caseNumber);
          if (!c?.canRespond) throw fail("This return case is closed", 422);
          const now = new Date().toISOString();
          mockCases = mockCases.map((x) =>
            x === c
              ? {
                  ...x,
                  status: x.status === "AWAITING_SELLER_RESPONSE" ? "AWAITING_DECISION" : x.status,
                  respondedAt: x.respondedAt ?? now,
                  messages: [
                    ...x.messages,
                    { from: "SELLER_MEMBER", body: text, at: now, attachments: uploaded.map((u) => ({ ...u })) },
                  ],
                }
              : x,
          );
          return "Response sent to Aariy operations";
        }
        return (await returnsApi.respond(caseNumber, text, uploaded.map((u) => u.fileId))) || "Response sent to Aariy operations";
      }),

    restock: (caseNumber) =>
      run(async () => {
        if (AUTH_BYPASS) {
          const c = mockCases.find((x) => x.caseNumber === caseNumber);
          if (!c || !RESTOCK_STATUSES.includes(c.status))
            throw fail("Returned items can be added back to stock once the return is approved", 422);
          if (c.restocked) throw fail("Nothing left to add back to stock for this return", 400);
          mockCases = mockCases.map((x) => (x === c ? { ...x, restocked: true } : x));
          return "Returned items added back to stock";
        }
        const res = await returnsApi.restock(caseNumber);
        return res.message || `${res.pieces} piece${res.pieces === 1 ? "" : "s"} added back to stock`;
      }),
  };
});
