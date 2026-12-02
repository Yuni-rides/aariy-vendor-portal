"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Image as ImageIcon } from "lucide-react";
import { StatusBadge, type StatusTone } from "@/components/ui/StatusBadge";
import { Pagination } from "@/components/ui/Pagination";
import { Btn, ChipTabs, DataTable, EmptyState, Field, PageHeader, Panel, Td, Th, fieldClass } from "@/shared/ui/seller";
import { useCollectionsStore } from "../collections.store";
import type { CollectionRequestStatus } from "../collections.types";
import { RequestDialog } from "./RequestDialog";

const PAGE_SIZE = 20;

type Tab = "ALL" | "REQUESTS";
type StatusFilter = "ANY" | CollectionRequestStatus;

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "ANY", label: "All" },
  { value: "PENDING", label: "Waiting" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
];

const STATUS_UI: Record<CollectionRequestStatus, { label: string; tone: StatusTone }> = {
  PENDING: { label: "Waiting for Aariy", tone: "warning" },
  APPROVED: { label: "Approved", tone: "success" },
  REJECTED: { label: "Rejected", tone: "danger" },
};

/** Waits a moment after typing before searching. */
function useDebounced(value: string, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value.trim()), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Collections are made by Aariy. Vendors see them here and ask for new ones. */
export default function CollectionsPage() {
  const store = useCollectionsStore();
  const [tab, setTab] = useState<Tab>("ALL");
  const router = useRouter();
  const params = useSearchParams();
  // ?request=1 (link from the product form) opens the request popup straight away.
  const [requesting, setRequesting] = useState(params.get("request") === "1");

  const [searchInput, setSearchInput] = useState("");
  const search = useDebounced(searchInput);
  const [page, setPage] = useState(1);
  const [reqPage, setReqPage] = useState(1);
  const [status, setStatus] = useState<StatusFilter>("ANY");

  const loadAll = () => store.fetchList({ page, limit: PAGE_SIZE, search: search || undefined });
  const loadRequests = () =>
    store.fetchRequests({
      page: reqPage,
      limit: PAGE_SIZE,
      search: search || undefined,
      status: status === "ANY" ? undefined : status,
    });

  // A new search starts from the first page.
  useEffect(() => {
    setPage(1);
    setReqPage(1);
  }, [search]);

  useEffect(() => {
    if (tab === "ALL") loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, page, search]);

  useEffect(() => {
    if (tab === "REQUESTS") loadRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, reqPage, search, status]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Collections" crumb="Products">
        <Btn primary onClick={() => setRequesting(true)}>
          + Request a collection
        </Btn>
      </PageHeader>
      <p className="-mt-3 mb-0 text-[13px] text-muted-foreground">
        Collections are made by Aariy. Add your products to them from the product form. Need a new one? Send a request.
      </p>

      <ChipTabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "ALL", label: "All collections" },
          { value: "REQUESTS", label: "My requests" },
        ]}
      />

      <div className="flex flex-wrap items-end gap-3">
        <Field label="Search" htmlFor="col-q" className="min-w-[180px] max-w-md flex-1">
          <input
            id="col-q"
            className={fieldClass}
            placeholder={tab === "ALL" ? "Collection name" : "Request name"}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </Field>
        {tab === "REQUESTS" && (
          <ChipTabs
            value={status}
            onChange={(s) => {
              setStatus(s);
              setReqPage(1);
            }}
            options={STATUS_FILTERS}
          />
        )}
      </div>

      {tab === "ALL" ? (
        <Panel>
          {store.error && (
            <p className="mb-3 text-sm text-destructive">
              {store.error}{" "}
              <button type="button" className="cursor-pointer underline" onClick={loadAll}>
                Try again
              </button>
            </p>
          )}
          <DataTable>
            <thead>
              <tr>
                <Th>Collection</Th>
                <Th>Products</Th>
                <Th>My products</Th>
              </tr>
            </thead>
            <tbody>
              {store.list.map((c) => (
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
                          {c.mine && <StatusBadge tone="info">Requested by you</StatusBadge>}
                        </span>
                        <span className="block max-w-[360px] truncate text-xs text-muted-foreground">
                          {c.description || c.slug}
                        </span>
                      </div>
                    </div>
                  </Td>
                  <Td>{c.productCount}</Td>
                  <Td>{c.myProducts || <span className="text-muted-foreground">0</span>}</Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          {!store.loading && !store.error && store.list.length === 0 && (
            <EmptyState>{search ? "No collections found" : "Aariy has not made any collections yet."}</EmptyState>
          )}
          {store.loading && store.list.length === 0 && <EmptyState>Loading...</EmptyState>}
          <Pagination page={store.meta.page} total={store.meta.total} limit={store.meta.limit || PAGE_SIZE} onPageChange={setPage} />
        </Panel>
      ) : (
        <Panel>
          {store.requestsError && (
            <p className="mb-3 text-sm text-destructive">
              {store.requestsError}{" "}
              <button type="button" className="cursor-pointer underline" onClick={loadRequests}>
                Try again
              </button>
            </p>
          )}
          <DataTable>
            <thead>
              <tr>
                <Th>Request</Th>
                <Th>Products</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {store.requests.map((r) => (
                <tr key={r.id}>
                  <Td>
                    <span className="font-medium">{r.name}</span>
                    {r.description && (
                      <span className="block max-w-[360px] truncate text-xs text-muted-foreground">{r.description}</span>
                    )}
                  </Td>
                  <Td>{r.productCount}</Td>
                  <Td>
                    <StatusBadge tone={STATUS_UI[r.status].tone}>{STATUS_UI[r.status].label}</StatusBadge>
                    {r.status === "APPROVED" && r.collection && (
                      <span className="mt-1 block text-xs text-muted-foreground">Added to: {r.collection.name}</span>
                    )}
                    {r.status === "REJECTED" && r.rejectionReason && (
                      <span className="mt-1 block max-w-[320px] text-xs text-muted-foreground">{r.rejectionReason}</span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          {!store.requestsLoading && !store.requestsError && store.requests.length === 0 && (
            <EmptyState>
              {search || status !== "ANY" ? "No requests found" : "You have not asked for a collection yet."}
            </EmptyState>
          )}
          {store.requestsLoading && store.requests.length === 0 && <EmptyState>Loading...</EmptyState>}
          <Pagination
            page={store.requestsMeta.page}
            total={store.requestsMeta.total}
            limit={store.requestsMeta.limit || PAGE_SIZE}
            onPageChange={setReqPage}
          />
          <p className="mb-0 mt-3 text-[13px] text-muted-foreground">
            Aariy emails you when a request is approved or rejected. Approved requests move the chosen products into the
            collection.
          </p>
        </Panel>
      )}

      <RequestDialog
        open={requesting}
        onClose={() => {
          setRequesting(false);
          if (params.get("request")) router.replace("/products/collections");
        }}
        onSent={() => {
          setRequesting(false);
          if (params.get("request")) router.replace("/products/collections");
          setStatus("ANY");
          setReqPage(1);
          if (tab === "REQUESTS") loadRequests();
          else setTab("REQUESTS");
        }}
      />
    </div>
  );
}
