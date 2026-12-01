"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Lock, Plus, Search, X } from "lucide-react";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/Popover";
import { cn } from "@/lib/utils";
import { fieldClass } from "@/shared/ui/seller";
import { MAX_COLLECTIONS_PER_PRODUCT } from "@/features/collections/collections.api";
import { useCollectionsStore } from "@/features/collections/collections.store";
import type { Collection, ProductCollectionRef } from "@/features/collections/collections.types";
import { CollectionDialog } from "@/features/collections/components/CollectionDialog";

/**
 * "Collections" combobox for the product form (same pattern as Shopify's product page).
 * Type to search, tick to add, or create a new collection in place (it is added to this product).
 *
 * - The vendor's own collections and Aariy's collections can both be picked.
 * - Editing and deleting a collection happen on Products › Collections, and only for the
 *   vendor's own (canEdit: true), since a change there affects every product in it.
 * - Aariy collections this product is already in (from GET /seller/products/:id) are locked:
 *   the backend keeps those links when the vendor saves.
 */
export function CollectionsPicker({
  value,
  onChange,
  linked = [],
  disabled,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  /** collections from GET /seller/products/:id. */
  linked?: ProductCollectionRef[];
  disabled?: boolean;
}) {
  const { options, optionsLoaded, fetchOptions } = useCollectionsStore();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [creating, setCreating] = useState<string | null>(null);
  /** Names of collections made here, until the options reload. */
  const [made, setMade] = useState<Record<string, string>>({});
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchOptions();
  }, [fetchOptions]);

  /** Aariy links already saved on the product: shown checked and locked. */
  const locked = linked.filter((c) => c.owner === "AARIY" && !value.includes(c.id));
  const lockedIds = new Set(locked.map((c) => c.id));
  const room = MAX_COLLECTIONS_PER_PRODUCT - locked.length;
  const full = value.length >= room;

  const byId = useMemo(() => new Map(options.map((c) => [c.id, c])), [options]);
  const nameOf = (id: string) => byId.get(id)?.name ?? linked.find((c) => c.id === id)?.name ?? made[id] ?? "Collection";
  const isAariy = (id: string) => byId.get(id)?.owner === "AARIY" || linked.some((c) => c.id === id && c.owner === "AARIY");

  const term = query.trim().toLowerCase();
  const matches = (c: Collection) => !term || c.name.toLowerCase().includes(term);
  const ownShown = options.filter((c) => c.owner !== "AARIY" && matches(c));
  const aariyShown = options.filter((c) => c.owner === "AARIY" && matches(c));
  // Keyboard order: own, then Aariy, then "Create".
  const pickable = [...ownShown, ...aariyShown];
  const exact = options.some((c) => c.name.trim().toLowerCase() === term);
  const canCreate = !full && (!term || !exact);
  const rows = pickable.length + (canCreate ? 1 : 0);

  useEffect(() => setActive(0), [query, open]);

  const toggle = (id: string) => {
    if (lockedIds.has(id)) return;
    if (value.includes(id)) onChange(value.filter((x) => x !== id));
    else if (!full) onChange([...value, id]);
  };

  const startCreate = () => {
    setOpen(false);
    setCreating(query.trim());
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(rows - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      if (active < pickable.length) toggle(pickable[active].id);
      else if (canCreate) startCreate();
    } else if (e.key === "Escape") setOpen(false);
    else if (e.key === "Backspace" && !query && value.length) onChange(value.slice(0, -1));
  };

  const optionRow = (c: Collection, i: number) => {
    const isLocked = lockedIds.has(c.id);
    const on = isLocked || value.includes(c.id);
    const off = !on && full;
    return (
      <li
        key={c.id}
        role="option"
        aria-selected={on}
        aria-disabled={isLocked || off}
        title={isLocked ? "Added by the Aariy team. Only Aariy can remove it." : undefined}
        onMouseEnter={() => setActive(i)}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => !off && toggle(c.id)}
        className={cn(
          "flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm",
          active === i && "bg-muted",
          (isLocked || off) && "cursor-not-allowed",
          off && "opacity-50",
        )}
      >
        <span
          className={cn(
            "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
            on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-white",
            isLocked && "opacity-60",
          )}
        >
          {on && <Check className="h-3 w-3" />}
        </span>
        <span className="min-w-0 flex-1 truncate">{c.name}</span>
        {isLocked ? (
          <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
            <Lock className="h-3 w-3" /> Added by Aariy
          </span>
        ) : (
          !c.isActive && <span className="shrink-0 text-xs text-muted-foreground">Hidden</span>
        )}
      </li>
    );
  };

  const groupTitle = (text: string) => (
    <li role="presentation" className="px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
      {text}
    </li>
  );

  return (
    <div className="flex flex-col gap-3">
      {!disabled && (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverAnchor asChild>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                ref={inputRef}
                role="combobox"
                aria-expanded={open}
                aria-controls="collections-listbox"
                aria-label="Search or create collections"
                className={cn(fieldClass, "pl-9 pr-9")}
                placeholder={full ? `Limit of ${MAX_COLLECTIONS_PER_PRODUCT} reached` : "Search or create collections"}
                value={query}
                onFocus={() => setOpen(true)}
                onClick={() => setOpen(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setOpen(true);
                }}
                onKeyDown={onKeyDown}
              />
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </PopoverAnchor>
          <PopoverContent
            align="start"
            className="min-w-[240px] p-1"
            // Same width as the search box (Radix only sets the width var for a Trigger, not an Anchor).
            style={{ width: inputRef.current?.offsetWidth }}
            onOpenAutoFocus={(e) => e.preventDefault()}
            onInteractOutside={(e) => {
              if (inputRef.current?.contains(e.target as Node)) e.preventDefault();
            }}
          >
            <ul id="collections-listbox" role="listbox" aria-multiselectable className="m-0 max-h-72 list-none overflow-y-auto p-0">
              {!optionsLoaded && <li className="px-3 py-2 text-[13px] text-muted-foreground">Loading collections...</li>}
              {optionsLoaded && (
                <>
                  {groupTitle("Your collections")}
                  {ownShown.map((c, i) => optionRow(c, i))}
                  {ownShown.length === 0 && (
                    <li className="px-2.5 py-1.5 text-[13px] text-muted-foreground">
                      {term && options.some((c) => c.owner !== "AARIY") ? "No match." : "You have no collections of your own yet."}
                    </li>
                  )}
                  {aariyShown.length > 0 && (
                    <>
                      <li role="presentation" className="mt-1 border-t border-border" />
                      {groupTitle("By Aariy")}
                      {aariyShown.map((c, i) => optionRow(c, ownShown.length + i))}
                    </>
                  )}
                </>
              )}
              {optionsLoaded && canCreate && (
                <li
                  role="option"
                  aria-selected={false}
                  onMouseEnter={() => setActive(pickable.length)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={startCreate}
                  className={cn(
                    "mt-1 flex cursor-pointer items-center gap-2 rounded-md border-t border-border px-2.5 py-2 text-sm font-medium text-primary",
                    active === pickable.length && "bg-muted",
                  )}
                >
                  <Plus className="h-4 w-4" />
                  {term ? <span className="truncate">Create “{query.trim()}”</span> : "Create a new collection"}
                </li>
              )}
            </ul>
          </PopoverContent>
        </Popover>
      )}

      {(locked.length > 0 || value.length > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((id) => (
            <span
              key={id}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-[#F1D5C7] bg-[#FBEDE6] px-2.5 py-1 text-xs text-[#8A3716]"
            >
              <span className="truncate">{nameOf(id)}</span>
              {isAariy(id) && <span className="shrink-0 text-[11px] opacity-80">· By Aariy</span>}
              {!disabled && (
                <button
                  type="button"
                  aria-label={`Remove from ${nameOf(id)}`}
                  className="cursor-pointer rounded-full p-0.5 hover:bg-white/70"
                  onClick={() => toggle(id)}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          ))}
          {locked.map((c) => (
            <span
              key={c.id}
              title="Added by the Aariy team. Only Aariy can remove it."
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-1 text-xs text-muted-foreground"
            >
              <Lock className="h-3 w-3 shrink-0" />
              <span className="truncate">{c.name}</span>
              <span className="shrink-0 text-[11px]">· By Aariy</span>
            </span>
          ))}
        </div>
      )}

      <p className="m-0 text-xs text-muted-foreground">
        {full ? `A product can be in at most ${MAX_COLLECTIONS_PER_PRODUCT} collections. ` : ""}
        Edit or delete your own collections in{" "}
        <Link href="/products/collections" className="text-primary underline" target="_blank">
          Products › Collections
        </Link>
        .
      </p>

      <CollectionDialog
        open={creating !== null}
        collection={null}
        initialName={creating ?? ""}
        onClose={() => setCreating(null)}
        onSaved={({ id, name }) => {
          setCreating(null);
          setQuery("");
          if (id) {
            setMade((m) => ({ ...m, [id]: name }));
            if (!value.includes(id) && !full) onChange([...value, id]);
          }
          fetchOptions(true);
        }}
      />
    </div>
  );
}
