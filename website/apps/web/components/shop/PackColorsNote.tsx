'use client';

import { useLocale, useTranslations } from 'next-intl';
import { PackColor, PackComponent, assortedPackColors, packColorsLabel } from '@/lib/packs';

interface Props {
  /** Só se mostra para packs (com `packSize`). */
  packSize?: number;
  packColors?: PackColor[];
  packComponents?: PackComponent[];
  className?: string;
}

/** Cores de um pack numa linha do carrinho/checkout: "4× Vermelha, 4× Verde, 4× Azul". */
export default function PackColorsNote({ packSize, packColors, packComponents, className = '' }: Props) {
  const t = useTranslations('packs');
  const locale = useLocale();
  if (!packSize) return null;

  // Sem escolha o pack vai sortido: mostra-se a repartição que a loja vai fazer
  const colors = packColors && packColors.length > 0
    ? packColors
    : assortedPackColors(packSize, packComponents ?? []);
  const label = colors.length > 0 ? packColorsLabel(colors, packComponents, locale) : t('assorted_label');

  return <p className={`text-xs text-gray-500 ${className}`}>{label}</p>;
}
