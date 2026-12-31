"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { toast } from "@/hooks/useToast";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/features/auth/auth.store";
import { hasSellerPermission } from "@/features/auth/seller-access";
import { formatLongDate } from "@/features/orders/orders.helpers";
import { MAX_PHOTO_BYTES } from "@/features/products/products.helpers";
import { Btn, EmptyState, Field, Muted, PageHeader, Panel, PanelTitle, Thumb, fieldClass } from "@/shared/ui/seller";
import { PickedImages, useBrandProfileStore } from "../brand-profile.store";
import { BrandProfile, PickupAddress, ProfileResult, PublicField, PublicProfile } from "../brand-profile.types";
import {
  PublicErrors,
  STORY_MAX,
  STOREFRONT_BRAND_URL,
  bankStatusLabelMap,
  bankStatusToneMap,
  businessTypeLabelMap,
  diffPublic,
  isValidNtn,
  isValidStrn,
  maskedIban,
  publicFieldLabelMap,
  validatePublic,
  withPending,
} from "../brand-profile.helpers";
import { BankModal } from "./BankModal";
import { KybDocumentsCard } from "./KybDocumentsCard";

const notify = (res: ProfileResult) => toast({ title: res.message, variant: res.success ? "default" : "destructive" });

/** Team permissions for this page: PROFILE_EDIT (public brand page) and BANK_AND_TAX. */
function usePagePermissions() {
  const user = useAuthStore((s) => s.user);
  return {
    canEditBrand: hasSellerPermission(user, "PROFILE_EDIT"),
    canEditBankTax: hasSellerPermission(user, "BANK_AND_TAX"),
  };
}

export default function BrandProfilePage() {
  const { profile, loading, saving, error, fetchProfile, submitPublic, withdrawPublic } = useBrandProfileStore();
  const { canEditBrand } = usePagePermissions();
  const [draft, setDraft] = useState<PublicProfile | null>(null);
  const [images, setImages] = useState<PickedImages>({});
  const [errors, setErrors] = useState<PublicErrors>({});
  const [withdrawing, setWithdrawing] = useState(false);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  // Start the form from what the seller last asked for (live + change under review).
  useEffect(() => {
    if (profile && !draft) setDraft(withPending(profile));
  }, [profile, draft]);

  // Public fields edited on this page, not yet saved.
  const unsaved = useMemo(
    () => (profile && draft ? Object.keys(diffPublic(withPending(profile), draft)).length : 0),
    [profile, draft],
  );

  // Warn before leaving with changes that were never saved.
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  if (!profile || !draft) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader title="Brand profile" />
        {error ? (
          <p className="text-sm text-destructive">
            {error}{" "}
            <button type="button" className="cursor-pointer underline" onClick={() => fetchProfile(true)}>
              Try again
            </button>
          </p>
        ) : (
          loading && <Skeleton className="h-64 w-full rounded-2xl" />
        )}
      </div>
    );
  }

  const patch = (p: Partial<PublicProfile>) => {
    setDraft((d) => (d ? { ...d, ...p } : d));
    setErrors((e) => {
      const next = { ...e };
      Object.keys(p).forEach((k) => delete next[k as keyof PublicErrors]);
      return next;
    });
  };

  /** Puts the form back on what the API now holds. */
  const resetForm = () => {
    const p = useBrandProfileStore.getState().profile;
    if (p) setDraft(withPending(p));
    setImages({});
    setErrors({});
  };

  const handleSave = async () => {
    const errs = validatePublic(draft);
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast({ title: "Please fix the highlighted fields.", variant: "destructive" });
      return;
    }
    const res = await submitPublic(draft, images);
    if (!res.success && res.field) setErrors({ [res.field]: res.message });
    else notify(res);
    if (res.success) resetForm();
  };

  const handleWithdraw = async () => {
    const res = await withdrawPublic();
    setWithdrawing(false);
    notify(res);
    if (res.success) resetForm();
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Brand profile">
        {canEditBrand && (
          <>
            <span className={cn("text-[13px]", unsaved ? "text-[#8A5A00]" : "text-muted-foreground")}>
              {unsaved ? `${unsaved} unsaved change${unsaved > 1 ? "s" : ""}` : "No unsaved changes"}
            </span>
            {unsaved > 0 && (
              <Btn onClick={resetForm} disabled={saving}>
                Discard
              </Btn>
            )}
            <Btn
              primary
              onClick={handleSave}
              disabled={saving || !unsaved}
              title={unsaved ? undefined : "Edit your brand page first"}
            >
              {saving ? "Saving..." : "Save changes"}
            </Btn>
          </>
        )}
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <PublicCard
          profile={profile}
          draft={draft}
          errors={errors}
          readOnly={!canEditBrand}
          saving={saving}
          onChange={patch}
          onPickImage={(field, file) => {
            setImages((im) => ({ ...im, [field === "logoUrl" ? "logo" : "banner"]: file }));
            patch({ [field]: URL.createObjectURL(file) });
          }}
          onRemoveImage={(field) => {
            setImages((im) => ({ ...im, [field === "logoUrl" ? "logo" : "banner"]: undefined }));
            patch({ [field]: null });
          }}
          onWithdraw={() => setWithdrawing(true)}
        />
        <LegalCard />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <AddressesCard addresses={profile.addresses} />
        <BankCard />
      </div>

      <KybDocumentsCard />

      <ConfirmDialog
        open={withdrawing}
        title="Take back the change waiting for approval?"
        description="Aariy will stop reviewing it and buyers keep seeing your current details."
        confirmLabel="Take it back"
        destructive
        loading={saving}
        onClose={() => setWithdrawing(false)}
        onConfirm={handleWithdraw}
      />
    </div>
  );
}

