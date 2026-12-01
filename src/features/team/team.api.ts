import { http } from "@/shared/api/http";
import type {
  InviteForm,
  MemberLogin,
  PermissionOption,
  RoleForm,
  TeamMember,
  TeamRole,
  TeamRoleOption,
} from "./team.types";

/**
 * Seller team (Owner only, permission TEAM_MANAGE). Checked against the staging Swagger.
 *
 *   GET    /seller/team                 members
 *   POST   /seller/team                 invite { email, role, fullName?, phone? } → login + temporaryPassword
 *   PATCH  /seller/team/:id             change role { role }
 *   DELETE /seller/team/:id             remove the member (or cancel the invite)
 *   POST   /seller/team/:id/resend      send the invite again
 *   GET    /seller/team/roles           { roles, permissionOptions }
 *   POST   /seller/team/roles           { name, description?, permissions }
 *   PATCH  /seller/team/roles/:id       changed fields; permissions replaces the whole list
 *   DELETE /seller/team/roles/:id       409 while a member has the role
 *
 * `role` in invite / change role is MANAGER, CATALOGUE, ORDERS, or a custom role's id (always id ?? role).
 */

type ApiResult<T> = { status: boolean; code?: string; message: string; data?: T };

const unwrap = <T>(res: { data: ApiResult<T> }): T => {
  if (!res.data?.status) throw { response: { data: res.data } };
  return res.data.data as T;
};

const listOf = (d: any, keys: string[]): any[] => {
  if (Array.isArray(d)) return d;
  for (const k of keys) if (Array.isArray(d?.[k])) return d[k];
  return [];
};

const BUILT_IN_NAMES: Record<string, string> = { OWNER: "Owner", MANAGER: "Manager", CATALOGUE: "Catalogue", ORDERS: "Orders" };

export const roleValueOf = (r: Pick<TeamRoleOption, "id" | "role">) => r.id ?? r.role;

export function memberFrom(m: any): TeamMember {
  const role: TeamRole = m?.role ?? "CATALOGUE";
  const name = m?.fullName ?? m?.name ?? m?.user?.fullName ?? null;
  return {
    id: m.id,
    name: name?.trim() ? name.trim() : null,
    email: m?.login?.email ?? m?.email ?? m?.user?.email ?? "",
    phone: m?.login?.phone ?? m?.phone ?? m?.user?.phone ?? null,
    role,
    customRoleId: m?.customRoleId ?? null,
    roleName: m?.roleName ?? BUILT_IN_NAMES[role] ?? role,
    status: m?.status ?? "ACTIVE",
    lastLoginAt: m?.lastLoginAt ?? m?.user?.lastLoginAt ?? null,
    invitedAt: m?.invitedAt ?? m?.createdAt ?? null,
  };
}

/** The sign-in the API made for an invited member, if the answer has one. */
export const loginFrom = (d: any): MemberLogin | undefined =>
  d?.temporaryPassword
    ? { email: d?.login?.email ?? d?.email ?? null, phone: d?.login?.phone ?? d?.phone ?? null, temporaryPassword: d.temporaryPassword }
    : undefined;

export function roleOptionFrom(r: any): TeamRoleOption {
  const role: TeamRole = r?.role ?? (r?.id ? "CUSTOM" : "CATALOGUE");
  return {
    id: r?.id ?? null,
    role,
    name: r?.name ?? BUILT_IN_NAMES[role] ?? role,
    sees: r?.sees ?? "",
    description: r?.description ?? null,
    builtIn: typeof r?.builtIn === "boolean" ? r.builtIn : !r?.id,
    invitable: typeof r?.invitable === "boolean" ? r.invitable : role !== "OWNER",
    permissions: Array.isArray(r?.permissions) ? r.permissions : [],
    memberCount: typeof r?.memberCount === "number" ? r.memberCount : null,
  };
}

export const rolesFrom = (d: any) => ({
  roles: listOf(d, ["roles", "data", "items"]).map(roleOptionFrom),
  permissionOptions: listOf(d?.permissionOptions, []).map(
    (p: any): PermissionOption => ({ key: p.key, name: p.name ?? p.key }),
  ),
});

export const ROLE_NAME_MIN = 2;
export const ROLE_NAME_MAX = 60;
export const ROLE_DESCRIPTION_MAX = 300;

export function validateRole(f: RoleForm): Partial<Record<keyof RoleForm, string>> {
  const e: Partial<Record<keyof RoleForm, string>> = {};
  const n = f.name.trim();
  if (n.length < ROLE_NAME_MIN) e.name = `Enter a name of at least ${ROLE_NAME_MIN} characters.`;
  else if (n.length > ROLE_NAME_MAX) e.name = `Use at most ${ROLE_NAME_MAX} characters.`;
  else if (Object.values(BUILT_IN_NAMES).some((b) => b.toLowerCase() === n.toLowerCase()))
    e.name = `"${n}" is a built-in role. Choose another name.`;
  if (f.description.length > ROLE_DESCRIPTION_MAX) e.description = `Use at most ${ROLE_DESCRIPTION_MAX} characters.`;
  return e;
}

/** PATCH body: only changed fields. permissions goes as the whole new list; a cleared description as null. */
export function roleChanges(before: TeamRoleOption, f: RoleForm) {
  const patch: Record<string, unknown> = {};
  if (f.name.trim() !== before.name) patch.name = f.name.trim();
  const desc = f.description.trim();
  if (desc !== (before.description ?? "")) patch.description = desc || null;
  const same = [...f.permissions].sort().join() === [...before.permissions].sort().join();
  if (!same) patch.permissions = f.permissions;
  return patch;
}

export const teamApi = {
  list: async () => listOf(unwrap(await http.get<ApiResult<any>>("/seller/team")), ["members", "data", "items"]).map(memberFrom),

  invite: async (f: InviteForm) => {
    const body = { email: f.email.trim().toLowerCase(), role: f.role, ...(f.fullName.trim() ? { fullName: f.fullName.trim() } : {}) };
    const res = await http.post<ApiResult<any>>("/seller/team", body);
    const d = unwrap(res);
    return { message: res.data.message, login: loginFrom(d) };
  },

  changeRole: async (id: string, role: string) => {
    const res = await http.patch<ApiResult<any>>(`/seller/team/${id}`, { role });
    unwrap(res);
    return { message: res.data.message };
  },

  remove: async (id: string) => {
    const res = await http.delete<ApiResult<any>>(`/seller/team/${id}`);
    unwrap(res);
    return { message: res.data.message };
  },

  resend: async (id: string) => {
    const res = await http.post<ApiResult<any>>(`/seller/team/${id}/resend`);
    const d = unwrap(res);
    return { message: res.data.message, login: loginFrom(d) };
  },

  roles: async () => rolesFrom(unwrap(await http.get<ApiResult<any>>("/seller/team/roles"))),

  createRole: async (f: RoleForm) => {
    const body = { name: f.name.trim(), permissions: f.permissions, ...(f.description.trim() ? { description: f.description.trim() } : {}) };
    const res = await http.post<ApiResult<any>>("/seller/team/roles", body);
    unwrap(res);
    return { message: res.data.message };
  },

  updateRole: async (id: string, patch: Record<string, unknown>) => {
    const res = await http.patch<ApiResult<any>>(`/seller/team/roles/${id}`, patch);
    unwrap(res);
    return { message: res.data.message };
  },

  deleteRole: async (id: string) => {
    const res = await http.delete<ApiResult<any>>(`/seller/team/roles/${id}`);
    unwrap(res);
    return { message: res.data.message };
  },
};
