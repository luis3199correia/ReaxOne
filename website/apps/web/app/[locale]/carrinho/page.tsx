'use client';

import { useTranslations, useLocale } from 'next-intl';
import { formatPrice } from '@/lib/money';
import { Link } from '@/i18n/navigation';
import Image from 'next/image';
import { useCartStore } from '@/store/cart';
import GiftPromotionHint from '@/components/shop/GiftPromotionHint';
import PackColorsNote from '@/components/shop/PackColorsNote';
import { lineKey } from '@/store/cart.rules';

export default function CartPage() {
  const t = useTranslations('cart');
  const locale = useLocale();
  const tCommon = useTranslations('common');
  const { items, removeItem, updateQuantity, total, ready } = useCartStore();

  // Os preços vêm do catálogo: esperar por eles em vez de mostrar valores a zero
  if (!ready) {
    return (
      <div className="max-w-7xl mx-auto px-6 py-24 text-center text-gray-500">{tCommon('loading')}</div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-7xl mx-auto px-6 py-24 text-center">
        <p className="text-xl text-gray-500 mb-8">{t('empty')}</p>
        <Link href="/loja" className="btn-primary">
          {t('continue_shopping')}
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-6 py-12">
      <h1 className="text-3xl font-bold text-brand-dark mb-8">{t('title')}</h1>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
        {/* Cart items */}
        <div className="lg:col-span-2 space-y-4">
          {items.map((item) => (
            <div key={lineKey(item)} className="card p-4 flex flex-col sm:flex-row gap-4">
              <div className="relative w-24 h-24 bg-gray-100 rounded-lg flex-shrink-0 overflow-hidden">
                <Image
                  src={item.image ?? '/images/placeholder.png'}
                  alt={item.name}
                  fill
                  className="object-cover"
                  sizes="96px"
                />
              </div>
              <div className="flex-1">
                <h3 className="font-semibold">{item.name}</h3>
                {item.size && (
                  <p className="text-sm text-gray-500">
                    {t('size')}: {item.size}
                  </p>
                )}
                <PackColorsNote packSize={item.packSize} packColors={item.packColors} packComponents={item.packComponents} className="mt-0.5" />
                <p className="text-brand-primary font-bold mt-1">
                  {formatPrice(item.price * item.quantity, locale)}
                </p>
              </div>
              <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between gap-2">
                <button
                  onClick={() => removeItem(item.id, item.size, item.packColors)}
                  className="text-gray-400 hover:text-red-500 text-sm whitespace-nowrap shrink-0"
                >
                  {t('remove')}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => updateQuantity(item.id, item.size, item.quantity - 1, item.packColors)}
                    className="border rounded w-8 h-8 flex items-center justify-center shrink-0"
                  >
                    -
                  </button>
                  <span>{item.quantity}</span>
                  <button
                    onClick={() => updateQuantity(item.id, item.size, item.quantity + 1, item.packColors)}
                    className="border rounded w-8 h-8 flex items-center justify-center shrink-0"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Order summary */}
        <div className="card p-6 h-fit">
          <GiftPromotionHint items={items} />
          <div className="flex justify-between mb-3">
            <span>{t('subtotal')}</span>
            <span>{formatPrice(total, locale)}</span>
          </div>
          <div className="flex justify-between mb-4 pb-4 border-b">
            <span>{t('shipping')}</span>
            <span className="text-brand-green">A calcular</span>
          </div>
          <div className="flex justify-between font-bold text-lg mb-6">
            <span>{t('total')}</span>
            <span>{formatPrice(total, locale)}</span>
          </div>
          <Link href="/checkout" className="btn-primary w-full text-center block">
            {t('checkout')}
          </Link>
        </div>
      </div>
    </div>
  );
}
