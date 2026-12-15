'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { formatPrice } from '@/lib/money';
import { useCartStore } from '@/store/cart';
import type { Product } from '@/components/shop/ProductCard';
import { checkoutSuggestions } from '@/lib/relatedProducts';

function toProduct(p: any): Product {
  return {
    id: p.id,
    name: p.name,
    nameEn: p.nameEn ?? undefined,
    slug: p.slug,
    slugPt: p.slugPt ?? null,
    price: p.price,
    images: p.images ?? [],
    categorySlug: p.category?.slug ?? undefined,
    stock: p.stock,
    isEbook: p.category?.slug === 'ebooks' || !!p.isEbook,
    isFreeEbook: !!p.isFreeEbook,
    relatedIds: p.relatedIds ?? [],
    packSize: p.packSize ?? null, // packs: o cartão leva à escolha de cores
  };
}

/** Relacionados dos produtos do carrinho, para juntar à encomenda com um clique. */
export default function CheckoutSuggestions() {
  const t = useTranslations('shop');
  const locale = useLocale();
  const items = useCartStore((s) => s.items);
  const addItem = useCartStore((s) => s.addItem);
  const [catalog, setCatalog] = useState<Product[]>([]);

  useEffect(() => {
    api.get('/products')
      .then((res) => setCatalog(res.data.map(toProduct)))
      .catch(() => {
        // Sem catálogo não há sugestões; o checkout continua normal
      });
  }, []);

  const suggestions = checkoutSuggestions(items.map((i) => i.id), catalog);
  if (suggestions.length === 0) return null;

  return (
    <div className="border-t pt-4 mb-4">
      <h3 className="text-sm font-semibold mb-3">{t('related_products')}</h3>
      <ul className="space-y-3">
        {suggestions.map((p) => {
          const name = locale === 'en' && p.nameEn ? p.nameEn : p.name;
          return (
            <li key={p.id} className="flex items-center gap-3">
              <div className="relative w-12 h-12 rounded-lg overflow-hidden bg-brand-light flex-shrink-0">
                {p.images[0] && <Image src={p.images[0]} alt={name} fill className="object-cover" sizes="48px" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-gray-700 truncate">{name}</p>
                <p className="text-xs font-semibold">{formatPrice(p.price, locale)}</p>
              </div>
              <button
                type="button"
                onClick={() => addItem({
                  id: p.id, slug: p.slug, name: p.name, price: p.price, image: p.images[0], quantity: 1, isEbook: p.isEbook,
                })}
                className="btn-secondary px-3 py-1.5 text-xs flex items-center gap-1"
                aria-label={`${t('add_to_cart')}: ${name}`}
              >
                <Plus className="w-3.5 h-3.5" /> {t('add_short')}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
