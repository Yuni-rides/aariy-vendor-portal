"use client";

import { StatusBadge, type StatusTone } from "@/components/ui/StatusBadge";
import { formatLongDate } from "@/features/orders/orders.helpers";
import { DOCS, DOC_TYPES_LABEL } from "@/features/onboarding/onboarding.helpers";
import type { DocKey } from "@/features/onboarding/onboarding.types";
import { Muted, Panel, PanelTitle } from "@/shared/ui/seller";
import { useBrandProfileStore } from "../brand-profile.store";
import { KybDoc, KybDocStatus } from "../brand-profile.types";

const statusLabel: Record<KybDocStatus, string> = { APPROVED: "Approved", IN_REVIEW: "In review", REJECTED: "Rejected" };
const statusTone: Record<KybDocStatus, StatusTone> = { APPROVED: "success", IN_REVIEW: "info", REJECTED: "danger" };

/**
 * KYB documents on record (GET /seller/onboarding → prefill.documents).
 * View only: after approval there is no API to replace a file or add another one yet.
 */
export function KybDocumentsCard() {
  const profile = useBrandProfileStore((s) => s.profile);
  if (!profile) return null;
  const { documents, others } = profile.kyb;
  const added = DOCS.filter((d) => documents[d.key]).length;

  const required = new Set<DocKey>(["CNIC_FRONT", "CNIC_BACK", "TAX_CERTIFICATE", "BANK_PROOF"]);
  if (profile.legal.strnMasked) required.add("SALES_TAX_CERTIFICATE");

  return (
    <Panel className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <PanelTitle className="mb-0">KYB documents</PanelTitle>
          <span className="text-xs text-muted-foreground">
            {added} of {DOCS.length} on file · {DOC_TYPES_LABEL}
          </span>
        </div>
        <Muted>
          Only Aariy’s review team can see these files. To replace a document or add another one, contact Aariy.
        </Muted>
        <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
          {DOCS.map((d) => {
            const doc = documents[d.key];
            return (
              <div key={d.key} className="min-w-0 rounded-xl border border-border p-3">
                <div className="mb-1 flex items-center justify-between gap-2 text-[13px] text-muted-foreground">
                  <span>{d.label}</span>
                  {doc ? (
                    <StatusBadge tone={statusTone[doc.status]}>{statusLabel[doc.status]}</StatusBadge>
                  ) : required.has(d.key) ? (
                    <StatusBadge tone="warning">Missing</StatusBadge>
                  ) : (
                    <span className="text-[11px]">Optional</span>
                  )}
                </div>
                {doc ? <DocLine doc={doc} /> : <p className="m-0 text-xs text-muted-foreground">Not on file</p>}
              </div>
            );
          })}
        </div>
      </div>

      {others.length > 0 && (
        <div className="flex flex-col gap-3">
          <div className="text-sm font-semibold">Other documents</div>
          {others.map((o) => (
            <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3">
              <div className="min-w-0">
                <div className="font-medium">{o.label}</div>
                <DocLine doc={o} />
              </div>
              <StatusBadge tone={statusTone[o.status]}>{statusLabel[o.status]}</StatusBadge>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function DocLine({ doc }: { doc: KybDoc }) {
  return (
    <>
      <p className="m-0 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
        <span className="max-w-full truncate">{doc.name}</span>
        {doc.uploadedAt && <span>Uploaded {formatLongDate(doc.uploadedAt)}</span>}
        {doc.url && (
          <a href={doc.url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
            View file
          </a>
        )}
      </p>
      {doc.status === "REJECTED" && doc.note && <p className="m-0 mt-1 text-xs text-destructive">{doc.note}</p>}
    </>
  );
}
