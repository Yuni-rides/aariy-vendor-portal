import type { StatusTone } from "@/components/ui/StatusBadge";
import { CategoryField, LeafCategory, Product, ProductRow, ProductStatus, ProductTab, SaveMode, SaveProductPayload } from "./products.types";

export const productStatusLabelMap: Record<ProductStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "In review",
  APPROVED: "Live",
  REJECTED: "Rejected",
  ARCHIVED: "Archived",
};

export const productStatusToneMap: Record<ProductStatus, StatusTone> = {
  DRAFT: "warning",
  SUBMITTED: "info",
  APPROVED: "success",
  REJECTED: "danger",
  ARCHIVED: "neutral",
};

export const PRODUCT_TABS: { value: ProductTab; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "DRAFT", label: "Draft" },
  { value: "SUBMITTED", label: "In review" },
  { value: "APPROVED", label: "Live" },
  { value: "REJECTED", label: "Rejected" },
  { value: "ARCHIVED", label: "Archived" },
];

export const totalStock = (p: Product) => p.variants.reduce((sum, v) => sum + v.stock, 0);

/** Archived products can only be viewed. */
export const isReadOnly = (p: { status: ProductStatus }) => p.status === "ARCHIVED";

/** What a row can do, by status (listing spec). */
export const canSubmit = (p: { status: ProductStatus }) => p.status === "DRAFT" || p.status === "REJECTED";
export const canArchive = (p: { status: ProductStatus }) => p.status !== "ARCHIVED";
export const canEditStock = (p: { status: ProductStatus }) => p.status === "APPROVED";

/** Row action label in the products table. */
export const rowActionLabel = (p: { status: ProductStatus }) => {
  if (isReadOnly(p)) return "View";
  if (p.status === "REJECTED") return "Fix";
  if (p.status === "DRAFT") return "Continue";
  return "Edit";
};

/** Product -> listing row (test mode, where the list is made locally). */
export const rowOf = (p: Product): ProductRow => ({
  id: p.id,
  slug: p.slug,
  name: p.name,
  status: p.status,
  rejectionReason: p.rejectionReason,
  categoryId: p.categoryId,
  categoryName: p.categoryName,
  variants: p.variants.length,
  stock: totalStock(p),
  addedBy: p.addedBy,
  updatedAt: p.updatedAt,
});

export const MIN_PHOTOS = 3;
export const MAX_PHOTOS = 12;
/** POST /media/upload takes files up to 10 MB. */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const MAX_VARIANTS = 60;
export const MAX_DISPATCH_DAYS = 60;
export const META_TITLE_MAX = 70;
export const META_DESCRIPTION_MAX = 160;

/** Letters, digits, dot, dash and underscore; 1 to 64 characters (API rule). */
export const SKU_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;


/** Every variant column of the category, in order (e.g. size, color). */
export const variantFieldsOf = (c?: LeafCategory | null): CategoryField[] => c?.fields.filter((f) => f.isVariant) ?? [];

const isColourKey = (k: string) => /^colou?r$/i.test(k);

/** true when colour is one of the category's variant fields (then there is no free colour box). */
export const colourIsVariant = (c?: LeafCategory | null) => variantFieldsOf(c).some((f) => isColourKey(f.key));

/** Size chart section and check: only when the category asks for one. */
export const needsSizeChart = (c?: LeafCategory | null) => c?.requiresSizeChart !== false;

/** Size and colour labels for lists and the stock screen, made from the variant field values. */
export function withVariantLabels<T extends { size: string; colour: string; options?: Record<string, string> }>(
  v: T,
  c?: LeafCategory | null,
): T {
  const fields = variantFieldsOf(c);
  if (!fields.length) return { ...v, options: undefined };
  const options = Object.fromEntries(fields.map((f) => [f.key, (v.options?.[f.key] ?? "").trim()]));
  const colourField = fields.find((f) => isColourKey(f.key));
  const size = fields
    .filter((f) => !isColourKey(f.key))
    .map((f) => options[f.key])
    .filter(Boolean)
    .join(" / ");
  return { ...v, options, size, colour: colourField ? options[colourField.key] : v.colour };
}

/** Category fields shown as "Product details" (everything that is not a variant column). */
export const detailFieldsOf = (c?: LeafCategory | null): CategoryField[] => c?.fields.filter((f) => !f.isVariant) ?? [];

const isEmptyValue = (v: unknown) =>
  v === undefined || v === null || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && v.length === 0);

/** "Rs 45,000" style number for inputs; empty for 0 / not set. */
export const formatRs = (n?: number) => (n ? n.toLocaleString("en-PK") : "");

