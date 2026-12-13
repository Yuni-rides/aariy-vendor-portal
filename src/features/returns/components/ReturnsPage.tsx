"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Pagination } from "@/components/ui/Pagination";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { toast } from "@/hooks/useToast";
import { cn } from "@/lib/utils";
import { formatDateTime, formatLongDate, formatMoney } from "@/features/orders/orders.helpers";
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
  Td,
  Th,
  Thumb,
  fieldClass,
} from "@/shared/ui/seller";
import { PAGE_SIZE, useReturnsStore } from "../returns.store";
import type { ReturnDetail, ReturnTab } from "../returns.types";
import {
  MAX_EVIDENCE,
  RESPONSE_MAX,
  RESPONSE_MIN,
  RESTOCK_STATUSES,
  RETURN_TABS,
  authorLabel,
  isDueSoon,
  reasonLabel,
  returnStatusLabelMap,
  returnStatusToneMap,
  tabForReturnStatus,
} from "../returns.helpers";

export default function ReturnsPage() {
  const { rows, meta, loading, error, needsResponse, fetchList, fetchCount, fetchDetail } = useReturnsStore();
  const [tab, setTab] = useState<ReturnTab>("NEEDS_RESPONSE");
  const [page, setPage] = useState(1);
  const [selectedN, setSelectedN] = useState<string | null>(null);

  const load = useCallback(() => fetchList(tab, page), [fetchList, tab, page]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    fetchCount();
  }, [fetchCount]);

  const selected = selectedN ?? rows[0]?.caseNumber ?? null;

  /** After a response: reload, then follow the case to its new tab. */
  const afterAction = async (n: string) => {
    fetchCount();
    const d = await fetchDetail(n);
    const next = d ? tabForReturnStatus(d.status) : tab;
    if (next === tab) load();
    else {
      setTab(next);
      setPage(1);
    }
    setSelectedN(n);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Returns" />

      <ChipTabs
        value={tab}
        onChange={(t) => {
          setTab(t);
          setPage(1);
          setSelectedN(null);
        }}
        options={RETURN_TABS.map((t) => ({
          value: t.value,
          label: t.label,
          count: t.showCount ? (needsResponse ?? undefined) : undefined,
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
          <PanelTitle className="mb-0">{RETURN_TABS.find((t) => t.value === tab)?.label}</PanelTitle>
          {loading && rows.length === 0 && <EmptyState>Loading...</EmptyState>}
          {!loading && !error && rows.length === 0 && <EmptyState>No returns here</EmptyState>}
          {rows.map((r) => {
            const first = r.items[0];
            const urgent = r.status === "AWAITING_SELLER_RESPONSE" && isDueSoon(r.responseDueAt);
            return (
              <ListItem key={r.caseNumber} active={selected === r.caseNumber} onClick={() => setSelectedN(r.caseNumber)}>
                <div className="flex items-center justify-between gap-3">
                  <span className="whitespace-nowrap">{r.caseNumber}</span>
                  <StatusBadge tone={returnStatusToneMap[r.status] ?? "neutral"}>
                    {returnStatusLabelMap[r.status] ?? r.status}
                  </StatusBadge>
                </div>
                <div className="text-[13px] font-normal text-muted-foreground">
                  {r.subOrderNumber} · {reasonLabel(r.reason)}
                  {first && (
                    <>
                      {" "}
                      · {first.name}
                      {first.size && ` (${first.size})`} × {first.quantity}
                      {r.items.length > 1 && ` +${r.items.length - 1}`}
                    </>
                  )}
                </div>
                {r.status === "AWAITING_SELLER_RESPONSE" && r.responseDueAt && (
                  <div className={cn("text-[13px] font-normal", urgent ? "text-destructive" : "text-muted-foreground")}>
                    Respond by {formatDateTime(r.responseDueAt)}
                  </div>
                )}
              </ListItem>
            );
          })}
          <Pagination page={meta.page} total={meta.total} limit={meta.limit || PAGE_SIZE} onPageChange={setPage} />
        </Panel>

        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          {selected ? (
            <ReturnPanel key={selected} n={selected} onChanged={afterAction} />
          ) : (
            !loading && (
              <Panel>
                <EmptyState>Select a return to see its details</EmptyState>
              </Panel>
            )
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Detail ---------------- */

function ReturnPanel({ n, onChanged }: { n: string; onChanged: (n: string) => void }) {
  const { details, detailLoading, detailError, fetchDetail } = useReturnsStore();
  const ret = details[n];

  useEffect(() => {
    fetchDetail(n);
  }, [n, fetchDetail]);

  if (!ret) {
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
  return <ReturnDetailView ret={ret} onChanged={onChanged} />;
}

function ReturnDetailView({ ret, onChanged }: { ret: ReturnDetail; onChanged: (n: string) => void }) {
  const { saving, restock } = useReturnsStore();
  const [photo, setPhoto] = useState<string | null>(null);
  const [confirmRestock, setConfirmRestock] = useState(false);
  const urgent = ret.status === "AWAITING_SELLER_RESPONSE" && isDueSoon(ret.responseDueAt);

  return (
    <>
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <PanelTitle className="mb-0">
              {ret.caseNumber} · {ret.subOrderNumber}
            </PanelTitle>
            <Muted>
              {reasonLabel(ret.reason)}
              {ret.requestedAt && <> · requested {formatLongDate(ret.requestedAt)}</>}
            </Muted>
          </div>
          <StatusBadge tone={returnStatusToneMap[ret.status] ?? "neutral"}>
            {returnStatusLabelMap[ret.status] ?? ret.status}
          </StatusBadge>
        </div>
        {ret.details && <p className="mb-0 mt-3 whitespace-pre-wrap text-sm">&ldquo;{ret.details}&rdquo;</p>}
        {ret.responseDueAt && ret.status === "AWAITING_SELLER_RESPONSE" && (
          <p className={cn("mb-0 mt-2 text-[13px]", urgent ? "font-medium text-destructive" : "text-muted-foreground")}>
            Respond by {formatDateTime(ret.responseDueAt)}
          </p>
        )}
      </Panel>

      <Panel>
        <PanelTitle>Items</PanelTitle>
        <DataTable>
          <thead>
            <tr>
              <Th>Item</Th>
              <Th>Size</Th>
              <Th>Color</Th>
              <Th>Qty</Th>
              <Th>Price</Th>
            </tr>
          </thead>
          <tbody>
            {ret.items.map((i) => (
              <tr key={i.orderLineId}>
                <Td>{i.name}</Td>
                <Td>{i.size ?? "—"}</Td>
                <Td>{i.color ?? "—"}</Td>
                <Td>{i.quantity}</Td>
                <Td className="whitespace-nowrap">{formatMoney(i.unitPriceMinor)}</Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </Panel>

      <Panel className="flex flex-col gap-3">
        <PanelTitle className="mb-0">Messages</PanelTitle>
        {ret.messages.length === 0 && <Muted>No messages yet.</Muted>}
        {ret.messages.map((m, i) => {
          const mine = m.from === "SELLER_MEMBER";
          return (
            <div key={i} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[85%] rounded-2xl border px-4 py-3 text-sm",
                  mine ? "border-primary/30 bg-primary/5" : m.from === "BUYER" ? "border-border bg-white" : "border-[#E8CC8A] bg-[#FFFBF2]",
                )}
              >
                <div className="mb-1 text-[12px] text-muted-foreground">
                  <b className="text-foreground">{authorLabel(m.from)}</b>
                  {m.at && <> · {formatDateTime(m.at)}</>}
                </div>
                {m.body && <p className="m-0 whitespace-pre-wrap">{m.body}</p>}
                {m.attachments.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {m.attachments.map((a) =>
                      a.contentType.startsWith("image/") ? (
                        <button
                          key={a.fileId}
                          type="button"
                          className="cursor-zoom-in"
                          aria-label="Open photo"
                          onClick={() => setPhoto(a.url)}
                        >
                          <Thumb src={a.url} />
                        </button>
                      ) : (
                        <a key={a.fileId} href={a.url} target="_blank" rel="noreferrer" className="text-primary underline">
                          Attachment
                        </a>
                      ),
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </Panel>

      {ret.canRespond && <ReplyBox caseNumber={ret.caseNumber} onSent={() => onChanged(ret.caseNumber)} />}

      <Panel className="flex flex-col gap-2">
        <PanelTitle className="mb-0">Aariy decision</PanelTitle>
        {ret.decision ? (
          <>
            <div>
              <StatusBadge tone={returnStatusToneMap[ret.status] ?? "neutral"}>
                {returnStatusLabelMap[ret.status] ?? ret.status}
              </StatusBadge>
            </div>
            {ret.decision.note && <p className="m-0 whitespace-pre-wrap text-sm">{ret.decision.note}</p>}
            <Muted>Decided {formatDateTime(ret.decision.at)}</Muted>
          </>
        ) : (
          <Muted>Waiting for decision</Muted>
        )}

        {RESTOCK_STATUSES.includes(ret.status) && (
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Btn disabled={saving} onClick={() => setConfirmRestock(true)}>
              Add back to stock
            </Btn>
            <Muted>Puts the approved pieces back on sale once they reach you.</Muted>
          </div>
        )}
      </Panel>

      <Dialog open={!!photo} onOpenChange={(o) => !o && setPhoto(null)}>
        <DialogContent className="max-w-3xl p-2">
          <DialogTitle className="sr-only">Photo</DialogTitle>
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" className="max-h-[80vh] w-full rounded-lg object-contain" />
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmRestock}
        title="Add the returned pieces back to stock?"
        description="Every approved piece of this return goes back on sale."
        confirmLabel="Add back to stock"
        loading={saving}
        onClose={() => setConfirmRestock(false)}
        onConfirm={async () => {
          const res = await restock(ret.caseNumber);
          setConfirmRestock(false);
          toast({ title: res.message, variant: res.success ? "default" : "destructive" });
        }}
      />
    </>
  );
}

/* ---------------- Reply to Aariy ---------------- */

function ReplyBox({ caseNumber, onSent }: { caseNumber: string; onSent: () => void }) {
  const { saving, respond } = useReturnsStore();
  const [body, setBody] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [error, setError] = useState<string>();
  const fileRef = useRef<HTMLInputElement>(null);
  const previews = useMemo(() => photos.map((f) => URL.createObjectURL(f)), [photos]);

  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const handleSend = async () => {
    const len = body.trim().length;
    if (len < RESPONSE_MIN || len > RESPONSE_MAX) {
      setError(`Write ${RESPONSE_MIN} to ${RESPONSE_MAX} characters.`);
      return;
    }
    setError(undefined);
    const res = await respond(caseNumber, body, photos);
    toast({ title: res.message, variant: res.success ? "default" : "destructive" });
    if (res.success) {
      setBody("");
      setPhotos([]);
      onSent();
    }
  };

  return (
    <Panel className="flex flex-col gap-3">
      <PanelTitle className="mb-0">Reply to Aariy</PanelTitle>
      <Field label="Message" htmlFor="rb" error={error}>
        <textarea
          id="rb"
          rows={3}
          maxLength={RESPONSE_MAX}
          className={fieldClass}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="What you checked, e.g. the parcel was packed properly (photo attached)"
        />
      </Field>
      {previews.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {previews.map((src, i) => (
            <Thumb key={src} src={src}>
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))}
                className="absolute right-1 top-1 cursor-pointer rounded-full bg-white/90 p-0.5"
              >
                <X className="h-3 w-3" />
              </button>
            </Thumb>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Btn onClick={() => fileRef.current?.click()} disabled={saving || photos.length >= MAX_EVIDENCE}>
          Add photos
        </Btn>
        <Muted>
          {photos.length}/{MAX_EVIDENCE} photos
        </Muted>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []).filter((f) => f.type.startsWith("image/"));
            setPhotos((p) => [...p, ...picked].slice(0, MAX_EVIDENCE));
            e.target.value = "";
          }}
        />
      </div>
      <div>
        <Btn primary onClick={handleSend} disabled={saving}>
          {saving ? "Sending..." : "Send reply"}
        </Btn>
      </div>
    </Panel>
  );
}
