import type { DocKey, UploadedDoc } from "@/features/onboarding/onboarding.types";

/** What buyers see on the brand page. A live brand's new name is approved by Aariy first. */
export type PublicProfile = {
  brandName: string;
  /** Page URL: aariy.pk/brands/<slug>. Read-only for the seller. */
  slug: string;
  story: string;
  logoUrl: string | null;
  bannerUrl: string | null;
};

export type PublicField = keyof PublicProfile;

export type PendingReview = {
  submittedAt: string;
  /** Only the fields that changed, with their new values. */
  values: Partial<PublicProfile>;
  /** Logo / banner waiting for review, as keys or file ids (sent again if the seller saves on top of it). */
  keys?: { logoKey?: string | null; bannerKey?: string | null; logoFileId?: string; bannerFileId?: string };
  /** Every field under review, including an image we have no preview for (only its file id). */
  fields: PublicField[];
};

/** Admin's last decision on a public change (GET /seller/brands/:id → lastReview). */
export type LastReview = { status: string; note: string | null; at: string };

/** AOP = association of persons (partnership firm). */
export type BusinessType = "SOLE_PROPRIETOR" | "AOP" | "COMPANY";

/** Locked after approval; the backend only returns masked numbers. */
export type LegalDetails = {
  legalName: string;
  businessType: BusinessType;
  /** Masked NTN, or null when the seller has not added it yet. */
  ntnMasked: string | null;
  /** Sales tax registration number, only for sales-tax registered sellers. */
  strnMasked: string | null;
  cnicMasked: string;
  /** Contact on file for the business (admin "Add seller": email and phone number). */
  email: string;
  phoneMasked: string;
};

export type KybDocStatus = "APPROVED" | "IN_REVIEW" | "REJECTED";

/** A KYB file on record. New or replaced files go back to Aariy review. */
export type KybDoc = UploadedDoc & {
  status: KybDocStatus;
  note?: string | null;
  /** Link to open the file (S3 base URL + key). */
  url?: string | null;
};

export type OtherKybDoc = KybDoc & { id: string; label: string };

export type KybDocuments = {
  /** Same six slots as onboarding and the admin "Add seller" form. */
  documents: Partial<Record<DocKey, KybDoc>>;
  others: OtherKybDoc[];
};

export type PickupAddress = {
  id: string;
  label: string;
  address: string;
  city: string;
  contactName?: string;
  phone?: string;
  isDefault?: boolean;
};

export type AddressInput = Omit<PickupAddress, "id" | "isDefault">;

export type BankStatus = "NOT_VERIFIED" | "PENDING" | "VERIFIED";

export type BankAccount = {
  bankName: string;
  accountTitle: string;
  ibanLast4: string;
  /** Masked account number from the API, e.g. "••••3933"; shown instead of the IBAN when set. */
  accountNumberMasked?: string | null;
  status: BankStatus;
};

/** PUT /seller/profile/bank. IBAN is optional. */
export type BankInput = { bankName: string; accountTitle: string; accountNumber: string; iban: string };

export type BrandProfile = {
  /** Brand being edited (PATCH /seller/brands/:id); null when the seller has none yet. */
  brandId: string | null;
  /** ACTIVE once approved: a new name then waits for Aariy's approval. */
  brandStatus: string | null;
  lastReview: LastReview | null;
  live: PublicProfile;
  pending: PendingReview | null;
  legal: LegalDetails;
  addresses: PickupAddress[];
  bank: BankAccount | null;
  kyb: KybDocuments;
};

export type ProfileResult = {
  success: boolean;
  message: string;
  /** Form field the error belongs to (e.g. a taken Page URL). */
  field?: "brandName" | "story";
};
