export type StockStatus = "IN_STOCK" | "LOW" | "OUT";
export type StockSort = "available_asc" | "available_desc" | "name" | "updated";

/** One variant row of GET /seller/stock. */
export type StockItem = {
  variantId: string;
  sku: string;
  size: string | null;
  color: string | null;
  product: { id: string; name: string; status: string };
  /** Image URL (from the S3 key), or null. */
  image: string | null;
  /** Units the seller has. The only number the seller edits. */
  stockOnHand: number;
  /** Held for checkouts and confirmed orders. Read-only. */
  reserved: number;
  /** stockOnHand − reserved, worked out by the backend. */
  available: number;
  lowStockThreshold: number | null;
  status: StockStatus;
  updatedAt: string;
};

export type StockSummary = {
  variants: number;
  inStock: number;
  low: number;
  out: number;
  unitsOnHand: number;
  unitsReserved: number;
};

export type StockQuery = {
  page: number;
  limit: number;
  search?: string;
  status?: StockStatus;
  sort?: StockSort;
  productId?: string;
  categoryId?: string;
};

export type StockMeta = { page: number; limit: number; total: number };

export type StockList = {
  rows: StockItem[];
  meta: StockMeta;
  summary: StockSummary;
  defaultLowStockThreshold: number;
};

/** One line of POST /seller/stock/bulk. The stock screen always sends absolute values. */
export type StockChange = { variantId: string; value: number };

export type StockSaveResult = {
  success: boolean;
  message: string;
  /** variantId of the row a "Line N: ..." error points at. */
  badVariantId?: string;
};
