/**
 * Preços e packs para grupos (escolas e clubes) mostrados na home.
 * Mudar aqui quando os preços mudarem — o carrinho NÃO usa estes valores
 * (os preços reais vêm dos produtos no backoffice).
 */

/** Preço de uma bola à unidade (escalão 1–19). */
export const UNIT_BALL_PRICE = 9.9;

/** Preço por bola no escalão 20–49 (e no Pack Turma). */
export const GROUP_BALL_PRICE = 9.15;

/** A partir daqui é sob orçamento. */
export const QUOTE_MIN_BALLS = 50;

export interface PackOffer {
  key: 'class' | 'team';
  balls: number;
  price: number;
  /** Poupança face ao preço à unidade. */
  savings: number;
  /** Slug do produto por idioma (URL /loja/<slug>). */
  slug: { pt: string; en: string };
}

export const PACK_TURMA: PackOffer = {
  key: 'class',
  balls: 12,
  price: 109.8,
  savings: 9,
  slug: { pt: 'pack-turma', en: 'class-pack' },
};

export const PACK_EQUIPA: PackOffer = {
  key: 'team',
  balls: 20,
  price: 183,
  savings: 15,
  slug: { pt: 'pack-equipa', en: 'team-pack' },
};

export function packSlug(pack: PackOffer, locale: string): string {
  return locale === 'en' ? pack.slug.en : pack.slug.pt;
}

export function pricePerBall(pack: PackOffer): number {
  return pack.price / pack.balls;
}

