import { create } from "zustand";
import { BRAND_PROFILE_MOCK } from "./brand-profile.mock";
import { brandProfileFromOnboarding, withBrand } from "./brand-profile.mapper";
import { brandProfileApi } from "./brand-profile.api";
import { AUTH_BYPASS } from "@/features/auth/auth.mock";
import { sellerProfileApi } from "@/features/seller-profile/seller-profile.api";
import { saveBrandId, saveBrandIdFrom } from "@/shared/lib/brand-id";
import { normalizeProfile } from "@/features/seller-profile/seller-profile.helpers";
import { mediaApi, uploadErrorMessage } from "@/shared/api/media.api";
import { BankInput, BrandProfile, ProfileResult, PublicProfile } from "./brand-profile.types";
import {
  brandBody,
  diffPublic,
  isValidNtn,
  isValidStrn,
  maskNtn,
  maskStrn,
  normaliseAccountNumber,
  normaliseIban,
  normaliseNtn,
  normaliseStrn,
  validateBank,
  validatePublic,
  withPending,
} from "./brand-profile.helpers";

/** Logo / banner picked on the page, uploaded when the changes are saved. */
export type PickedImages = { logo?: File; banner?: File };

type BrandProfileStore = {
  loading: boolean;
  saving: boolean;
  error: string | null;
  loaded: boolean;
  profile: BrandProfile | null;

  fetchProfile: (force?: boolean) => Promise<void>;
  /** PATCH /seller/brands/:id with the changed public fields (images uploaded first). */
  submitPublic: (draft: PublicProfile, images: PickedImages) => Promise<ProfileResult>;
  /** DELETE /seller/brands/:id/pending-change */
  withdrawPublic: () => Promise<ProfileResult>;
  addNtn: (ntn: string) => Promise<ProfileResult>;
  addStrn: (strn: string) => Promise<ProfileResult>;
  changeBank: (input: BankInput) => Promise<ProfileResult>;
};

/** fileId -> key of images uploaded in this visit, to preview a change the API reports by file id. */
const uploadedFiles: Record<string, string> = {};

const ok = (message: string): ProfileResult => ({ success: true, message });
const no = (message: string, field?: ProfileResult["field"]): ProfileResult => ({ success: false, message, field });

const errorOf = (e: any, fallback = "Something went wrong"): string => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join(" ") : m ?? fallback;
};

/** Which form field a PATCH error belongs to (409 taken slug, 400 "slug: ..."). */
const fieldOf = (e: any, message: string): ProfileResult["field"] => {
  if (e?.response?.status === 409 || /page url|slug/i.test(message)) return "slug";
  if (/^name\b|brand name/i.test(message)) return "brandName";
  if (/^story\b/i.test(message)) return "story";
  return undefined;
};

