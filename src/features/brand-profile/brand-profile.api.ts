import { http } from "@/shared/api/http";

/**
 * Brand profile page APIs. Each section saves on its own; there is no "save the whole page" call.
 *
 *   GET    /seller/brands                      the seller's brands (one, in practice)
 *   GET    /seller/brands/:id                  one brand, with pendingChange and lastReview
 *   PATCH  /seller/brands/:id                  public brand page (only changed fields). Saved at once,
 *                                              except a live brand's name: Aariy approves it.
 *                                              The slug is read-only here and never sent.
 *   DELETE /seller/brands/:id/pending-change   take back the name waiting for approval
 *   PUT    /seller/profile/bank                bank account (re-verified by Aariy)       BANK_AND_TAX
 *   PUT    /seller/profile/tax                 NTN / STRN / tax status                   BANK_AND_TAX
 *
 * Legal, bank and KYB data still come from GET /seller/onboarding (prefill).
 */

type ApiResult<T = undefined> = { status: boolean; code?: string; message: string; data?: T };

export type BrandChangeFields = {
  name?: string;
  /** Only read (an older pendingChange may hold one); the portal never sends it. */
  slug?: string;
  story?: string | null;
  logoKey?: string | null;
  bannerKey?: string | null;
  /** The API may answer with file ids (pendingChange.changes.logoFileId). */
  logoFileId?: string | null;
  bannerFileId?: string | null;
  /** Some answers may send image URLs instead of keys. */
  logo?: string | null;
  banner?: string | null;
};

export type ApiBrand = {
  id: string;
  name: string;
  slug: string;
  story: string | null;
  status: string;
  isVerified?: boolean;
  /** Image URLs (or keys). */
  logo: string | null;
  banner: string | null;
  logoKey?: string | null;
  bannerKey?: string | null;
  pendingChange: { revisionId: string; changes: BrandChangeFields; submittedAt: string } | null;
  liveProducts?: number;
  /** Only in GET /seller/brands/:id. */
  lastReview?: { status: string; note: string | null; at: string } | null;
};

export type BrandSaveResult = {
  /** false: the name went for approval; a story, logo or banner sent with it is already saved. */
  applied: boolean;
  revisionId?: string;
  status?: string;
  brand: ApiBrand;
};

export type BankBody = { bankName: string; accountTitle: string; accountNumber: string; iban?: string };
export type TaxBody = { cnic?: string; ntn?: string; strn?: string; taxStatus?: "REGISTERED" | "UNREGISTERED" };

export const brandProfileApi = {
  brands: async () => (await http.get<ApiResult<ApiBrand[]>>("/seller/brands")).data,

  brand: async (id: string) => (await http.get<ApiResult<ApiBrand>>(`/seller/brands/${id}`)).data,

  /** Send only the fields the seller changed. */
  updateBrand: async (id: string, body: BrandChangeFields) =>
    (await http.patch<ApiResult<BrandSaveResult>>(`/seller/brands/${id}`, body)).data,

  withdrawChange: async (id: string) =>
    (await http.delete<ApiResult<{ brandId: string; withdrawn: boolean }>>(`/seller/brands/${id}/pending-change`)).data,

  saveBank: async (body: BankBody) => (await http.put<ApiResult<unknown>>("/seller/profile/bank", body)).data,

  saveTax: async (body: TaxBody) => (await http.put<ApiResult<unknown>>("/seller/profile/tax", body)).data,
};
