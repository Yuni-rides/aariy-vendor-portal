import type { StockItem } from "./stock.types";

/** "Lawn 3pc · M · Teal" */
export const stockLabel = (v: StockItem) => [v.product.name, v.size, v.color].filter(Boolean).join(" · ");

export const alertText = (n: number) => (n === 0 ? "Out of stock" : `${n} left`);
