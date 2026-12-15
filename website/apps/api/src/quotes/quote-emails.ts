/**
 * Emails do pedido de orçamento: aviso à equipa e confirmação ao cliente.
 * Funções puras (o envio está no QuotesService). Todo o texto do cliente é escapado.
 */

export const QUOTE_REPLY_TIME = { pt: 'até 48 h', en: 'within 48 hours' } as const;

export interface QuoteEmailData {
  entityType: string;
  entityName: string;
  nif?: string | null;
  contactName: string;
  email: string;
  phone?: string | null;
  quantity: number;
  message?: string | null;
  handDelivery: boolean;
  locale: string;
}

export interface EmailContent {
  subject: string;
  html: string;
}

const ENTITY_LABELS: Record<string, string> = { SCHOOL: 'Escola', CLUB: 'Clube', OTHER: 'Outro' };

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Sem quebras de linha no assunto (evita injeção de cabeçalhos). */
function oneLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function layout(title: string, body: string): string {
  return `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
      <div style="background:#0F0F0F;padding:24px;border-radius:8px 8px 0 0;">
        <h1 style="color:#88C900;margin:0;font-size:20px;">${title}</h1>
      </div>
      <div style="background:#f9f9f9;padding:24px;border-radius:0 0 8px 8px;border:1px solid #e5e5e5;">${body}</div>
    </div>`;
}

function row(label: string, value: string): string {
  return `<tr><td style="padding:6px 0;color:#666;font-size:14px;width:170px;"><strong>${label}</strong></td><td style="padding:6px 0;font-size:14px;">${value}</td></tr>`;
}

export function quoteAdminEmail(q: QuoteEmailData): EmailContent {
  const type = ENTITY_LABELS[q.entityType] ?? q.entityType;
  const rows = [
    row('Tipo', escapeHtml(type)),
    row('Entidade', escapeHtml(q.entityName)),
    row('NIF', escapeHtml(q.nif || '—')),
    row('Contacto', escapeHtml(q.contactName)),
    row('Email', `<a href="mailto:${escapeHtml(q.email)}" style="color:#E8322A;">${escapeHtml(q.email)}</a>`),
    row('Telefone', escapeHtml(q.phone || '—')),
    row('Quantidade', `${q.quantity} bolas`),
    row('Entrega em mão + aula', q.handDelivery ? '<strong style="color:#E8322A;">Sim</strong>' : 'Não'),
    row('Idioma', escapeHtml(q.locale.toUpperCase())),
  ].join('');
  const message = q.message
    ? `<p style="color:#666;font-size:14px;margin:16px 0 8px;"><strong>Contexto:</strong></p>
       <p style="font-size:15px;line-height:1.6;white-space:pre-wrap;margin:0;">${escapeHtml(q.message)}</p>`
    : '';
  return {
    subject: oneLine(`[Orçamento] ${type} · ${q.entityName} · ${q.quantity} bolas${q.handDelivery ? ' · entrega em mão' : ''}`),
    html: layout('Novo pedido de orçamento', `<table style="width:100%;border-collapse:collapse;">${rows}</table>${message}`),
  };
}

export function quoteCustomerEmail(q: QuoteEmailData): EmailContent {
  const name = escapeHtml(q.contactName);
  const entity = escapeHtml(q.entityName);
  if (q.locale === 'en') {
    return {
      subject: 'We received your quote request — ReaxOne',
      html: layout('Quote request received', `
        <p style="font-size:15px;line-height:1.6;">Hi ${name},</p>
        <p style="font-size:15px;line-height:1.6;">Thank you for your request for <strong>${q.quantity} balls</strong> for ${entity}.
        We will send you a pro-forma invoice ${QUOTE_REPLY_TIME.en}.</p>
        <p style="font-size:15px;line-height:1.6;">You can pay by bank transfer and we issue an invoice with your tax number.</p>
        <p style="font-size:15px;line-height:1.6;">The ReaxOne team</p>`),
    };
  }
  return {
    subject: 'Recebemos o teu pedido de orçamento — ReaxOne',
    html: layout('Pedido de orçamento recebido', `
      <p style="font-size:15px;line-height:1.6;">Olá ${name},</p>
      <p style="font-size:15px;line-height:1.6;">Obrigado pelo pedido de <strong>${q.quantity} bolas</strong> para ${entity}.
      Enviamos-te a pró-forma ${QUOTE_REPLY_TIME.pt}.</p>
      <p style="font-size:15px;line-height:1.6;">Podes pagar por transferência bancária e emitimos fatura com NIF.</p>
      <p style="font-size:15px;line-height:1.6;">A equipa ReaxOne</p>`),
  };
}
