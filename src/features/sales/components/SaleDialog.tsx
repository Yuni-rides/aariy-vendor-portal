"use client";

import { FormEvent, useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { Btn, ChipTabs, Field, fieldClass } from "@/shared/ui/seller";
import { salesApi } from "../sales.api";
import { errorOf, MAX_DISCOUNT, MIN_DISCOUNT, toDateTimeLocal } from "../sales.helpers";
import type { PickedProduct, SaleInput, SaleResult, SaleScope } from "../sales.types";
import { ProductPicker } from "./ProductPicker";

type SaleForm = {
  name: string;
  description: string;
  discountPercent: string;
  appliesTo: SaleScope;
  products: PickedProduct[];
  startsAt: string;
  endsAt: string;
};

type Errors = Partial<Record<"name" | "discountPercent" | "products" | "startsAt" | "endsAt", string>>;

const EMPTY: SaleForm = {
  name: "",
  description: "",
  discountPercent: "",
  appliesTo: "ALL",
  products: [],
  startsAt: "",
  endsAt: "",
};

const SCOPES: { value: SaleScope; label: string }[] = [
  { value: "ALL", label: "All my products" },
  { value: "SELECTED", label: "Only products I choose" },
];

function validate(form: SaleForm): Errors {
  const errors: Errors = {};
  const discount = Number(form.discountPercent);
  if (form.name.trim().length < 2) errors.name = "Enter a name";
  if (!Number.isInteger(discount) || discount < MIN_DISCOUNT || discount > MAX_DISCOUNT)
    errors.discountPercent = `Whole number, ${MIN_DISCOUNT} to ${MAX_DISCOUNT}`;
  if (form.appliesTo === "SELECTED" && !form.products.length) errors.products = "Choose at least one product";
  if (!form.startsAt) errors.startsAt = "Choose when it starts";
  if (!form.endsAt) errors.endsAt = "Choose when it ends";
  else if (form.startsAt && new Date(form.endsAt) <= new Date(form.startsAt)) errors.endsAt = "It must end after it starts";
  return errors;
}

const toInput = (form: SaleForm): SaleInput => ({
  name: form.name.trim(),
  description: form.description.trim() || null,
  discountPercent: Number(form.discountPercent),
  appliesTo: form.appliesTo,
  ...(form.appliesTo === "SELECTED" ? { productIds: form.products.map((p) => p.id) } : {}),
  startsAt: new Date(form.startsAt).toISOString(),
  endsAt: new Date(form.endsAt).toISOString(),
});

type SaleDialogProps = {
  open: boolean;
  /** Set when editing. */
  saleId: string | null;
  saving: boolean;
  onClose: () => void;
  onSave: (id: string | null, input: SaleInput) => Promise<SaleResult>;
};

export function SaleDialog({ open, saleId, ...rest }: SaleDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && rest.onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{saleId ? "Edit sale" : "New sale"}</DialogTitle>
          <DialogDescription>The storefront and checkout use the sale price by themselves.</DialogDescription>
        </DialogHeader>
        {open && <SaleFormBody key={saleId ?? "new"} saleId={saleId} {...rest} />}
      </DialogContent>
    </Dialog>
  );
}

function SaleFormBody({ saleId, saving, onClose, onSave }: Omit<SaleDialogProps, "open">) {
  const [form, setForm] = useState<SaleForm>(EMPTY);
  const [loading, setLoading] = useState(!!saleId);
  const [loadFailed, setLoadFailed] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!saleId) return;
    let current = true;
    salesApi
      .detail(saleId)
      .then(({ sale, picked }) => {
        if (!current) return;
        setForm({
          name: sale.name,
          description: sale.description ?? "",
          discountPercent: String(sale.discountPercent),
          appliesTo: sale.appliesTo,
          products: picked,
          startsAt: toDateTimeLocal(sale.startsAt),
          endsAt: toDateTimeLocal(sale.endsAt),
        });
      })
      .catch((e) => {
        if (!current) return;
        setLoadFailed(true);
        setFormError(errorOf(e, "Could not load this sale."));
      })
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [saleId]);

  const update = (patch: Partial<SaleForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors({});
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length) return;
    const res = await onSave(saleId, toInput(form));
    if (!res.success) setFormError(res.message);
  };

  if (loading) return <p className="py-8 text-center text-sm text-muted-foreground">Loading...</p>;

  return (
    <form onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-4">
      {formError && (
        <p role="alert" className="m-0 text-sm text-destructive">
          {formError}
        </p>
      )}
      {!loadFailed && (
        <>
          <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
            <Field label="Name" htmlFor="sale-name" error={errors.name}>
              <input
                id="sale-name"
                className={fieldClass}
                maxLength={120}
                placeholder="Eid Sale"
                value={form.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            </Field>
            <Field label="Discount (%)" htmlFor="sale-discount" error={errors.discountPercent}>
              <input
                id="sale-discount"
                className={fieldClass}
                inputMode="numeric"
                placeholder="20"
                value={form.discountPercent}
                onChange={(e) => update({ discountPercent: e.target.value })}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Starts" htmlFor="sale-starts" error={errors.startsAt}>
              <input
                id="sale-starts"
                type="datetime-local"
                className={fieldClass}
                value={form.startsAt}
                onChange={(e) => update({ startsAt: e.target.value })}
              />
            </Field>
            <Field label="Ends" htmlFor="sale-ends" error={errors.endsAt}>
              <input
                id="sale-ends"
                type="datetime-local"
                className={fieldClass}
                value={form.endsAt}
                onChange={(e) => update({ endsAt: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Description (optional)" htmlFor="sale-description">
            <textarea
              id="sale-description"
              className={fieldClass}
              rows={2}
              maxLength={2000}
              value={form.description}
              onChange={(e) => update({ description: e.target.value })}
            />
          </Field>
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] text-muted-foreground">What is on sale</span>
            <ChipTabs options={SCOPES} value={form.appliesTo} onChange={(appliesTo) => update({ appliesTo })} />
          </div>
          {form.appliesTo === "SELECTED" && (
            <div>
              <ProductPicker selected={form.products} onChange={(products) => update({ products })} />
              {errors.products && <p className="mt-1 text-xs text-destructive">{errors.products}</p>}
            </div>
          )}
        </>
      )}
      <div className="flex justify-end gap-2.5">
        <Btn onClick={onClose} disabled={saving}>
          Cancel
        </Btn>
        {!loadFailed && (
          <Btn primary type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save sale"}
          </Btn>
        )}
      </div>
    </form>
  );
}
