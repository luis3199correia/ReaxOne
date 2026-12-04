// Dados de contacto e morada da encomenda. Encomendas só de ebooks não têm entrega:
// pedem só nome, email, país (qualquer um) e NIF (opcional) — a morada só com fatura
// com NIF; o que não vem é guardado como texto vazio.

export interface ContactInput {
  phone?: string;
  street?: string;
  city?: string;
  postalCode?: string;
  country?: string;
  mbwayPhone?: string;
  wantsInvoice?: boolean;
  nif?: string;
}

export interface Contact {
  phone: string;
  street: string;
  city: string;
  postalCode: string;
  country: string; // ISO 3166-1 alfa-2, em maiúsculas
}

const DEFAULT_COUNTRY = 'PT';
const COUNTRY_CODE = /^[A-Z]{2}$/;

const clean = (value: string | undefined) => (value ?? '').trim();
const countryCode = (value: string | undefined) => clean(value).toUpperCase() || DEFAULT_COUNTRY;
const hasAddress = (input: ContactInput) => !!clean(input.street) && !!clean(input.city) && !!clean(input.postalCode);
const ADDRESS_REQUIRED = 'Preenche a morada, a localidade e o código postal.';

/** Mensagem de erro se faltar um dado obrigatório; null se estiver tudo. */
export function contactError(input: ContactInput & { paymentMethod: string }, isAllDigital: boolean): string | null {
  // Só ebooks aceitam qualquer país; com envio, o país ainda passa pelas zonas de envio
  if (!COUNTRY_CODE.test(countryCode(input.country))) return 'País inválido.';
  if (isAllDigital) {
    // MB WAY precisa sempre de um número para o pedido de pagamento
    if (input.paymentMethod === 'MBWAY' && !clean(input.mbwayPhone) && !clean(input.phone)) {
      return 'Indica o número de telemóvel para o pagamento MB WAY.';
    }
    // Fatura com NIF: a morada do cliente tem de constar da fatura
    if (input.wantsInvoice && clean(input.nif) && !hasAddress(input)) return ADDRESS_REQUIRED;
    return null;
  }
  if (!clean(input.phone)) return 'Indica o número de telemóvel.';
  if (!hasAddress(input)) return ADDRESS_REQUIRED;
  return null;
}

/** Valores a guardar (a BD guarda texto vazio quando não há morada). */
export function normalizeContact(input: ContactInput): Contact {
  return {
    phone:      clean(input.phone) || clean(input.mbwayPhone),
    street:     clean(input.street),
    city:       clean(input.city),
    postalCode: clean(input.postalCode),
    country:    countryCode(input.country),
  };
}
