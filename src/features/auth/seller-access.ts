import type { AuthUser, SellerAccountStatus, SellerRole } from "./auth.types";

/**
 * Which portal sections each seller role can open (SOW 4.5).
 * Owner sees everything. Manager: everything except Team.
 * Catalogue: Products, Sales and Stock. Orders: Orders and Returns.
 */
export const ROLE_ACCESS: Record<SellerRole, string[] | "ALL"> = {
  OWNER: "ALL",
  MANAGER: [
    "/dashboard",
    "/orders",
    "/products",
    "/sales",
    "/stock",
    "/returns",
    "/statements",
    "/brand-profile",
    "/api-keys",
  ],
  CATALOGUE: ["/products", "/sales", "/stock"],
  ORDERS: ["/orders", "/returns"],
  // Custom roles always come with seller.permissions; nothing opens without them.
  CUSTOM: [],
};

/**
 * Screens each team permission opens (login response: seller.permissions).
 * Custom roles (Team › Roles) are any mix of these. TEAM_MANAGE stays with the owner.
 */
export const PERMISSION_PATHS: Record<string, string[]> = {
  PRODUCTS: ["/products", "/sales"],
  STOCK: ["/stock"],
  ORDERS: ["/orders"],
  RETURNS: ["/returns"],
  STATEMENTS: ["/statements"],
  PROFILE_EDIT: ["/brand-profile"],
  API_KEYS: ["/api-keys"],
  TEAM_MANAGE: ["/team"],
};

/** Sessions from before roles existed belong to the owner of an approved account. */
export const sellerRoleOf = (u: AuthUser | null): SellerRole => u?.sellerRole ?? "OWNER";
export const accountStatusOf = (u: AuthUser | null): SellerAccountStatus => u?.accountStatus ?? "APPROVED";
export const permissionsOf = (u: AuthUser | null): string[] => u?.seller?.permissions ?? [];

/**
 * Whether the user holds a team permission (e.g. PROFILE_EDIT, BANK_AND_TAX).
 * The owner holds all of them; sessions without seller.permissions fall back to the role's screens.
 */
export function hasSellerPermission(u: AuthUser | null, code: string, fallbackPath = "/brand-profile"): boolean {
  const role = sellerRoleOf(u);
  if (role === "OWNER") return true;
  const perms = permissionsOf(u);
  if (perms.length) return perms.includes(code);
  const access = ROLE_ACCESS[role];
  return access === "ALL" || (access ?? []).includes(fallbackPath);
}

/** Account screens every role can open. */
const EVERY_ROLE = ["/change-password"];

/**
 * Screens this user can open, in sidebar order. From seller.permissions when the session has them
 * (built-in and custom roles), otherwise from the role (older sessions, test mode).
 * The dashboard shows orders and payouts, so it needs both ORDERS and STATEMENTS.
 */
export function allowedPaths(u: AuthUser | null): string[] | "ALL" {
  const role = sellerRoleOf(u);
  if (role === "OWNER") return "ALL";
  const perms = permissionsOf(u);
  if (!perms.length) return ROLE_ACCESS[role] ?? [];
  const paths = perms.includes("ORDERS") && perms.includes("STATEMENTS") ? ["/dashboard"] : [];
  const order = ["ORDERS", "PRODUCTS", "STOCK", "RETURNS", "STATEMENTS", "TEAM_MANAGE", "PROFILE_EDIT", "API_KEYS"];
  order.filter((p) => perms.includes(p)).forEach((p) => paths.push(...PERMISSION_PATHS[p]));
  return paths;
}

/** The plan's name for each screen. Screens not listed here open on every plan. */
const PLAN_MODULE_PATHS: [path: string, module: string][] = [
  ["/dashboard", "dashboard"],
  ["/orders", "orders"],
  // Before /products: it sits inside it.
  ["/products/collections", "collections"],
  ["/products", "products"],
  ["/sales", "products"],
  ["/stock", "stock"],
  ["/returns", "returns"],
  ["/statements", "statements"],
  ["/team", "team"],
  ["/brand-profile", "brand_profile"],
];

const inSection = (pathname: string, path: string) => pathname === path || pathname.startsWith(`${path}/`);

/** Whether the seller's plan opens this screen. Unknown plan (not loaded yet) = open; the API decides. */
export function planOpens(u: AuthUser | null, pathname: string): boolean {
  const modules = u?.seller?.plan?.modules;
  if (!modules) return true;
  const screen = PLAN_MODULE_PATHS.find(([path]) => inSection(pathname, path));
  return !screen || modules.includes(screen[1]);
}

export function canAccess(u: AuthUser | null, pathname: string): boolean {
  if (EVERY_ROLE.includes(pathname)) return true;
  if (!planOpens(u, pathname)) return false;
  const allowed = allowedPaths(u);
  if (allowed === "ALL") return true;
  return allowed.some((p) => inSection(pathname, p));
}

/** Where a user lands after sign-in (change password when no screen is open to them). */
export const homeFor = (u: AuthUser | null): string => {
  const allowed = allowedPaths(u);
  if (allowed === "ALL") return "/dashboard";
  return allowed.find((path) => planOpens(u, path)) ?? "/change-password";
};

export const CHANGE_PASSWORD_PATH = "/change-password";
export const BRAND_PROFILE_PATH = "/brand-profile";

/** Sessions without the flag (older sessions, test mode) count as live. */
export const isLiveSeller = (u: AuthUser | null): boolean => u?.isLive !== false;

/** Screens a seller that is not live yet can open. */
export const NOT_LIVE_PATHS = [BRAND_PROFILE_PATH, CHANGE_PASSWORD_PATH];

/** Sign-in said mustChangePassword: true and the password is not changed yet. */
export const mustChangePassword = (u: AuthUser | null): boolean => !!u?.mustChangePassword;

/**
 * Where to send a signed-in user:
 * change password first if the sign-in asks for it, then brand profile while the seller
 * is not live (isLive false), otherwise the role's home screen.
 */
export const landingFor = (u: AuthUser | null): string => {
  if (mustChangePassword(u)) return CHANGE_PASSWORD_PATH;
  if (!isLiveSeller(u)) return BRAND_PROFILE_PATH;
  return homeFor(u);
};

/** Whether this user may open this screen right now. */
export const mayOpen = (u: AuthUser | null, pathname: string): boolean => {
  if (mustChangePassword(u)) return pathname === CHANGE_PASSWORD_PATH;
  if (!isLiveSeller(u)) return NOT_LIVE_PATHS.includes(pathname);
  return canAccess(u, pathname);
};
