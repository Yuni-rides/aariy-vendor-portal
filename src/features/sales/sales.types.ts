export type SaleState = "LIVE" | "UPCOMING" | "ENDED" | "OFF";
export type SaleScope = "ALL" | "SELECTED";

type SaleBase = {
  id: string;
  name: string;
  description: string | null;
  discountPercent: number;
  startsAt: string;
  endsAt: string;
  state: SaleState;
  /** How many of the vendor's live products it covers. */
  products: number;
};

/** The vendor's own sale. */
export type OwnSale = SaleBase & { appliesTo: SaleScope; isActive: boolean };

/** A sale made by Aariy; it covers the vendor's products only after they apply. */
export type AariySale = SaleBase & { image: string | null; joined: boolean; canApply: boolean };

export type PickedProduct = { id: string; name: string; image: string | null };

export type SaleInput = {
  name: string;
  description: string | null;
  discountPercent: number;
  appliesTo: SaleScope;
  productIds?: string[];
  startsAt: string;
  endsAt: string;
};

export type Paged<T> = { rows: T[]; total: number };

export type SellerNotification = {
  id: string;
  title: string;
  body: string;
  saleId: string | null;
  isRead: boolean;
  createdAt: string;
};

export type SaleResult = { success: boolean; message: string };
