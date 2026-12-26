"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "@/hooks/useToast";
import { Btn, PageHeader } from "@/shared/ui/seller";
import { useSalesStore } from "../sales.store";
import type { SaleInput } from "../sales.types";
import { AariySales } from "./AariySales";
import { OwnSales } from "./OwnSales";
import { SaleDialog } from "./SaleDialog";

/** null = closed; `saleId` null = a new sale. */
type FormState = { saleId: string | null } | null;

export default function SalesPage() {
  const { saving, fetchOwn, fetchAariy, saveSale } = useSalesStore();
  const [form, setForm] = useState<FormState>(null);

  useEffect(() => {
    fetchOwn();
    fetchAariy();
  }, [fetchOwn, fetchAariy]);

  const save = async (id: string | null, input: SaleInput) => {
    const res = await saveSale(id, input);
    if (res.success) {
      setForm(null);
      toast({ title: res.message });
    }
    return res;
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Sales">
        <Btn primary onClick={() => setForm({ saleId: null })}>
          <Plus className="h-4 w-4" /> New sale
        </Btn>
      </PageHeader>
      <AariySales />
      <OwnSales onEdit={(saleId) => setForm({ saleId })} />
      <SaleDialog
        open={form !== null}
        saleId={form?.saleId ?? null}
        saving={saving}
        onClose={() => setForm(null)}
        onSave={save}
      />
    </div>
  );
}
