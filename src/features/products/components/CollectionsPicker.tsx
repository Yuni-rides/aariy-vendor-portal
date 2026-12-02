"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/Popover";
import { cn } from "@/lib/utils";
import { fieldClass } from "@/shared/ui/seller";
import { MAX_COLLECTIONS_PER_PRODUCT } from "@/features/collections/collections.api";
import { useCollectionsStore } from "@/features/collections/collections.store";
import type { ProductCollectionRef } from "@/features/collections/collections.types";

/**
 * "Collections" combobox for the product form: type to search, tick to add.
 *
 * - Options come from GET /seller/collections?view=all (every active Aariy collection of the market).
 * - value is sent as collectionIds and replaces the whole list, so it starts with the collections
 *   the product is already in (GET /seller/products/:id → collections).
 * - Vendors cannot make collections: a missing one is asked for on Products › Collections.
 */
export function CollectionsPicker({
  value,
  onChange,
  linked = [],
  disabled,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  /** collections from GET /seller/products/:id (for names not in the options). */
  linked?: ProductCollectionRef[];
  disabled?: boolean;
}) {
  const { options, optionsLoaded, fetchOptions } = useCollectionsStore();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchOptions();
  }, [fetchOptions]);

  const full = value.length >= MAX_COLLECTIONS_PER_PRODUCT;
  const byId = useMemo(() => new Map(options.map((c) => [c.id, c])), [options]);
  const nameOf = (id: string) => byId.get(id)?.name ?? linked.find((c) => c.id === id)?.name ?? "Collection";

  const term = query.trim().toLowerCase();
  const shown = options.filter((c) => !term || c.name.toLowerCase().includes(term));

  useEffect(() => setActive(0), [query, open]);

  const toggle = (id: string) => {
    if (value.includes(id)) onChange(value.filter((x) => x !== id));
    else if (!full) onChange([...value, id]);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(shown.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      if (shown[active]) toggle(shown[active].id);
    } else if (e.key === "Escape") setOpen(false);
    else if (e.key === "Backspace" && !query && value.length) onChange(value.slice(0, -1));
  };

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
                aria-label="Search collections"
                className={cn(fieldClass, "pl-9 pr-9")}
                placeholder={full ? `Limit of ${MAX_COLLECTIONS_PER_PRODUCT} reached` : "Search collections"}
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
              {optionsLoaded && shown.length === 0 && (
                <li className="px-3 py-2 text-[13px] text-muted-foreground">
                  {options.length ? "No match." : "Aariy has not made any collections yet."}
                </li>
              )}
              {shown.map((c, i) => {
                const on = value.includes(c.id);
                const off = !on && full;
                return (
                  <li
                    key={c.id}
                    role="option"
                    aria-selected={on}
                    aria-disabled={off}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => !off && toggle(c.id)}
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm",
                      active === i && "bg-muted",
                      off && "cursor-not-allowed opacity-50",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                        on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-white",
                      )}
                    >
                      {on && <Check className="h-3 w-3" />}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    {c.mine && <span className="shrink-0 text-xs text-muted-foreground">Requested by you</span>}
                  </li>
                );
              })}
            </ul>
          </PopoverContent>
        </Popover>
      )}

      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((id) => (
            <span
              key={id}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-[#F1D5C7] bg-[#FBEDE6] px-2.5 py-1 text-xs text-[#8A3716]"
            >
              <span className="truncate">{nameOf(id)}</span>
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
        </div>
      )}

      <p className="m-0 text-xs text-muted-foreground">
        {full ? `A product can be in at most ${MAX_COLLECTIONS_PER_PRODUCT} collections. ` : ""}
        Collections are made by Aariy. Can&apos;t find the one you need?{" "}
        <Link href="/products/collections?request=1" className="text-primary underline" target="_blank">
          Request a collection
        </Link>
        .
      </p>
    </div>
  );
}
