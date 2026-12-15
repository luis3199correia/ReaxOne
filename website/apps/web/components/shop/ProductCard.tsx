'use client';

import Image from 'next/image';
import { Link } from '@/i18n/navigation';
import { Download, Palette, ShoppingCart } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useCartStore } from '@/store/cart';
import { isFreeEbook } from '@/store/cart.rules';
import { useCategoryLabel } from '@/lib/category';
import { productSlugFor } from '@/lib/productSlug';
import { formatEuro, formatPrice } from '@/lib/money';
import { PackComponent, pricePerBall } from '@/lib/packs';

export interface Product {
  id: string;
  name: string;
  nameEn?: string;
  slug: string;
  slugPt?: string | null;
  price: number;
  images: string[];
  category?: string;
  categoryEn?: string;
  categorySlug?: string;
  stock: number;
  badge?: string;
  isEbook?: boolean;
  isFreeEbook?: boolean;
  /** Relacionados escolhidos no backoffice, pela ordem de apresentação. */
  relatedIds?: string[];
  /** Fixado no topo da loja (ordenação por omissão). */
  pinnedInShop?: boolean;
  /** Pack para grupos: nº de bolas (null/undefined = não é pack) e as cores à escolha. */
  packSize?: number | null;
  packComponents?: PackComponent[];
}

interface ProductCardProps {
  product: Product;
}

export default function ProductCard({ product }: ProductCardProps) {
  const locale = useLocale();
  const categoryLabel = useCategoryLabel();
  const t = useTranslations('shop');
  const tPacks = useTranslations('packs');
  const addItem = useCartStore((s) => s.addItem);

  const freeEbook = isFreeEbook(product);
  const isOutOfStock = !freeEbook && product.stock === 0;
  const imageSrc = product.images[0] ?? '/images/placeholder.png';
  const displayName = locale === 'en' && product.nameEn ? product.nameEn : product.name;
  const packSize = product.packSize ?? 0;

  function handleAddToCart(e: React.MouseEvent) {
    e.preventDefault();
    // Packs: as cores escolhem-se na página do produto (o cartão inteiro é o link)
    if (isOutOfStock || freeEbook || packSize) return;
    addItem({
      id: product.id,
      slug: product.slug,
      name: product.name,
      price: product.price,
      image: imageSrc,
      quantity: 1,
      isEbook: product.isEbook ?? product.categorySlug === 'ebooks',
    });
  }

  return (
    <Link
      href={{ pathname: '/loja/[slug]', params: { slug: productSlugFor(product, locale) } }}
      className="group relative bg-white rounded-xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow duration-200 overflow-hidden flex flex-col"
    >
      {/* Image */}
      <div className="relative aspect-square bg-brand-light overflow-hidden">
        <Image
          src={imageSrc}
          alt={displayName}
          fill
          className="object-cover group-hover:scale-105 transition-transform duration-300"
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
        />
        {product.badge && (
          <span className="absolute top-3 left-3 bg-brand-green text-brand-dark text-xs font-bold px-2 py-1 rounded-full uppercase tracking-wide">
            {product.badge}
          </span>
        )}
        {packSize > 0 && (
          <span className="absolute top-3 right-3 bg-brand-dark text-white text-xs font-bold px-2 py-1 rounded-full">
            {tPacks('balls_count', { count: packSize })}
          </span>
        )}
        {isOutOfStock && (
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
            <span className="bg-white text-brand-dark text-sm font-semibold px-4 py-2 rounded-full">
              {t('out_of_stock')}
            </span>
          </div>
        )}
      </div>

      {/* Info */}
      <div className="p-4 flex flex-col flex-1">
        {product.category && (
          <span className="text-xs text-brand-muted uppercase tracking-wider mb-1">
            {categoryLabel(product.category, product.categorySlug, product.categoryEn)}
          </span>
        )}
        <h3 className="font-semibold text-brand-dark leading-snug mb-2 flex-1">
          {displayName}
        </h3>
        {packSize > 0 && (
          <span className="text-xs font-semibold text-brand-muted mb-1">
            {tPacks('per_ball_short', { price: formatEuro(pricePerBall(product.price, packSize), locale) })}
          </span>
        )}
        <div className="flex items-center justify-between mt-auto">
          <span className="text-lg font-bold text-brand-dark">
            {freeEbook ? t('free') : formatPrice(product.price, locale)}
          </span>
          {packSize > 0 && !isOutOfStock ? (
            // O cartão inteiro leva à página do produto, onde se escolhem as cores
            <span className="flex items-center gap-1.5 bg-brand-primary text-white text-sm font-semibold px-3 py-2 rounded-lg group-hover:bg-red-700 transition-colors">
              <Palette className="w-4 h-4" />
              <span className="hidden sm:inline">{tPacks('choose_colours')}</span>
            </span>
          ) : freeEbook ? (
            // O cartão inteiro já leva à página do produto, onde está o link
            <span className="flex items-center gap-1.5 bg-brand-green text-brand-dark text-sm font-semibold px-3 py-2 rounded-lg">
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">{t('download_ebook')}</span>
            </span>
          ) : (
          <button
            onClick={handleAddToCart}
            disabled={isOutOfStock}
            className="flex items-center gap-1.5 bg-brand-primary text-white text-sm font-semibold px-3 py-2 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            aria-label={`Adicionar ${product.name} ao carrinho`}
          >
            <ShoppingCart className="w-4 h-4" />
            <span className="hidden sm:inline">{t('add_to_cart')}</span>
          </button>
          )}
        </div>
      </div>
    </Link>
  );
}