/* ---------------- Public brand page ---------------- */

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** "Brand name" -> "brand name", "Page URL" -> "page URL" */
const pendingLabel = (f: PublicField) => publicFieldLabelMap[f].charAt(0).toLowerCase() + publicFieldLabelMap[f].slice(1);

function PublicCard({
  profile,
  draft,
  errors,
  readOnly,
  saving,
  onChange,
  onPickImage,
  onRemoveImage,
  onWithdraw,
}: {
  profile: BrandProfile;
  draft: PublicProfile;
  errors: PublicErrors;
  readOnly: boolean;
  saving: boolean;
  onChange: (p: Partial<PublicProfile>) => void;
  onPickImage: (field: "logoUrl" | "bannerUrl", file: File) => void;
  onRemoveImage: (field: "logoUrl" | "bannerUrl") => void;
  onWithdraw: () => void;
}) {
  const logoRef = useRef<HTMLInputElement>(null);
  const bannerRef = useRef<HTMLInputElement>(null);
  const pendingFields: PublicField[] = profile.pending?.fields ?? [];
  const n = pendingFields.length;
  const reviewed = profile.brandStatus === "ACTIVE";
  const rejected = profile.lastReview?.status === "REJECTED" && !profile.pending ? profile.lastReview : null;

  const pick = (files: FileList | null, field: "logoUrl" | "bannerUrl") => {
    const f = files?.[0];
    if (!f) return;
    if (!IMAGE_TYPES.includes(f.type)) {
      toast({ title: "Pick an image file (JPG, PNG or WEBP).", variant: "destructive" });
      return;
    }
    if (f.size > MAX_PHOTO_BYTES) {
      toast({ title: "Images must be 10 MB or smaller.", variant: "destructive" });
      return;
    }
    onPickImage(field, f);
  };

  return (
    <Panel className="flex flex-col gap-3 lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PanelTitle className="mb-0">Public brand page</PanelTitle>
        {n > 0 ? (
          <StatusBadge tone="warning">In review</StatusBadge>
        ) : (
          <StatusBadge tone="success">Live</StatusBadge>
        )}
      </div>

      {n > 0 && profile.pending && (
        <div className="rounded-[10px] border border-[#F0DFB4] bg-[#FFF8E8] px-3 py-2.5 text-[13px] text-[#6B4A00]">
          New {pendingFields.map(pendingLabel).join(" and ")} {n > 1 ? "are" : "is"} waiting for approval since{" "}
          {formatLongDate(profile.pending.submittedAt)}. Until then buyers see{" "}
          {pendingFields.includes("brandName") ? `the current name, ${profile.live.brandName}` : "your current details"}.
          {!readOnly && (
            <>
              {" "}
              <button
                type="button"
                disabled={saving}
                className="cursor-pointer font-medium text-primary hover:underline disabled:opacity-50"
                onClick={onWithdraw}
              >
                Take it back
              </button>
            </>
          )}
        </div>
      )}

      {rejected && (
        <div className="rounded-[10px] border border-[#F3C9C4] bg-[#FDF0EE] px-3 py-2.5 text-[13px] text-destructive">
          Your last change was not approved{rejected.at ? ` (${formatLongDate(rejected.at)})` : ""}
          {rejected.note ? `: ${rejected.note}` : "."}
        </div>
      )}

      {draft.bannerUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={draft.bannerUrl} alt="Banner preview" className="h-28 w-full rounded-xl object-cover" />
      )}

      <div className="flex flex-wrap gap-3">
        <Field label="Brand name" htmlFor="bn" error={errors.brandName} className="min-w-[180px] flex-1">
          <input
            id="bn"
            className={fieldClass}
            maxLength={120}
            disabled={readOnly}
            value={draft.brandName}
            onChange={(e) => onChange({ brandName: e.target.value })}
          />
          {reviewed && !readOnly && !errors.brandName && (
            <p className="mb-0 mt-1 text-xs text-muted-foreground">A new brand name goes live after Aariy approves it.</p>
          )}
        </Field>
        <Field label="Page URL" htmlFor="sl" className="min-w-[180px] flex-1">
          <input
            id="sl"
            className={cn(fieldClass, "bg-muted/60 text-muted-foreground")}
            readOnly
            value={profile.live.slug}
          />
          <p className="mb-0 mt-1 text-xs text-muted-foreground">{STOREFRONT_BRAND_URL + profile.live.slug}</p>
        </Field>
      </div>
      <Field label="Brand story" htmlFor="st" error={errors.story}>
        <textarea
          id="st"
          rows={3}
          maxLength={STORY_MAX}
          disabled={readOnly}
          className={fieldClass}
          value={draft.story}
          onChange={(e) => onChange({ story: e.target.value })}
        />
        <p className="mb-0 mt-1 text-right text-xs text-muted-foreground">
          {draft.story.length}/{STORY_MAX}
        </p>
      </Field>
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-3">
          <Thumb src={draft.logoUrl ?? undefined} className="rounded-full" />
          <Btn onClick={() => logoRef.current?.click()}>{draft.logoUrl ? "Change logo" : "Upload logo"}</Btn>
          <Btn onClick={() => bannerRef.current?.click()}>{draft.bannerUrl ? "Change banner" : "Upload banner"}</Btn>
          {draft.logoUrl && (
            <button type="button" className="cursor-pointer text-[13px] text-destructive hover:underline" onClick={() => onRemoveImage("logoUrl")}>
              Remove logo
            </button>
          )}
          {draft.bannerUrl && (
            <button type="button" className="cursor-pointer text-[13px] text-destructive hover:underline" onClick={() => onRemoveImage("bannerUrl")}>
              Remove banner
            </button>
          )}
          <input ref={logoRef} type="file" accept={IMAGE_TYPES.join(",")} hidden onChange={(e) => { pick(e.target.files, "logoUrl"); e.target.value = ""; }} />
          <input ref={bannerRef} type="file" accept={IMAGE_TYPES.join(",")} hidden onChange={(e) => { pick(e.target.files, "bannerUrl"); e.target.value = ""; }} />
        </div>
      )}
      <Muted>
        {readOnly
          ? "You can view the brand page. Ask the account owner for the Brand profile permission to edit it."
          : reviewed
            ? "Story, logo and banner changes save straight away."
            : "Changes save straight away."}
      </Muted>
    </Panel>
  );
}

