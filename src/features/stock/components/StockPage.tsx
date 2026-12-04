"use client";

import { useEffect, useState } from "react";
import { Image as ImageIcon } from "lucide-react";
import { Pagination } from "@/components/ui/Pagination";
import { StatusBadge, type StatusTone } from "@/components/ui/StatusBadge";
import { toast } from "@/hooks/useToast";
import { cn } from "@/lib/utils";
import { Btn, ChipTabs, DataTable, EmptyState, Field, PageHeader, Panel, Td, Th, fieldClass } from "@/shared/ui/seller";
import { useStockStore } from "../stock.store";
import type { StockItem, StockSort, StockStatus } from "../stock.types";

const PAGE_SIZE = 50;
const NOTE_MAX = 300;

type Filter = "ALL" | StockStatus;

const FILTERS: { value: Filter; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "IN_STOCK", label: "In stock" },
  { value: "LOW", label: "Low" },
  { value: "OUT", label: "Out" },
];

const SORTS: { value: StockSort; label: string }[] = [
  { value: "available_asc", label: "Lowest available first" },
  { value: "available_desc", label: "Highest available first" },
  { value: "name", label: "Product name" },
  { value: "updated", label: "Recently updated" },
];

const STATUS_UI: Record<StockStatus, { label: string; tone: StatusTone }> = {
  IN_STOCK: { label: "In stock", tone: "success" },
  LOW: { label: "Low", tone: "warning" },
  OUT: { label: "Out", tone: "danger" },
};

/** What the seller typed for a row, with the numbers it was based on (kept across pages and filters). */
type Draft = { value: string; original: number; reserved: number };

const smallInput = cn(fieldClass, "w-20 min-h-10 px-2.5 py-2");
const parseCount = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : NaN);
const labelOf = (r: StockItem) => [r.product.name, r.size, r.color].filter(Boolean).join(" · ");

