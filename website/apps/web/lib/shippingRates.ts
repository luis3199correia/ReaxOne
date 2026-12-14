// Portes: as opções e os preços vêm da Batch (POST /shipping/options na API, que chama
// dispatch/availability e soma o IVA). Aqui ficam só as zonas (países e portes grátis).
// A API recalcula os portes ao criar a encomenda (apps/api/src/orders/shipping-rates.ts).

export type ShippingZone =
  | 'PT_CONTINENTAL'
  | 'PT_ILHAS'
  | 'ES_CONTINENTAL'
  | 'ES_ILHAS'
  | 'ZONA2'
  | 'ZONA3'
  | 'BLOCKED';

/** Opção de envio da Batch, como vem da API (preço com IVA, sem portes grátis). */
export interface ShippingOption {
  id: string;            // service_code da Batch (ex.: BL-14, BL-12-8810769)
  name: string;          // service_name da Batch
  price: number;         // com IVA
  isPickupPoint: boolean;
}

// Subtotais (configurados no backoffice) a partir dos quais os portes são grátis; 0 desativa
export interface FreeShippingThresholds {
  pt: number; // Portugal Continental
  es: number; // Espanha (continental, Baleares e Canárias)
  eu: number; // Restantes países da UE
}

// Açores e Madeira não têm portes grátis
export function freeShippingThresholdFor(zone: ShippingZone, thresholds: FreeShippingThresholds): number {
  switch (zone) {
    case 'PT_CONTINENTAL': return thresholds.pt;
    case 'ES_CONTINENTAL':
    case 'ES_ILHAS': return thresholds.es;
    case 'ZONA2':
    case 'ZONA3': return thresholds.eu;
    default: return 0;
  }
}

/** Aplica os portes grátis da zona (o subtotal conta antes do desconto, como na API). */
export function applyFreeShipping(
  options: ShippingOption[],
  zone: ShippingZone,
  subtotal: number,
  thresholds: FreeShippingThresholds,
): ShippingOption[] {
  const freeAbove = freeShippingThresholdFor(zone, thresholds);
  if (freeAbove > 0 && subtotal >= freeAbove) return options.map((o) => ({ ...o, price: 0 }));
  return options;
}

// Países por zona
const ZONA2 = new Set(['AT', 'BE', 'CZ', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LT', 'NL', 'SI', 'SK']);
const ZONA3 = new Set(['DK', 'EE', 'FI', 'LV', 'MT', 'PL', 'SE']);

// Canárias (35xxx, 38xxx): sem envios. Manter igual a apps/api/src/orders/shipping-rates.ts
const CANARY_PREFIXES = new Set(['35', '38']);

export function isCanaryIslands(country: string, zip: string): boolean {
  return country === 'ES' && CANARY_PREFIXES.has((zip ?? '').replace(/\D/g, '').slice(0, 2));
}

export function detectZone(country: string, zip: string): ShippingZone {
  const clean = zip.replace(/\D/g, '');
  if (isCanaryIslands(country, zip)) return 'BLOCKED';

  if (country === 'PT') {
    // Açores e Madeira: códigos postais começam por 9
    return clean.startsWith('9') ? 'PT_ILHAS' : 'PT_CONTINENTAL';
  }

  if (country === 'ES') {
    const prefix = clean.slice(0, 2);
    // Baleares: 07xxx (as Canárias ficam bloqueadas acima)
    return prefix === '07' ? 'ES_ILHAS' : 'ES_CONTINENTAL';
  }

  if (ZONA2.has(country)) return 'ZONA2';
  if (ZONA3.has(country)) return 'ZONA3';

  return 'BLOCKED';
}

// Países para onde enviamos: Portugal e Espanha primeiro, depois o resto da Europa
// (os nomes vêm de lib/countries.ts; os nomes das zonas de messages/*.json, checkout.zone_*)
export const SHIPPING_MAIN_COUNTRIES: readonly string[] = ['PT', 'ES'];
export const SHIPPING_OTHER_COUNTRIES: readonly string[] = [...ZONA2, ...ZONA3];
