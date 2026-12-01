"use client";

import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { toast } from "@/hooks/useToast";
import { cn } from "@/lib/utils";
import { Btn, Field, fieldClass } from "@/shared/ui/seller";
import { ROLE_DESCRIPTION_MAX, ROLE_NAME_MAX, validateRole } from "../team.api";
import { useTeamStore } from "../team.store";
import type { RoleForm, TeamRoleOption } from "../team.types";

const formOf = (r: TeamRoleOption | null): RoleForm => ({
  name: r?.name ?? "",
  description: r?.description ?? "",
  permissions: r?.permissions ?? [],
});

/** Add (role null) or edit a custom role. Checkboxes come from permissionOptions (Team is never one). */
export function RoleDialog({ open, role, onClose }: { open: boolean; role: TeamRoleOption | null; onClose: () => void }) {
  const { permissionOptions, saving, saveRole } = useTeamStore();
  const [form, setForm] = useState<RoleForm>(formOf(role));
  const [errors, setErrors] = useState<Partial<Record<keyof RoleForm, string>>>({});

  useEffect(() => {
    if (!open) return;
    setForm(formOf(role));
    setErrors({});
  }, [open, role]);

  const patch = (p: Partial<RoleForm>) => {
    setForm((f) => ({ ...f, ...p }));
    setErrors((e) => {
      const next = { ...e };
      Object.keys(p).forEach((k) => delete next[k as keyof RoleForm]);
      return next;
    });
  };

  const togglePerm = (key: string) =>
    patch({ permissions: form.permissions.includes(key) ? form.permissions.filter((k) => k !== key) : [...form.permissions, key] });

  const submit = async () => {
    const errs = validateRole(form);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const res = await saveRole(role, form);
    toast({ title: res.message, variant: res.success ? "default" : "destructive" });
    if (res.success) onClose();
    else if (/already exists/i.test(res.message)) setErrors({ name: res.message });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{role ? "Edit role" : "Add role"}</DialogTitle>
          <DialogDescription>
            Choose what people with this role can open. Team access always stays with the owner.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <Field label="Role name" htmlFor="role-name" error={errors.name}>
            <input
              id="role-name"
              className={fieldClass}
              maxLength={ROLE_NAME_MAX}
              placeholder="Photographer"
              value={form.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </Field>
          <Field label="Description (optional)" htmlFor="role-desc" error={errors.description}>
            <input
              id="role-desc"
              className={fieldClass}
              maxLength={ROLE_DESCRIPTION_MAX}
              placeholder="Uploads photos"
              value={form.description}
              onChange={(e) => patch({ description: e.target.value })}
            />
          </Field>
          <fieldset className="m-0 min-w-0 border-0 p-0">
            <legend className="mb-1.5 text-[13px] text-muted-foreground">Can open</legend>
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {permissionOptions.map((p) => {
                const on = form.permissions.includes(p.key);
                return (
                  <label
                    key={p.key}
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm",
                      on ? "border-primary bg-[#FBEDE6]" : "border-input hover:bg-muted",
                    )}
                  >
                    <input type="checkbox" className="h-4 w-4 accent-primary" checked={on} onChange={() => togglePerm(p.key)} />
                    {p.name}
                  </label>
                );
              })}
            </div>
            {form.permissions.length === 0 && (
              <p className="m-0 mt-2 text-xs text-muted-foreground">Nothing ticked: people with this role will not see any screen.</p>
            )}
          </fieldset>
        </div>

        <div className="flex justify-end gap-2.5">
          <Btn className="border border-input bg-white" onClick={onClose} disabled={saving}>
            Cancel
          </Btn>
          <Btn primary onClick={submit} disabled={saving}>
            {saving ? "Saving..." : "Save role"}
          </Btn>
        </div>
      </DialogContent>
    </Dialog>
  );
}
