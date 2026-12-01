"use client";

import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { toast } from "@/hooks/useToast";
import { cn } from "@/lib/utils";
import { Btn, fieldClass } from "@/shared/ui/seller";
import { useProductsStore } from "../products.store";
import type { Product } from "../products.types";

const variantLabel = (v: Product["variants"][number]) =>
  [v.options ? Object.values(v.options).filter(Boolean).join(" / ") : [v.size, v.colour].filter(Boolean).join(" / "), v.sku]
    .filter(Boolean)
    .join(" · ");

/**
 * Change the stock of a live product's variants (PATCH /seller/variants/:id/stock, mode absolute).
 * Variant ids come from GET /seller/products/:id, so the product is loaded first.
 */
export function StockDialog({ productId, onClose }: { productId: string | null; onClose: () => void }) {
  const { fetchProduct, setVariantStock } = useProductsStore();
  const [product, setProduct] = useState<Product | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!productId) return;
    let live = true;
    setProduct(null);
    setError(null);
    fetchProduct(productId).then((r) => {
      if (!live) return;
      if (!r.product) return setError(r.message ?? "Product not found.");
      setProduct(r.product);
      setValues(Object.fromEntries(r.product.variants.map((v) => [v.id, String(v.stock)])));
    });
    return () => {
      live = false;
    };
  }, [productId, fetchProduct]);

  const changed = product?.variants.filter((v) => values[v.id] !== String(v.stock)) ?? [];
  const bad = changed.some((v) => !/^\d+$/.test(values[v.id] ?? ""));

  const save = async () => {
    if (!product || !changed.length) return onClose();
    if (bad) return setError("Stock must be a whole number, 0 or more.");
    setSaving(true);
    setError(null);
    for (const v of changed) {
      const res = await setVariantStock(product.id, v.id, Number(values[v.id]));
      if (!res.success) {
        setSaving(false);
        return setError(`${v.sku}: ${res.message}`);
      }
    }
    setSaving(false);
    toast({ title: "Stock updated." });
    onClose();
  };

  return (
    <Dialog open={!!productId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Update stock</DialogTitle>
          <DialogDescription>
            {product ? <b className="font-medium text-foreground">{product.name}</b> : "Loading..."}
            <span className="block">Stock changes do not send the product back to review.</span>
          </DialogDescription>
        </DialogHeader>

        {product && (
          <ul className="m-0 flex max-h-[50vh] list-none flex-col gap-2 overflow-y-auto p-0">
            {product.variants.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-3">
                <label htmlFor={`stock-${v.id}`} className="min-w-0 flex-1 truncate text-sm">
                  {variantLabel(v)}
                  {v.reserved > 0 && <span className="block text-xs text-muted-foreground">{v.reserved} reserved for orders</span>}
                </label>
                <input
                  id={`stock-${v.id}`}
                  inputMode="numeric"
                  className={cn(fieldClass, "w-24 text-right")}
                  value={values[v.id] ?? ""}
                  onChange={(e) => setValues((s) => ({ ...s, [v.id]: e.target.value.replace(/\D/g, "").slice(0, 6) }))}
                />
              </li>
            ))}
          </ul>
        )}
        {error && <p className="m-0 text-sm text-destructive">{error}</p>}

        <div className="flex justify-end gap-2.5">
          <Btn className="border border-input bg-white" onClick={onClose} disabled={saving}>
            Cancel
          </Btn>
          <Btn primary onClick={save} disabled={saving || !product}>
            {saving ? "Saving..." : "Save stock"}
          </Btn>
        </div>
      </DialogContent>
    </Dialog>
  );
}
