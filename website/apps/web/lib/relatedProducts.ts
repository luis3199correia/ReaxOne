import type { Product } from '@/components/shop/ProductCard';

/** Máximo de relacionados mostrados de uma vez (página do produto e checkout). */
export const MAX_RELATED_SHOWN = 4;

function byId(catalog: Product[]): Map<string, Product> {
  return new Map(catalog.map((p) => [p.id, p]));
}

const canBuy = (p: Product) => p.isEbook || p.stock > 0;

/**
 * Relacionados de um produto: os escolhidos no backoffice, pela ordem definida.
 * Sem escolha, os primeiros da mesma categoria e depois os restantes (como antes).
 */
export function relatedProducts(product: Product, catalog: Product[], limit = MAX_RELATED_SHOWN): Product[] {
  const map = byId(catalog);
  const chosen = (product.relatedIds ?? [])
    .map((id) => map.get(id))
    .filter((p): p is Product => !!p && p.id !== product.id);
  if (chosen.length > 0) return chosen.slice(0, limit);

  const others = catalog.filter((p) => p.id !== product.id);
  const sameCategory = others.filter((p) => p.categorySlug && p.categorySlug === product.categorySlug);
  const rest = others.filter((p) => !sameCategory.includes(p));
  return [...sameCategory, ...rest].slice(0, limit);
}

/**
 * Sugestões no checkout: relacionados dos produtos do carrinho (pela ordem do carrinho
 * e de cada lista), sem os que já lá estão, sem ebooks gratuitos e sem esgotados.
 */
export function checkoutSuggestions(cartIds: string[], catalog: Product[], limit = MAX_RELATED_SHOWN): Product[] {
  const map = byId(catalog);
  const inCart = new Set(cartIds);
  const seen = new Set<string>();
  const result: Product[] = [];
  for (const id of cartIds) {
    for (const relatedId of map.get(id)?.relatedIds ?? []) {
      const p = map.get(relatedId);
      if (!p || inCart.has(p.id) || seen.has(p.id) || p.isFreeEbook || !canBuy(p)) continue;
      seen.add(p.id);
      result.push(p);
      if (result.length === limit) return result;
    }
  }
  return result;
}
