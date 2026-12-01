"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/hooks/useToast";
import { cn } from "@/lib/utils";
import { mediaApi, uploadErrorMessage } from "@/shared/api/media.api";
import { Btn, Field, fieldClass } from "@/shared/ui/seller";
import {
  DESCRIPTION_MAX,
  META_DESCRIPTION_MAX,
  META_TITLE_MAX,
  NAME_MAX,
  formOf,
  slugOf,
  validateCollection,
} from "../collections.api";
import { useCollectionsStore } from "../collections.store";
import type { Collection, CollectionForm } from "../collections.types";

const MAX_BANNER_MB = 5;

const Count = ({ n, max }: { n: number; max: number }) => (
  <span className={cn("text-xs", n > max ? "text-destructive" : "text-muted-foreground")}>
    {n} / {max}
  </span>
);

/** Create (collection null) or edit a BRAND collection. */
export function CollectionDialog({
  open,
  collection,
  initialName,
  onClose,
  onSaved,
}: {
  open: boolean;
  collection: Collection | null;
  /** New collection: name to start with (what the seller searched for in the product form). */
  initialName?: string;
  onClose: () => void;
  /** Gets the saved collection's id and name. */
  onSaved: (saved: { id?: string; name: string }) => void;
}) {
  const { save, saving } = useCollectionsStore();
  const [form, setForm] = useState<CollectionForm>(formOf(collection));
  const [errors, setErrors] = useState<Partial<Record<keyof CollectionForm, string>>>({});
  const [banner, setBanner] = useState<string | null>(collection?.image ?? null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setForm(collection ? formOf(collection) : { ...formOf(null), name: initialName ?? "" });
    setBanner(collection?.image ?? null);
    setErrors({});
  }, [open, collection, initialName]);

  const patch = (p: Partial<CollectionForm>) => {
    setForm((f) => ({ ...f, ...p }));
    setErrors((e) => {
      const next = { ...e };
      Object.keys(p).forEach((k) => delete next[k as keyof CollectionForm]);
      return next;
    });
  };

  const pickBanner = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast({ title: "Choose an image file.", variant: "destructive" });
    if (file.size > MAX_BANNER_MB * 1024 * 1024)
      return toast({ title: `The banner must be ${MAX_BANNER_MB} MB or smaller.`, variant: "destructive" });
    setUploading(true);
    try {
      const [uploaded] = await mediaApi.upload([file], { purpose: "COLLECTION_IMAGE" });
      patch({ imageKey: uploaded.key });
      setBanner(URL.createObjectURL(file));
    } catch (e) {
      toast({ title: uploadErrorMessage(e), variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    const errs = validateCollection(form);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    if (uploading) return toast({ title: "Wait for the banner to finish uploading.", variant: "destructive" });
    const res = await save(collection, form);
    toast({ title: res.message, variant: res.success ? "default" : "destructive" });
    if (res.success) onSaved({ id: res.id, name: form.name.trim() });
  };

  const slugPreview = form.slug.trim() || slugOf(form.name);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{collection ? "Edit collection" : "New collection"}</DialogTitle>
          <DialogDescription>A group of your products shown together in your store, e.g. "Eid Edit".</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <Field label="Name" htmlFor="col-name" error={errors.name}>
            <input
              id="col-name"
              className={fieldClass}
              maxLength={NAME_MAX}
              placeholder="Eid Edit 2026"
              value={form.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </Field>

          <Field label="Link name (optional)" htmlFor="col-slug" error={errors.slug}>
            <input
              id="col-slug"
              className={fieldClass}
              placeholder={slugOf(form.name) || "eid-edit-2026"}
              value={form.slug}
              onChange={(e) => patch({ slug: e.target.value.toLowerCase().replace(/\s+/g, "-") })}
            />
            <p className="m-0 mt-1 text-xs text-muted-foreground">
              {slugPreview ? `Shows as …/collections/${slugPreview}. ` : ""}Leave empty to make it from the name.
            </p>
          </Field>

          <Field label="Description (optional)" htmlFor="col-desc" error={errors.description}>
            <textarea
              id="col-desc"
              rows={3}
              className={cn(fieldClass, "resize-y")}
              placeholder="Festive picks for Eid"
              value={form.description}
              onChange={(e) => patch({ description: e.target.value })}
            />
            <div className="mt-1 text-right">
              <Count n={form.description.length} max={DESCRIPTION_MAX} />
            </div>
          </Field>

          <div>
            <span className="mb-1.5 block text-[13px] text-muted-foreground">Banner (optional)</span>
            {banner || form.imageKey ? (
              <div className="relative overflow-hidden rounded-xl border border-border bg-secondary">
                {banner ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={banner} alt="Collection banner" className="aspect-[3/1] w-full object-cover" />
                ) : (
                  <div className="flex aspect-[3/1] items-center justify-center text-sm text-muted-foreground">Banner added</div>
                )}
                <button
                  type="button"
                  aria-label="Remove banner"
                  className="absolute right-2 top-2 cursor-pointer rounded-full bg-white/90 p-1.5 shadow hover:bg-white"
                  onClick={() => {
                    patch({ imageKey: null });
                    setBanner(null);
                  }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="flex aspect-[3/1] w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#D9805B] bg-secondary text-sm text-muted-foreground hover:bg-[#FBEDE6] disabled:cursor-wait"
              >
                <ImagePlus className="h-5 w-5" />
                {uploading ? "Uploading..." : "Add a banner image"}
                <span className="text-xs">Wide image, JPG or PNG, up to {MAX_BANNER_MB} MB</span>
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                pickBanner(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>

          <div className="flex flex-wrap items-end gap-4">
            <label htmlFor="col-active" className="flex min-h-11 flex-1 cursor-pointer items-center justify-between gap-3 rounded-[10px] border border-input px-3">
              <span className="text-sm">
                Show in store
                <span className="block text-xs text-muted-foreground">Off hides it from your store.</span>
              </span>
              <Switch id="col-active" checked={form.isActive} onCheckedChange={(v) => patch({ isActive: v })} />
            </label>
            <Field label="Order" htmlFor="col-order" error={errors.sortOrder} className="w-28">
              <input
                id="col-order"
                inputMode="numeric"
                className={fieldClass}
                value={String(form.sortOrder)}
                onChange={(e) => patch({ sortOrder: Number(e.target.value.replace(/\D/g, "").slice(0, 5) || 0) })}
              />
            </Field>
          </div>

          <details className="rounded-[10px] border border-border px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium">Search engine listing (optional)</summary>
            <div className="mt-3 flex flex-col gap-4">
              <Field label="Page title" htmlFor="col-mt" error={errors.metaTitle}>
                <input
                  id="col-mt"
                  className={fieldClass}
                  placeholder={form.name || "Eid Edit 2026 | Your brand"}
                  value={form.metaTitle}
                  onChange={(e) => patch({ metaTitle: e.target.value })}
                />
                <div className="mt-1 text-right">
                  <Count n={form.metaTitle.length} max={META_TITLE_MAX} />
                </div>
              </Field>
              <Field label="Page description" htmlFor="col-md" error={errors.metaDescription}>
                <textarea
                  id="col-md"
                  rows={2}
                  className={cn(fieldClass, "resize-y")}
                  value={form.metaDescription}
                  onChange={(e) => patch({ metaDescription: e.target.value })}
                />
                <div className="mt-1 text-right">
                  <Count n={form.metaDescription.length} max={META_DESCRIPTION_MAX} />
                </div>
              </Field>
            </div>
          </details>
        </div>

        <div className="flex justify-end gap-2.5">
          <Btn className="border border-input bg-white" onClick={onClose} disabled={saving}>
            Cancel
          </Btn>
          <Btn primary onClick={submit} disabled={saving || uploading}>
            {saving ? "Saving..." : collection ? "Save changes" : "Create collection"}
          </Btn>
        </div>
      </DialogContent>
    </Dialog>
  );
}
