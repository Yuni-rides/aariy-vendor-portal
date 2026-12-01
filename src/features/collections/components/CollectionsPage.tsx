"use client";

import { useEffect, useState } from "react";
import { Image as ImageIcon, Pencil, Trash2 } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Pagination } from "@/components/ui/Pagination";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "@/hooks/useToast";
import { Btn, ChipTabs, DataTable, EmptyState, Field, PageHeader, Panel, Td, Th, fieldClass } from "@/shared/ui/seller";
import { useCollectionsStore } from "../collections.store";
import type { Collection } from "../collections.types";
import { CollectionDialog } from "./CollectionDialog";

const PAGE_SIZE = 20;

type ActiveTab = "ALL" | "SHOWN" | "HIDDEN";
const TABS: { value: ActiveTab; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "SHOWN", label: "Shown in store" },
  { value: "HIDDEN", label: "Hidden" },
];

export default function CollectionsPage() {
  const { list, meta, loading, error, saving, fetchList, remove } = useCollectionsStore();
  const [tab, setTab] = useState<ActiveTab>("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  /** undefined: closed, null: new, a collection: edit. */
  const [editing, setEditing] = useState<Collection | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<Collection | null>(null);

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
      search: search || undefined,
      isActive: tab === "ALL" ? undefined : tab === "SHOWN",
    });

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, tab, search]);

  const confirmDelete = async () => {
    if (!deleting) return;
    const res = await remove(deleting.id);
    toast({ title: res.message, variant: res.success ? "default" : "destructive" });
    setDeleting(null);
    if (res.success) {
      // The last row of a page is gone: step back a page.
      if (list.length === 1 && page > 1) setPage(page - 1);
      else load();
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Collections" crumb="Products">
        <Btn primary onClick={() => setEditing(null)}>
          New collection
        </Btn>
      </PageHeader>

      <ChipTabs
        value={tab}
        onChange={(t) => {
          setTab(t);
          setPage(1);
        }}
        options={TABS}
      />

      <div className="flex flex-wrap gap-3">
        <Field label="Search" htmlFor="col-q" className="min-w-[180px] max-w-md flex-1">
          <input
            id="col-q"
            className={fieldClass}
            placeholder="Collection name"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </Field>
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
              <Th>Collection</Th>
              <Th>Products</Th>
              <Th>Order</Th>
              <Th>Status</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id}>
                <Td>
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-secondary">
                      {c.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.image} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <ImageIcon className="h-4 w-4 text-muted-foreground" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2 font-medium">
                        {c.name}
                        {!c.canEdit && <StatusBadge tone="info">By Aariy</StatusBadge>}
                      </span>
                      {c.description && (
                        <span className="block max-w-[360px] truncate text-xs text-muted-foreground">{c.description}</span>
                      )}
                    </div>
                  </div>
                </Td>
                <Td>{c.productCount}</Td>
                <Td>{c.sortOrder}</Td>
                <Td>
                  <StatusBadge tone={c.isActive ? "success" : "neutral"}>{c.isActive ? "Shown" : "Hidden"}</StatusBadge>
                </Td>
                <Td className="text-right">
                  {c.canEdit ? (
                    <div className="flex items-center justify-end gap-1.5">
                      <Btn className="border border-input bg-white" onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`}>
                        <Pencil className="h-4 w-4" />
                        <span className="max-sm:hidden">Edit</span>
                      </Btn>
                      <Btn
                        className="border border-input bg-white text-destructive"
                        onClick={() => setDeleting(c)}
                        aria-label={`Delete ${c.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Btn>
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground">Managed by Aariy</span>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
        {!loading && !error && list.length === 0 && (
          <EmptyState>{search || tab !== "ALL" ? "No collections found" : "No collections yet. Create one to group your products."}</EmptyState>
        )}
        {loading && list.length === 0 && <EmptyState>Loading...</EmptyState>}
        <Pagination page={meta.page} total={meta.total} limit={meta.limit || PAGE_SIZE} onPageChange={setPage} />

        <p className="mb-0 mt-3 text-[13px] text-muted-foreground">
          Add products to any collection from the product form. Collections by Aariy cannot be edited or deleted.
        </p>
      </Panel>

      <CollectionDialog
        open={editing !== undefined}
        collection={editing ?? null}
        onClose={() => setEditing(undefined)}
        onSaved={() => {
          setEditing(undefined);
          load();
        }}
      />

      <ConfirmDialog
        open={!!deleting}
        title="Delete this collection?"
        description={
          <>
            “{deleting?.name}” will be deleted. Its products are not deleted: they only leave this collection.
          </>
        }
        confirmLabel="Delete"
        destructive
        loading={saving}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
