"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { toast } from "@/hooks/useToast";
import { useOrdersStore } from "@/features/orders/orders.store";
import type { OrderRow } from "@/features/orders/orders.types";
import {
  formatMoney,
  formatShortDate,
  orderStatusLabelMap,
  orderStatusToneMap,
  todayIso,
} from "@/features/orders/orders.helpers";
import { useAuthStore } from "@/features/auth/auth.store";
import { accountStatusOf, canAccess } from "@/features/auth/seller-access";
import { alertText, stockLabel } from "@/features/stock/stock.helpers";
import { useStatementsStore } from "@/features/statements/statements.store";
import { formatAmount, missingText, monthName, nextUnpaid } from "@/features/statements/statements.helpers";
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
  btnClass,
} from "@/shared/ui/seller";
import { PlanCard } from "@/features/plan/components/PlanCard";
import { useDashboardStore } from "../dashboard.store";

const INBOX_LIMIT = 5;

export default function DashboardPage() {
  const { data, loading, error, fetchDashboard } = useDashboardStore();
  const { inbox, inboxLoading: ordersLoading, counts, saving, fetchInbox, accept } = useOrdersStore();
  const { statements, payout, loaded: statementsLoaded, error: statementsError, fetchStatements } = useStatementsStore();
  const user = useAuthStore((s) => s.user);
  const canStock = canAccess(user, "/stock");
  const canStatements = canAccess(user, "/statements");

  useEffect(() => {
    fetchDashboard({ stock: canStock, statements: canStatements });
    if (canStatements) fetchStatements();
  }, [fetchDashboard, fetchStatements, canStock, canStatements]);

  useEffect(() => {
    fetchInbox(INBOX_LIMIT);
  }, [fetchInbox]);

  const upcoming = nextUnpaid(statements);

  const newCount = counts.NEW ?? 0;
  const toDispatch = counts.TO_PACK ?? 0;
  const stock = data?.stock;

  const handleAccept = async (o: OrderRow) => {
    // Quick accept keeps the promised dispatch date (or today if that has passed); it can be changed on the order page.
    const today = todayIso();
    const res = await accept(o.subOrderNumber, o.dueDispatch && o.dueDispatch >= today ? o.dueDispatch : today);
    toast({ title: res.message, variant: res.success ? "default" : "destructive" });
    if (res.success) fetchInbox(INBOX_LIMIT);
  };

  const rowAction = (o: OrderRow) =>
    o.status === "PENDING_ACCEPTANCE" ? (
      <Btn primary disabled={saving} onClick={() => handleAccept(o)}>
        Accept
      </Btn>
    ) : (
      <Link href={`/orders?parcel=${o.subOrderNumber}`} className={btnClass()}>
        Open
      </Link>
    );

  const stats = [
    { label: "New orders", value: newCount, busy: ordersLoading },
    { label: "Awaiting dispatch", value: toDispatch, busy: ordersLoading },
    ...(canStock ? [{ label: "Low stock variants", value: stock?.count ?? "—", busy: loading }] : []),
    ...(canStatements
      ? [{ label: "Net payout this month", value: data?.month ? formatAmount(data.month.netPayout) : "—", busy: loading }]
      : []),
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Dashboard">
        {accountStatusOf(user) === "APPROVED" && <StatusBadge tone="success">Approved seller</StatusBadge>}
        <Link href="/products/new" className={btnClass(true)}>
          Add product
        </Link>
      </PageHeader>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        {stats.map((s) => (
          <Panel key={s.label}>
            <Muted>{s.label}</Muted>
            {s.busy ? <Skeleton className="mt-2 h-8 w-20" /> : <div className="text-[28px] font-semibold">{s.value}</div>}
          </Panel>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <PanelTitle className="mb-0">Order inbox</PanelTitle>
            <Muted>Orders appear once the buyer has paid or confirmed cash on delivery</Muted>
          </div>
          <DataTable>
            <thead>
              <tr>
                <Th>Order</Th>
                <Th>Items</Th>
                <Th>Dispatch by</Th>
                <Th>Amount (COD)</Th>
                <Th>Status</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {inbox.map((o) => (
                <tr key={o.subOrderNumber}>
                  <Td className="whitespace-nowrap">
                    <Link href={`/orders?parcel=${o.subOrderNumber}`} className="hover:text-primary">
                      {o.subOrderNumber}
                    </Link>
                  </Td>
                  <Td className="whitespace-nowrap">
                    {o.items} {o.items === 1 ? "piece" : "pieces"}
                  </Td>
                  <Td className="whitespace-nowrap">{o.dueDispatch ? formatShortDate(o.dueDispatch) : "—"}</Td>
                  <Td className="whitespace-nowrap">{formatMoney(o.amountMinor, o.currency)}</Td>
                  <Td>
                    <StatusBadge tone={orderStatusToneMap[o.status] ?? "neutral"}>
                      {orderStatusLabelMap[o.status] ?? o.status}
                    </StatusBadge>
                  </Td>
                  <Td className="text-right">{rowAction(o)}</Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          {ordersLoading && <EmptyState>Loading...</EmptyState>}
          {!ordersLoading && inbox.length === 0 && <EmptyState>No open orders</EmptyState>}
          {inbox.length > 0 && (
            <Link href="/orders" className="mt-3 inline-block text-[13px] text-primary hover:underline">
              View all orders
            </Link>
          )}
        </Panel>

        <div className="flex min-w-0 flex-col gap-4">
          <PlanCard />
          {canStock && (
            <Panel>
              <PanelTitle>Stock alerts</PanelTitle>
              <div className="flex flex-col gap-3">
                {stock?.items.map((v) => (
                  <div key={v.variantId} className="flex items-center justify-between gap-3 text-sm">
                    <span>{stockLabel(v)}</span>
                    <StatusBadge tone={v.status === "OUT" ? "danger" : "warning"}>{alertText(v.available)}</StatusBadge>
                  </div>
                ))}
                {stock?.count === 0 && <Muted>All variants are well stocked.</Muted>}
                {!!stock?.count && (
                  <Link href="/stock" className="text-[13px] text-primary hover:underline">
                    Update stock
                  </Link>
                )}
              </div>
            </Panel>
          )}

          {canStatements && (
            <Panel>
              <PanelTitle>Next payout</PanelTitle>
              {statementsError ? (
                <p className="mt-0 text-sm text-destructive">{statementsError}</p>
              ) : !statementsLoaded ? (
                <Skeleton className="my-2 h-16 w-full" />
              ) : upcoming ? (
                <>
                  <Muted>
                    {payout.blockedBy.length > 0
                      ? `On hold until you have ${missingText(payout.blockedBy)}`
                      : `For your ${monthName(upcoming)} statement`}
                  </Muted>
                  <div className="my-2 text-[28px] font-semibold">{formatAmount(upcoming.due)}</div>
                </>
              ) : (
                <Muted className="mb-3">
                  {statements.length ? "All statements are paid." : "Your first statement comes after your first month of sales."}
                </Muted>
              )}
              <Link href="/statements" className={btnClass()}>
                View statements
              </Link>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
