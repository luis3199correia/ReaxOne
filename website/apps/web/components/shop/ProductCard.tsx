'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Link } from '@/i18n/navigation';
import { Check, Download, Palette, ShoppingCart } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useCartStore } from '@/store/cart';
import { isFreeEbook } from '@/store/cart.rules';
import { useCategoryLabel } from '@/lib/category';
import { productSlugFor } from '@/lib/productSlug';
import { formatEuro, formatPrice } from '@/lib/money';
import { PackComponent, pricePerBall } from '@/lib/packs';
import QuantityStepper from './QuantityStepper';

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

/** Quantidade máxima escolhida no cartão; encomendas maiores fazem-se na página do produto. */
const MAX_CARD_QTY = 10;
/** Tempo durante o qual o botão mostra "Adicionado". */
const ADDED_FEEDBACK_MS = 1500;

type CardKind = 'buy' | 'pack' | 'free-ebook' | 'out-of-stock';

const GREEN_BUTTON = 'bg-brand-green text-brand-dark hover:bg-[#9BDB0A]';
const ADDED_BUTTON = 'bg-brand-dark text-white';
const GHOST_BUTTON = 'border border-gray-300 text-brand-dark hover:border-brand-dark transition-colors';

export default function ProductCard({ product }: ProductCardProps) {
  const locale = useLocale();
  const categoryLabel = useCategoryLabel();
  const t = useTranslations('shop');
  const tPacks = useTranslations('packs');
  const addItem = useCartStore((s) => s.addItem);
  const [qty, setQty] = useState(1);
  const [justAdded, setJustAdded] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(resetTimer.current), []);

  const freeEbook = isFreeEbook(product);
  const packSize = product.packSize ?? 0;
  const imageSrc = product.images[0] ?? '/images/placeholder.png';
  const displayName = locale === 'en' && product.nameEn ? product.nameEn : product.name;
  const href = { pathname: '/loja/[slug]', params: { slug: productSlugFor(product, locale) } } as const;
  const maxQty = Math.max(1, Math.min(MAX_CARD_QTY, product.stock));

  const kind: CardKind = freeEbook ? 'free-ebook'
    : product.stock === 0 ? 'out-of-stock'
    : packSize > 0 ? 'pack'
    : 'buy';

  function handleAdd(quantity: number) {
    if (kind !== 'buy') return;
    addItem({
      id: product.id,
      slug: product.slug,
      name: product.name,
      price: product.price,
      image: imageSrc,
      quantity,
      isEbook: product.isEbook ?? product.categorySlug === 'ebooks',
    });
    setJustAdded(true);
    clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => {
      setJustAdded(false);
      setQty(1);
    }, ADDED_FEEDBACK_MS);
  }

  const priceClass = freeEbook ? 'text-lime-700' : kind === 'out-of-stock' ? 'text-brand-muted' : 'text-brand-dark';
  const priceText = freeEbook ? t('free') : formatPrice(product.price, locale);
  const perBall = packSize > 0
    ? tPacks('per_ball_short', { price: formatEuro(pricePerBall(product.price, packSize), locale) })
    : null;
  const SecondaryIcon = kind === 'pack' ? Palette : Download;
  const secondaryLabel = kind === 'pack' ? tPacks('choose_colours') : t('download_ebook');
  const addLabel = t('add_to_cart_named', { name: displayName });

  return (
    <article className="group relative bg-white rounded-xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow duration-200 overflow-hidden flex flex-col">
      {/* Image */}
      <div className="relative aspect-square bg-brand-light overflow-hidden">
        <Image
          src={imageSrc}
          alt=""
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
        {kind === 'out-of-stock' && (
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
            <span className="bg-white text-brand-dark text-sm font-semibold px-4 py-2 rounded-full">
              {t('out_of_stock')}
            </span>
          </div>
        )}
      </div>

      {/* Info */}
      <div className="p-2.5 pb-3 sm:p-4 flex flex-col flex-1 gap-1.5 sm:gap-1">
        {product.category && (
          <span className="hidden sm:block text-xs text-brand-muted uppercase tracking-wider">
            {categoryLabel(product.category, product.categorySlug, product.categoryEn)}
          </span>
        )}
        <h3 className="flex-1 text-[13px] sm:text-[15px] font-semibold text-brand-dark leading-snug min-h-[34px] sm:min-h-[40px]">
          {/* O link cobre o cartão todo; os botões ficam por cima dele (z-10) */}
          <Link href={href} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:underline">
            {displayName}
          </Link>
        </h3>

        {/* Mobile (opção A): preço + botão redondo */}
        <div className="flex sm:hidden items-center justify-between gap-2">
          <span className={`text-base font-bold ${priceClass}`}>{priceText}</span>
          {kind === 'buy' && (
            <button
              type="button"
              onClick={() => handleAdd(1)}
              aria-label={addLabel}
              className={`relative z-10 w-10 h-10 shrink-0 rounded-full flex items-center justify-center transition-colors ${justAdded ? ADDED_BUTTON : GREEN_BUTTON}`}
            >
              {justAdded ? <Check className="w-[18px] h-[18px]" strokeWidth={2.5} /> : <ShoppingCart className="w-[18px] h-[18px]" />}
            </button>
          )}
          {(kind === 'pack' || kind === 'free-ebook') && (
            <Link
              href={href}
              aria-label={secondaryLabel}
              className={`relative z-10 w-10 h-10 shrink-0 rounded-full flex items-center justify-center ${GHOST_BUTTON}`}
            >
              <SecondaryIcon className="w-[18px] h-[18px]" />
            </Link>
          )}
        </div>
        {perBall && <span className="sm:hidden text-xs font-semibold text-brand-muted -mt-1">{perBall}</span>}

        {/* Desktop: preço, depois seletor + botão verde */}
        <div className="hidden sm:flex flex-col gap-3">
          <span className={`text-lg font-bold ${priceClass}`}>
            {priceText}
            {perBall && <span className="text-xs font-semibold text-brand-muted"> · {perBall}</span>}
          </span>
          {kind === 'buy' && (
            <div className="relative z-10 flex gap-2">
              <QuantityStepper value={qty} max={maxQty} onChange={setQty} />
              <button
                type="button"
                onClick={() => handleAdd(qty)}
                aria-label={addLabel}
                className={`flex-1 h-[38px] flex items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors ${justAdded ? ADDED_BUTTON : GREEN_BUTTON}`}
              >
                {justAdded ? <Check className="w-4 h-4" strokeWidth={2.5} /> : <ShoppingCart className="w-4 h-4" />}
                <span>{justAdded ? t('added') : t('add')}</span>
              </button>
            </div>
          )}
          {(kind === 'pack' || kind === 'free-ebook') && (
            <Link
              href={href}
              className={`relative z-10 h-[38px] flex items-center justify-center gap-1.5 rounded-lg text-sm font-semibold ${GHOST_BUTTON}`}
            >
              <SecondaryIcon className="w-4 h-4" />
              {secondaryLabel}
            </Link>
          )}
          {kind === 'out-of-stock' && (
            <p className="h-[38px] flex items-center justify-center rounded-lg bg-brand-light text-brand-muted text-sm font-semibold">
              {t('unavailable_now')}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}
