/**
 * Collections are made by Aariy only. Vendors put their products in them (product form)
 * and ask Aariy for a new one with a request.
 */

/** One row of GET /seller/collections?view=all (active collections of the vendor's market). */
export type Collection = {
  id: string;
  name: string;
  slug: string;
  description: string;
  /** Banner url (already a full url, or made from imageKey). */
  image: string | null;
  /** Products of all vendors in it (archived ones not counted). */
  productCount: number;
  /** The vendor's own products in it. */
  myProducts: number;
  /** Made from this vendor's request ("Requested by you"). */
  mine: boolean;
  updatedAt: string;
};

export type CollectionRequestStatus = "PENDING" | "APPROVED" | "REJECTED";

/** One row of GET /seller/collections?view=requested. */
export type CollectionRequest = {
  id: string;
  name: string;
  description: string;
  status: CollectionRequestStatus;
  rejectionReason: string | null;
  productIds: string[];
  productCount: number;
  /** APPROVED: the collection the products went to (its name can differ from the request). */
  collection: { id: string; name: string; slug: string } | null;
  createdAt: string;
};

/** The "Request a collection" form. */
export type CollectionRequestForm = {
  name: string;
  description: string;
  productIds: string[];
};

export type CollectionListQuery = {
  page: number;
  limit: number;
  search?: string;
};

export type RequestListQuery = CollectionListQuery & { status?: CollectionRequestStatus };

export type CollectionListMeta = { total: number; page: number; limit: number; totalPages: number };

/** A collection a product is in (GET /seller/products/:id → collections). */
export type ProductCollectionRef = { id: string; name: string; slug?: string };

export type CollectionResult = { success: boolean; message: string; id?: string };
