/**
 * A sub-order is the seller's part of an Aariy order (e.g. ARY-1042-A). It shows in the
 * portal once the buyer has paid or confirmed cash on delivery. Amounts are minor units
 * (paisa / cents): 500000 = PKR 5,000.
 */
export type SubOrderStatus =
  | "PENDING_ACCEPTANCE"
  | "ACCEPTED"
  | "REJECTED_BY_SELLER"
  | "AT_HUB"
  | "QC_FAILED"
  | "READY_TO_SHIP"
  | "AWAITING_LABEL"
  | "SHIPPED"
  | "DELIVERED"
  | "DELIVERY_FAILED"
  | "RETURNED_TO_ORIGIN"
  | "CANCELLED"
  | "COMPLETED";

export type OrderTab = "NEW" | "TO_PACK" | "SHIPPED" | "DELIVERED" | "CANCELLED";

/** One card in the list (GET /seller/orders). */
export type OrderRow = {
  subOrderNumber: string;
  status: SubOrderStatus;
  /** Pieces in the sub-order. */
  items: number;
  amountMinor: number;
  currency: string;
  /** Latest dispatch date promised to the buyer (YYYY-MM-DD). */
  dueDispatch: string;
  placedAt: string;
  /** Country the parcel goes to (PK, US). */
  destination: string;
};

export type OrderLine = {
  name: string;
  sku: string;
  size: string | null;
  color: string | null;
  quantity: number;
  unitPriceMinor: number;
  /** Aariy commission in basis points: 1200 = 12%. */
  commissionRateBps: number;
};

/** Before the order is accepted only city, region and country come. */
export type ShipTo = {
  name?: string | null;
  phone?: string | null;
  line1?: string | null;
  line2?: string | null;
  city: string | null;
  region: string | null;
  postalCode?: string | null;
  country: string | null;
};

export type Shipment = {
  courier: string;
  trackingNumber: string | null;
  status: string;
  kind?: string | null;
};

export type OrderEvent = {
  from: SubOrderStatus | null;
  to: SubOrderStatus;
  at: string;
  reason: string | null;
};

/** GET /seller/orders/:subOrderNumber */
export type OrderDetail = {
  subOrderNumber: string;
  status: SubOrderStatus;
  dueDispatch: string;
  /** The date the seller set when accepting. */
  sellerDispatchDate: string | null;
  lines: OrderLine[];
  totals: { itemsMinor: number; currency: string };
  shipTo: ShipTo;
  shipments: Shipment[];
  events: OrderEvent[];
  /** Kept from the list row (not in the detail answer): decides the courier. */
  destination?: string;
};

export type OrderMeta = { page: number; limit: number; total: number };

export type OrderResult = { success: boolean; message: string };

export type DispatchInput = { courierCode: string; trackingNumber?: string };
