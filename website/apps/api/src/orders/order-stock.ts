import { isEbookProduct } from '../products/free-ebook';

/**
 * Stock das encomendas: sai ao criar a encomenda (produtos físicos e ofertas)
 * e tem de voltar quando ela é cancelada ou apagada, e sair outra vez se uma
 * encomenda cancelada for reativada. Os ebooks nunca mexem no stock.
 */

export const CANCELLED = 'CANCELLED';

export type StockMove = 'restock' | 'consume' | null;

export interface StockItem {
  productId: string;
  quantity: number;
  product?: {
    ebookFile?: string | null;
    ebookFileEn?: string | null;
    category?: { slug?: string | null } | null;
  } | null;
}

/** Linhas que descontaram stock: tudo menos ebooks, agregado por produto. */
export function orderStockLines(items: StockItem[]): Array<{ productId: string; quantity: number }> {
  const totals = new Map<string, number>();
  for (const item of items) {
    if (item.product && isEbookProduct(item.product)) continue;
    if (item.quantity <= 0) continue;
    totals.set(item.productId, (totals.get(item.productId) ?? 0) + item.quantity);
  }
  return [...totals].map(([productId, quantity]) => ({ productId, quantity }));
}

/** O que muda no stock quando a encomenda passa de um estado para outro. */
export function stockMoveForStatus(from: string, to: string): StockMove {
  if (from === to) return null;
  if (to === CANCELLED) return 'restock';
  if (from === CANCELLED) return 'consume';
  return null;
}

/** Apagar uma encomenda devolve o stock, exceto se já tinha sido devolvido ao cancelar. */
export function stockMoveForDelete(status: string): StockMove {
  return status === CANCELLED ? null : 'restock';
}
