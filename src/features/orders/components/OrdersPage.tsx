"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Pagination } from "@/components/ui/Pagination";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { toast } from "@/hooks/useToast";
import {
  Btn,
  ChipTabs,
  DataTable,
  EmptyState,
  Field,
  ListItem,
  Muted,
  PageHeader,
  Panel,
  PanelTitle,
  SummaryRow,
  Td,
  Th,
  fieldClass,
} from "@/shared/ui/seller";
import { PAGE_SIZE, useOrdersStore } from "../orders.store";
import type { OrderDetail, OrderResult, OrderTab } from "../orders.types";
import {
  ORDER_TABS,
  REJECT_MAX,
  REJECT_MIN,
  commissionOf,
  courierFor,
  courierLabel,
  formatDateTime,
  formatLongDate,
  formatMoney,
  formatShortDate,
  orderStatusLabelMap,
  orderStatusToneMap,
  tabForStatus,
  todayIso,
  trackingError,
} from "../orders.helpers";

export default function OrdersPage() {
  const router = useRouter();
  const { rows, meta, loading, error, counts, fetchList, fetchCounts, fetchDetail } = useOrdersStore();

  // Deep link from the dashboard: /orders?parcel=ARY-1042-A
  const params = useSearchParams();
  const linked = params.get("parcel") ?? params.get("order");

  const [tab, setTab] = useState<OrderTab>("NEW");
  const [page, setPage] = useState(1);
  const [selectedN, setSelectedN] = useState<string | null>(linked);

  const load = useCallback(() => fetchList(tab, page), [fetchList, tab, page]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    fetchCounts();
  }, [fetchCounts]);

  // Open the linked order in its tab.
  useEffect(() => {
    if (!linked) return;
    fetchDetail(linked).then((d) => {
      if (!d) return;
      setTab(tabForStatus(d.status));
      setPage(1);
      setSelectedN(d.subOrderNumber);
    });
  }, [linked, fetchDetail]);

  // The chosen order, else the first card of this tab.
  const selected = selectedN ?? rows[0]?.subOrderNumber ?? null;

  const changeTab = (t: OrderTab) => {
    setTab(t);
    setPage(1);
    setSelectedN(null);
    if (linked) router.replace("/orders");
  };

  /** After an action: reload, then follow the order to its new tab. */
  const afterAction = async (n: string) => {
    fetchCounts();
    const d = await fetchDetail(n);
    const next = d ? tabForStatus(d.status) : tab;
    if (next === tab) load();
    else {
      setTab(next);
      setPage(1);
    }
    setSelectedN(n);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Orders" />

      <ChipTabs
        value={tab}
        onChange={changeTab}
        options={ORDER_TABS.map((t) => ({
          value: t.value,
          label: t.label,
          count: t.showCount ? (counts[t.value as "NEW" | "TO_PACK"] ?? undefined) : undefined,
        }))}
      />

      {error && (
        <p className="text-sm text-destructive">
          {error}{" "}
          <button type="button" className="cursor-pointer underline" onClick={load}>
            Try again
          </button>
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel className="flex flex-col gap-3 self-start">
          <PanelTitle className="mb-0">{ORDER_TABS.find((t) => t.value === tab)?.label}</PanelTitle>
          {loading && rows.length === 0 && <EmptyState>Loading...</EmptyState>}
          {!loading && !error && rows.length === 0 && <EmptyState>No orders here</EmptyState>}
          {rows.map((r) => (
            <ListItem key={r.subOrderNumber} active={selected === r.subOrderNumber} onClick={() => setSelectedN(r.subOrderNumber)}>
              <div className="flex items-center justify-between gap-3">
                <span className="whitespace-nowrap">{r.subOrderNumber}</span>
                <StatusBadge tone={orderStatusToneMap[r.status] ?? "neutral"}>
                  {orderStatusLabelMap[r.status] ?? r.status}
                </StatusBadge>
              </div>
              <div className="text-[13px] font-normal text-muted-foreground">
                {formatMoney(r.amountMinor, r.currency)}
                {r.dueDispatch && <> · dispatch by {formatShortDate(r.dueDispatch)}</>}
              </div>
            </ListItem>
          ))}
          <Pagination page={meta.page} total={meta.total} limit={meta.limit || PAGE_SIZE} onPageChange={setPage} />
        </Panel>

        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          {selected ? (
            <OrderPanel key={selected} n={selected} onChanged={afterAction} />
          ) : (
            !loading && (
              <Panel>
                <EmptyState>Select an order to see its details</EmptyState>
              </Panel>
            )
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Detail ---------------- */

function OrderPanel({ n, onChanged }: { n: string; onChanged: (n: string) => void }) {
  const { details, detailLoading, detailError, fetchDetail } = useOrdersStore();
  const order = details[n];

  useEffect(() => {
    fetchDetail(n);
  }, [n, fetchDetail]);

  if (!order) {
    return (
      <Panel>
        {detailError && !detailLoading ? (
          <p className="m-0 text-sm text-destructive">
            {detailError}{" "}
            <button type="button" className="cursor-pointer underline" onClick={() => fetchDetail(n)}>
              Try again
            </button>
          </p>
        ) : (
          <EmptyState>Loading...</EmptyState>
        )}
      </Panel>
    );
  }
  return <OrderDetailView order={order} onChanged={onChanged} />;
}

function OrderDetailView({ order, onChanged }: { order: OrderDetail; onChanged: (n: string) => void }) {
  const { saving, accept, reject } = useOrdersStore();
  const isNew = order.status === "PENDING_ACCEPTANCE";
  const confirmedAt = order.events[0]?.at;
  const commission = commissionOf(order);
  const ship = order.shipTo;
  const place = [ship.city, ship.region, ship.country].filter(Boolean).join(", ");

  const today = todayIso();
  const [dispatchDate, setDispatchDate] = useState(order.dueDispatch && order.dueDispatch >= today ? order.dueDispatch : today);
  const dateError = !dispatchDate ? "Pick a dispatch date." : dispatchDate < today ? "Dispatch date cannot be in the past" : undefined;

  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("Out of stock");
  const reasonError =
    reason.trim().length < REJECT_MIN ? `At least ${REJECT_MIN} characters.` : reason.trim().length > REJECT_MAX ? `At most ${REJECT_MAX} characters.` : undefined;

  const done = (res: OrderResult) => {
    toast({ title: res.message, variant: res.success ? "default" : "destructive" });
    if (res.success) onChanged(order.subOrderNumber);
  };

  return (
    <>
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <PanelTitle className="mb-0">{order.subOrderNumber}</PanelTitle>
            <Muted>
              {isNew ? <>Buyer: {ship.city ?? place}</> : ship.name ? <>Buyer: {ship.name}</> : <>Buyer: {place}</>}
              {confirmedAt && <> · Order confirmed on {formatLongDate(confirmedAt)}</>}
            </Muted>
          </div>
          <StatusBadge tone={orderStatusToneMap[order.status] ?? "neutral"}>
            {orderStatusLabelMap[order.status] ?? order.status}
          </StatusBadge>
        </div>
      </Panel>

      <Panel>
        <PanelTitle>Items</PanelTitle>
        <DataTable>
          <thead>
            <tr>
              <Th>Item</Th>
              <Th>Size</Th>
              <Th>Color</Th>
              <Th>SKU</Th>
              <Th>Qty</Th>
              <Th>Price</Th>
            </tr>
          </thead>
          <tbody>
            {order.lines.map((l, i) => (
              <tr key={`${l.sku}-${i}`}>
                <Td>{l.name}</Td>
                <Td>{l.size ?? "—"}</Td>
                <Td>{l.color ?? "—"}</Td>
                <Td>{l.sku}</Td>
                <Td>{l.quantity}</Td>
                <Td className="whitespace-nowrap">{formatMoney(l.unitPriceMinor, order.totals.currency)}</Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
        <SummaryRow label="COD amount" className="mt-3">
          <b>{formatMoney(order.totals.itemsMinor, order.totals.currency)}</b>
        </SummaryRow>
        <SummaryRow label="Aariy commission">
          <span>
            {commission.percent} · {formatMoney(commission.amountMinor, order.totals.currency)}
          </span>
        </SummaryRow>
      </Panel>

      {!isNew && ship.name && (
        <Panel>
          <PanelTitle>Ship to</PanelTitle>
          <div className="text-sm leading-6">
            <div className="font-medium">{ship.name}</div>
            {ship.phone && <div>{ship.phone}</div>}
            {ship.line1 && <div>{ship.line1}</div>}
            {ship.line2 && <div>{ship.line2}</div>}
            <div>{[ship.city, ship.region, ship.postalCode].filter(Boolean).join(", ")}</div>
            {ship.country && <div>{ship.country}</div>}
          </div>
        </Panel>
      )}

      <Panel className="flex flex-col gap-3">
        <PanelTitle className="mb-0">Dispatch</PanelTitle>

        {isNew && (
          <>
            <Field label="Dispatch date" htmlFor="d" error={dateError} className="max-w-xs">
              <input
                id="d"
                type="date"
                className={fieldClass}
                value={dispatchDate}
                min={today}
                onChange={(e) => setDispatchDate(e.target.value)}
              />
            </Field>
            {order.dueDispatch && (
              <Muted>Promised to the buyer: by {formatLongDate(order.dueDispatch)}</Muted>
            )}
            <div className="flex flex-wrap gap-3">
              <Btn
                primary
                disabled={saving || !!dateError}
                onClick={async () => done(await accept(order.subOrderNumber, dispatchDate))}
              >
                Accept order
              </Btn>
              <Btn disabled={saving} onClick={() => setRejectOpen(true)}>
                Reject
              </Btn>
            </div>
          </>
        )}

        {!isNew && order.sellerDispatchDate && (
          <Muted>
            Your dispatch date: <b className="text-foreground">{formatLongDate(order.sellerDispatchDate)}</b>
            {order.dueDispatch && <> · promised to the buyer by {formatLongDate(order.dueDispatch)}</>}
          </Muted>
        )}

        {order.status === "ACCEPTED" && <ShipForm order={order} mode="dispatch" onDone={done} />}
        {order.status === "AWAITING_LABEL" && <ShipForm order={order} mode="tracking" onDone={done} />}
        {order.status === "DELIVERY_FAILED" && <ShipForm order={order} mode="resend" onDone={done} />}

        {order.shipments.length > 0 && (
          <div className="flex flex-col gap-1 text-sm">
            <div className="font-medium">Tracking</div>
            {order.shipments.map((s, i) => (
              <div key={i} className="text-muted-foreground">
                {courierLabel(s.courier)} · {s.trackingNumber ? <b className="text-foreground">{s.trackingNumber}</b> : "no tracking yet"} ·{" "}
                {s.status}
              </div>
            ))}
          </div>
        )}

        {!isNew && order.status !== "ACCEPTED" && order.status !== "AWAITING_LABEL" && order.shipments.length === 0 && (
          <Muted>Nothing to do on this order.</Muted>
        )}
      </Panel>

      {order.events.length > 0 && (
        <Panel>
          <PanelTitle>History</PanelTitle>
          <ol className="m-0 flex list-none flex-col gap-3 p-0">
            {order.events.map((e, i) => (
              <li key={i} className="flex gap-3 text-sm">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                <div>
                  <div className="font-medium">{orderStatusLabelMap[e.to] ?? e.to}</div>
                  <div className="text-[13px] text-muted-foreground">
                    {formatDateTime(e.at)}
                    {e.reason && <> · {e.reason}</>}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </Panel>
      )}

      <ConfirmDialog
        open={rejectOpen}
        title={`Reject ${order.subOrderNumber}?`}
        description={
          <div className="flex flex-col gap-2">
            <span>The order is cancelled and Aariy lets the buyer know. This cannot be undone.</span>
            <Field label="Reason" htmlFor="rj" error={reasonError}>
              <textarea
                id="rj"
                rows={3}
                maxLength={REJECT_MAX}
                className={fieldClass}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
          </div>
        }
        confirmLabel="Reject order"
        destructive
        loading={saving}
        onClose={() => setRejectOpen(false)}
        onConfirm={async () => {
          if (reasonError) return;
          const res = await reject(order.subOrderNumber, reason.trim());
          setRejectOpen(false);
          done(res);
        }}
      />
    </>
  );
}

/* ---------------- Dispatch / add tracking ---------------- */

const SHIP_LABEL = { dispatch: "Dispatch", tracking: "Add tracking", resend: "Send again" } as const;

function ShipForm({
  order,
  mode,
  onDone,
}: {
  order: OrderDetail;
  mode: keyof typeof SHIP_LABEL;
  onDone: (res: OrderResult) => void;
}) {
  const { saving, dispatch, addTracking } = useOrdersStore();
  const courierCode = courierFor(order.destination ?? order.shipTo.country);
  const [tracking, setTracking] = useState("");
  const [error, setError] = useState<string>();
  const required = mode !== "dispatch";

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const err = trackingError(tracking, required);
    setError(err);
    if (err) return;
    const trackingNumber = tracking.trim();
    onDone(
      mode !== "tracking"
        ? await dispatch(order.subOrderNumber, { courierCode, trackingNumber: trackingNumber || undefined })
        : await addTracking(order.subOrderNumber, { courierCode, trackingNumber }),
    );
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3 rounded-xl border border-border p-4">
      <div className="text-sm font-semibold">{SHIP_LABEL[mode]}</div>
      <div className="flex flex-wrap gap-3">
        <Field label="Courier" htmlFor="cr" className="min-w-[200px] flex-1">
          <input id="cr" className={fieldClass} value={courierLabel(courierCode)} readOnly />
        </Field>
        <Field
          label={required ? "Tracking number" : "Tracking number (optional)"}
          htmlFor="tn"
          error={error}
          className="min-w-[200px] flex-1"
        >
          <input
            id="tn"
            autoComplete="off"
            maxLength={64}
            className={fieldClass}
            placeholder="e.g. TRK123456"
            value={tracking}
            onChange={(e) => setTracking(e.target.value)}
          />
        </Field>
      </div>
      {mode === "dispatch" && (
        <Muted>Without a tracking number the order waits as &quot;Awaiting tracking&quot; until you add it.</Muted>
      )}
      <div>
        <Btn primary type="submit" disabled={saving}>
          {SHIP_LABEL[mode]}
        </Btn>
      </div>
    </form>
  );
}
