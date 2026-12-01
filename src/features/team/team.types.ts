import type { SellerRole } from "@/features/auth/auth.types";

/** OWNER, MANAGER, CATALOGUE, ORDERS, or CUSTOM (a role the owner made). */
export type TeamRole = SellerRole;

/** ACTIVE and INVITED are known; other values from the API are shown as they come. */
export type MemberStatus = "ACTIVE" | "INVITED" | (string & {});

export type TeamMember = {
  id: string;
  /** Empty until the invited person sets up their account (or the invite gave none). */
  name: string | null;
  email: string;
  phone: string | null;
  role: TeamRole;
  /** Set when role is CUSTOM. */
  customRoleId: string | null;
  /** Name to show, e.g. "Manager" or "Photographer". */
  roleName: string;
  status: MemberStatus;
  lastLoginAt: string | null;
  invitedAt?: string | null;
};

/** One row of GET /seller/team/roles. Built-in roles have id null and are known by `role`. */
export type TeamRoleOption = {
  id: string | null;
  role: TeamRole;
  name: string;
  /** "Products and Stock." — what the role opens, in words. */
  sees: string;
  description: string | null;
  builtIn: boolean;
  /** false for Owner: there is only one. */
  invitable: boolean;
  permissions: string[];
  /** Custom roles only; null for built-in ones. */
  memberCount: number | null;
};

/** A checkbox in the role popup (GET /seller/team/roles → permissionOptions). */
export type PermissionOption = { key: string; name: string };

export type RoleForm = { name: string; description: string; permissions: string[] };

export type InviteForm = { email: string; fullName: string; role: string };

/** A sign-in made for a member: shown to the owner once after invite / resend. */
export type MemberLogin = { email: string | null; phone: string | null; temporaryPassword: string };

export type TeamResult = { success: boolean; message: string; login?: MemberLogin };
