"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, ChevronRight, ChevronUp, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LeafCategory } from "../products.types";

type CatNode = { key: string; name: string; /** Set on categories that take products (last level). */ id?: string; children: CatNode[] };

const SEP = " › ";

/** Builds the tree back from the leaf paths ("Women › Clothing › Kurta set"). Parents without leaves are left out. */
function buildTree(categories: LeafCategory[]): CatNode[] {
  const roots: CatNode[] = [];
  const byKey = new Map<string, CatNode>();
  for (const c of categories) {
    const parts = (c.path || c.name).split(SEP);
    let level = roots;
    parts.forEach((name, i) => {
      const key = parts.slice(0, i + 1).join(SEP);
      let node = byKey.get(key);
      if (!node) {
        node = { key, name, children: [] };
        byKey.set(key, node);
        level.push(node);
      }
      if (i === parts.length - 1) node.id = c.id;
      level = node.children;
    });
  }
  return roots;
}

/** Ancestor keys of a path: "A › B › C" -> ["A", "A › B"]. */
const ancestorsOf = (path: string) => {
  const parts = path.split(SEP);
  return parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join(SEP));
};

/**
 * Category search with columns: a parent with sub-categories shows an arrow and opens them in the next column.
 * Only the last level (categories that take products) can be picked. Typing searches every last-level category.
 */
export function CategoryPicker({
  id,
  categories,
  value,
  onChange,
  loading,
  invalid,
}: {
  id?: string;
  categories: LeafCategory[];
  value: string;
  onChange: (categoryId: string) => void;
  loading?: boolean;
  invalid?: boolean;
}) {
  const tree = useMemo(() => buildTree(categories), [categories]);
  const selected = categories.find((c) => c.id === value);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  /** Keys of the opened parents, one per column after the first. */
  const [trail, setTrail] = useState<string[]>([]);
  const boxRef = useRef<HTMLDivElement>(null);
  const colsRef = useRef<HTMLDivElement>(null);

  // Close on a click outside.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  });

  // Keep the newest column in view.
  useEffect(() => {
    colsRef.current?.scrollTo({ left: colsRef.current.scrollWidth, behavior: "smooth" });
  }, [trail.length]);

  const openPanel = () => {
    if (open) return;
    setTrail(selected ? ancestorsOf(selected.path) : []);
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    setQuery("");
  };
  const pick = (categoryId: string) => {
    onChange(categoryId);
    close();
  };

  // Columns: the roots, then the children of every opened parent.
  const columns: CatNode[][] = [tree];
  for (const key of trail) {
    const parent = columns[columns.length - 1].find((n) => n.key === key);
    if (!parent?.children.length) break;
    columns.push(parent.children);
  }

  const q = query.trim().toLowerCase();
  const matches = q ? categories.filter((c) => c.path.toLowerCase().includes(q)).slice(0, 50) : [];

  return (
    <div ref={boxRef} className="relative">
      <div
        className={cn(
          "flex min-h-11 w-full items-center gap-2 rounded-[10px] border bg-white px-3 text-sm",
          open ? "border-primary ring-1 ring-primary" : invalid ? "border-destructive" : "border-input",
        )}
        onClick={openPanel}
      >
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent py-[11px] outline-none placeholder:text-muted-foreground"
          placeholder={loading ? "Loading categories..." : "Search categories..."}
          value={open ? query : selected?.path ?? ""}
          onFocus={openPanel}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") close();
            if (e.key === "Enter" && matches.length === 1) {
              e.preventDefault();
              pick(matches[0].id);
            }
          }}
        />
        <button
          type="button"
          aria-label={open ? "Close categories" : "Open categories"}
          className="cursor-pointer rounded p-1 text-muted-foreground hover:text-foreground"
          onClick={(e) => {
            e.stopPropagation();
            if (open) close();
            else openPanel();
          }}
        >
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full z-30 mt-2 rounded-xl border border-border bg-white p-2 shadow-lg">
          {q ? (
            <ul role="listbox" className="m-0 max-h-[420px] list-none overflow-y-auto p-0">
              {matches.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">No category matches “{query}”.</li>}
              {matches.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={c.id === value}
                    onClick={() => pick(c.id)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left hover:bg-[#F7F1ED]"
                  >
                    <span className="flex flex-col">
                      <span className="text-sm font-medium">{c.name}</span>
                      <span className="text-xs text-muted-foreground">{c.path}</span>
                    </span>
                    {c.id === value && <Check className="h-4 w-4 shrink-0 text-primary" />}
                  </button>
                </li>
              ))}
            </ul>
          ) : tree.length === 0 ? (
            <p className="m-0 px-3 py-8 text-center text-sm text-muted-foreground">
              {loading ? "Loading categories..." : "No categories yet."}
            </p>
          ) : (
            <div ref={colsRef} className="flex h-[420px] overflow-x-auto rounded-lg border border-border">
              {columns.map((col, ci) => (
                <ul
                  key={ci}
                  role="listbox"
                  aria-label={ci === 0 ? "Categories" : trail[ci - 1]?.split(SEP).pop()}
                  className="m-0 min-w-[13rem] flex-1 basis-0 list-none overflow-y-auto border-r border-border p-1 last:border-r-0"
                >
                  {col.map((n) => {
                    const hasKids = n.children.length > 0;
                    const active = trail[ci] === n.key;
                    const isPicked = !!n.id && n.id === value;
                    return (
                      <li key={n.key}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={isPicked}
                          aria-expanded={hasKids ? active : undefined}
                          onClick={() => (hasKids ? setTrail([...trail.slice(0, ci), n.key]) : n.id && pick(n.id))}
                          className={cn(
                            "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-3 text-left text-[15px] hover:bg-[#F7F1ED]",
                            (active || isPicked) && "bg-[#F7F1ED] font-medium",
                          )}
                        >
                          <span className="truncate">{n.name}</span>
                          {hasKids ? (
                            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                          ) : (
                            isPicked && <Check className="h-4 w-4 shrink-0 text-primary" />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ))}
              {columns.length === 1 && (
                <div className="flex min-w-[200px] flex-1 items-center justify-center px-4 text-center text-sm text-muted-foreground">
                  Pick a category to see its sub-categories
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
