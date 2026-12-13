import { OrderDetail, OrderLine, SubOrderStatus } from "./orders.types";

/** Test mode only (NEXT_PUBLIC_AUTH_BYPASS): sub-orders in the API's shapes. */
export type MockOrder = OrderDetail & { placedAt: string; destination: string };

const line = (name: string, sku: string, size: string, color: string, rupees: number, quantity = 1): OrderLine => ({
  name,
  sku,
  size,
  color,
  quantity,
  unitPriceMinor: rupees * 100,
  commissionRateBps: 1200,
});

const addDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

const ADDRESS = {
  name: "Ayesha Khan",
  phone: "+923001234567",
  line1: "House 12, Street 4, Block 5",
  line2: "Gulshan-e-Iqbal",
  city: "Karachi",
  region: "SD",
  postalCode: "75300",
  country: "PK",
};

const order = (
  subOrderNumber: string,
  status: SubOrderStatus,
  lines: OrderLine[],
  extra: Partial<MockOrder> = {},
): MockOrder => {
  const placedAt = new Date(Date.now() - 2 * 86_400_000).toISOString();
  return {
    subOrderNumber,
    status,
    dueDispatch: addDays(3),
    sellerDispatchDate: status === "PENDING_ACCEPTANCE" ? null : addDays(2),
    lines,
    totals: { itemsMinor: lines.reduce((n, l) => n + l.unitPriceMinor * l.quantity, 0), currency: "PKR" },
    shipTo: status === "PENDING_ACCEPTANCE" ? { city: "Karachi", region: "SD", country: "PK" } : ADDRESS,
    shipments: [],
    events: [{ from: null, to: "PENDING_ACCEPTANCE", at: placedAt, reason: null }],
    placedAt,
    destination: "PK",
    ...extra,
  };
};

export const ORDERS_MOCK: MockOrder[] = [
  order("ARY-1042-A", "PENDING_ACCEPTANCE", [line("Embroidered lawn 3pc", "MB-L3-M-TL", "M", "Teal", 5000)]),
  order("ARY-1045-A", "PENDING_ACCEPTANCE", [line("Kurta set", "MB-KS-L", "L", "Ivory", 3900)], {
    dueDispatch: addDays(1),
    shipTo: { city: "Lahore", region: "PB", country: "PK" },
  }),
  order("ARY-1046-A", "PENDING_ACCEPTANCE", [
    line("Printed pishwas", "MB-PW-S", "S", "Maroon", 6400),
    line("Dupatta add-on", "MB-DP-01", "One Size", "Maroon", 800),
  ]),
  order("ARY-1047-B", "PENDING_ACCEPTANCE", [line("Kaftan", "MB-KF-M", "M", "Lilac", 7200)], {
    destination: "US",
    shipTo: { city: "Houston", region: "TX", country: "US" },
  }),
  order("ARY-1039-A", "ACCEPTED", [line("Embroidered lawn 3pc", "MB-L3-S-TL", "S", "Teal", 5000, 2)]),
  order("ARY-1035-A", "AWAITING_LABEL", [line("Sharara set", "MB-SH-M", "M", "Lilac", 9800)], {
    shipments: [{ courier: "PKCOURIER", trackingNumber: null, status: "PENDING", kind: "FORWARD" }],
  }),
  order("ARY-1031-A", "SHIPPED", [line("Kurta set", "MB-KS-M", "M", "Ivory", 4200)], {
    shipments: [{ courier: "PKCOURIER", trackingNumber: "TRK884213", status: "IN_TRANSIT", kind: "FORWARD" }],
  }),
  order("ARY-1020-A", "DELIVERED", [line("Maxi", "MB-MX-L", "L", "Emerald", 11500)], {
    shipments: [{ courier: "PKCOURIER", trackingNumber: "TRK771020", status: "DELIVERED", kind: "FORWARD" }],
  }),
  order("ARY-1018-A", "REJECTED_BY_SELLER", [line("Gharara", "MB-GH-S", "S", "Plum", 8900)]),
];
