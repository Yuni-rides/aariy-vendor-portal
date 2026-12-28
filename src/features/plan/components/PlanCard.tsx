"use client";

import { StatusBadge } from "@/components/ui/StatusBadge";
import { useAuthStore } from "@/features/auth/auth.store";
import { Muted, Panel, PanelTitle } from "@/shared/ui/seller";
import { planAdvice, planStatusLabel, planStatusTone, planTimeText } from "../plan.helpers";

/** The vendor's Aariy plan: which one, until when it is paid and what Aariy does in it. */
export function PlanCard() {
  // SellerGate loads it again on every visit, so a new payment shows without signing in again.
  const plan = useAuthStore((s) => s.user?.seller?.plan);
  if (!plan) return null;
  const advice = planAdvice(plan);

  return (
    <Panel>
      <div className="mb-2 flex items-center justify-between gap-3">
        <PanelTitle className="mb-0">Your plan</PanelTitle>
        <StatusBadge tone={planStatusTone[plan.status]}>{planStatusLabel[plan.status]}</StatusBadge>
      </div>
      <div className="text-[22px] font-semibold">{plan.name}</div>
      <Muted>{planTimeText(plan)}</Muted>
      {plan.status !== "EXPIRED" && plan.services.length > 0 && (
        <ul className="mb-0 mt-3 flex list-disc flex-col gap-1 pl-5 text-sm">
          {plan.services.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      )}
      {advice && <p className="mb-0 mt-3 text-sm">{advice}</p>}
    </Panel>
  );
}
