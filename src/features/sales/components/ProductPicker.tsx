"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { fieldClass } from "@/shared/ui/seller";
import { salesApi } from "../sales.api";
import { errorOf } from "../sales.helpers";
import type { PickedProduct } from "../sales.types";

const SEARCH_DELAY_MS = 300;

type ProductPickerProps = {
  selected: PickedProduct[];
  onChange: (products: PickedProduct[]) => void;
};

/** Search the vendor's live products and tick the ones in the sale. */
export function ProductPicker({ selected, onChange }: ProductPickerProps) {
  const [term, setTerm] = useState("");
  const [options, setOptions] = useState<PickedProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const found = await salesApi.products(term.trim());
        if (!current) return;
        setOptions(found);
        setError(null);
      } catch (e) {
        if (current) setError(errorOf(e, "Could not load your products."));
      } finally {
        if (current) setLoading(false);
      }
    }, SEARCH_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [term]);

  const picked = new Set(selected.map((p) => p.id));
  const toggle = (p: PickedProduct) =>
    onChange(picked.has(p.id) ? selected.filter((x) => x.id !== p.id) : [...selected, p]);

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor="sale-products" className="text-[13px] text-muted-foreground">
        Products{selected.length > 0 && ` · ${selected.length} chosen`}
      </label>
      {selected.length > 0 && (
        <ul className="m-0 flex max-h-24 list-none flex-wrap gap-1.5 overflow-y-auto p-0">
          {selected.map((p) => (
            <li key={p.id} className="inline-flex max-w-full items-center gap-1 rounded-full bg-accent py-0.5 pl-3 pr-1 text-[13px]">
              <span className="truncate">{p.name}</span>
              <button
                type="button"
                aria-label={`Remove ${p.name}`}
                className="grid h-7 w-7 flex-none cursor-pointer place-items-center rounded-full"
                onClick={() => toggle(p)}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id="sale-products"
        className={fieldClass}
        placeholder="Search your live products"
        autoComplete="off"
        value={term}
        onChange={(e) => setTerm(e.target.value)}
      />
      <div className="max-h-52 overflow-y-auto rounded-[10px] border border-input" aria-live="polite">
        {error || loading || !options.length ? (
          <p className="m-0 px-3 py-2.5 text-[13px] text-muted-foreground">
            {error ?? (loading ? "Loading..." : "No live products found")}
          </p>
        ) : (
          options.map((p) => (
            <label
              key={p.id}
              className="flex min-h-11 cursor-pointer items-center gap-2.5 border-b border-border px-3 py-1.5 text-sm last:border-b-0 hover:bg-muted"
            >
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={picked.has(p.id)} onChange={() => toggle(p)} />
              {p.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.image} alt="" className="h-8 w-8 flex-none rounded object-cover" />
              )}
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
            </label>
          ))
        )}
      </div>
    </div>
  );
}