export const useBrandProfileStore = create<BrandProfileStore>((set, get) => {
  /** Runs `fn` with the saving flag and turns thrown API errors into a result. */
  const run = async (fn: (p: BrandProfile) => Promise<ProfileResult>): Promise<ProfileResult> => {
    const p = get().profile;
    if (!p) return no("Profile is still loading");
    set({ saving: true });
    try {
      return await fn(p);
    } catch (e: any) {
      return no(errorOf(e));
    } finally {
      set({ saving: false });
    }
  };
  const update = (patch: Partial<BrandProfile>) => set({ profile: { ...get().profile!, ...patch } });

  return {
    loading: false,
    saving: false,
    error: null,
    loaded: false,
    profile: null,

    fetchProfile: async (force) => {
      if (get().loaded && !force) return;
      set({ loading: true, error: null });
      try {
        if (AUTH_BYPASS) {
          console.log("[brand-profile] TEST MODE (NEXT_PUBLIC_AUTH_BYPASS=true): mock data, no API call");
          set({ profile: get().profile ?? BRAND_PROFILE_MOCK, loading: false, loaded: true });
          return;
        }
        // Legal, bank, address and KYB data: GET /seller/onboarding (prefill).
        const [onboarding, brands] = await Promise.all([
          sellerProfileApi.get(),
          brandProfileApi.brands().catch((e) => {
            console.log("[brand-profile] GET /seller/brands error:", e?.response?.status, e?.response?.data ?? e);
            return null;
          }),
        ]);
        console.log("[brand-profile] GET /seller/onboarding:", onboarding);
        console.log("[brand-profile] GET /seller/brands:", brands);
        if (!onboarding.status || !onboarding.data) {
          set({ error: onboarding.message ?? "Could not load your brand profile.", loading: false });
          return;
        }
        saveBrandIdFrom(onboarding.data);
        let profile = brandProfileFromOnboarding(normalizeProfile(onboarding.data));

        // Public brand page: GET /seller/brands/:id (has pendingChange and lastReview).
        const brandId = brands?.data?.[0]?.id ?? profile.brandId;
        if (brandId) {
          saveBrandId(brandId);
          const one = await brandProfileApi.brand(brandId).catch((e) => {
            console.log(`[brand-profile] GET /seller/brands/${brandId} error:`, e?.response?.status, e?.response?.data ?? e);
            return null;
          });
          console.log(`[brand-profile] GET /seller/brands/${brandId}:`, one);
          const brand = one?.data ?? brands?.data?.find((b) => b.id === brandId);
          if (brand) profile = withBrand(profile, brand, uploadedFiles);
        }
        set({ profile, loading: false, loaded: true });
      } catch (e: any) {
        set({ error: errorOf(e), loading: false });
      }
    },

    submitPublic: (draft, images) =>
      run(async (p) => {
        if (Object.keys(validatePublic(draft)).length) return no("Please fix the highlighted fields.");
        if (!Object.keys(diffPublic(withPending(p), draft)).length) return no("Nothing changed.");
        if (!p.brandId) return no("No brand found on your account. Contact Aariy.");

        // Nothing differs from what is live any more: the seller undid the change under review.
        if (!Object.keys(diffPublic(p.live, draft)).length) {
          if (AUTH_BYPASS) {
            update({ pending: null });
            return ok("Change withdrawn");
          }
          const res = await brandProfileApi.withdrawChange(p.brandId);
          if (!res.status) return no(res.message);
          update({ pending: null });
          return ok(res.message || "Change withdrawn");
        }

        // 1. Upload new images (POST /media/upload, purpose BRAND_ASSET).
        const keys: { logoKey?: string; bannerKey?: string } = {};
        try {
          const files = [images.logo, images.banner].filter((f): f is File => !!f);
          const uploaded = await mediaApi.upload(files, { purpose: "BRAND_ASSET" });
          let i = 0;
          uploaded.forEach((u) => (uploadedFiles[u.fileId] = u.key));
          if (images.logo) keys.logoKey = uploaded[i++].key;
          if (images.banner) keys.bannerKey = uploaded[i++].key;
        } catch (e) {
          return no(uploadErrorMessage(e));
        }

        // 2. Save only what changed.
        const body = brandBody(p, draft, keys);

        if (AUTH_BYPASS) {
          if (body.slug === "taken-brand")
            return no(`The page URL "${body.slug}" is already taken. Choose another slug.`, "slug");
          const values = diffPublic(p.live, draft);
          if (p.brandStatus !== "ACTIVE") {
            update({ live: { ...p.live, ...values }, pending: null });
            return ok("Brand saved");
          }
          update({
            pending: {
              submittedAt: new Date().toISOString(),
              values,
              keys: { ...p.pending?.keys, ...keys },
              fields: Object.keys(values) as (keyof PublicProfile)[],
            },
          });
          return ok("Sent for review. Buyers see the change after Aariy approves it.");
        }

        try {
          const res = await brandProfileApi.updateBrand(p.brandId, body);
          if (!res.status || !res.data) return no(res.message, fieldOf(null, res.message));
          update(withBrand(get().profile!, res.data.brand, uploadedFiles));
          return ok(res.message || (res.data.applied ? "Brand saved" : "Sent for review."));
        } catch (e: any) {
          const message = errorOf(e);
          return no(message, fieldOf(e, message));
        }
      }),

    withdrawPublic: () =>
      run(async (p) => {
        if (!p.pending) return no("No change is waiting for review");
        if (AUTH_BYPASS) {
          update({ pending: null });
          return ok("Change withdrawn");
        }
        if (!p.brandId) return no("Brand not found");
        const res = await brandProfileApi.withdrawChange(p.brandId);
        if (!res.status) return no(res.message);
        update({ pending: null });
        return ok(res.message || "Change withdrawn");
      }),

    // PUT /seller/profile/tax { ntn }
    addNtn: (ntn) =>
      run(async (p) => {
        if (!isValidNtn(ntn)) return no("Enter a valid NTN, e.g. 1234567-8.");
        const clean = normaliseNtn(ntn);
        let message = "Saved. Aariy will verify the new details.";
        if (!AUTH_BYPASS) {
          const res = await brandProfileApi.saveTax({ ntn: clean });
          if (!res.status) return no(res.message);
          message = res.message || message;
        }
        update({ legal: { ...p.legal, ntnMasked: maskNtn(clean) } });
        return ok(message);
      }),

    // PUT /seller/profile/tax { strn, taxStatus: REGISTERED }
    addStrn: (strn) =>
      run(async (p) => {
        if (!isValidStrn(strn)) return no("Enter a valid STRN: 10 to 17 digits, dashes allowed.");
        const clean = normaliseStrn(strn);
        let message = "Saved. Aariy will verify the new details.";
        if (!AUTH_BYPASS) {
          const res = await brandProfileApi.saveTax({ strn: clean, taxStatus: "REGISTERED" });
          if (!res.status) return no(res.message);
          message = res.message || message;
        }
        update({ legal: { ...p.legal, strnMasked: maskStrn(clean) } });
        return ok(message);
      }),

    // PUT /seller/profile/bank. Payouts stay locked until Aariy verifies the account.
    changeBank: (input) =>
      run(async () => {
        if (Object.keys(validateBank(input)).length) return no("Please fix the highlighted fields.");
        const accountNumber = normaliseAccountNumber(input.accountNumber);
        const iban = normaliseIban(input.iban);
        let message = "Saved. Payouts stay locked until Aariy verifies the account.";
        if (!AUTH_BYPASS) {
          const res = await brandProfileApi.saveBank({
            bankName: input.bankName.trim(),
            accountTitle: input.accountTitle.trim(),
            accountNumber,
            ...(iban ? { iban } : {}),
          });
          if (!res.status) return no(res.message);
          message = res.message || message;
        }
        update({
          bank: {
            bankName: input.bankName.trim(),
            accountTitle: input.accountTitle.trim(),
            ibanLast4: (iban || accountNumber).slice(-4),
            accountNumberMasked: `••••${accountNumber.slice(-4)}`,
            status: "PENDING",
          },
        });
        return ok(message);
      }),
  };
});
