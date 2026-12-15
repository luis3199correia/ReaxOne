/**
 * Regras do carrinho, sem React/zustand.
 *
 * No browser guarda-se só o que o cliente escolheu (produto, tamanho, quantidade).
 * Nome, preço e imagem vêm sempre do catálogo da API, para não haver preços
 * antigos ou alterados à mão no localStorage.
 *
 * Packs para grupos: a linha leva também as cores de UM pack (`packColors`);
 * duas misturas de cores diferentes são linhas diferentes.
 */

import { PackColor, PackComponent, isValidPackSelection, packColorsForCart, packColorsKey } from '@/lib/packs';

export interface CartItem {
  id: string;
  /** Slug do catálogo (= g:id do Google Merchant Center); não é guardado no browser. */
  slug?: string;
  name: string;
  price: number;
  quantity: number;
  size?: string;
  image?: string;
  isEbook?: boolean;
  /** Cores de UM pack (sem isto, um pack vai sortido). */
  packColors?: PackColor[];
  /** Bolas por pack e cores do pack, do catálogo (não são guardados no browser). */
  packSize?: number;
  packComponents?: PackComponent[];
}

/** O que fica guardado no browser por cada linha do carrinho. */
export interface CartLine {
  id: string;
  quantity: number;
  size?: string;
  packColors?: PackColor[];
}

/** Campos do produto público (GET /products) usados no carrinho. */
export interface CatalogProduct {
  id: string;
  slug?: string;
  name: string;
  price: number | string;
  images?: string[];
  isEbook?: boolean;
  isFreeEbook?: boolean;
  categorySlug?: string;
  packSize?: number | null;
  packComponents?: PackComponent[];
}

export const PLACEHOLDER_IMAGE = '/images/placeholder.png';

/**
 * Ebook gratuito: descarrega-se pelo link da página do produto e
 * não entra no carrinho (a API também recusa encomendá-lo).
 */
export function isFreeEbook(product: {
  price: number | string;
  isEbook?: boolean;
  isFreeEbook?: boolean;
  categorySlug?: string;
}): boolean {
  if (product.isFreeEbook) return true;
  const isEbook = product.isEbook || product.categorySlug === 'ebooks';
  return !!isEbook && Number(product.price) === 0;
}

/** Mesma linha do carrinho: produto, tamanho e mistura de cores do pack. */
export function sameLine(
  a: { id: string; size?: string; packColors?: PackColor[] },
  b: { id: string; size?: string; packColors?: PackColor[] },
): boolean {
  return a.id === b.id && a.size === b.size && packColorsKey(a.packColors) === packColorsKey(b.packColors);
}

/** Chave estável de uma linha (para `key` do React). */
export function lineKey(item: { id: string; size?: string; packColors?: PackColor[] }): string {
  return `${item.id}|${item.size ?? ''}|${packColorsKey(item.packColors)}`;
}

export function toLine(item: CartItem): CartLine {
  return {
    id: item.id,
    quantity: item.quantity,
    ...(item.size ? { size: item.size } : {}),
    ...(item.packColors && item.packColors.length > 0 ? { packColors: item.packColors.map((c) => ({ ...c })) } : {}),
  };
}

/** Cores guardadas no browser, só se tiverem o formato certo (senão o pack vai sortido). */
function packColorsFromStorage(raw: unknown): PackColor[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const colors = raw.flatMap((entry) => {
    const { productId, quantity } = (entry ?? {}) as Record<string, unknown>;
    const qty = Number(quantity);
    if (typeof productId !== 'string' || !productId || !Number.isInteger(qty) || qty <= 0) return [];
    return [{ productId, quantity: qty }];
  });
  return colors.length > 0 ? colors : undefined;
}

/** Linhas válidas a partir do que estava guardado (inclui o formato antigo, com preços). */
export function linesFromStorage(raw: unknown): CartLine[] {
  const stored = (raw ?? {}) as { lines?: unknown; items?: unknown };
  const list = stored.lines ?? stored.items;
  if (!Array.isArray(list)) return [];
  return list.flatMap((entry) => {
    const { id, quantity, size, packColors } = (entry ?? {}) as Record<string, unknown>;
    const qty = Number(quantity);
    if (typeof id !== 'string' || !id || !Number.isInteger(qty) || qty <= 0) return [];
    const colors = packColorsFromStorage(packColors);
    return [{ id, quantity: qty, ...(typeof size === 'string' && size ? { size } : {}), ...(colors ? { packColors: colors } : {}) }];
  });
}

/** Linha ainda sem dados do catálogo (nome/preço chegam no syncWithCatalog). */
export function pendingItem(line: CartLine): CartItem {
  return { ...line, name: '', price: 0 };
}

/**
 * Cores do pack que ainda servem (as cores do pack podem ter mudado no backoffice);
 * senão o pack passa a sortido. Produtos que deixaram de ser pack perdem as cores.
 */
function validPackColors(item: CartItem, product: CatalogProduct): PackColor[] | undefined {
  const packSize = product.packSize ?? 0;
  const components = product.packComponents ?? [];
  if (!packSize || !item.packColors || item.packColors.length === 0) return undefined;
  if (!isValidPackSelection(packSize, components, item.packColors)) return undefined;
  return packColorsForCart(packSize, components, item.packColors);
}

/** Junta linhas que ficaram iguais (ex.: duas misturas que passaram a sortidas). */
function mergeSameLines(items: CartItem[]): CartItem[] {
  return items.reduce<CartItem[]>((acc, item) => {
    const index = acc.findIndex((i) => sameLine(i, item));
    if (index === -1) return [...acc, item];
    return acc.map((i, n) => (n === index ? { ...i, quantity: i.quantity + item.quantity } : i));
  }, []);
}

/** Atualiza nome, preço e imagem a partir do catálogo; produtos que já não estão à venda saem. */
export function refreshFromCatalog(items: CartItem[], catalog: CatalogProduct[]): CartItem[] {
  const byId = new Map(catalog.map((p) => [p.id, p]));
  return mergeSameLines(items.flatMap((item) => {
    const product = byId.get(item.id);
    if (!product || isFreeEbook(product)) return [];
    const price = Number(product.price);
    if (!Number.isFinite(price)) return [];
    const packColors = validPackColors(item, product);
    return [{
      ...toLine({ ...item, packColors }),
      slug:    product.slug,
      name:    product.name,
      price,
      image:   product.images?.[0] ?? PLACEHOLDER_IMAGE,
      isEbook: product.isEbook ?? product.categorySlug === 'ebooks',
      ...(product.packSize ? { packSize: product.packSize, packComponents: product.packComponents ?? [] } : {}),
    }];
  }));
}

export function cartTotal(items: CartItem[]): number {
  return items.reduce((acc, i) => acc + i.price * i.quantity, 0);
}
