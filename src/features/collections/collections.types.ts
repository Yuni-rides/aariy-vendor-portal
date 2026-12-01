/** BRAND: made by the vendor (they can edit it). AARIY: made by Aariy staff (view only). */
export type CollectionOwner = "BRAND" | "AARIY";

/** One row of GET /seller/collections. */
export type Collection = {
  id: string;
  name: string;
  slug: string;
  description: string;
  /** Banner url (already a full url, or made from imageKey). */
  image: string | null;
  imageKey: string | null;
  isActive: boolean;
  sortOrder: number;
  metaTitle: string;
  metaDescription: string;
  owner: CollectionOwner;
  brandName?: string;
  /** Archived products are not counted. */
  productCount: number;
  canEdit: boolean;
  updatedAt: string;
};

/** The create / edit form. */
export type CollectionForm = {
  name: string;
  slug: string;
  description: string;
  imageKey: string | null;
  isActive: boolean;
  sortOrder: number;
  metaTitle: string;
  metaDescription: string;
};

export type CollectionListQuery = {
  page: number;
  limit: number;
  search?: string;
  isActive?: boolean;
};

export type CollectionListMeta = { total: number; page: number; limit: number; totalPages: number };

/** A collection a product is in (GET /seller/products/:id → collections). */
export type ProductCollectionRef = { id: string; name: string; slug?: string; owner: CollectionOwner };

export type CollectionResult = { success: boolean; message: string; id?: string };
