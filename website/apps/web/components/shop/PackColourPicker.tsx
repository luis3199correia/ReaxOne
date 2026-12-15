'use client';

import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { Shuffle } from 'lucide-react';
import { PackColor, PackComponent, packColourName, packColorsTotal } from '@/lib/packs';

interface Props {
  packSize: number;
  components: PackComponent[];
  value: PackColor[];
  onChange: (colors: PackColor[]) => void;
  /** Repõe a repartição sortida. */
  onReset: () => void;
  disabled?: boolean;
}

const STEPPER_CLASS =
  'border-2 border-gray-300 rounded-lg w-9 h-9 flex items-center justify-center text-lg font-medium hover:border-brand-primary transition-colors disabled:opacity-40 disabled:hover:border-gray-300';

function quantityOf(value: PackColor[], id: string): number {
  return value.find((c) => c.productId === id)?.quantity ?? 0;
}

function withQuantity(value: PackColor[], components: PackComponent[], id: string, quantity: number): PackColor[] {
  // Uma entrada por cor, pela ordem do pack
  return components.map((c) => ({
    productId: c.id,
    quantity: c.id === id ? quantity : quantityOf(value, c.id),
  }));
}

/** Escolha das cores de UM pack: uma linha por cor, com −/+ e contador "12 de 12 bolas". */
export default function PackColourPicker({ packSize, components, value, onChange, onReset, disabled }: Props) {
  const t = useTranslations('packs');
  const locale = useLocale();
  const total = packColorsTotal(value);
  const complete = total === packSize;

  if (components.length === 0) {
    return <p className="text-sm text-gray-500 mb-6">{t('no_colours')}</p>;
  }

  return (
    <fieldset className="mb-6" disabled={disabled}>
      <div className="flex items-center justify-between gap-3 mb-1">
        <legend className="text-sm font-semibold text-brand-dark">{t('colours_title')}</legend>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-muted hover:text-brand-primary transition-colors"
        >
          <Shuffle className="w-4 h-4" /> {t('assorted')}
        </button>
      </div>
      <p className="text-xs text-gray-500 mb-3">{t('colours_hint', { size: packSize })}</p>

      <ul className="divide-y divide-gray-100 border border-gray-200 rounded-xl">
        {components.map((c) => {
          const name = packColourName(c, locale);
          const quantity = quantityOf(value, c.id);
          const soldOut = c.stock <= 0;
          return (
            <li key={c.id} className="flex items-center gap-3 px-3 py-2">
              <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-brand-light flex-shrink-0">
                {c.images?.[0] && <Image src={c.images[0]} alt="" fill className="object-cover" sizes="40px" />}
              </div>
              <span className="flex-1 min-w-0 text-sm font-medium text-brand-dark truncate">
                {name}
                {soldOut && <span className="ml-2 text-xs font-normal text-red-500">{t('colour_sold_out')}</span>}
              </span>
              <button
                type="button"
                onClick={() => onChange(withQuantity(value, components, c.id, quantity - 1))}
                disabled={quantity <= 0}
                className={STEPPER_CLASS}
                aria-label={t('decrease', { colour: name })}
              >
                −
              </button>
              <span className="w-7 text-center font-bold tabular-nums" aria-live="polite">{quantity}</span>
              <button
                type="button"
                onClick={() => onChange(withQuantity(value, components, c.id, quantity + 1))}
                disabled={total >= packSize || quantity >= c.stock}
                className={STEPPER_CLASS}
                aria-label={t('increase', { colour: name })}
              >
                +
              </button>
            </li>
          );
        })}
      </ul>

      <p className={`mt-2 text-sm font-semibold ${complete ? 'text-brand-dark' : 'text-brand-primary'}`} aria-live="polite">
        {t('counter', { count: total, size: packSize })}
        {!complete && <span className="font-normal text-gray-500"> · {t('missing', { count: packSize - total })}</span>}
      </p>
    </fieldset>
  );
}
