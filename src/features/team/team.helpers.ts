import { format, isToday, parseISO } from "date-fns";
import type { StatusTone } from "@/components/ui/StatusBadge";
import type { MemberStatus } from "./team.types";

/** Role names, what each role opens and the invite choices all come from GET /seller/team/roles. */

export const memberStatusLabel = (s: MemberStatus) =>
  s === "ACTIVE" ? "Active" : s === "INVITED" ? "Invited" : s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");

export const memberStatusTone = (s: MemberStatus): StatusTone =>
  s === "ACTIVE" ? "success" : s === "INVITED" ? "warning" : "neutral";

export const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

/** "Today" or "05 Nov" */
export const formatLastLogin = (iso: string | null) => {
  if (!iso) return "—";
  const d = parseISO(iso);
  return isToday(d) ? "Today" : format(d, "dd MMM");
};
