"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Pagination } from "@/components/ui/Pagination";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/hooks/useToast";
import { Btn, DataTable, EmptyState, Muted, Panel, PanelTitle, Td, Th } from "@/shared/ui/seller";
import { coversText, formatDateTime, saleStateMap } from "../sales.helpers";
import { PAGE_SIZE, useSalesStore } from "../sales.store";
import type { OwnSale, SaleResult } from "../sales.types";

const tell = (res: SaleResult) =>
  toast({ title: res.message, ...(res.success ? {} : { variant: "destructive" as const }) });

/** The vendor's own sales. */
export function OwnSales({ onEdit }: { onEdit: (id: string) => void }) {
  const { own, saving, fetchOwn, setActive, deleteSale } = useSalesStore();
  const [deleting, setDeleting] = useState<OwnSale | null>(null);

  const remove = async () => {
    if (!deleting) return;
    const res = await deleteSale(deleting.id);
    tell(res);
    if (res.success) setDeleting(null);
  };

  return (
    <Panel>
      <PanelTitle className="mb-1">My sales</PanelTitle>
      <Muted className="mb-3">When two sales cover the same product, buyers get the bigger discount.</Muted>
      {own.error ? (
        <p role="alert" className="text-sm text-destructive">
          {own.error}{" "}
          <button type="button" className="cursor-pointer underline" onClick={() => fetchOwn(own.page)}>
            Try again
          </button>
        </p>
      ) : own.rows.length === 0 ? (
        <EmptyState>{own.loading ? "Loading..." : "You have no sales yet"}</EmptyState>
      ) : (
        <DataTable className="min-w-[680px]">
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Discount</Th>
              <Th>Covers</Th>
              <Th>Runs</Th>
              <Th>Status</Th>
              <Th>On</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {own.rows.map((s) => (
              <tr key={s.id}>
                <Td className="font-semibold">{s.name}</Td>
                <Td>{s.discountPercent}%</Td>
                <Td>{coversText(s)}</Td>
                <Td className="whitespace-nowrap">
                  {formatDateTime(s.startsAt)}
                  <Muted>to {formatDateTime(s.endsAt)}</Muted>
                </Td>
                <Td>
                  <StatusBadge tone={saleStateMap[s.state].tone}>{saleStateMap[s.state].label}</StatusBadge>
                </Td>
                <Td>
                  <Switch
                    aria-label={`${s.name} on`}
                    checked={s.isActive}
                    disabled={saving}
                    onCheckedChange={async (on) => tell(await setActive(s.id, on))}
                  />
                </Td>
                <Td>
                  <div className="flex justify-end gap-1">
                    <Btn aria-label={`Edit ${s.name}`} disabled={saving} onClick={() => onEdit(s.id)}>
                      Edit
                    </Btn>
                    <Btn
                      aria-label={`Delete ${s.name}`}
                      className="bg-transparent px-2 text-destructive"
                      disabled={saving}
                      onClick={() => setDeleting(s)}
                    >
                      Delete
                    </Btn>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
      <Pagination page={own.page} total={own.total} limit={PAGE_SIZE} onPageChange={fetchOwn} />

      <ConfirmDialog
        open={deleting !== null}
        title={`Delete ${deleting?.name ?? "sale"}?`}
        description="Prices go back to normal at once. Orders already placed keep their sale price."
        confirmLabel="Delete sale"
        destructive
        loading={saving}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
      />
    </Panel>
  );
}
