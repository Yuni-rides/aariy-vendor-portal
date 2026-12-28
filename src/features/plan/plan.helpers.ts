import type { StatusTone } from "@/components/ui/StatusBadge";
import type { SellerPlan } from "@/features/auth/auth.types";
import { formatLongDate } from "@/features/orders/orders.helpers";

export const planStatusLabel: Record<SellerPlan["status"], string> = {
  FREE: "Free",
  ACTIVE: "Active",
  EXPIRING: "Ending soon",
  EXPIRED: "Ended",
};

export const planStatusTone: Record<SellerPlan["status"], StatusTone> = {
  FREE: "neutral",
  ACTIVE: "success",
  EXPIRING: "warning",
  EXPIRED: "danger",
};

/** How long the paid time still runs. periodEnd is the last paid day. */
export function planTimeText({ status, periodEnd, daysLeft }: SellerPlan): string {
  if (!periodEnd || daysLeft === null) return "No paid plan";
  const day = formatLongDate(periodEnd);
  if (status === "EXPIRED") return `Ended on ${day}`;
  if (daysLeft === 0) return `Paid until ${day} (last day)`;
  return `Paid until ${day} (${daysLeft} ${daysLeft === 1 ? "day" : "days"} left)`;
}

/** What the vendor should do about it, if anything. */
export function planAdvice({ status, name }: SellerPlan): string | null {
  if (status === "EXPIRED") return `You are on Free access now. Pay Aariy for the next month to open ${name} again.`;
  if (status === "EXPIRING") return "Pay Aariy for the next month to keep it. Paying early loses no days.";
  if (status === "FREE") return "Contact Aariy to move to a paid plan.";
  return null;
}
