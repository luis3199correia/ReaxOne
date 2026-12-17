// Levantamento em mão — sem portes, mediante marcação prévia por WhatsApp.
// A API usa os mesmos valores em apps/api/src/orders/pickup.ts — manter em sincronia.
export const PICKUP_METHOD_ID = 'pickup';
export const PICKUP_PLACE = 'Clube SpinPadel';
export const PICKUP_ADDRESS = 'Praça Clube, 2635-453 Rio de Mouro';
export const PICKUP_MAPS_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`SpinPadel, ${PICKUP_ADDRESS}`)}`;

// Mensagem por defeito para combinar o levantamento com o cliente. O texto é configurável no
// backoffice (Configurações → WhatsApp do levantamento) e aceita estes campos automáticos:
//   {nome} primeiro nome · {saudacao} bom dia / boa tarde / boa noite · {produtos} itens · {ref} referência
export const DEFAULT_PICKUP_WHATSAPP_MESSAGE = [
  'Olá {nome}, {saudacao}! 👋',
  'Sou o João, da ReaxOne®. Obrigado pela tua encomenda: {produtos} (ref. #{ref}) 🦈',
  '',
  'Escolheste levantamento, por isso vamos combinar a entrega. Posso entregar no Spin Padel, em Fitares. Que dia e hora te dão mais jeito?',
  '',
  'Qualquer dúvida, diz.',
  'João · ReaxOne®',
].join('\n');
export const PICKUP_WHATSAPP_MESSAGE_MAX_LENGTH = 1000;

const LISBON_TIMEZONE = 'Europe/Lisbon';
const MORNING_END_HOUR = 12;
const AFTERNOON_END_HOUR = 20;

export type PickupMessageItem = { name: string; quantity: number; isGift?: boolean | null };

function greetingFor(date: Date): string {
  const hour = Number(new Intl.DateTimeFormat('pt-PT', { hour: 'numeric', hourCycle: 'h23', timeZone: LISBON_TIMEZONE }).format(date));
  if (hour < MORNING_END_HOUR) return 'bom dia';
  if (hour < AFTERNOON_END_HOUR) return 'boa tarde';
  return 'boa noite';
}

// "Bola de Reação ReaxOne – Rosa Choque" → "bola de reação Rosa Choque"
function friendlyItemName(name: string, quantity: number): string {
  const [kind, ...variant] = name.replace(/\s*ReaxOne®?\s*/g, ' ').split(/\s+[–—-]\s+/);
  const words = kind.trim().split(/\s+/);
  const first = words[0] ?? '';
  words[0] = quantity > 1 && !/s$/i.test(first) ? `${first}s` : first;
  const type = variant.length > 0 ? words.join(' ').toLowerCase() : words.join(' ').replace(/^./, (c) => c.toLowerCase());
  return [type, ...variant.map((v) => v.trim())].join(' ').replace(/\s+/g, ' ').trim();
}

function describeItems(items: PickupMessageItem[]): string {
  const lines = items.filter((i) => !i.isGift).map((i) => `${i.quantity} ${friendlyItemName(i.name, i.quantity)}`);
  if (lines.length <= 1) return lines[0] ?? '';
  return `${lines.slice(0, -1).join(', ')} e ${lines[lines.length - 1]}`;
}

/** Preenche os campos {nome}, {saudacao}, {produtos} e {ref}; texto vazio usa a mensagem por defeito. */
export function pickupWhatsappMessage(
  firstName: string,
  orderRef: string,
  items: PickupMessageItem[],
  template: string = DEFAULT_PICKUP_WHATSAPP_MESSAGE,
  now: Date = new Date(),
): string {
  const values: Record<string, string> = {
    nome: firstName.trim(),
    saudacao: greetingFor(now),
    produtos: describeItems(items),
    ref: orderRef,
  };
  const text = template.trim() ? template : DEFAULT_PICKUP_WHATSAPP_MESSAGE;
  return text.replace(/\{(nome|sauda[cç][aã]o|produtos|ref)\}/gi, (_, key: string) =>
    values[key.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')]);
}

// Link wa.me para contactar o cliente; números PT de 9 dígitos ganham o indicativo 351
export function customerWhatsappUrl(phone: string, text?: string): string | null {
  let digits = (phone ?? '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 9 && digits.startsWith('9')) digits = `351${digits}`;
  if (digits.length < 9) return null;
  return text ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : `https://wa.me/${digits}`;
}
