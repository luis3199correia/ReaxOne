import { serverApiUrl } from '@/lib/serverApi';
import { MetadataRoute } from 'next';
import { locales } from '@/i18n/config';
import { BASE_URL, hreflangLanguages } from '@/lib/seo';
import { productHreflang, productPath } from '@/lib/productSlug';
import { localizePath } from '@/i18n/routing';

// Rotas públicas indexáveis
const staticRoutes = [
  { path: '',        priority: 1.0, changeFrequency: 'weekly'  as const },
  { path: '/loja',   priority: 0.9, changeFrequency: 'weekly'  as const },
  { path: '/sobre',  priority: 0.7, changeFrequency: 'monthly' as const },
  { path: '/contacto', priority: 0.6, changeFrequency: 'monthly' as const },
  { path: '/pedir-orcamento', priority: 0.8, changeFrequency: 'monthly' as const },
  { path: '/envios', priority: 0.5, changeFrequency: 'monthly' as const },
  { path: '/privacidade', priority: 0.3, changeFrequency: 'yearly' as const },
  { path: '/termos', priority: 0.3, changeFrequency: 'yearly'  as const },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  // Páginas estáticas — uma entrada por locale, com alternates hreflang
  const staticEntries: MetadataRoute.Sitemap = staticRoutes.flatMap(({ path, priority, changeFrequency }) =>
    locales.map((locale) => ({
      url: `${BASE_URL}${localizePath(locale, path)}`,
      lastModified: now,
      changeFrequency,
      priority,
      alternates: { languages: hreflangLanguages(path) },
    })),
  );

  // Páginas de produto dinâmicas
  let productEntries: MetadataRoute.Sitemap = [];
  try {
    const apiUrl = serverApiUrl();
    const res = await fetch(`${apiUrl}/products`, { next: { revalidate: 3600 } });
    if (res.ok) {
      const products: { slug: string; slugPt?: string | null; updatedAt: string }[] = await res.json();
      productEntries = locales.flatMap((locale) =>
        products.map((p) => ({
          url: `${BASE_URL}${productPath(p, locale)}`,
          lastModified: new Date(p.updatedAt),
          changeFrequency: 'weekly' as const,
          priority: 0.8,
          alternates: { languages: productHreflang(p) },
        })),
      );
    }
  } catch {
    // API indisponível — sem produtos no sitemap
  }

  return [...staticEntries, ...productEntries];
}
