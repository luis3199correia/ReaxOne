import type { Metadata } from 'next';
import { defaultLocale, locales, type Locale } from '@/i18n/config';
import { localizePath } from '@/i18n/routing';
import { BASE_URL } from '@/lib/seo';

/**
 * URLs de produto por idioma: o PT usa o `slugPt` quando existe (ex.: /pt/loja/pack-padel-sem-lesoes),
 * o EN usa sempre o `slug`. O `slug` continua a ser o id do produto nos feeds e no Pixel.
 * Um URL com o slug do outro idioma redireciona (301/308) para o certo — ver loja/[slug]/layout.tsx.
 */
export interface SluggedProduct {
  slug: string;
  slugPt?: string | null;
}

export function productSlugFor(product: SluggedProduct, locale: string): string {
  return locale === 'pt' && product.slugPt ? product.slugPt : product.slug;
}

/** Caminho público, ex.: ('en', p) → /en/shop/<slug>. */
export function productPath(product: SluggedProduct, locale: Locale): string {
  return localizePath(locale, `/loja/${productSlugFor(product, locale)}`);
}

/** hreflang de um produto: cada idioma com o seu slug, x-default em PT. */
export function productHreflang(product: SluggedProduct): Record<string, string> {
  return {
    ...Object.fromEntries(locales.map((l) => [l, `${BASE_URL}${productPath(product, l)}`])),
    'x-default': `${BASE_URL}${productPath(product, defaultLocale)}`,
  };
}

export function productAlternates(product: SluggedProduct, locale: string): Metadata['alternates'] {
  return {
    canonical: `${BASE_URL}${productPath(product, locale as Locale)}`,
    languages: productHreflang(product),
  };
}