/** Reads "45,000" or "45000" as 45000; empty or invalid as 0. */
export const parseRs = (s: string) => {
  const n = Number(s.replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? Math.round(n) : 0;
};

export type ProductFormErrors = Partial<
  Record<
    | "name"
    | "categoryId"
    | "description"
    | "dispatch"
    | "attributes"
    | "variants"
    | "images"
    | "sizeChartId"
    | "hsCode"
    | "metaTitle"
    | "metaDescription",
    string
  >
> & {
  /** Per-field messages for category fields, keyed by field key. */
  attributeErrors?: Record<string, string>;
};

/** Checks that stop a save even for drafts (bad format), whatever the mode. */
function formatErrors(p: SaveProductPayload, e: ProductFormErrors) {
  if (p.dispatchMinDays < 0 || p.dispatchMaxDays > MAX_DISPATCH_DAYS || p.dispatchMinDays > MAX_DISPATCH_DAYS)
    e.dispatch = `Dispatch time must be 0 to ${MAX_DISPATCH_DAYS} days.`;
  else if (p.dispatchMaxDays < p.dispatchMinDays) e.dispatch = `"To" must not be less than "From".`;
  if (p.hsCode?.trim() && !/^\d{6,10}$/.test(p.hsCode.trim())) e.hsCode = "HS code is 6 to 10 digits.";
  if ((p.metaTitle ?? "").length > META_TITLE_MAX) e.metaTitle = `Keep the title to ${META_TITLE_MAX} characters.`;
  if ((p.metaDescription ?? "").length > META_DESCRIPTION_MAX)
    e.metaDescription = `Keep the description to ${META_DESCRIPTION_MAX} characters.`;
}

/**
 * Save draft needs what POST /seller/products requires (name, category, description, variants).
 * Submitting also needs the product details, 3+ photos and a size chart.
 */
export function validateProduct(
  payload: SaveProductPayload,
  mode: SaveMode,
  category?: LeafCategory | null,
): ProductFormErrors {
  const errors: ProductFormErrors = {};
  const name = payload.name.trim();
  if (!name) errors.name = "Product name is required.";
  else if (name.length < 3) errors.name = "Use at least 3 characters.";
  formatErrors(payload, errors);

  if (!payload.categoryId) errors.categoryId = "Pick a category.";
  const description = payload.description.trim();
  if (!description) errors.description = "Add a description.";
  else if (description.length < 10) errors.description = "Write at least 10 characters.";

  const v = payload.variants;
  const vFields = variantFieldsOf(category);
  const missingOption = (x: (typeof v)[number]) => vFields.find((f) => !(x.options?.[f.key] ?? "").trim());
  const missingAt = vFields.length ? v.findIndex((x) => missingOption(x)) : v.findIndex((x) => !x.size.trim());
  const comboOf = (x: (typeof v)[number]) =>
    (vFields.length
      ? [...vFields.map((f) => x.options?.[f.key] ?? ""), colourIsVariant(category) ? "" : x.colour]
      : [x.size, x.colour]
    )
      .map((s) => s.trim().toLowerCase())
      .join("|");
  const combos = v.map(comboOf);
  if (v.length === 0) errors.variants = "Add at least one variant.";
  else if (v.length > MAX_VARIANTS) errors.variants = `Up to ${MAX_VARIANTS} variants.`;
  else if (missingAt >= 0)
    errors.variants = vFields.length
      ? `Variant ${missingAt + 1}: choose ${missingOption(v[missingAt])!.label}.`
      : `Variant ${missingAt + 1}: enter a size.`;
  else if (new Set(combos).size !== combos.length) errors.variants = "Each variant needs its own combination of options.";
  else if (v.some((x) => !SKU_PATTERN.test(x.sku.trim())))
    errors.variants = "Every variant needs a SKU: letters, digits, . - _ only.";
  else if (v.some((x) => !(x.price > 0))) errors.variants = "Every variant needs a price above 0.";
  else if (v.some((x) => x.compareAt && x.compareAt <= x.price))
    errors.variants = "Original price must be higher than the price.";
  else if (v.some((x) => !Number.isInteger(x.stock) || x.stock < 0)) errors.variants = "Stock must be 0 or more.";
  else {
    const skus = v.map((x) => x.sku.trim().toLowerCase());
    if (new Set(skus).size !== skus.length) errors.variants = "SKUs must be unique.";
  }

  if (mode === "DRAFT") return errors;

  const attributeErrors: Record<string, string> = {};
  for (const f of detailFieldsOf(category)) {
    if (f.required && isEmptyValue(payload.attributes[f.key])) attributeErrors[f.key] = `Fill in ${f.label.toLowerCase()}.`;
  }
  if (Object.keys(attributeErrors).length) {
    errors.attributeErrors = attributeErrors;
    errors.attributes = "Fill in the required product details.";
  }

  if (payload.images.length < MIN_PHOTOS) errors.images = `Add at least ${MIN_PHOTOS} photos.`;
  if (needsSizeChart(category) && !payload.sizeChartId) errors.sizeChartId = "Choose a size chart.";

  return errors;
}

/** "Before submitting" list on the form. */
export function submitChecklist(payload: SaveProductPayload, category?: LeafCategory | null) {
  const e = validateProduct(payload, "SUBMIT", category);
  return [
    { label: `${MIN_PHOTOS} or more photos`, done: !e.images },
    ...(needsSizeChart(category) ? [{ label: "Size chart chosen", done: !e.sizeChartId }] : []),
    { label: "A price on every variant", done: payload.variants.length > 0 && payload.variants.every((x) => x.price > 0) },
    {
      label: "Required details filled",
      done: !e.name && !e.categoryId && !e.description && !e.dispatch && !e.attributes && !e.variants,
    },
  ];
}
