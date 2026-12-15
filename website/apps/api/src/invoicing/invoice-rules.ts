/**
 * Regras puras (sem IO) para emitir a fatura de uma encomenda no Facturalusa.
 * Os preços da loja já incluem IVA, por isso a venda vai com "IVA incluído".
 */

import { formatPrice } from '../common/money';

export const GENERIC_VAT_NUMBER = '999999990';
export const GENERIC_CUSTOMER_NAME = 'Consumidor final';
export const DOCUMENT_TYPE = 'Factura Recibo';
export const VAT_TYPE = 'IVA incluído';
export const VAT_RATE = 23;
export const EBOOK_VAT_RATE = 6; // livros (incluindo em formato eletrónico): taxa reduzida
export const EXTERNAL_REFERENCE_PREFIX = 'REAXONE-';
export const SHIPPING_ARTICLE = { reference: 'PORTES', description: 'Portes de envio', type: 'Serviços' } as const;
export const PRODUCT_ARTICLE_TYPE = 'Mercadorias';
export const ARTICLE_UNIT = 'uni';

const TOTAL_TOLERANCE = 0.01;
const DISCOUNT_DECIMALS = 6;
const DETAILS_MAX_LENGTH = 255;
const ARTICLE_REFERENCE_MAX_LENGTH = 60;  // limites SAF-T (changelog 2026-10-18)
const ARTICLE_DESCRIPTION_MAX_LENGTH = 200;
const CUSTOMER_NAME_MAX_LENGTH = 200;
const LISBON_TIME_ZONE = 'Europe/Lisbon';

export type InvoiceStatus = 'ISSUED' | 'DRAFT' | 'FAILED';
export type CustomerType = 'Particular' | 'Empresarial';

export interface InvoiceOrderLine {
  productId: string;
  name: string;
  price: number;      // unitário, com IVA
  quantity: number;
  size: string | null;
  isGift: boolean;
  isEbook?: boolean;  // IVA a 6%
}

export interface InvoiceOrder {
  id: string;
  totalAmount: number;
  email: string;
  firstName: string;
  lastName: string;
  street: string;
  city: string;
  postalCode: string;
  country: string;
  wantsInvoice: boolean;
  nif: string | null;
  companyName: string | null;
  shippingCost: number;
  discountAmount: number;
  items: InvoiceOrderLine[];
}

export type CustomerSpec =
  | { kind: 'generic' }
  | { kind: 'nif'; vatNumber: string; name: string; type: CustomerType };

export interface SaleItem {
  id: number;
  price: number;
  quantity: number;
  vat: number;
  discount?: number;
  details?: string;
}

export interface SalePayload {
  issue_date: string;
  document_type: string;
  serie?: string;
  customer: number;
  vat_number?: string;
  address?: string;
  city?: string;
  postal_code?: string;
  country?: string;
  vat_type: string;
  items: SaleItem[];
  status: 'Rascunho' | 'Terminado';
  external_reference: string;
  force_send_email: boolean;
}

export interface InvoiceSettingsInput {
  draft: boolean;
  series: string; // '' = série por omissão
}

/**
 * Taxa de IVA do produto: 6% nos ebooks, 23% nos restantes. Igual para todos os
 * particulares, em Portugal, na UE ou fora da UE (indicação do contabilista).
 */
