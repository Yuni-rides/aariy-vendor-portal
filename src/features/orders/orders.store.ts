import { create } from "zustand";
import { AUTH_BYPASS } from "@/features/auth/auth.mock";
import { ordersApi } from "./orders.api";
import { ORDERS_MOCK, MockOrder } from "./orders.mock";
import { TAB_STATUSES, todayIso } from "./orders.helpers";
import type { DispatchInput, OrderDetail, OrderMeta, OrderResult, OrderRow, OrderTab, SubOrderStatus } from "./orders.types";

export const PAGE_SIZE = 20;
/** A tab with several statuses loads each status's first page (the API's largest) and pages here. */
const MULTI_LIMIT = 100;

type Counts = { NEW: number | null; TO_PACK: number | null };

type OrdersStore = {
  rows: OrderRow[];
  meta: OrderMeta;
  loading: boolean;
  error: string | null;
  counts: Counts;
  /** Dashboard "Order inbox": open orders (new, to pack, awaiting tracking), earliest dispatch first. */
  inbox: OrderRow[];
  inboxLoading: boolean;
  details: Record<string, OrderDetail>;
  detailLoading: boolean;
  detailError: string | null;
  saving: boolean;

  fetchList: (tab: OrderTab, page: number) => Promise<void>;
  /** "New · 6" and "To pack · 2": meta.total of a one-row call. */
  fetchCounts: () => Promise<void>;
  fetchInbox: (limit?: number) => Promise<void>;
  fetchDetail: (n: string) => Promise<OrderDetail | null>;
  accept: (n: string, dispatchDate: string) => Promise<OrderResult>;
  reject: (n: string, reason: string) => Promise<OrderResult>;
  dispatch: (n: string, input: DispatchInput) => Promise<OrderResult>;
  addTracking: (n: string, input: Required<DispatchInput>) => Promise<OrderResult>;
};

const errorOf = (e: any, fallback = "Something went wrong"): string => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join(" ") : m ?? fallback;
};

/* ---------------- Test mode ---------------- */

let mockOrders: MockOrder[] = ORDERS_MOCK.map((o) => ({ ...o }));

const mockRow = (o: MockOrder): OrderRow => ({
  subOrderNumber: o.subOrderNumber,
  status: o.status,
  items: o.lines.reduce((n, l) => n + l.quantity, 0),
  amountMinor: o.totals.itemsMinor,
  currency: o.totals.currency,
  dueDispatch: o.dueDispatch,
  placedAt: o.placedAt,
  destination: o.destination,
});

function mockList(status: SubOrderStatus | undefined, page: number, limit: number) {
  const all = mockOrders
    .filter((o) => !status || o.status === status)
    .sort((a, b) => a.dueDispatch.localeCompare(b.dueDispatch))
    .map(mockRow);
  return { rows: all.slice((page - 1) * limit, page * limit), meta: { page, limit, total: all.length } };
}

/** Same rules as the API. */
function mockMove(n: string, from: SubOrderStatus[], to: SubOrderStatus, patch: Partial<MockOrder> = {}, reason: string | null = null) {
  const o = mockOrders.find((x) => x.subOrderNumber === n);
  if (!o) throw { response: { status: 404, data: { message: "Order not found" } } };
  if (!from.includes(o.status))
    throw { response: { status: 422, data: { message: `Cannot move suborder from ${o.status} to ${to}` } } };
  const event = { from: o.status, to, at: new Date().toISOString(), reason };
  mockOrders = mockOrders.map((x) => (x === o ? { ...x, ...patch, status: to, events: [...x.events, event] } : x));
}

const usedTracking = () => new Set(mockOrders.flatMap((o) => o.shipments.map((s) => s.trackingNumber)).filter(Boolean));

const mockShipment = (input: DispatchInput, o: MockOrder) => {
  if (input.courierCode !== (o.destination === "US" ? "XBORDER" : "PKCOURIER"))
    throw { response: { status: 404, data: { message: "Unknown courier for this destination" } } };
  if (input.trackingNumber && usedTracking().has(input.trackingNumber))
    throw { response: { status: 409, data: { message: "This tracking number is already used" } } };
  return {
    courier: input.courierCode,
    trackingNumber: input.trackingNumber ?? null,
    status: input.trackingNumber ? "IN_TRANSIT" : "PENDING",
    kind: "FORWARD",
  };
};

const MOCK_FULL_ADDRESS = {
  name: "Ayesha Khan",
  phone: "+923001234567",
  line1: "House 12, Street 4, Block 5",
  line2: "Gulshan-e-Iqbal",
  postalCode: "75300",
};

/* ---------------- Store ---------------- */

/** Only the newest list request may write its answer. */
let listRequest = 0;

