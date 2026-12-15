/**
 * Formatação de valores em euros, no formato do idioma:
 * PT "109,80 €", EN "€109.80". Usar sempre isto em vez de `€${x.toFixed(2)}`.
 */

function euroFormatter(locale: string, fractionDigits: { min: number; max: number }) {
  return new Intl.NumberFormat(locale === 'en' ? 'en-IE' : 'pt-PT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: fractionDigits.min,
    maximumFractionDigits: fractionDigits.max,
  });
}

/** Preço com cêntimos sempre visíveis (preços de produtos, carrinho, totais): "35,00 €". */
export function formatPrice(value: number, locale: string): string {
  return euroFormatter(locale, { min: 2, max: 2 }).format(value);
}

/** Valor compacto, sem cêntimos quando é redondo (limiares, poupanças): "35 €", "9,15 €". */
export function formatEuro(value: number, locale: string): string {
  const min = Number.isInteger(value) ? 0 : 2;
  return euroFormatter(locale, { min, max: 2 }).format(value);
}