/* ---------------- Legal details ---------------- */

function LegalCard() {
  const { profile, saving, addNtn } = useBrandProfileStore();
  const { canEditBankTax } = usePagePermissions();
  const [ntn, setNtn] = useState("");
  const [ntnError, setNtnError] = useState<string>();
  if (!profile) return null;
  const { legal } = profile;

  const handleNtn = async () => {
    if (!isValidNtn(ntn)) {
      setNtnError("Enter a valid NTN, e.g. 1234567-8.");
      return;
    }
    setNtnError(undefined);
    const res = await addNtn(ntn);
    notify(res);
    if (res.success) setNtn("");
  };

  return (
    <Panel className="flex flex-col gap-3">
      <PanelTitle className="mb-0">Legal details</PanelTitle>
      <div>
        <StatusBadge tone="info">Locked after approval</StatusBadge>
      </div>
      <div className="text-[13px] leading-6 text-muted-foreground">
        Legal name: {legal.legalName}
        <br />
        Business type: {businessTypeLabelMap[legal.businessType]}
        <br />
        Email: {legal.email}
        <br />
        Phone: {legal.phoneMasked}
        <br />
        NTN: {legal.ntnMasked ?? <span className="text-[#8A5A00]">Not added</span>}
        <br />
        STRN: {legal.strnMasked ?? "Not registered for sales tax"}
        <br />
        CNIC / SSN: {legal.cnicMasked}
      </div>
      {canEditBankTax && !legal.ntnMasked && (
        <div className="flex flex-col gap-2">
          <Field label="Add your NTN to receive payouts" htmlFor="ntn" error={ntnError}>
            <input
              id="ntn"
              autoComplete="off"
              className={fieldClass}
              placeholder="1234567-8"
              value={ntn}
              onChange={(e) => setNtn(e.target.value)}
            />
          </Field>
          <div>
            <Btn onClick={handleNtn} disabled={saving || !ntn.trim()}>
              Save NTN
            </Btn>
          </div>
          <Muted>Aariy verifies the NTN before payouts.</Muted>
        </div>
      )}
      {canEditBankTax && !legal.strnMasked && <StrnForm />}
      <Muted>Other legal details are locked. Contact Aariy to change them.</Muted>
    </Panel>
  );
}

