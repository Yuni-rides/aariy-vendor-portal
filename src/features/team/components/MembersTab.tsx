"use client";

import { FormEvent, useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { toast } from "@/hooks/useToast";
import { Btn, DataTable, EmptyState, Field, Panel, PanelTitle, Td, Th, fieldClass } from "@/shared/ui/seller";
import { roleValueOf } from "../team.api";
import { formatLastLogin, isValidEmail, memberStatusLabel, memberStatusTone } from "../team.helpers";
import { useTeamStore } from "../team.store";
import type { MemberLogin, TeamMember, TeamResult } from "../team.types";
import { LoginDialog } from "./LoginDialog";
import { RoleSelect } from "./RoleSelect";

/** The value a member's current role has in the role list (custom role id, or the built-in role). */
const memberRoleValue = (m: TeamMember) => m.customRoleId ?? m.role;

export function MembersTab() {
  const { members, roles, loading, saving, error, fetchTeam, invite, changeRole, resendInvite, removeMember } = useTeamStore();
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("");
  const [emailError, setEmailError] = useState<string>();
  const [toRemove, setToRemove] = useState<TeamMember | null>(null);
  const [changing, setChanging] = useState<TeamMember | null>(null);
  const [newRole, setNewRole] = useState("");
  const [login, setLogin] = useState<MemberLogin | null>(null);

  // Start the invite on the first role the owner can give.
  useEffect(() => {
    const first = roles.find((r) => r.invitable);
    if (!role && first) setRole(roleValueOf(first));
  }, [roles, role]);

  const notify = (res: TeamResult) => toast({ title: res.message, variant: res.success ? "default" : "destructive" });

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(email)) return setEmailError("Enter a valid email address.");
    if (!role) return;
    const res = await invite({ email, fullName, role });
    if (!res.success) return setEmailError(res.message);
    setEmail("");
    setFullName("");
    setEmailError(undefined);
    notify(res);
    if (res.login) setLogin(res.login);
  };

  const resend = async (m: TeamMember) => {
    const res = await resendInvite(m.id);
    notify(res);
    if (res.success && res.login) setLogin(res.login);
  };

  const saveRole = async () => {
    if (!changing) return;
    if (newRole === memberRoleValue(changing)) return setChanging(null);
    const res = await changeRole(changing.id, newRole);
    notify(res);
    if (res.success) setChanging(null);
  };

  const seesList = roles.filter((r) => r.role !== "OWNER");

  return (
    <div className="flex flex-col gap-5">
      <Panel>
        <PanelTitle>Invite a team member</PanelTitle>
        <form className="flex flex-wrap gap-3" onSubmit={handleInvite} noValidate>
          <Field label="Name (optional)" htmlFor="tm-name" className="min-w-[160px] flex-1">
            <input
              id="tm-name"
              autoComplete="off"
              className={fieldClass}
              placeholder="Ali Raza"
              maxLength={120}
              value={fullName}
              onChange={(ev) => setFullName(ev.target.value)}
            />
          </Field>
          <Field label="Email" htmlFor="tm-email" error={emailError} className="min-w-[180px] flex-1">
            <input
              id="tm-email"
              type="email"
              autoComplete="off"
              className={fieldClass}
              placeholder="name@brand.pk"
              value={email}
              onChange={(ev) => {
                setEmail(ev.target.value);
                if (emailError) setEmailError(undefined);
              }}
            />
          </Field>
          <Field label="Role" htmlFor="tm-role" className="min-w-[160px] flex-1">
            <RoleSelect id="tm-role" roles={roles} value={role} onChange={setRole} />
          </Field>
          <div className="self-end pb-px">
            <Btn primary type="submit" disabled={saving || !role}>
              Send invite
            </Btn>
          </div>
        </form>
      </Panel>

      <Panel>
        {error && (
          <p className="mb-3 text-sm text-destructive">
            {error}{" "}
            <button type="button" className="cursor-pointer underline" onClick={fetchTeam}>
              Try again
            </button>
          </p>
        )}
        <DataTable>
          <thead>
            <tr>
              <Th>Member</Th>
              <Th>Role</Th>
              <Th>Status</Th>
              <Th>Last login</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id}>
                <Td>
                  {m.name ?? <span className="text-muted-foreground">{m.status === "INVITED" ? "Invite pending" : "—"}</span>}
                  <br />
                  <span className="whitespace-nowrap text-[13px] text-muted-foreground">{m.email || m.phone}</span>
                </Td>
                <Td>{m.roleName}</Td>
                <Td>
                  <StatusBadge tone={memberStatusTone(m.status)}>{memberStatusLabel(m.status)}</StatusBadge>
                </Td>
                <Td>{formatLastLogin(m.lastLoginAt)}</Td>
                <Td className="text-right">
                  {m.role === "OWNER" ? (
                    "—"
                  ) : (
                    <div className="flex flex-wrap justify-end gap-2">
                      <Btn
                        disabled={saving}
                        onClick={() => {
                          setChanging(m);
                          setNewRole(memberRoleValue(m));
                        }}
                      >
                        Change role
                      </Btn>
                      {m.status === "INVITED" && (
                        <Btn disabled={saving} onClick={() => resend(m)}>
                          Resend
                        </Btn>
                      )}
                      <Btn disabled={saving} className="text-destructive" onClick={() => setToRemove(m)}>
                        {m.status === "INVITED" ? "Cancel invite" : "Remove"}
                      </Btn>
                    </div>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
        {loading && members.length === 0 && <EmptyState>Loading...</EmptyState>}
        {!loading && !error && members.length === 0 && <EmptyState>No team members yet</EmptyState>}
      </Panel>

      {seesList.length > 0 && (
        <Panel>
          <PanelTitle>What each role sees</PanelTitle>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13px]">
            {seesList.map((r) => (
              <li key={roleValueOf(r)}>
                <span className="font-medium">{r.name}:</span>{" "}
                <span className="text-muted-foreground">{r.sees || "Nothing yet."}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Dialog open={!!changing} onOpenChange={(o) => !o && !saving && setChanging(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Change role</DialogTitle>
            <DialogDescription>
              {changing?.name ?? changing?.email} will see the new role&apos;s screens on their next action. They do not
              need to sign in again.
            </DialogDescription>
          </DialogHeader>
          <Field label="Role" htmlFor="tm-new-role">
            <RoleSelect id="tm-new-role" roles={roles} value={newRole} onChange={setNewRole} />
          </Field>
          <div className="flex justify-end gap-2.5">
            <Btn className="border border-input bg-white" onClick={() => setChanging(null)} disabled={saving}>
              Cancel
            </Btn>
            <Btn primary onClick={saveRole} disabled={saving || !newRole}>
              {saving ? "Saving..." : "Save"}
            </Btn>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!toRemove}
        title={toRemove?.status === "INVITED" ? "Cancel this invite?" : `Remove ${toRemove?.name ?? toRemove?.email}?`}
        description={
          toRemove?.status === "INVITED"
            ? `${toRemove?.email} will not be able to sign in.`
            : `${toRemove?.email} will lose access to the seller portal straight away. You can invite them again later.`
        }
        confirmLabel={toRemove?.status === "INVITED" ? "Cancel invite" : "Remove"}
        destructive
        loading={saving}
        onClose={() => setToRemove(null)}
        onConfirm={async () => {
          if (!toRemove) return;
          const res = await removeMember(toRemove.id);
          setToRemove(null);
          notify(res);
        }}
      />

      <LoginDialog login={login} onClose={() => setLogin(null)} />
    </div>
  );
}
