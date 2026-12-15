'use client';

import { useState, useEffect, use } from 'react';
import Image from 'next/image';
import { Link } from '@/i18n/navigation';
import { useLocale, useTranslations, useMessages } from 'next-intl';
import { ShoppingCart, ChevronLeft, Check, Shield, Truck, Loader2, Download, Mail, Star, FileText, Landmark } from 'lucide-react';
import { useCartStore } from '@/store/cart';
import { isFreeEbook } from '@/store/cart.rules';
import ProductCard, { Product } from '@/components/shop/ProductCard';
import { api } from '@/lib/api';
import { useCategoryLabel } from '@/lib/category';
import { getFreeShippingThresholds } from '@/lib/settings';
import { formatEuro, formatPrice } from '@/lib/money';
import { useSettings } from '@/components/providers/SettingsProvider';
import { ShopQuery, readShopQuery } from '@/lib/shopNavigation';
import { pixelLead, pixelViewContent } from '@/lib/metaPixel';
import { relatedProducts } from '@/lib/relatedProducts';
import { GoogleRating, useGoogleRating } from '@/lib/googleRating';
import { PackColor, assortedPackColors, packColorsForCart, packColorsTotal, pricePerBall } from '@/lib/packs';
import PackColourPicker from '@/components/shop/PackColourPicker';

interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

interface FullProduct extends Product {
  description?: string;
  descriptionEn?: string;
  downloadUrl?: string;
  downloadUrlEn?: string;
}

/** Link de download no idioma da página, com o outro idioma como alternativa. */
function downloadLinks(product: FullProduct, locale: string) {
  const pt = product.downloadUrl || undefined;
  const en = product.downloadUrlEn || undefined;
  const primary = locale === 'en' ? en ?? pt : pt ?? en;
  const other = locale === 'en' ? pt : en;
  return { primary, other: other && other !== primary ? other : undefined };
}

function toProduct(p: any): FullProduct {
  return {
    id: p.id,
    name: p.name,
    nameEn: p.nameEn ?? undefined,
    slug: p.slug,
    slugPt: p.slugPt ?? null,
    price: p.price,
    images: p.images ?? [],
    category: p.category?.name ?? undefined,
    categoryEn: p.category?.nameEn ?? undefined,
    categorySlug: p.category?.slug ?? undefined,
    stock: p.stock,
    description: p.description ?? '',
    descriptionEn: p.descriptionEn ?? undefined,
    isEbook: p.category?.slug === 'ebooks' || !!p.isEbook,
    isFreeEbook: !!p.isFreeEbook,
    downloadUrl: p.downloadUrl ?? undefined,
    downloadUrlEn: p.downloadUrlEn ?? undefined,
    relatedIds: p.relatedIds ?? [],
    pinnedInShop: !!p.pinnedInShop,
    packSize: p.packSize ?? null,
    packComponents: p.packComponents ?? [],
  };
}

function FreeEbookDownload({ product, locale, name }: { product: FullProduct; locale: string; name: string }) {
  const t = useTranslations('shop');
  const { primary, other } = downloadLinks(product, locale);
  // Escolas e clubes: o download de um guia gratuito conta como Lead
  const trackLead = () => pixelLead(name);

  return (
    <div className="mb-4">
      <p className="text-sm text-gray-600 mb-4">{t('free_ebook_info')}</p>
      {primary ? (
        <>
          <a
            href={primary}
            target="_blank"
            rel="noopener noreferrer"
            onClick={trackLead}
            className="flex items-center justify-center gap-3 w-full py-4 rounded-xl text-lg font-bold bg-brand-primary text-white hover:bg-red-700 transition-all duration-200"
          >
            <Download className="w-5 h-5" /> {t('download_ebook')}
          </a>
          {other && (
            <a
              href={other}
              target="_blank"
              rel="noopener noreferrer"
              onClick={trackLead}
              className="block text-center text-sm text-brand-muted hover:text-brand-primary underline mt-3"
            >
              {t('download_other_lang')}
            </a>
          )}
        </>
      ) : (
        <p className="text-sm font-medium text-brand-muted">{t('download_unavailable')}</p>
      )}
    </div>
  );
}

