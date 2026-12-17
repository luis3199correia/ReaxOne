'use client';

import { Minus, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface QuantityStepperProps {
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
}

/** Seletor compacto (− 1 +) usado nos cartões de produto. */
export default function QuantityStepper({ value, min = 1, max, onChange }: QuantityStepperProps) {
  const t = useTranslations('shop');
  const buttonClass =
    'w-8 h-full flex items-center justify-center text-brand-muted hover:bg-brand-light hover:text-brand-dark transition-colors disabled:opacity-40 disabled:hover:bg-transparent';

  return (
    <div className="flex items-center h-[38px] shrink-0 rounded-lg border border-gray-200">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label={t('decrease_qty')}
        className={`${buttonClass} rounded-l-lg`}
      >
        <Minus className="w-3.5 h-3.5" strokeWidth={2.25} />
      </button>
      <span className="min-w-6 text-center text-sm font-semibold text-brand-dark" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label={t('increase_qty')}
        className={`${buttonClass} rounded-r-lg`}
      >
        <Plus className="w-3.5 h-3.5" strokeWidth={2.25} />
      </button>
    </div>
  );
}
