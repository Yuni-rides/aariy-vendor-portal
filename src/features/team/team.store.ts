import { create } from "zustand";
import { AUTH_BYPASS } from "@/features/auth/auth.mock";
import { roleChanges, teamApi } from "./team.api";
import { PERMISSION_OPTIONS_MOCK, ROLES_MOCK, TEAM_MOCK } from "./team.mock";
import type { InviteForm, PermissionOption, RoleForm, TeamMember, TeamResult, TeamRoleOption } from "./team.types";
import { isValidEmail } from "./team.helpers";

type TeamStore = {
  loading: boolean;
  saving: boolean;
  error: string | null;
  members: TeamMember[];
  rolesLoading: boolean;
  rolesError: string | null;
  roles: TeamRoleOption[];
  permissionOptions: PermissionOption[];

  fetchTeam: () => Promise<void>;
  fetchRoles: () => Promise<void>;
  invite: (form: InviteForm) => Promise<TeamResult>;
  changeRole: (id: string, role: string) => Promise<TeamResult>;
  resendInvite: (id: string) => Promise<TeamResult>;
  removeMember: (id: string) => Promise<TeamResult>;
  /** POST a new role, or PATCH the changed fields of a custom one. */
  saveRole: (existing: TeamRoleOption | null, form: RoleForm) => Promise<TeamResult>;
  deleteRole: (id: string) => Promise<TeamResult>;
};

const errorOf = (e: any, fallback: string): string => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join(" ") : m ?? fallback;
};
const fail = (e: any, fallback: string): TeamResult => ({ success: false, message: errorOf(e, fallback) });

/* ---- test mode data ---- */
let mockMembers = [...TEAM_MOCK];
let mockRoles = [...ROLES_MOCK];
const mockPassword = () => `Test-${Math.random().toString(36).slice(2, 6)}-${Math.random().toString(36).slice(2, 6)}`;
const permNames = (perms: string[]) =>
  PERMISSION_OPTIONS_MOCK.filter((p) => perms.includes(p.key)).map((p) => p.name).join(", ") || "Nothing yet.";
const withCounts = () =>
  mockRoles.map((r) => (r.builtIn ? r : { ...r, memberCount: mockMembers.filter((m) => m.customRoleId === r.id).length }));