export default function ProductPage({ params: paramsPromise }: Props) {
  const { slug } = use(paramsPromise);
  const locale = useLocale();
  const settings = useSettings();
  const categoryLabel = useCategoryLabel();
  const t = useTranslations('shop');
  const tPacks = useTranslations('packs');
  const messages = useMessages() as any;
  const addItem = useCartStore((s) => s.addItem);

  const [product, setProduct] = useState<FullProduct | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [activeImg, setActiveImg] = useState(0);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  // Packs para grupos: cores de UM pack (começa sortido)
  const [packColors, setPackColors] = useState<PackColor[]>([]);
  // Lido depois de montar (sessionStorage não existe no servidor)
  const [shopBackQuery, setShopBackQuery] = useState<ShopQuery | null>(null);

  useEffect(() => {
    setShopBackQuery(readShopQuery());
  }, []);

  useEffect(() => {
    setLoading(true);
    const productRequest = api.get(`/products/${slug}`).then((res) => toProduct(res.data));
    productRequest
      .then((p) => {
        setProduct(p);
        setActiveImg(0);
        setPackColors(p.packSize ? assortedPackColors(p.packSize, p.packComponents ?? []) : []);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));

    // Relacionados escolhidos no backoffice (pela ordem definida); sem escolha, outros produtos
    Promise.all([productRequest, api.get('/products')])
      .then(([p, res]) => setRelated(relatedProducts(p, res.data.map(toProduct))))
      .catch(() => {});
  }, [slug]);

  // ViewContent: uma vez por produto aberto
  useEffect(() => {
    if (product) pixelViewContent({ slug: product.slug, name: product.name, price: product.price });
  }, [product]);

  function getTranslatedDescription(): string {
    if (locale === 'en' && product?.descriptionEn) return product.descriptionEn;
    const productMessages = messages?.products as Record<string, { description?: string }> | undefined;
    return productMessages?.[product?.slug ?? slug]?.description ?? product?.description ?? '';
  }

  function getTranslatedName(): string {
    if (locale === 'en' && product?.nameEn) return product.nameEn;
    const productMessages = messages?.products as Record<string, { name?: string }> | undefined;
    return productMessages?.[product?.slug ?? slug]?.name ?? product?.name ?? '';
  }

  function handleAddToCart() {
    if (!product || product.stock === 0 || isFreeEbook(product)) return;
    const packSize = product.packSize ?? 0;
    const packComponents = product.packComponents ?? [];
    if (packSize && packColorsTotal(packColors) !== packSize) return;
    addItem({
      id: product.id,
      slug: product.slug,
      name: product.name,
      price: product.price,
      image: product.images[0],
      quantity: qty,
      isEbook: product.isEbook,
      ...(packSize ? { packSize, packComponents, packColors: packColorsForCart(packSize, packComponents, packColors) } : {}),
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 2500);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] text-brand-muted">
        <Loader2 className="w-6 h-6 animate-spin mr-3" />
        <span>{t('loading_products')}</span>
      </div>
    );
  }

  if (notFound || !product) {
    return (
      <div className="max-w-7xl mx-auto px-6 py-24 text-center">
        <p className="text-xl text-gray-500 mb-6">{t('product_not_found')}</p>
        <Link href="/loja" className="btn-primary">
          {t('see_all_shop')}
        </Link>
      </div>
    );
  }

  const isOutOfStock = product.stock === 0;
  const freeEbook = isFreeEbook(product);
  const isEbook = !!product.isEbook;
  const packSize = product.packSize ?? 0;
  const packComponents = product.packComponents ?? [];
  // Um pack só entra no carrinho com as bolas todas repartidas pelas cores
  const packIncomplete = packSize > 0 && packColorsTotal(packColors) !== packSize;
  const cannotAdd = isOutOfStock || packIncomplete;

  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-7xl mx-auto px-6 py-10">

        {/* Breadcrumb: "Loja" volta ao filtro/ordenação de onde se veio */}
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-brand-muted mb-8">
          <Link
            href={{ pathname: '/loja', query: shopBackQuery ?? {} }}
            className="hover:text-brand-primary flex items-center gap-1 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" /> {t('back_to_shop')}
          </Link>
          {product.categorySlug && product.category && (
            <>
              <span aria-hidden="true">/</span>
              <Link
                href={{ pathname: '/loja', query: { categoria: product.categorySlug } }}
                className="hover:text-brand-primary transition-colors"
              >
                {categoryLabel(product.category, product.categorySlug, product.categoryEn)}
              </Link>
            </>
          )}
          <span aria-hidden="true">/</span>
          <span className="text-brand-dark font-medium" aria-current="page">{getTranslatedName()}</span>
        </nav>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-12 lg:gap-16">

          {/* Galeria */}
          <div className="space-y-4">
            <div className="relative aspect-square rounded-2xl overflow-hidden bg-brand-light">
              <Image
                src={product.images[activeImg] ?? '/images/produtos/bola-reacao-verde-splash.jpg'}
                alt={getTranslatedName()}
                fill
                className="object-cover"
                sizes="(max-width: 768px) 100vw, 50vw"
                priority
              />
              {product.badge && (
                <span className="absolute top-4 left-4 bg-brand-green text-brand-dark text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wide">
                  {product.badge}
                </span>
              )}
            </div>
            {product.images.length > 1 && (
              <div className="flex gap-3">
                {product.images.map((img, i) => (
                  <button
                    key={i}
                    onClick={() => setActiveImg(i)}
                    className={`relative w-20 h-20 rounded-xl overflow-hidden border-2 transition-all ${
                      activeImg === i ? 'border-brand-primary' : 'border-gray-200 hover:border-gray-400'
                    }`}
                  >
                    <Image src={img} alt={`${getTranslatedName()} ${i + 1}`} fill className="object-cover" sizes="80px" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info */}
          <div className="flex flex-col">
            {product.category && (
              <span className="text-xs font-bold uppercase tracking-widest text-brand-muted mb-2">
                {categoryLabel(product.category, product.categorySlug, product.categoryEn)}
              </span>
            )}
            <h1 className="text-3xl lg:text-4xl font-bold text-brand-dark mb-4 leading-tight">
              {getTranslatedName()}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-6">
              <p className="text-3xl font-bold text-brand-primary">
                {product.price === 0 ? t('free') : formatPrice(product.price, locale)}
              </p>
              {isEbook && <ProductGoogleRating locale={locale} />}
            </div>
            {!isEbook && <ProductPriceNotes price={product.price} packSize={packSize} locale={locale} />}
            {/* pre-line: as mudanças de linha da descrição do backoffice aparecem na página */}
            <p className="text-gray-600 leading-relaxed mb-8 whitespace-pre-line">
              {getTranslatedDescription()}
            </p>

            {freeEbook ? (
              <FreeEbookDownload product={product} locale={locale} name={product.name} />
            ) : (
            <>
            {/* Stock (os ebooks não têm stock a mostrar) */}
            {!isEbook && (
            <div className="flex items-center gap-2 mb-6">
              {isOutOfStock ? (
                <span className="text-sm text-red-500 font-medium">{t('out_of_stock')}</span>
              ) : (
                <>
                  <div className="w-2 h-2 rounded-full bg-brand-green" />
                  <span className="text-sm text-gray-600">
                    {/* Num pack o stock é o nº de packs que se montam: mostrar só "Disponível" */}
                    {packSize ? tPacks('available') : `${t('in_stock')} (${product.stock} ${t('units')})`}
                  </span>
                </>
              )}
            </div>
            )}

            {packSize > 0 && (
              <PackColourPicker
                packSize={packSize}
                components={packComponents}
                value={packColors}
                onChange={setPackColors}
                onReset={() => setPackColors(assortedPackColors(packSize, packComponents))}
                disabled={isOutOfStock}
              />
            )}

            {/* Quantidade */}
            <div className="mb-8">
              <label className="block text-sm font-semibold text-brand-dark mb-3">{t('quantity')}</label>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setQty(Math.max(1, qty - 1))}
                  disabled={isOutOfStock}
                  className="border-2 border-gray-300 rounded-xl w-11 h-11 flex items-center justify-center text-xl font-medium hover:border-brand-primary transition-colors disabled:opacity-40"
                >
                  −
                </button>
                <span className="text-xl font-bold w-8 text-center">{qty}</span>
                <button
                  onClick={() => setQty(Math.min(product.stock, qty + 1))}
                  disabled={isOutOfStock}
                  className="border-2 border-gray-300 rounded-xl w-11 h-11 flex items-center justify-center text-xl font-medium hover:border-brand-primary transition-colors disabled:opacity-40"
                >
                  +
                </button>
              </div>
            </div>

            {/* Botão */}
            <button
              onClick={handleAddToCart}
              disabled={cannotAdd}
              className={`flex items-center justify-center gap-3 w-full py-4 rounded-xl text-lg font-bold transition-all duration-200 mb-4 ${
                added
                  ? 'bg-brand-green text-brand-dark'
                  : cannotAdd
                  ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                  : 'bg-brand-primary text-white hover:bg-red-700'
              }`}
            >
              {added
                ? <><Check className="w-5 h-5" /> {t('added_to_cart')}</>
                : <><ShoppingCart className="w-5 h-5" /> {t('add_to_cart')}</>
              }
            </button>

            {/* Trust badges */}
            <div className="flex flex-col gap-3 pt-6 border-t border-gray-100">
              {isEbook ? (
                <div className="flex items-center gap-3 text-sm text-gray-600">
                  <Mail className="w-4 h-4 text-brand-green flex-shrink-0" />
                  <span>{t('ebook_instant_delivery')}</span>
                </div>
              ) : getFreeShippingThresholds(settings).pt > 0 && (
                <div className="flex items-center gap-3 text-sm text-gray-600">
                  <Truck className="w-4 h-4 text-brand-green flex-shrink-0" />
                  <span>{t('shipping_free', { amount: formatEuro(getFreeShippingThresholds(settings).pt, locale) })}</span>
                </div>
              )}
              <div className="flex items-center gap-3 text-sm text-gray-600">
                <Shield className="w-4 h-4 text-brand-green flex-shrink-0" />
                <span>{t('secure_payment')}</span>
              </div>
            </div>
            </>
            )}
          </div>
        </div>

        {/* Produtos relacionados */}
        {related.length > 0 && (
          <section className="mt-20">
            <h2 className="text-2xl font-bold text-brand-dark mb-8">{t('related_products')}</h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
              {related.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

/**
 * Debaixo do preço dos produtos físicos: preço por bola e guia (packs) e a
 * transferência / fatura com NIF que as escolas e clubes procuram.
 */
function ProductPriceNotes({ price, packSize, locale }: { price: number; packSize: number; locale: string }) {
  const t = useTranslations('packs');
  return (
    <div className="flex flex-col gap-1.5 -mt-3 mb-6 text-sm text-gray-600">
      {packSize > 0 && (
        <>
          <p className="font-semibold text-brand-dark">
            {t('per_ball', { price: formatEuro(pricePerBall(price, packSize), locale) })}
          </p>
          <p className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-brand-green flex-shrink-0" /> {t('guide_included')}
          </p>
        </>
      )}
      <p className="flex items-center gap-2">
        <Landmark className="w-4 h-4 text-brand-green flex-shrink-0" /> {t('payment_invoice')}
      </p>
    </div>
  );
}

/** "⭐ 5,0 · 13 avaliações no Google" (dados reais do Perfil da Empresa; escondido sem dados). */
function ProductGoogleRating({ locale }: { locale: string }) {
  const t = useTranslations('shop');
  const rating: GoogleRating | null = useGoogleRating(locale);
  if (!rating) return null;
  const value = rating.rating.toLocaleString(locale === 'en' ? 'en-GB' : 'pt-PT', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const content = (
    <>
      <Star className="w-4 h-4 fill-amber-400 text-amber-400" aria-hidden="true" />
      {t('google_rating', { rating: value, count: rating.total })}
    </>
  );
  const className = 'inline-flex items-center gap-1.5 text-sm text-gray-600';
  return rating.mapsUrl ? (
    <a href={rating.mapsUrl} target="_blank" rel="noopener noreferrer" className={`${className} hover:text-brand-primary`}>
      {content}
    </a>
  ) : (
    <span className={className}>{content}</span>
  );
}
