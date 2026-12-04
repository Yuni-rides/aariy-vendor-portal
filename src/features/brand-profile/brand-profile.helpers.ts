import type { StatusTone } from "@/components/ui/StatusBadge";
import type { PayoutRequirement } from "@/features/statements/statements.types";
import type { BrandChangeFields } from "./brand-profile.api";
import {
  AddressInput,
  BankInput,
  BankStatus,
  BrandProfile,
  BusinessType,
  PublicField,
  PublicProfile,
} from "./brand-profile.types";

export const STOREFRONT_BRAND_URL = "aariy.pk/brands/";

export const businessTypeLabelMap: Record<BusinessType, string> = {
  SOLE_PROPRIETOR: "Sole proprietor",
  AOP: "AOP (partnership)",
  COMPANY: "Company",
};

export const publicFieldLabelMap: Record<PublicField, string> = {
  brandName: "Brand name",
  slug: "Page URL",
  story: "Brand story",
  logoUrl: "Logo",
  bannerUrl: "Banner",
};

export const bankStatusLabelMap: Record<BankStatus, string> = {
  NOT_VERIFIED: "Not verified",
  PENDING: "Verification pending",
  VERIFIED: "Verified",
};

export const bankStatusToneMap: Record<BankStatus, StatusTone> = {
  NOT_VERIFIED: "warning",
  PENDING: "info",
  VERIFIED: "success",
};

export const PK_BANKS = [
  "Allied Bank",
  "Askari Bank",
  "Bank Alfalah",
  "Bank AL Habib",
  "Faysal Bank",
  "Habib Bank (HBL)",
  "JS Bank",
  "MCB Bank",
  "Meezan Bank",
  "Standard Chartered",
  "United Bank (UBL)",
];

export const PK_CITIES = [
  "Karachi",
  "Lahore",
  "Islamabad",
  "Rawalpindi",
  "Faisalabad",
  "Multan",
  "Hyderabad",
  "Peshawar",
  "Quetta",
  "Sialkot",
  "Gujranwala",
];

/** What the seller last asked for: live values with the pending ones on top. */
export const withPending = (p: BrandProfile): PublicProfile => ({ ...p.live, ...(p.pending?.values ?? {}) });

/** Fields in `draft` that differ from `base`. */
export const diffPublic = (base: PublicProfile, draft: PublicProfile): Partial<PublicProfile> => {
  const out: Partial<PublicProfile> = {};
  (Object.keys(draft) as PublicField[]).forEach((k) => {
    if ((draft[k] ?? null) !== (base[k] ?? null)) (out as Record<string, unknown>)[k] = draft[k];
  });
  return out;
};

export type PublicErrors = Partial<Record<"brandName" | "slug" | "story", string>>;

/** Same rules as PATCH /seller/brands/:id. */
export const NAME_MIN = 2;
export const NAME_MAX = 120;
export const SLUG_MAX = 100;
export const STORY_MAX = 300;

export function validatePublic(p: PublicProfile): PublicErrors {
  const e: PublicErrors = {};
  const name = p.brandName.trim();
  if (!name) e.brandName = "Brand name is required.";
  else if (name.length < NAME_MIN || name.length > NAME_MAX) e.brandName = `Use ${NAME_MIN} to ${NAME_MAX} characters.`;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug)) e.slug = "Use lowercase letters, numbers and single dashes, e.g. maria-b.";
  else if (p.slug.length > SLUG_MAX) e.slug = `Use at most ${SLUG_MAX} characters.`;
  if (p.story.length > STORY_MAX) e.story = `Keep the story under ${STORY_MAX} characters.`;
  return e;
}

/**
 * Body for PATCH /seller/brands/:id: every field that differs from what is live.
 * Saving on top of a change under review replaces it, so fields still under review are sent again.
 * `keys` holds upload keys for images picked on this page (logoUrl/bannerUrl are only previews).
 */
