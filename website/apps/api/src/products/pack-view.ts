/**
 * Packs para grupos na API de produtos: a lista de cores (só as ativas, pela
 * ordem do backoffice) e o stock do pack, que vem das bolas de cada cor.
 */

export const PACK_INCLUDE = {
  packComponents: {
    orderBy: { position: 'asc' as const },
    select: {
      component: {
        select: {
          id: true, name: true, nameEn: true, color: true, colorEn: true,
          stock: true, images: true, active: true, slug: true, slugPt: true,
        },
      },
    },
  },
};

export interface PackComponentView {
  id: string;
  name: string;
  nameEn: string | null;
  color: string | null;
  colorEn: string | null;
  stock: number;
  images: string[];
  active: boolean;
  slug: string;
  slugPt: string | null;
}

/** Packs completos que se conseguem montar com o stock de todas as cores. */
export function packStock(packSize: number, components: Array<{ stock: number }>): number {
  if (packSize <= 0) return 0;
  const balls = components.reduce((sum, c) => sum + Math.max(0, c.stock), 0);
  return Math.floor(balls / packSize);
}

/**
 * Troca a relação `packComponents` por uma lista simples (só cores ativas) e
 * `packComponentIds` (todas, para o backoffice). Num pack, `stock` passa a ser
 * o número de packs que se conseguem montar.
 */
export function withPackComponents<T extends {
  packSize?: number | null;
  stock: number;
  packComponents?: Array<{ component: PackComponentView }>;
}>(product: T) {
  const { packComponents, ...rest } = product;
  const all = (packComponents ?? []).map((pc) => pc.component);
  const active = all.filter((c) => c.active);
  if (!product.packSize) return { ...rest, packComponents: [] as PackComponentView[], packComponentIds: [] as string[] };
  return {
    ...rest,
    stock: packStock(product.packSize, active),
    packComponents: active,
    packComponentIds: all.map((c) => c.id),
  };
}