export const useOrdersStore = create<OrdersStore>((set, get) => {
  const list = (status: SubOrderStatus | undefined, page: number, limit: number) =>
    AUTH_BYPASS ? Promise.resolve(mockList(status, page, limit)) : ordersApi.list({ status, page, limit });

  /** Runs an action with the saving flag; errors become a failed result. */
  const run = async (fn: () => Promise<string>): Promise<OrderResult> => {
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
    counts: { NEW: null, TO_PACK: null },
    inbox: [],
    inboxLoading: false,
    details: {},
    detailLoading: false,
    detailError: null,
    saving: false,

    fetchList: async (tab, page) => {
      const req = ++listRequest;
      set({ loading: true, error: null });
      try {
        const statuses = TAB_STATUSES[tab];
        let rows: OrderRow[];
        let meta: OrderMeta;
        if (statuses.length === 1) {
          ({ rows, meta } = await list(statuses[0], page, PAGE_SIZE));
        } else {
          const parts = await Promise.all(statuses.map((s) => list(s, 1, MULTI_LIMIT)));
          const all = parts.flatMap((p) => p.rows).sort((a, b) => a.dueDispatch.localeCompare(b.dueDispatch));
          rows = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
          meta = { page, limit: PAGE_SIZE, total: all.length };
        }
        if (req !== listRequest) return;
        set({ rows, meta, loading: false });
        if (tab === "NEW" || tab === "TO_PACK") set({ counts: { ...get().counts, [tab]: meta.total } });
      } catch (e) {
        if (req === listRequest) set({ loading: false, error: errorOf(e, "Could not load orders.") });
      }
    },

    fetchCounts: async () => {
      try {
        const [n, p] = await Promise.all([list("PENDING_ACCEPTANCE", 1, 1), list("ACCEPTED", 1, 1)]);
        set({ counts: { NEW: n.meta.total, TO_PACK: p.meta.total } });
      } catch {
        // Counts are a hint; the list shows its own error.
      }
    },

    fetchInbox: async (limit = 5) => {
      set({ inboxLoading: true });
      try {
        const statuses: SubOrderStatus[] = ["PENDING_ACCEPTANCE", "ACCEPTED", "AWAITING_LABEL"];
        const parts = await Promise.all(statuses.map((s) => list(s, 1, limit)));
        const inbox = parts
          .flatMap((p) => p.rows)
          .sort((a, b) => a.dueDispatch.localeCompare(b.dueDispatch))
          .slice(0, limit);
        set({ inbox, inboxLoading: false, counts: { NEW: parts[0].meta.total, TO_PACK: parts[1].meta.total } });
      } catch {
        set({ inboxLoading: false });
      }
    },

    fetchDetail: async (n) => {
      set({ detailLoading: true, detailError: null });
      try {
        let d: OrderDetail;
        if (AUTH_BYPASS) {
          const o = mockOrders.find((x) => x.subOrderNumber === n);
          if (!o) throw { response: { data: { message: "Order not found" } } };
          d = o;
        } else {
          d = await ordersApi.get(n);
          const row = get().rows.find((r) => r.subOrderNumber === n);
          d.destination = row?.destination ?? d.shipTo.country ?? undefined;
        }
        set({ details: { ...get().details, [n]: d }, detailLoading: false });
        return d;
      } catch (e) {
        set({ detailLoading: false, detailError: errorOf(e, "Could not load this order.") });
        return null;
      }
    },

    accept: (n, dispatchDate) =>
      run(async () => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dispatchDate)) throw { response: { data: { message: "Pick a dispatch date." } } };
        if (dispatchDate < todayIso())
          throw { response: { status: 422, data: { message: "Dispatch date cannot be in the past" } } };
        if (AUTH_BYPASS) {
          const o = mockOrders.find((x) => x.subOrderNumber === n);
          mockMove(n, ["PENDING_ACCEPTANCE"], "ACCEPTED", {
            sellerDispatchDate: dispatchDate,
            shipTo: { ...o?.shipTo, ...MOCK_FULL_ADDRESS } as MockOrder["shipTo"],
          });
          return "Order accepted";
        }
        return (await ordersApi.accept(n, dispatchDate)).message || "Order accepted";
      }),

    reject: (n, reason) =>
      run(async () => {
        if (AUTH_BYPASS) {
          mockMove(n, ["PENDING_ACCEPTANCE"], "REJECTED_BY_SELLER", {}, reason);
          return "Order rejected";
        }
        return (await ordersApi.reject(n, reason)).message || "Order rejected";
      }),

    dispatch: (n, input) =>
      run(async () => {
        if (AUTH_BYPASS) {
          const o = mockOrders.find((x) => x.subOrderNumber === n)!;
          const shipment = mockShipment(input, o);
          const to = input.trackingNumber ? "SHIPPED" : "AWAITING_LABEL";
          mockMove(n, ["ACCEPTED"], to, { shipments: [...(o?.shipments ?? []), shipment] });
          return to === "SHIPPED" ? "Dispatched" : "Saved as awaiting label. The buyer is told once tracking is added.";
        }
        return (await ordersApi.dispatch(n, input)).message || "Dispatched";
      }),

    addTracking: (n, input) =>
      run(async () => {
        if (AUTH_BYPASS) {
          const o = mockOrders.find((x) => x.subOrderNumber === n)!;
          const shipment = mockShipment(input, o);
          mockMove(n, ["AWAITING_LABEL"], "SHIPPED", {
            shipments: [...(o?.shipments ?? []).filter((s) => s.trackingNumber), shipment],
          });
          return "Tracking added";
        }
        return (await ordersApi.addTracking(n, input)).message || "Tracking added";
      }),
  };
});
