import Cookies from "js-cookie";

/**
 * The seller's brand id (GET /seller/onboarding -> data.prefill.brands[0].id), kept in the "brandId" cookie.
 * A seller has one brand; products and size charts are created under it.
 */
const KEY = "brandId";

export const saveBrandId = (id?: string | null) => {
  if (id) Cookies.set(KEY, id, { expires: 7, sameSite: "lax" });
};

export const readBrandId = (): string | null => Cookies.get(KEY) ?? null;

export const clearBrandId = () => Cookies.remove(KEY);

/** Saves the brand id from a GET /seller/onboarding answer, if it has one. */
export const saveBrandIdFrom = (data: any) => saveBrandId(data?.prefill?.brands?.[0]?.id ?? null);

/** Brand id from the cookie, or from GET /seller/onboarding when the cookie is missing. */
export const ensureBrandId = async (): Promise<string | null> => {
  const saved = readBrandId();
  if (saved) return saved;
  const { sellerProfileApi } = await import("@/features/seller-profile/seller-profile.api");
  const res = await sellerProfileApi.get();
  saveBrandIdFrom(res?.data);
  return readBrandId();
};