/** STRN is optional: only sellers registered for sales tax add it. */
function StrnForm() {
  const { saving, addStrn } = useBrandProfileStore();
  const [open, setOpen] = useState(false);
  const [strn, setStrn] = useState("");
  const [err, setErr] = useState<string>();

  if (!open) {
    return (
      <button type="button" className="cursor-pointer self-start text-[13px] text-primary hover:underline" onClick={() => setOpen(true)}>
        Registered for sales tax? Add STRN
      </button>
    );
  }

  const handleSave = async () => {
    if (!isValidStrn(strn)) {
      setErr("Enter a valid STRN: 10 to 17 digits, dashes allowed.");
      return;
    }
    setErr(undefined);
    const res = await addStrn(strn);
    notify(res);
    if (res.success) setOpen(false);
  };

  return (
    <div className="flex flex-col gap-2">
      <Field label="STRN (sales tax registration number)" htmlFor="strn" error={err}>
        <input
          id="strn"
          inputMode="numeric"
          autoComplete="off"
          className={fieldClass}
          placeholder="17-00-1234-567-89"
          value={strn}
          onChange={(e) => setStrn(e.target.value)}
        />
      </Field>
      <div className="flex gap-2">
        <Btn onClick={handleSave} disabled={saving || !strn.trim()}>
          {saving ? "Saving..." : "Save STRN"}
        </Btn>
        <Btn onClick={() => setOpen(false)}>Cancel</Btn>
      </div>
    </div>
  );
}

/* ---------------- Pickup addresses ---------------- */

/** View only: there is no pickup address API yet. */
function AddressesCard({ addresses }: { addresses: PickupAddress[] }) {
  return (
    <Panel className="flex flex-col gap-3 lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PanelTitle className="mb-0">Pickup addresses</PanelTitle>
        <Btn disabled title="Contact Aariy to add a pickup address">
          Add address
        </Btn>
      </div>
      {addresses.length === 0 && <EmptyState>No pickup address on file. Contact Aariy to add one.</EmptyState>}
      {addresses.map((a) => (
        <div key={a.id} className={cn("rounded-[10px] px-3 py-2.5", a.isDefault && "bg-muted/60")}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-medium">{a.label}</span>
            <StatusBadge tone={a.isDefault ? "success" : "info"}>{a.isDefault ? "Default" : "Active"}</StatusBadge>
          </div>
          <Muted>
            {a.address}
            {a.city && `, ${a.city}`}
            {a.contactName && <> · {a.contactName}</>}
            {a.phone && <> · {a.phone}</>}
          </Muted>
        </div>
      ))}
      <Muted>To add or change a pickup address, contact Aariy.</Muted>
    </Panel>
  );
}

/* ---------------- Bank account ---------------- */

function BankCard() {
  const bank = useBrandProfileStore((s) => s.profile?.bank ?? null);
  const { canEditBankTax } = usePagePermissions();
  const [open, setOpen] = useState(false);

  return (
    <Panel className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PanelTitle className="mb-0">Bank account</PanelTitle>
        {bank ? (
          <StatusBadge tone={bankStatusToneMap[bank.status]}>{bankStatusLabelMap[bank.status]}</StatusBadge>
        ) : (
          <StatusBadge tone="danger">Not added</StatusBadge>
        )}
      </div>
      {bank ? (
        <Muted>
          {bank.bankName} · {bank.accountNumberMasked ? `Account ${bank.accountNumberMasked}` : maskedIban(bank.ibanLast4)}
          <br />
          {bank.accountTitle}
        </Muted>
      ) : (
        <Muted>Add a bank account to receive payouts.</Muted>
      )}
      {canEditBankTax && (
        <div>
          <Btn onClick={() => setOpen(true)}>{bank ? "Change account" : "Add account"}</Btn>
        </div>
      )}
      <Muted>
        {bank?.status === "PENDING"
          ? "Payouts stay locked until Aariy verifies the account."
          : "Changes are re-verified before payouts."}
      </Muted>
      {canEditBankTax && <BankModal open={open} onClose={() => setOpen(false)} />}
    </Panel>
  );
}
