"use client";

import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { toast } from "@/hooks/useToast";
import { cn } from "@/lib/utils";
import { Btn, Field, fieldClass } from "@/shared/ui/seller";
import { DESCRIPTION_MAX, NAME_MAX, validateRequest } from "../collections.api";
import { useCollectionsStore } from "../collections.store";
import type { CollectionRequestForm } from "../collections.types";

const EMPTY: CollectionRequestForm = { name: "", description: "", productIds: [] };

/** "Request a collection": POST /seller/collections/requests (name and description only). */
export function RequestDialog({ open, onClose, onSent }: { open: boolean; onClose: () => void; onSent: () => void }) {
  const { saving, sendRequest } = useCollectionsStore();
  const [form, setForm] = useState<CollectionRequestForm>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof CollectionRequestForm, string>>>({});

  useEffect(() => {
    if (!open) return;
    setForm(EMPTY);
    setErrors({});
  }, [open]);

  const patch = (p: Partial<CollectionRequestForm>) => {
    setForm((f) => ({ ...f, ...p }));
    setErrors((e) => {
      const next = { ...e };
      Object.keys(p).forEach((k) => delete next[k as keyof CollectionRequestForm]);
      return next;
    });
  };

  const submit = async () => {
    const errs = validateRequest(form);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const res = await sendRequest(form);
    if (!res.success) {
      // Name clashes (409) belong under the name; anything else goes in a toast.
      if (/exists|already asked/i.test(res.message)) setErrors({ name: res.message });
      else toast({ title: res.message, variant: "destructive" });
      return;
    }
    toast({ title: res.message });
    onSent();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Request a collection</DialogTitle>
          <DialogDescription>Aariy will look at your request and email you when it is decided.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <Field label="Collection name" htmlFor="req-name" error={errors.name}>
            <input
              id="req-name"
              className={fieldClass}
              maxLength={NAME_MAX}
              placeholder="Bridal Couture"
              value={form.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </Field>

          <Field label="What is it for? (optional)" htmlFor="req-desc" error={errors.description}>
            <textarea
              id="req-desc"
              rows={3}
              maxLength={DESCRIPTION_MAX}
              className={cn(fieldClass, "resize-y")}
              placeholder="Heavy formal pieces for the wedding season"
              value={form.description}
              onChange={(e) => patch({ description: e.target.value })}
            />
          </Field>
        </div>

        <div className="flex justify-end gap-2.5">
          <Btn className="border border-input bg-white" onClick={onClose} disabled={saving}>
            Cancel
          </Btn>
          <Btn primary onClick={submit} disabled={saving}>
            {saving ? "Sending..." : "Send request"}
          </Btn>
        </div>
      </DialogContent>
    </Dialog>
  );
}
