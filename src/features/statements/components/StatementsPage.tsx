"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { toast } from "@/hooks/useToast";
import { cn } from "@/lib/utils";
import { formatLongDate } from "@/features/orders/orders.helpers";
import {
  Btn,
  DataTable,
  EmptyState,
  Muted,
  PageHeader,
  Panel,
  PanelTitle,
  Td,
  Th,
} from "@/shared/ui/seller";
import { useStatementsStore } from "../statements.store";
import { Statement } from "../statements.types";
import {
  breakdownLines,
  formatAmount,
  missingText,
  monthLabel,
  monthName,
  nextUnpaid,
  statementStatusLabelMap,
  statementStatusToneMap,
} from "../statements.helpers";
import { statementsApi } from "../statements.api";

export default function StatementsPage() {
  const { statements, payout, loading, error, fetchStatements } = useStatementsStore();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  useEffect(() => {
    fetchStatements();
  }, [fetchStatements]);

  const selected = statements.find((s) => s.id === selectedId) ?? statements[0] ?? null;
  const unpaid = nextUnpaid(statements);

  const handlePdf = async (s: Statement) => {
    setDownloading(s.id);
    // Opened before the request: browsers block a tab opened after waiting.
    const tab = window.open("", "_blank");
    try {
      const url = await statementsApi.pdfUrl(s.id);
      if (!url) throw new Error("No link");
      if (tab) tab.location.href = url;
      else window.location.href = url;
    } catch {
      tab?.close();
      toast({ title: "Could not open the PDF", variant: "destructive" });
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Statements" />

      {payout.blockedBy.length > 0 && (
        <Panel className="border-[#E8CC8A] bg-[#FFF1D6] text-sm">
          <b>Payouts are on hold.</b> You need {missingText(payout.blockedBy)} to receive
          {unpaid ? ` your ${monthName(unpaid)} payout` : " your payouts"}.{" "}
          <Link href="/brand-profile" className="text-primary underline">
            Go to Brand profile
          </Link>
        </Panel>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      <Panel>
        <DataTable>
          <thead>
            <tr>
              <Th>Month</Th>
              <Th>Gross sales</Th>
              <Th>Refunds</Th>
              <Th>Commission</Th>
              <Th>Tax</Th>
              <Th>Net payout</Th>
              <Th>Status</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {statements.map((s) => (
              <tr
                key={s.id}
                onClick={() => setSelectedId(s.id)}
                className={cn("cursor-pointer hover:bg-muted/60", selected?.id === s.id && "bg-secondary/50")}
                aria-selected={selected?.id === s.id}
              >
                <Td className="whitespace-nowrap font-medium">{monthLabel(s)}</Td>
                <Td className="whitespace-nowrap">{formatAmount(s.grossSales)}</Td>
                <Td className="whitespace-nowrap">{formatAmount(s.refunds)}</Td>
                <Td className="whitespace-nowrap">{formatAmount(s.commission)}</Td>
                <Td className="whitespace-nowrap">{formatAmount(s.tax)}</Td>
                <Td className="whitespace-nowrap font-semibold">{formatAmount(s.netPayout)}</Td>
                <Td>
                  <StatusBadge tone={statementStatusToneMap[s.status]}>
                    {statementStatusLabelMap[s.status]}
                  </StatusBadge>
                </Td>
                <Td className="text-right">
                  <Btn
                    disabled={!s.hasPdf || downloading === s.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePdf(s);
                    }}
                  >
                    PDF
                  </Btn>
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
        {loading && statements.length === 0 && <EmptyState>Loading...</EmptyState>}
        {!loading && !error && statements.length === 0 && <EmptyState>No statements yet</EmptyState>}
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {selected && (
          <Panel className="flex flex-col gap-3 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <PanelTitle className="mb-0">{monthName(selected)} breakdown</PanelTitle>
              <StatusBadge tone={statementStatusToneMap[selected.status]}>
                {statementStatusLabelMap[selected.status]}
              </StatusBadge>
            </div>
            {breakdownLines(selected).map((l) => (
              <div key={l.label} className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <span>{l.label}</span>
                <b className="whitespace-nowrap">
                  {l.deduct ? "− " : ""}
                  {formatAmount(l.amount)}
                </b>
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-sm">
              <span className="font-semibold">Net payout</span>
              <b className="whitespace-nowrap text-base">{formatAmount(selected.netPayout)}</b>
            </div>
            {selected.due > 0 && selected.due < selected.netPayout && (
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <span>Still to be paid</span>
                <b className="whitespace-nowrap">{formatAmount(selected.due)}</b>
              </div>
            )}
            <Muted>
              {selected.orderCount} {selected.orderCount === 1 ? "order" : "orders"} delivered · issued{" "}
              {formatLongDate(selected.issuedAt)}
              {selected.paidOn && <> · paid {formatLongDate(selected.paidOn)}</>}
              {selected.paymentReference && <> · ref {selected.paymentReference}</>}
              {selected.status === "HELD" && " · paid once your payout details are verified"}
            </Muted>
          </Panel>
        )}

        <Panel>
          <PanelTitle>How payouts work</PanelTitle>
          <p className="m-0 text-[13px] text-muted-foreground">
            Aariy issues a statement for each month. A sale counts in the month it was delivered, and a refund in the
            month it was completed.
          </p>
          <p className="mb-0 mt-3 text-[13px] text-muted-foreground">
            Payouts are bank transfers and pay the oldest month first.
          </p>
        </Panel>
      </div>
    </div>
  );
}
