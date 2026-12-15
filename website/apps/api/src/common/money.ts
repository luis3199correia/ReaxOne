/**
 * Valores em euros no formato PT, igual ao site: "109,80 €".
 * Para textos lidos por pessoas (emails, mensagens de erro). Valores enviados a
 * sistemas (Ifthenpay, Facturalusa, exportações) continuam com `toFixed(2)`.
 */
const EURO_PT = new Intl.NumberFormat('pt-PT', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatPrice(value: number): string {
  return EURO_PT.format(value);
}