export function vatRateFor(isEbook: boolean | undefined): number {
  return isEbook ? EBOOK_VAT_RATE : VAT_RATE;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** NIF sem espaços nem prefixo "PT". */
export function normalizeVatNumber(raw: string | null | undefined): string {
  return (raw ?? '').replace(/\s+/g, '').replace(/^PT/i, '');
}

/** Fatura com NIF só quando o cliente a pediu; caso contrário vai para o consumidor final. */
export function selectCustomer(order: InvoiceOrder): CustomerSpec {
  const vatNumber = normalizeVatNumber(order.nif);
  if (!order.wantsInvoice || !vatNumber || vatNumber === GENERIC_VAT_NUMBER) return { kind: 'generic' };
  const company = order.companyName?.trim() ?? '';
  const name = (company || `${order.firstName} ${order.lastName}`.trim()).slice(0, CUSTOMER_NAME_MAX_LENGTH);
  return { kind: 'nif', vatNumber, name, type: company ? 'Empresarial' : 'Particular' };
}

/** Morada para o Facturalusa, sem os campos vazios (compras só de ebooks não pedem morada). */
function addressFields(order: InvoiceOrder) {
  return {
    ...(order.street?.trim() ? { address: order.street } : {}),
    ...(order.city?.trim() ? { city: order.city } : {}),
    ...(order.postalCode?.trim() ? { postal_code: order.postalCode } : {}),
  };
}

export function buildCustomerPayload(spec: Extract<CustomerSpec, { kind: 'nif' }>, order: InvoiceOrder) {
  return {
    name:        spec.name,
    vat_number:  spec.vatNumber,
    type:        spec.type,
    vat_type:    VAT_TYPE,
    country:     order.country,
    ...addressFields(order),
    email:       order.email,
  };
}

export function genericCustomerPayload() {
  return { name: GENERIC_CUSTOMER_NAME, vat_number: GENERIC_VAT_NUMBER, type: 'Particular' as CustomerType, vat_type: VAT_TYPE, country: 'PT' };
}

export interface ArticlePrice {
  id: string;       // ID da tabela de preços
  price: number;
  discount: number;
}

export interface ArticleProduct {
  slug: string;
  name: string;
  price?: number;   // com IVA, como na loja
  facturalusaCategoryId?: number | null;
  isEbook?: boolean; // IVA a 6%
}

/** Preço do artigo na tabela de preços (sem IVA), ou null se não houver tabela/preço. */
export function articlePrices(
  price: number | undefined, priceTableId: number | null | undefined, vatRate = VAT_RATE,
): ArticlePrice[] | null {
  if (!priceTableId || !isValidPrice(price)) return null;
  return [{ id: String(priceTableId), price: priceWithoutVat(price, vatRate), discount: 0 }];
}

function isValidPrice(price: number | undefined): price is number {
  return price !== undefined && Number.isFinite(price) && price >= 0;
}

/** Preço da loja (com IVA) sem IVA, para a tabela de preços e o preço de custo do artigo. */
export function priceWithoutVat(price: number, vatRate = VAT_RATE): number {
  return round2(price / (1 + vatRate / 100));
}

export function productArticlePayload(product: ArticleProduct, priceTableId?: number | null) {
  const vatRate = vatRateFor(product.isEbook);
  const prices = articlePrices(product.price, priceTableId, vatRate);
  const costPrice = isValidPrice(product.price) ? priceWithoutVat(product.price, vatRate) : null;
  return {
    reference:   articleReference(product.slug),
    description: product.name.slice(0, ARTICLE_DESCRIPTION_MAX_LENGTH),
    unit:        ARTICLE_UNIT,
    vat:         vatRate,
    type:        PRODUCT_ARTICLE_TYPE,
    ...(product.facturalusaCategoryId ? { category: product.facturalusaCategoryId } : {}),
    ...(prices ? { prices } : {}),
    ...(costPrice !== null ? { cost_price: costPrice } : {}),
  };
}

export function shippingArticlePayload() {
  return {
    reference:   SHIPPING_ARTICLE.reference,
    description: SHIPPING_ARTICLE.description,
    unit:        ARTICLE_UNIT,
    vat:         VAT_RATE,
    type:        SHIPPING_ARTICLE.type,
  };
}

export function articleReference(slug: string): string {
  return slug.slice(0, ARTICLE_REFERENCE_MAX_LENGTH);
}

export function externalReference(orderId: string): string {
  return `${EXTERNAL_REFERENCE_PREFIX}${orderId}`;
}

/** Data (AAAA-MM-DD) no fuso de Lisboa. */
export function lisbonDate(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: LISBON_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

function paidItemsTotal(order: InvoiceOrder): number {
  return order.items.filter((i) => !i.isGift).reduce((acc, i) => acc + i.price * i.quantity, 0);
}

/**
 * O desconto da encomenda (em €) passa a uma percentagem igual em todas as
 * linhas pagas — os portes nunca têm desconto.
 */
export function discountPercent(order: InvoiceOrder): number {
  const itemsTotal = paidItemsTotal(order);
  if (order.discountAmount <= 0 || itemsTotal <= 0) return 0;
  const pct = Math.min(100, (order.discountAmount / itemsTotal) * 100);
  return Number(pct.toFixed(DISCOUNT_DECIMALS));
}

function lineDetails(line: InvoiceOrderLine): string | undefined {
  const parts = [line.size ? `Tamanho: ${line.size}` : null, line.isGift ? 'Oferta' : null].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ').slice(0, DETAILS_MAX_LENGTH) : undefined;
}

function buildLine(line: InvoiceOrderLine, articleId: number | undefined, discount: number): SaleItem {
  if (!articleId) throw new Error(`Falta o artigo do Facturalusa para "${line.name}".`);
  const details = lineDetails(line);
  return {
    id:       articleId,
    price:    line.isGift ? 0 : line.price,
    quantity: line.quantity,
    vat:      vatRateFor(line.isEbook),
    ...(!line.isGift && discount > 0 ? { discount } : {}),
    ...(details ? { details } : {}),
  };
}

function shippingLine(cost: number, articleId: number | null): SaleItem {
  if (!articleId) throw new Error('Falta o artigo do Facturalusa para os portes.');
  return { id: articleId, price: cost, quantity: 1, vat: VAT_RATE };
}

export function buildSalePayload(input: {
  order: InvoiceOrder;
  customerId: number;
  articleIds: Record<string, number>;
  shippingArticleId: number | null;
  settings: InvoiceSettingsInput;
  issueDate: string;
}): SalePayload {
  const { order, settings } = input;
  const discount = discountPercent(order);
  const productLines = order.items.map((line) => buildLine(line, input.articleIds[line.productId], discount));
  const lines = order.shippingCost > 0 ? [...productLines, shippingLine(order.shippingCost, input.shippingArticleId)] : productLines;

  const spec = selectCustomer(order);
  const series = settings.series.trim();
  // O email é enviado à parte (sendSaleEmail), para chegar também ao consumidor final
  return {
    issue_date:   input.issueDate,
    document_type: DOCUMENT_TYPE,
    ...(series ? { serie: series } : {}),
    customer:     input.customerId,
    ...(spec.kind === 'nif'
      ? { vat_number: spec.vatNumber, ...addressFields(order), country: order.country }
      : {}),
    vat_type:     VAT_TYPE,
    items:        lines,
    status:       settings.draft ? 'Rascunho' : 'Terminado',
    external_reference: externalReference(order.id),
    force_send_email: false,
  };
}

/** Total esperado da venda (preços com IVA incluído). */
export function expectedSaleTotal(payload: Pick<SalePayload, 'items'>): number {
  return round2(payload.items.reduce(
    (acc, i) => acc + i.price * i.quantity * (1 - (i.discount ?? 0) / 100),
    0,
  ));
}

export function totalsMatch(expected: number, actual: number): boolean {
  return Math.abs(round2(expected) - round2(actual)) <= TOTAL_TOLERANCE + 1e-9;
}

/** Motivo para não emitir (antes de qualquer pedido à API), ou null. */
export function invoiceBlocker(order: InvoiceOrder): string | null {
  if (order.totalAmount <= 0) return 'Encomenda com total 0 € — o Facturalusa não emite documentos sem valor.';
  const discount = discountPercent(order);
  const expected = round2(
    paidItemsTotal(order) * (1 - discount / 100) + Math.max(0, order.shippingCost),
  );
  if (!totalsMatch(expected, order.totalAmount)) {
    return `As linhas da fatura (${formatPrice(expected)}) não correspondem ao total da encomenda (${formatPrice(order.totalAmount)}).`;
  }
  return null;
}

/** Aviso guardado quando o Facturalusa devolve um total diferente do da encomenda. */
export function totalMismatchNote(saleTotal: number, orderTotal: number): string | null {
  if (totalsMatch(orderTotal, saleTotal)) return null;
  return `Total no Facturalusa (${formatPrice(saleTotal)}) diferente do da encomenda (${formatPrice(orderTotal)}).`;
}

/** Estado local a partir do estado devolvido pelo Facturalusa. */
export function invoiceStatusFromSale(status: unknown): InvoiceStatus {
  return status === 'Rascunho' ? 'DRAFT' : 'ISSUED';
}
