import type { ProductCollectionRef } from "@/features/collections/collections.types";

export type ProductStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED" | "ARCHIVED";

/** Who created the listing: the seller itself or Aariy staff on its behalf. */
export type ProductAddedBy = "SELLER" | "STAFF";

export type ProductVariant = {
  id: string;
  size: string;
  colour: string;
  sku: string;
  barcode?: string;
  /** Selling price in rupees (sent as priceMinor = Rs × 100). */
  price: number;
  /** Price before discount in rupees, shown crossed out (sent as compareAtMinor). */
  compareAt?: number;
  /** Values of the category's variant fields by code, e.g. { size: "M", color: "Maroon" } (sent as options). */
  options?: Record<string, string>;
  /** Units the seller has on hand (stockOnHand). */
  stock: number;
  /** Units held for pending and confirmed Aariy orders (set by the backend). */
  reserved: number;
};

/** Value of one category field: text, number, yes/no, or several picked options. */
export type AttributeValue = string | number | boolean | string[];

export type CategoryFieldType = "TEXT" | "NUMBER" | "DROPDOWN" | "YES_NO" | "MULTI_SELECT";

/** One field from GET /seller/categories/:id/fields. */
export type CategoryField = {
  key: string;
  label: string;
  type: CategoryFieldType;
  required?: boolean;
  options?: string[];
  /** true: the field is a variant column (e.g. size), not a product detail. */
  isVariant?: boolean;
  /** NUMBER only, e.g. cm. */
  unit?: string | null;
};

/** Brand size chart (GET/POST /seller/size-charts). Shared by the brand's products. */
export type SizeChart = {
  id: string;
  name: string;
  unit: "CM" | "IN";
  /** First column is the size, e.g. ["Size", "Chest", "Waist", "Length"]. */
  columns: string[];
  rows: string[][];
};

export type Product = {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  description: string;
  material?: string;
  /** Washing and care instructions shown on the product page. */
  care?: string;
  /** Days from order to dispatch: from / to (0 to 60). */
  dispatchMinDays: number;
  dispatchMaxDays: number;
  /** Category fields that are not variant columns. */
  attributes: Record<string, AttributeValue>;
  variants: ProductVariant[];
  images: string[];
  /** Photo urls from GET /seller/products/:id, by key. */
  imageUrls?: Record<string, string>;
  sizeChartId?: string;
  /** Customs, only needed to ship abroad. */
  hsCode?: string;
  fibreContent?: string;
  countryOfOrigin?: string;
  /** Declared value in rupees (sent as declaredValueMinor). */
  declaredValue?: number;
  /** Search engine listing. Empty means name and description are used. */
  metaTitle?: string;
  metaDescription?: string;
  /** The vendor's own collections this product is in (sent as collectionIds; replaces the whole list). */
  collectionIds?: string[];
  /** Every collection the product is in, from GET /seller/products/:id (Aariy ones are read-only). */
  collections?: ProductCollectionRef[];
  /** Made by the server from the brand and product name. */
  slug?: string;
  addedBy: ProductAddedBy;
  status: ProductStatus;
  rejectionReason?: string | null;
  updatedAt: string;
};

/** Leaf category (sellers may only list in the last level). */
export type LeafCategory = {
  id: string;
  /** Short name, e.g. "Kurta set". */
  name: string;
  /** Full path, e.g. "Women › Clothing › Eastern Ready to wear › Kurta set". */
  path: string;
  /** Fields of this category (GET /seller/categories/:id/fields). */
  fields: CategoryField[];
  /** false until GET /seller/categories/:id/fields has answered. */
  fieldsLoaded?: boolean;
  /** false: no size chart for this category (e.g. bags, fragrance). Missing counts as true. */
  requiresSizeChart?: boolean;
};

export type ProductTab = "ALL" | ProductStatus;

export type ProductsFilter = {
  tab?: ProductTab;
  categoryId?: string;
  search?: string;
};

export type SaveProductPayload = Omit<
  Product,
  "id" | "status" | "addedBy" | "rejectionReason" | "updatedAt" | "categoryName" | "slug" | "collections"
>;

export type SaveMode = "DRAFT" | "SUBMIT";

export type ProductResult = { success: boolean; message: string; product?: Product };

export type SizeChartResult = { success: boolean; message: string; chart?: SizeChart };

/** One row of GET /seller/products. */
export type ProductRow = {
  id: string;
  slug?: string;
  name: string;
  status: ProductStatus;
  rejectionReason?: string | null;
  categoryId?: string;
  categoryName: string;
  /** Active variants. */
  variants: number;
  /** Stock of all variants together. */
  stock: number;
  addedBy: ProductAddedBy;
  updatedAt: string;
};

export type ProductCounts = Record<ProductTab, number>;

export type ProductListQuery = { page: number; limit: number; status?: ProductStatus; search?: string; categoryId?: string };

export type ProductListMeta = { total: number; page: number; limit: number; totalPages: number };

export type StockResult = { success: boolean; message: string; stockOnHand?: number };
