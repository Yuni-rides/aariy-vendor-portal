"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "@/hooks/useToast";
import { Btn, DataTable, EmptyState, Panel, PanelTitle, Td, Th } from "@/shared/ui/seller";
import { roleValueOf } from "../team.api";
import { useTeamStore } from "../team.store";
import type { TeamRoleOption } from "../team.types";
import { RoleDialog } from "./RoleDialog";

/** Owner and Manager open (almost) everything: their sentence reads better than a long chip list. */
const showsSentence = (r: TeamRoleOption) => r.role === "OWNER" || r.role === "MANAGER";

export function RolesTab() {
  const { roles, permissionOptions, rolesLoading, rolesError, saving, fetchRoles, deleteRole } = useTeamStore();
  /** undefined: closed, null: new, a role: edit. */
  const [editing, setEditing] = useState<TeamRoleOption | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<TeamRoleOption | null>(null);

  const permName = (key: string) => permissionOptions.find((p) => p.key === key)?.name ?? key;

  return (
    <div className="flex flex-col gap-5">
      <Panel>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <PanelTitle className="mb-1">Roles</PanelTitle>
            <p className="m-0 text-[13px] text-muted-foreground">
              What each role can open. Team access always stays with the owner.
            </p>
          </div>
          <Btn primary onClick={() => setEditing(null)}>
            + Add role
          </Btn>
        </div>

        {rolesError && (
          <p className="mb-3 text-sm text-destructive">
            {rolesError}{" "}
            <button type="button" className="cursor-pointer underline" onClick={fetchRoles}>
              Try again
            </button>
          </p>
        )}

        <DataTable>
          <thead>
            <tr>
              <Th>Role</Th>
              <Th>Can open</Th>
              <Th>Members</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {roles.map((r) => (
              <tr key={roleValueOf(r)}>
                <Td>
                  <span className="font-medium">{r.name}</span>
                  <span className="block text-xs text-muted-foreground">{r.builtIn ? "Built-in" : r.description || "Your role"}</span>
                </Td>
                <Td className="max-w-[420px]">
                  {showsSentence(r) || !r.permissions.length ? (
                    <span className="text-[13px] text-muted-foreground">{r.sees || "Nothing yet."}</span>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {r.permissions
                        .filter((p) => p !== "TEAM_MANAGE")
                        .map((p) => (
                          <span key={p} className="rounded-md bg-secondary px-2 py-0.5 text-xs">
                            {permName(p)}
                          </span>
                        ))}
                    </div>
                  )}
                </Td>
                <Td>{r.memberCount ?? "—"}</Td>
                <Td className="text-right">
                  {r.builtIn ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    <div className="flex flex-wrap justify-end gap-2">
                      <Btn disabled={saving} onClick={() => setEditing(r)}>
                        Edit
                      </Btn>
                      <Btn
                        className="text-destructive disabled:cursor-not-allowed disabled:opacity-50"
                        disabled={saving || (r.memberCount ?? 0) > 0}
                        title={(r.memberCount ?? 0) > 0 ? "Give its members another role first" : undefined}
                        onClick={() => setDeleting(r)}
                      >
                        Delete
                      </Btn>
                    </div>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
        {rolesLoading && roles.length === 0 && <EmptyState>Loading...</EmptyState>}
        <p className="mb-0 mt-3 text-[13px] text-muted-foreground">
          Changes to a role apply to its members straight away. A role in use cannot be deleted: give its members another
          role first.
        </p>
      </Panel>

      <RoleDialog open={editing !== undefined} role={editing ?? null} onClose={() => setEditing(undefined)} />

      <ConfirmDialog
        open={!!deleting}
        title="Delete this role?"
        description={<>“{deleting?.name}” will be removed. This cannot be undone.</>}
        confirmLabel="Delete"
        destructive
        loading={saving}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting?.id) return;
          const res = await deleteRole(deleting.id);
          setDeleting(null);
          toast({ title: res.message, variant: res.success ? "default" : "destructive" });
        }}
      />
    </div>
  );
}