/** Waits a moment after typing before searching. */
function useDebounced(value: string, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value.trim()), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function StockPage() {
  const { rows, meta, summary, loading, saving, error, fetchStock, saveStock } = useStockStore();
  const [filter, setFilter] = useState<Filter>("ALL");
  const [sort, setSort] = useState<StockSort>("available_asc");
  const [searchInput, setSearchInput] = useState("");
  const search = useDebounced(searchInput);
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [note, setNote] = useState("");
  const [badRow, setBadRow] = useState<{ variantId: string; message: string } | null>(null);

  const load = () =>
    fetchStock({ page, limit: PAGE_SIZE, search: search || undefined, status: filter === "ALL" ? undefined : filter, sort });

  // A new search, filter or sort starts from the first page.
  useEffect(() => setPage(1), [search, filter, sort]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search, filter, sort]);

  const entries = Object.entries(drafts);
  const changes = entries
    .filter(([, d]) => !Number.isNaN(parseCount(d.value)) && parseCount(d.value) !== d.original)
    .map(([variantId, d]) => ({ variantId, value: parseCount(d.value) }));
  const invalid = entries.filter(([, d]) => {
    const n = parseCount(d.value);
    return Number.isNaN(n) || n < d.reserved;
  });

  // Warn before leaving with stock that was never saved.
  useEffect(() => {
    if (!changes.length) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changes.length]);

  const edit = (r: StockItem, value: string) => {
    setDrafts((d) => ({ ...d, [r.variantId]: { value, original: r.stockOnHand, reserved: r.reserved } }));
    if (badRow?.variantId === r.variantId) setBadRow(null);
  };

  const handleSave = async () => {
    if (invalid.length) {
      toast({
        title: "Fix the stock in red first.",
        description: "Use whole numbers, and not less than what is reserved for Aariy orders.",
        variant: "destructive",
      });
      return;
    }
    const res = await saveStock(changes, note);
    if (!res.success) {
      if (res.badVariantId) setBadRow({ variantId: res.badVariantId, message: res.message });
      toast({ title: res.message, variant: "destructive" });
      return;
    }
    toast({ title: res.message });
    setDrafts({});
    setNote("");
    setBadRow(null);
    load();
  };

  const cards = [
    { label: "In stock", value: summary.inStock, tone: "text-[#1F7A4D]", onClick: () => setFilter("IN_STOCK") },
    { label: "Low", value: summary.low, tone: "text-[#8A5A00]", onClick: () => setFilter("LOW") },
    { label: "Out", value: summary.out, tone: "text-destructive", onClick: () => setFilter("OUT") },
    { label: "Units in stock", value: summary.unitsOnHand, tone: "" },
    { label: "Reserved for orders", value: summary.unitsReserved, tone: "" },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Stock" />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map((c) => (
          <button
            key={c.label}
            type="button"
            disabled={!c.onClick}
            onClick={c.onClick}
            className={cn(
              "rounded-2xl border border-border bg-white px-4 py-3 text-left",
              c.onClick ? "cursor-pointer hover:border-primary/40" : "cursor-default",
            )}
          >
            <div className="text-xs text-muted-foreground">{c.label}</div>
            <div className={cn("text-xl font-semibold", c.tone)}>{c.value}</div>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <Field label="Search" htmlFor="stock-q" className="min-w-[200px] max-w-md flex-1">
          <input
            id="stock-q"
            className={fieldClass}
            placeholder="Product name, SKU or barcode"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </Field>
        <Field label="Sort" htmlFor="stock-sort" className="w-56">
          <select id="stock-sort" className={fieldClass} value={sort} onChange={(e) => setSort(e.target.value as StockSort)}>
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
        <ChipTabs value={filter} onChange={setFilter} options={FILTERS} />
      </div>

      <Panel>
        {error && (
          <p className="mb-3 text-sm text-destructive">
            {error}{" "}
            <button type="button" className="cursor-pointer underline" onClick={load}>
              Try again
            </button>
          </p>
        )}
        <DataTable>
          <thead>
            <tr>
              <Th>Product · variant</Th>
              <Th>SKU</Th>
              <Th>Your stock</Th>
              <Th>Reserved for Aariy orders</Th>
              <Th>Available</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const draft = drafts[r.variantId];
              const value = draft?.value ?? String(r.stockOnHand);
              const n = parseCount(value);
              const tooLow = !Number.isNaN(n) && n < r.reserved;
              const bad = Number.isNaN(n) || tooLow || badRow?.variantId === r.variantId;
              const changed = !Number.isNaN(n) && n !== r.stockOnHand;
              const available = Number.isNaN(n) ? null : Math.max(0, n - r.reserved);
              const label = labelOf(r);
              return (
                <tr key={r.variantId} className={cn(bad && "bg-[#FDF0EE]")}>
                  <Td>
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-secondary">
                        {r.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={r.image} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <ImageIcon className="h-4 w-4 text-muted-foreground" />
                        )}
                      </div>
                      <span>{label}</span>
                    </div>
                  </Td>
                  <Td>{r.sku}</Td>
                  <Td className="py-2">
                    <input
                      aria-label={`Stock for ${label}`}
                      type="number"
                      inputMode="numeric"
                      min={r.reserved}
                      step={1}
                      className={cn(smallInput, bad && "border-destructive", changed && !bad && "border-[#E8CC8A] bg-[#FFFBF2]")}
                      value={value}
                      onChange={(e) => edit(r, e.target.value)}
                    />
                    {tooLow && <p className="m-0 mt-1 text-xs text-destructive">At least {r.reserved} (reserved)</p>}
                    {badRow?.variantId === r.variantId && (
                      <p className="m-0 mt-1 max-w-[220px] text-xs text-destructive">{badRow.message}</p>
                    )}
                  </Td>
                  <Td>{r.reserved}</Td>
                  <Td className={cn(available === 0 && "text-destructive")}>{available ?? "—"}</Td>
                  <Td>
                    <StatusBadge tone={STATUS_UI[r.status].tone}>{STATUS_UI[r.status].label}</StatusBadge>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
        {loading && rows.length === 0 && <EmptyState>Loading...</EmptyState>}
        {!loading && !error && rows.length === 0 && (
          <EmptyState>{search || filter !== "ALL" ? "No variants found" : "No products with stock yet"}</EmptyState>
        )}
        <Pagination page={meta.page} total={meta.total} limit={meta.limit || PAGE_SIZE} onPageChange={setPage} />

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <Field label="Note (optional)" htmlFor="stock-note" className="min-w-[220px] max-w-md flex-1">
            <input
              id="stock-note"
              className={fieldClass}
              maxLength={NOTE_MAX}
              placeholder="Stock count 4 Dec"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
          <Btn primary onClick={handleSave} disabled={!changes.length || saving}>
            {saving ? "Saving..." : changes.length ? `Save changes (${changes.length})` : "Save changes"}
          </Btn>
          {changes.length > 0 && (
            <Btn
              onClick={() => {
                setDrafts({});
                setBadRow(null);
              }}
              disabled={saving}
            >
              Discard
            </Btn>
          )}
        </div>
        <p className="mb-0 mt-3 text-[13px] text-muted-foreground">
          Stock cannot go below zero. Reserved stock is held for pending and confirmed Aariy orders.
        </p>
      </Panel>
    </div>
  );
}
