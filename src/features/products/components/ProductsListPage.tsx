"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MoreHorizontal } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Pagination } from "@/components/ui/Pagination";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { toast } from "@/hooks/useToast";
import {
  ChipTabs,
  DataTable,
  EmptyState,
  Field,
  PageHeader,
  Panel,
  Td,
  Th,
  btnClass,
  fieldClass,
} from "@/shared/ui/seller";
import { useProductsStore } from "../products.store";
import type { ProductRow, ProductTab } from "../products.types";
import {
  PRODUCT_TABS,
  canArchive,
  canEditStock,
  canSubmit,
  productStatusLabelMap,
  productStatusToneMap,
  rowActionLabel,
} from "../products.helpers";
import { StockDialog } from "./StockDialog";

/** Rows per page (GET /seller/products limit). */
const PAGE_SIZE = 20;

const updatedLabel = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

export default function ProductsListPage() {
  const {
    list,
    listMeta,
    counts,
    listLoading,
    listError,
    categories,
    saving,
    fetchList,
    fetchFormOptions,
    archiveProduct,
    submitProduct,
  } = useProductsStore();
  const [tab, setTab] = useState<ProductTab>("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [page, setPage] = useState(1);
  const [archiving, setArchiving] = useState<ProductRow | null>(null);
  const [stockFor, setStockFor] = useState<string | null>(null);

  useEffect(() => {
    fetchFormOptions();
  }, [fetchFormOptions]);

  // Search after the seller stops typing.
  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput.trim() === search) return;
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput, search]);

  const load = () =>
    fetchList({
      page,
      limit: PAGE_SIZE,
      status: tab === "ALL" ? undefined : tab,
      search: search || undefined,
      categoryId: categoryId || undefined,
    });

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, tab, search, categoryId]);

  const submit = async (p: ProductRow) => {
    const res = await submitProduct(p.id);
    toast({ title: res.message, variant: res.success ? "default" : "destructive" });
    if (res.success) load();
  };

  const confirmArchive = async () => {
    if (!archiving) return;
    const res = await archiveProduct(archiving.id);
    toast({ title: res.message, variant: res.success ? "default" : "destructive" });
    setArchiving(null);
    if (res.success) load();
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Products">
        <Link href="/products/new" className={btnClass(true)}>
          Add product
        </Link>
      </PageHeader>

      <ChipTabs
        value={tab}
        onChange={(t) => {
          setTab(t);
          setPage(1);
        }}
        options={PRODUCT_TABS.map((t) => ({ ...t, count: counts[t.value] }))}
      />

      <div className="flex flex-wrap gap-3">
        <Field label="Search" htmlFor="q" className="min-w-[180px] flex-1">
          <input
            id="q"
            className={fieldClass}
            placeholder="Product name or SKU"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </Field>
        <Field label="Category" htmlFor="c" className="min-w-[180px] flex-1">
          <select id="c" className={fieldClass} value={categoryId} onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}>
            <option value="">All</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.path || c.name}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Panel>
        {listError && (
          <p className="mb-3 text-sm text-destructive">
            {listError}{" "}
            <button type="button" className="cursor-pointer underline" onClick={load}>
              Try again
            </button>
          </p>
        )}
        <DataTable>
          <thead>
            <tr>
              <Th>Product</Th>
              <Th>Category</Th>
              <Th>Variants</Th>
              <Th>Stock</Th>
              <Th>Added by</Th>
              <Th>Updated</Th>
              <Th>Status</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id}>
                <Td>
                  <Link href={`/products/${p.id}/edit`} className="font-medium hover:underline">
                    {p.name}
                  </Link>
                  {p.status === "REJECTED" && p.rejectionReason && (
                    <span className="mt-0.5 block text-xs text-destructive">Rejected: {p.rejectionReason}</span>
                  )}
                </Td>
                <Td>{p.categoryName || "—"}</Td>
                <Td>{p.variants}</Td>
                <Td>{p.stock === 0 ? <span className="text-destructive">Out of stock</span> : p.stock}</Td>
                <Td>{p.addedBy === "STAFF" ? "Aariy staff" : "You"}</Td>
                <Td className="whitespace-nowrap">{updatedLabel(p.updatedAt)}</Td>
                <Td>
                  <StatusBadge tone={productStatusToneMap[p.status]}>{productStatusLabelMap[p.status]}</StatusBadge>
                </Td>
                <Td className="text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <Link href={`/products/${p.id}/edit`} className={btnClass()}>
                      {rowActionLabel(p)}
                    </Link>
                    {(canSubmit(p) || canEditStock(p) || canArchive(p)) && (
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          aria-label={`More actions for ${p.name}`}
                          className="cursor-pointer rounded-[10px] border border-input bg-white p-2 hover:bg-muted"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {canSubmit(p) && (
                            <DropdownMenuItem disabled={saving} onSelect={() => submit(p)}>
                              Submit for approval
                            </DropdownMenuItem>
                          )}
                          {canEditStock(p) && (
                            <DropdownMenuItem onSelect={() => setStockFor(p.id)}>Update stock</DropdownMenuItem>
                          )}
                          {canArchive(p) && (
                            <DropdownMenuItem className="text-destructive" onSelect={() => setArchiving(p)}>
                              Archive
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
        {!listLoading && !listError && list.length === 0 && <EmptyState>No products found</EmptyState>}
        {listLoading && list.length === 0 && <EmptyState>Loading...</EmptyState>}
        <Pagination page={listMeta.page} total={listMeta.total} limit={listMeta.limit || PAGE_SIZE} onPageChange={setPage} />

        <p className="mb-0 mt-3 text-[13px] text-muted-foreground">
          Changes to a live product go back to review. Stock changes do not.
        </p>
      </Panel>

      <ConfirmDialog
        open={!!archiving}
        title="Archive this product?"
        description={
          <>
            “{archiving?.name}” will be removed from your store. It is not deleted: past orders and stock history stay,
            and archived products cannot be edited.
          </>
        }
        confirmLabel="Archive"
        destructive
        loading={saving}
        onClose={() => setArchiving(null)}
        onConfirm={confirmArchive}
      />
      <StockDialog
        productId={stockFor}
        onClose={() => {
          setStockFor(null);
          load();
        }}
      />
    </div>
  );
}