export const useTeamStore = create<TeamStore>((set, get) => {
  /** Members and role counts change together; reload both after a change. */
  const reload = async () => {
    await Promise.all([get().fetchTeam(), get().fetchRoles()]);
  };

  return {
    loading: false,
    saving: false,
    error: null,
    members: [],
    rolesLoading: false,
    rolesError: null,
    roles: [],
    permissionOptions: [],

    fetchTeam: async () => {
      set({ loading: true, error: null });
      try {
        const members = AUTH_BYPASS ? [...mockMembers] : await teamApi.list();
        set({ members, loading: false });
      } catch (e) {
        set({ error: errorOf(e, "Could not load your team."), loading: false });
      }
    },

    fetchRoles: async () => {
      set({ rolesLoading: true, rolesError: null });
      try {
        const { roles, permissionOptions } = AUTH_BYPASS
          ? { roles: withCounts(), permissionOptions: PERMISSION_OPTIONS_MOCK }
          : await teamApi.roles();
        set({ roles, permissionOptions, rolesLoading: false });
      } catch (e) {
        set({ rolesError: errorOf(e, "Could not load roles."), rolesLoading: false });
      }
    },

    invite: async (form) => {
      const email = form.email.trim().toLowerCase();
      if (!isValidEmail(email)) return { success: false, message: "Enter a valid email address." };
      if (get().members.some((m) => m.email.toLowerCase() === email)) {
        return { success: false, message: "This person is already on your team." };
      }
      set({ saving: true });
      try {
        let result: TeamResult;
        if (AUTH_BYPASS) {
          const r = get().roles.find((x) => (x.id ?? x.role) === form.role);
          mockMembers = [
            ...mockMembers,
            {
              id: `tm-${Date.now()}`,
              name: form.fullName.trim() || null,
              email,
              phone: null,
              role: r?.role ?? "CATALOGUE",
              customRoleId: r?.id ?? null,
              roleName: r?.name ?? form.role,
              status: "INVITED",
              lastLoginAt: null,
              invitedAt: new Date().toISOString(),
            },
          ];
          result = { success: true, message: "Invitation sent", login: { email, phone: null, temporaryPassword: mockPassword() } };
        } else {
          const res = await teamApi.invite({ ...form, email });
          result = { success: true, message: res.message || "Invitation sent", login: res.login };
        }
        set({ saving: false });
        await reload();
        return result;
      } catch (e) {
        set({ saving: false });
        return fail(e, "Could not send the invite.");
      }
    },

    changeRole: async (id, role) => {
      set({ saving: true });
      try {
        let message = "Role changed";
        if (AUTH_BYPASS) {
          const r = get().roles.find((x) => (x.id ?? x.role) === role);
          mockMembers = mockMembers.map((m) =>
            m.id === id ? { ...m, role: r?.role ?? m.role, customRoleId: r?.id ?? null, roleName: r?.name ?? m.roleName } : m,
          );
        } else message = (await teamApi.changeRole(id, role)).message || message;
        set({ saving: false });
        await reload();
        return { success: true, message };
      } catch (e) {
        set({ saving: false });
        return fail(e, "Could not change the role.");
      }
    },

    resendInvite: async (id) => {
      const m = get().members.find((x) => x.id === id);
      set({ saving: true });
      try {
        let result: TeamResult;
        if (AUTH_BYPASS) {
          mockMembers = mockMembers.map((x) => (x.id === id ? { ...x, invitedAt: new Date().toISOString() } : x));
          result = { success: true, message: `Invite sent again to ${m?.email ?? "them"}.`, login: { email: m?.email ?? null, phone: null, temporaryPassword: mockPassword() } };
        } else {
          const res = await teamApi.resend(id);
          result = { success: true, message: res.message || "Invite sent again.", login: res.login };
        }
        set({ saving: false });
        await get().fetchTeam();
        return result;
      } catch (e) {
        set({ saving: false });
        return fail(e, "Could not resend the invite.");
      }
    },

    removeMember: async (id) => {
      const m = get().members.find((x) => x.id === id);
      if (m?.role === "OWNER") return { success: false, message: "The owner cannot be removed." };
      set({ saving: true });
      try {
        let message = `${m?.name ?? m?.email ?? "Member"} removed from your team.`;
        if (AUTH_BYPASS) mockMembers = mockMembers.filter((x) => x.id !== id);
        else message = (await teamApi.remove(id)).message || message;
        set({ saving: false });
        await reload();
        return { success: true, message };
      } catch (e) {
        set({ saving: false });
        return fail(e, "Could not remove the member.");
      }
    },

    saveRole: async (existing, form) => {
      set({ saving: true });
      try {
        let message: string;
        if (AUTH_BYPASS) {
          const name = form.name.trim();
          const taken = mockRoles.some((r) => r.id !== existing?.id && r.name.toLowerCase() === name.toLowerCase());
          if (taken) throw { response: { data: { message: `A role called "${name}" already exists` } } };
          const values = { name, description: form.description.trim() || null, permissions: form.permissions, sees: permNames(form.permissions) };
          if (existing) {
            mockRoles = mockRoles.map((r) => (r.id === existing.id ? { ...r, ...values } : r));
            mockMembers = mockMembers.map((m) => (m.customRoleId === existing.id ? { ...m, roleName: name } : m));
            message = "Role saved";
          } else {
            mockRoles = [...mockRoles, { ...values, id: `role-${Date.now()}`, role: "CUSTOM", builtIn: false, invitable: true, memberCount: 0 }];
            message = "Role added";
          }
        } else if (existing?.id) {
          const patch = roleChanges(existing, form);
          message = Object.keys(patch).length ? (await teamApi.updateRole(existing.id, patch)).message || "Role saved" : "No changes to save.";
        } else {
          message = (await teamApi.createRole(form)).message || "Role added";
        }
        set({ saving: false });
        await reload();
        return { success: true, message };
      } catch (e) {
        set({ saving: false });
        return fail(e, "Could not save the role.");
      }
    },

    deleteRole: async (id) => {
      set({ saving: true });
      try {
        let message = "Role deleted";
        if (AUTH_BYPASS) {
          const count = mockMembers.filter((m) => m.customRoleId === id).length;
          if (count) throw { response: { data: { message: `${count} team member has this role. Give them another role first.` } } };
          mockRoles = mockRoles.filter((r) => r.id !== id);
        } else message = (await teamApi.deleteRole(id)).message || message;
        set({ saving: false });
        await get().fetchRoles();
        return { success: true, message };
      } catch (e) {
        set({ saving: false });
        return fail(e, "Could not delete the role.");
      }
    },
  };
});
