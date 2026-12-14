/**
 * Meta Pixel (Facebook/Instagram). Só é carregado com o consentimento de
 * publicidade ("ads") do aviso de cookies; sem ID configurado não faz nada.
 *
 * Eventos: PageView, ViewContent, AddToCart, InitiateCheckout, Purchase,
 * Lead (download de um guia gratuito) e Contact (clique no WhatsApp).
 */
import { readConsent } from './analytics';

// Pixel "ReaxOne Site". O ID é público (vai no HTML), tal como o do GTM; a variável só serve para o trocar.
export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() || '2123848218276544';

const CURRENCY = 'EUR';
const PIXEL_SCRIPT_SRC = 'https://connect.facebook.net/en_US/fbevents.js';

type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue?: unknown[][] };
type PixelWindow = Window & { fbq?: Fbq; _fbq?: Fbq };

let initialized = false;

function hasAdsConsent(): boolean {
  return readConsent()?.ads === true;
}

/** Snippet oficial do Pixel: cria a fila `fbq` e carrega o script uma única vez. */
function loadPixel(w: PixelWindow) {
  if (w.fbq) return;
  const fbq: Fbq = function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue!.push(args);
  } as Fbq;
  fbq.queue = [];
  Object.assign(fbq, { push: fbq, loaded: true, version: '2.0' });
  w.fbq = fbq;
  w._fbq = fbq;

  const script = document.createElement('script');
  script.async = true;
  script.src = PIXEL_SCRIPT_SRC;
  document.head.appendChild(script);
}

/** Inicia o Pixel se houver ID e consentimento. Devolve true se está pronto a enviar eventos. */
export function initMetaPixel(): boolean {
  if (typeof window === 'undefined' || !META_PIXEL_ID || !hasAdsConsent()) return false;
  if (initialized) return true;
  const w = window as PixelWindow;
  loadPixel(w);
  w.fbq!('consent', 'grant');
  w.fbq!('init', META_PIXEL_ID);
  initialized = true;
  return true;
}

/** Consentimento retirado: o Pixel deixa de enviar eventos nesta página. */
export function revokeMetaPixel() {
  const w = typeof window === 'undefined' ? null : (window as PixelWindow);
  w?.fbq?.('consent', 'revoke');
  initialized = false;
}

export function trackPixel(event: string, params?: Record<string, unknown>, eventId?: string) {
  if (!initMetaPixel()) return;
  const fbq = (window as PixelWindow).fbq!;
  if (eventId) fbq('track', event, params ?? {}, { eventID: eventId });
  else if (params) fbq('track', event, params);
  else fbq('track', event);
}

/* ─── Eventos da loja ───────────────────────────────────────────────────── */

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface PixelProduct {
  /** Slug do produto — o mesmo id do feed do catálogo. */
  slug: string;
  name: string;
  price: number;
}

export function pixelViewContent(p: PixelProduct) {
  trackPixel('ViewContent', {
    content_ids:  [p.slug],
    content_name: p.name,
    content_type: 'product',
    value:        round2(p.price),
    currency:     CURRENCY,
  });
}

export function pixelAddToCart(p: PixelProduct, quantity: number) {
  trackPixel('AddToCart', {
    content_ids:  [p.slug],
    content_name: p.name,
    content_type: 'product',
    contents:     [{ id: p.slug, quantity }],
    value:        round2(p.price * quantity),
    currency:     CURRENCY,
  });
}

export function pixelInitiateCheckout(lines: Array<{ slug: string; price: number; quantity: number }>) {
  const withSlug = lines.filter((l) => l.slug);
  trackPixel('InitiateCheckout', {
    content_ids:  withSlug.map((l) => l.slug),
    content_type: 'product',
    contents:     withSlug.map((l) => ({ id: l.slug, quantity: l.quantity })),
    num_items:    lines.reduce((sum, l) => sum + l.quantity, 0),
    value:        round2(lines.reduce((sum, l) => sum + l.price * l.quantity, 0)),
    currency:     CURRENCY,
  });
}

/** Compra com valor; o eventID (n.º da encomenda) evita contar a mesma compra duas vezes. */
export function pixelPurchase(input: {
  reference: string;
  value: number;
  items: Array<{ item_id: string; quantity: number }>;
}) {
  trackPixel('Purchase', {
    content_ids:  input.items.map((i) => i.item_id),
    content_type: 'product',
    contents:     input.items.map((i) => ({ id: i.item_id, quantity: i.quantity })),
    num_items:    input.items.reduce((sum, i) => sum + i.quantity, 0),
    value:        round2(input.value),
    currency:     CURRENCY,
  }, `purchase-${input.reference}`);
}

/** Escolas e clubes: download de um guia gratuito. */
export function pixelLead(guideName: string) {
  trackPixel('Lead', { content_name: guideName });
}

/** Clique num botão do WhatsApp. */
export function pixelContact(source: string) {
  trackPixel('Contact', { content_name: source });
}