export function brandBody(
  p: BrandProfile,
  draft: PublicProfile,
  keys: { logoKey?: string; bannerKey?: string },
): BrandChangeFields {
  const changed = diffPublic(p.live, draft);
  const body: BrandChangeFields = {};
  if ("brandName" in changed) body.name = draft.brandName.trim();
  if ("slug" in changed) body.slug = draft.slug;
  if ("story" in changed) body.story = draft.story.trim() || null;
  if ("logoUrl" in changed) body.logoKey = draft.logoUrl ? keys.logoKey ?? p.pending?.keys?.logoKey ?? undefined : null;
  if ("bannerUrl" in changed)
    body.bannerKey = draft.bannerUrl ? keys.bannerKey ?? p.pending?.keys?.bannerKey ?? undefined : null;
  // An image whose key we do not know cannot be sent; leave it as it is.
  if (body.logoKey === undefined) delete body.logoKey;
  if (body.bannerKey === undefined) delete body.bannerKey;
  // Saving replaces the change under review: send again an image under review the seller did not touch.
  const touched = diffPublic(withPending(p), draft);
  const k = p.pending?.keys;
  if (!("logoUrl" in touched) && !("logoKey" in body) && k?.logoFileId) body.logoFileId = k.logoFileId;
  if (!("bannerUrl" in touched) && !("bannerKey" in body) && k?.bannerFileId) body.bannerFileId = k.bannerFileId;
  return body;
}

/** Pakistani NTN: 7 digits and a check digit, e.g. 1234567-8. */
export const normaliseNtn = (v: string) => v.replace(/\s/g, "");
export const isValidNtn = (v: string) => /^\d{7}-?\d$/.test(normaliseNtn(v));
/** "1234567-8" -> "•••••67-8" */
export const maskNtn = (v: string) => {
  const d = normaliseNtn(v).replace("-", "");
  return `•••••${d.slice(5, 7)}-${d.slice(7)}`;
};

/** Pakistani IBAN: PK + 2 check digits + 4-letter bank code + 16 digits. */
export const normaliseIban = (v: string) => v.replace(/\s/g, "").toUpperCase();
export const isValidIban = (v: string) => /^PK\d{2}[A-Z]{4}\d{16}$/.test(normaliseIban(v));

export const maskedIban = (last4: string) => `PK•• •••• •••• ${last4}`;

/** STRN: 10 to 17 digits or dashes (PUT /seller/profile/tax), e.g. 17-00-1234-567-89. */
export const normaliseStrn = (v: string) => v.replace(/\s/g, "");
export const isValidStrn = (v: string) => /^[0-9-]{10,17}$/.test(normaliseStrn(v)) && /\d{4}/.test(v.replace(/-/g, ""));
export const maskStrn = (v: string) => `•••••••••${normaliseStrn(v).replace(/-/g, "").slice(-4)}`;

export type BankErrors = Partial<Record<keyof BankInput, string>>;

/** Account number: 8 to 24 digits (spaces and dashes are dropped). */
export const normaliseAccountNumber = (v: string) => v.replace(/[\s-]/g, "");

/** Same rules as PUT /seller/profile/bank. */
export function validateBank(b: BankInput): BankErrors {
  const e: BankErrors = {};
  if (!b.bankName.trim()) e.bankName = "Pick your bank.";
  else if (b.bankName.length > 120) e.bankName = "Use at most 120 characters.";
  if (!b.accountTitle.trim()) e.accountTitle = "Account title is required.";
  else if (b.accountTitle.trim().length > 160) e.accountTitle = "Use at most 160 characters.";
  if (!/^\d{8,24}$/.test(normaliseAccountNumber(b.accountNumber))) e.accountNumber = "Enter 8 to 24 digits.";
  if (b.iban.trim() && !isValidIban(b.iban)) e.iban = "Enter a valid IBAN, e.g. PK36 MEZN 0001 2345 6789 0123.";
  return e;
}

export type AddressErrors = Partial<Record<keyof AddressInput, string>>;

export const isValidPkMobile = (v: string) => /^03\d{2}[\s-]?\d{7}$/.test(v.trim());

export function validateAddress(a: AddressInput): AddressErrors {
  const e: AddressErrors = {};
  if (!a.label.trim()) e.label = "Give it a name, e.g. Main store.";
  if (!a.address.trim()) e.address = "Address is required.";
  if (!a.city) e.city = "Pick a city.";
  if (!a.contactName?.trim()) e.contactName = "Who should the courier ask for?";
  if (!a.phone || !isValidPkMobile(a.phone)) e.phone = "Use a mobile number like 0300 1234567.";
  return e;
}

/** What still blocks payouts. */
export function payoutRequirements(p: BrandProfile | null): PayoutRequirement[] {
  if (!p) return [];
  const missing: PayoutRequirement[] = [];
  if (!p.legal.ntnMasked) missing.push("NTN");
  if (p.bank?.status !== "VERIFIED") missing.push("VERIFIED_BANK_ACCOUNT");
  return missing;
}
