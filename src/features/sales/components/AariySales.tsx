"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Pagination } from "@/components/ui/Pagination";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { toast } from "@/hooks/useToast";
import { Btn, EmptyState, Muted, Panel, PanelTitle } from "@/shared/ui/seller";
import { formatDateTime, productsText, saleStateMap } from "../sales.helpers";
import { PAGE_SIZE, useSalesStore } from "../sales.store";
import type { AariySale } from "../sales.types";

/** Sales made by Aariy: Apply puts the vendor's products in, Leave takes them out. */
export function AariySales() {
  const { aariy, saving, fetchAariy, applyTo, leave } = useSalesStore();
  const [asking, setAsking] = useState<AariySale | null>(null);

  const confirm = async () => {
    if (!asking) return;
    const res = asking.joined ? await leave(asking.id) : await applyTo(asking.id);
    toast({ title: res.message, ...(res.success ? {} : { variant: "destructive" as const }) });
    if (res.success) setAsking(null);
  };

  return (
    <Panel>
      <PanelTitle className="mb-1">Aariy sales</PanelTitle>
      <Muted className="mb-3">Sales run by Aariy. Your products join only if you apply.</Muted>
      {aariy.error ? (
        <p role="alert" className="text-sm text-destructive">
          {aariy.error}{" "}
          <button type="button" className="cursor-pointer underline" onClick={() => fetchAariy(aariy.page)}>
            Try again
          </button>
        </p>
      ) : aariy.rows.length === 0 ? (
        <EmptyState>{aariy.loading ? "Loading..." : "No Aariy sale is open right now"}</EmptyState>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {aariy.rows.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-border py-3.5">
              {s.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.image} alt="" className="h-14 w-20 flex-none rounded-[10px] object-cover" />
              )}
              <div className="min-w-[200px] flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{s.name}</span>
                  <span className="text-sm">{s.discountPercent}% off</span>
                  <StatusBadge tone={saleStateMap[s.state].tone}>{saleStateMap[s.state].label}</StatusBadge>
                </div>
                <Muted>
                  {formatDateTime(s.startsAt)} to {formatDateTime(s.endsAt)}
                </Muted>
                {s.description && <Muted className="mt-1">{s.description}</Muted>}
                <Muted className="mt-1">
                  {s.canApply || s.joined ? `Covers ${productsText(s.products)} of yours` : "None of your products are in this sale"}
                </Muted>
              </div>
              {s.joined ? (
                <div className="flex items-center gap-3">
                  <StatusBadge tone="success">You are in</StatusBadge>
                  <Btn disabled={saving} aria-label={`Leave ${s.name}`} onClick={() => setAsking(s)}>
                    Leave
                  </Btn>
                </div>
              ) : (
                <Btn primary disabled={saving || !s.canApply} aria-label={`Apply to ${s.name}`} onClick={() => setAsking(s)}>
                  Apply
                </Btn>
              )}
            </li>
          ))}
        </ul>
      )}
      <Pagination page={aariy.page} total={aariy.total} limit={PAGE_SIZE} onPageChange={fetchAariy} />

      <ConfirmDialog
        open={asking !== null}
        title={asking?.joined ? `Leave ${asking.name}?` : `Apply to ${asking?.name ?? "sale"}?`}
        description={
          asking?.joined
            ? "Your prices go back to normal at once. Orders already placed keep their sale price."
            : `Your products in this sale will sell at ${asking?.discountPercent}% off while it runs. You can leave any time.`
        }
        confirmLabel={asking?.joined ? "Leave sale" : "Apply"}
        destructive={asking?.joined}
        loading={saving}
        onClose={() => setAsking(null)}
        onConfirm={confirm}
      />
    </Panel>
  );
}
