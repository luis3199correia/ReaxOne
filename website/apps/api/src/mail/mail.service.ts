import { Injectable, Logger } from '@nestjs/common';
import { Resend } from 'resend';
import { SettingsService, PublicSettings } from '../settings/settings.service';
import { PICKUP_ADDRESS, PICKUP_MAPS_URL, PICKUP_METHOD_ID, PICKUP_PLACE, customerWhatsappUrl, pickupWhatsappMessage } from '../orders/pickup';
import { GOOGLE_REVIEW_URL } from '../reviews/google-reviews';
import { formatPrice } from '../common/money';

const PAYMENT_LABELS: Record<string, string> = {
  MBWAY:         'MB Way',
  BANK_TRANSFER: 'Transferência Bancária',
  CASH:          'Pagamento em mão (no levantamento)',
  MULTIBANCO:    'Multibanco (entidade e referência)',
  CARD:          'Cartão',
  APPLE_PAY:     'Apple Pay',
  GOOGLE_PAY:    'Google Pay',
};

/** Referência Multibanco em blocos de 3 dígitos (ex.: 123 456 789). */
export function formatMbReference(reference: string): string {
  return reference.replace(/\D/g, '').replace(/(\d{3})(?=\d)/g, '$1 ');
}

// Bloco com a morada de levantamento e o aviso de marcação prévia
function pickupBlock(): string {
  return `<div style="background:#fff;border:1px solid #e5e5e5;border-radius:8px;padding:16px;margin:20px 0;">
    <p style="font-size:13px;color:#888;margin:0 0 8px;font-weight:bold;">LEVANTAMENTO</p>
    <p style="font-size:14px;color:#333;margin:0;line-height:1.8;">
      <strong>${PICKUP_PLACE}</strong><br>
      ${PICKUP_ADDRESS} · <a href="${PICKUP_MAPS_URL}" style="color:#E8322A;">ver no mapa</a><br><br>
      <strong>O levantamento é feito apenas mediante marcação.</strong> Vamos contactar-te por WhatsApp, para o número indicado na encomenda, para combinarmos o dia e a hora. Por favor, não te desloques ao clube sem marcação.
    </p>
  </div>`;
}

type MailItem = { name: string; quantity: number; price: number; size?: string | null; isGift?: boolean | null };

/** Escapa valores vindos do cliente (nome, morada…) antes de entrarem no HTML. */
function esc(value: unknown): string {
  return value === null || value === undefined ? '' : escapeHtml(String(value));
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Linha de produto da tabela de itens; as ofertas aparecem como "Oferta". */
function itemRow(i: MailItem): string {
  const total = i.isGift
    ? '<span style="color:#16A34A;font-weight:bold;">Oferta</span>'
    : formatPrice(i.price * i.quantity);
  return `<tr>
        <td style="padding:6px 8px;border-bottom:1px solid #eee;">${i.isGift ? '🎁 ' : ''}${esc(i.name)}${i.size ? ` (${esc(i.size)})` : ''}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:center;">${i.quantity}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right;">${total}</td>
      </tr>`;
}

/** Bloco com as notas escritas pelo cliente (vazio sem notas). */
function notesBlock(notes?: string | null): string {
  if (!notes) return '';
  return `<div style="background:#fff;border:1px solid #e5e5e5;border-radius:8px;padding:16px;margin:20px 0;">
    <p style="font-size:13px;color:#888;margin:0 0 8px;font-weight:bold;">NOTAS DA ENCOMENDA</p>
    <p style="font-size:14px;color:#333;margin:0;line-height:1.6;white-space:pre-wrap;">${escapeHtml(notes)}</p>
  </div>`;
}

/** Botão "Avalie-nos no Google" (Perfil da Empresa). */
function googleReviewBlock(): string {
  return `<div style="text-align:center;margin:24px 0;">
    <a href="${GOOGLE_REVIEW_URL}" target="_blank" rel="noopener noreferrer"
       style="display:inline-block;background:#0F0F0F;color:#ffffff;text-decoration:none;font-size:14px;font-weight:bold;padding:12px 24px;border-radius:999px;">
      ⭐ Avalie-nos no Google
    </a>
  </div>`;
}

/** Linha "Desconto" para a tabela de itens dos emails (vazia sem desconto). */
function discountRow(order: { discountCode?: string | null; discountAmount?: number | null }): string {
  if (!order.discountCode || !order.discountAmount) return '';
  return `<tr>
                <td colspan="2" style="padding:6px 8px;text-align:right;color:#16A34A;">Desconto (${esc(order.discountCode)}):</td>
                <td style="padding:6px 8px;text-align:right;color:#16A34A;">−${formatPrice(order.discountAmount)}</td>
              </tr>`;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private resend: Resend;

  constructor(private settingsService: SettingsService) {
    this.resend = new Resend(process.env.RESEND_API_KEY || process.env.SMTP_PASS);
  }

  private get from(): string {
    const addr = process.env.SMTP_FROM || process.env.CONTACT_EMAIL || 'noreply@reaxone.com';
    return `ReaxOne <${addr}>`;
  }

  private contactBlock(settings: PublicSettings): string {
    return `
      <div style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:8px;padding:16px;margin:20px 0;">
        <p style="font-size:13px;color:#0369a1;margin:0 0 8px;font-weight:bold;">PRECISAS DE AJUDA?</p>
        <p style="font-size:13px;color:#333;margin:0;line-height:1.8;">
          📧 Email: <a href="mailto:${settings.contactEmail}" style="color:#E8322A;">${settings.contactEmail}</a>
          ${settings.whatsappEnabled ? `<br>💬 WhatsApp: <a href="https://wa.me/${settings.whatsappNumber}" style="color:#E8322A;">+${settings.whatsappNumber}</a>` : ''}
        </p>
      </div>`;
  }

  private footer(): string {
    return `
      <hr style="border:none;border-top:1px solid #e5e5e5;margin:20px 0;" />
      <p style="font-size:13px;color:#888;margin:0;">
        Performance Primeiro. Sempre.<br><strong>Equipa ReaxOne</strong>
      </p>`;
  }

  // ─── Ebook delivery ───────────────────────────────────────────────────────

  async sendEbookDelivery(
    to: string,
    firstName: string,
    orderId: string,
    titles: string[],
    attachments: Array<{ filename: string; content: Buffer }>,
  ): Promise<void> {
    const shortId = orderId.slice(-8).toUpperCase();
    const settings = await this.settingsService.getPublicSettings();

    const ebookListHtml = titles.map((title) => `<li>${esc(title)}</li>`).join('');

    const { error } = await this.resend.emails.send({
      from:    this.from,
      to:      [to],
      subject: `O teu ebook ReaxOne está aqui! 📚`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
          <div style="background:#0F0F0F;padding:24px;border-radius:8px 8px 0 0;">
            <h1 style="color:#88C900;margin:0;font-size:22px;">O teu ebook está pronto!</h1>
          </div>
          <div style="background:#f9f9f9;padding:24px;border-radius:0 0 8px 8px;border:1px solid #e5e5e5;">
            <p style="font-size:15px;line-height:1.6;">Olá <strong>${esc(firstName)}</strong>,</p>
            <p style="font-size:15px;line-height:1.6;">
              O pagamento da tua encomenda <strong>#${shortId}</strong> foi confirmado.
              Encontras em anexo o(s) teu(s) ebook(s):
            </p>
            <ul style="font-size:15px;line-height:1.8;color:#333;">${ebookListHtml}</ul>
            <p style="font-size:14px;color:#555;line-height:1.6;">
              Guarda o ficheiro PDF num lugar seguro — podes lê-lo no teu telemóvel, tablet ou computador.
            </p>
            ${this.contactBlock(settings)}
            ${this.footer()}
          </div>
        </div>`,
      attachments,
    });

    if (error) throw new Error(JSON.stringify(error));
    this.logger.log(`Ebook(s) enviado(s) para ${to} (encomenda ${orderId})`);
  }

  // ─── Confirmação de encomenda ao cliente ──────────────────────────────────

  async sendOrderConfirmation(order: {
    id: string;
    firstName: string;
    email: string;
    totalAmount: number;
    paymentMethod: string;
    shippingMethod?: string | null;
    street: string;
    city: string;
    postalCode: string;
    country: string;
    wantsInvoice?: boolean | null;
    nif?: string | null;
    companyName?: string | null;
    discountCode?: string | null;
    discountAmount?: number | null;
    notes?: string | null;
    items: MailItem[];
    // Referência Multibanco gerada pela IfthenPay
    multibanco?: { entity: string; reference: string; expiresAt: Date | null } | null;
  }): Promise<void> {
    const shortId    = order.id.slice(-8).toUpperCase();
    const settings   = await this.settingsService.getPublicSettings();
    const mbwayPhone = process.env.MBWAY_PHONE ?? '';

    const isPickup = order.shippingMethod === PICKUP_METHOD_ID;
    const mb = order.multibanco;

    const paymentInstructions = mb
      ? `<div style="background:#fff;border:1px solid #e5e5e5;border-radius:8px;padding:16px;margin:20px 0;">
           <p style="font-size:13px;color:#888;margin:0 0 8px;font-weight:bold;">PAGAMENTO — MULTIBANCO</p>
           <p style="font-size:14px;color:#333;margin:0;line-height:1.8;">
             Entidade: <strong>${escapeHtml(mb.entity)}</strong><br>
             Referência: <strong>${escapeHtml(formatMbReference(mb.reference))}</strong><br>
             Valor: <strong>${formatPrice(order.totalAmount)}</strong>
             ${mb.expiresAt ? `<br>Pagar até: <strong>${mb.expiresAt.toLocaleDateString('pt-PT')}</strong>` : ''}
           </p>
           <p style="font-size:12px;color:#888;margin:8px 0 0;">Paga no multibanco ou no homebanking. A confirmação é automática.</p>
         </div>`
      : order.paymentMethod === 'CASH'
      ? `<div style="background:#fff;border:1px solid #e5e5e5;border-radius:8px;padding:16px;margin:20px 0;">
           <p style="font-size:13px;color:#888;margin:0 0 8px;font-weight:bold;">PAGAMENTO — EM MÃO</p>
           <p style="font-size:14px;color:#333;margin:0;line-height:1.8;">
             Pagas <strong>${formatPrice(order.totalAmount)}</strong> no momento do levantamento.<br>
             Referência: <strong>#${shortId}</strong>
           </p>
         </div>`
      : order.paymentMethod === 'MBWAY'
      ? `<div style="background:#fff;border:1px solid #e5e5e5;border-radius:8px;padding:16px;margin:20px 0;">
           <p style="font-size:13px;color:#888;margin:0 0 8px;font-weight:bold;">PAGAMENTO — MB WAY</p>
           <p style="font-size:14px;color:#333;margin:0;line-height:1.8;">
             Envia <strong>${formatPrice(order.totalAmount)}</strong> para <strong>${mbwayPhone}</strong><br>
             Referência: <strong>#${shortId}</strong>
           </p>
         </div>`
      : `<div style="background:#fff;border:1px solid #e5e5e5;border-radius:8px;padding:16px;margin:20px 0;">
           <p style="font-size:13px;color:#888;margin:0 0 8px;font-weight:bold;">PAGAMENTO — TRANSFERÊNCIA BANCÁRIA</p>
           <p style="font-size:14px;color:#333;margin:0;line-height:1.8;">
             IBAN: <strong>${settings.iban}</strong><br>
             ${settings.ibanHolder ? `Titular: <strong>${settings.ibanHolder}</strong><br>` : ''}
             Valor: <strong>${formatPrice(order.totalAmount)}</strong><br>
             Referência: <strong>#${shortId}</strong>
           </p>
         </div>`;

    const itemsHtml = order.items.map(itemRow).join('');

    const { error } = await this.resend.emails.send({
      from:    this.from,
      to:      [order.email],
      subject: `Encomenda recebida #${shortId} — ReaxOne`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;">
          <div style="background:#0F0F0F;padding:24px;border-radius:8px 8px 0 0;">
            <h1 style="color:#88C900;margin:0;font-size:22px;">Encomenda recebida!</h1>
          </div>
          <div style="background:#f9f9f9;padding:24px;border-radius:0 0 8px 8px;border:1px solid #e5e5e5;">
            <p style="font-size:15px;line-height:1.6;">Olá <strong>${esc(order.firstName)}</strong>,</p>
            <p style="font-size:15px;line-height:1.6;">
              Recebemos a tua encomenda <strong>#${shortId}</strong>.
              ${order.shippingMethod === 'digital' && order.totalAmount === 0
                ? settings.whatsappEnabled
                  ? `O teu ebook é <strong>gratuito</strong> — vamos enviá-lo diretamente via <strong>WhatsApp</strong> em breve. 📲<br>Número: <a href="https://wa.me/${settings.whatsappNumber}" style="color:#E8322A;">+${settings.whatsappNumber}</a>`
                  : `O teu ebook é <strong>gratuito</strong> — vamos enviá-lo diretamente para o teu email em breve. 📲`
                : order.shippingMethod === 'digital'
                ? 'A tua compra é um produto digital — <strong>não há portes de envio</strong>. Receberás o teu ebook no email assim que confirmarmos o pagamento. 📚'
                : isPickup
                ? 'Escolheste <strong>levantar a encomenda</strong>. Vamos contactar-te por <strong>WhatsApp</strong> para agendarmos o levantamento.'
                : 'Assim que confirmarmos o pagamento, tratamos do envio!'
              }
            </p>

            <h3 style="font-size:14px;color:#333;margin:20px 0 8px;">Produtos</h3>
            <table style="width:100%;border-collapse:collapse;font-size:14px;">
              <thead><tr style="background:#efefef;">
                <th style="padding:6px 8px;text-align:left;">Produto</th>
                <th style="padding:6px 8px;text-align:center;">Qty</th>
                <th style="padding:6px 8px;text-align:right;">Total</th>
              </tr></thead>
              <tbody>${itemsHtml}</tbody>
              <tfoot>${discountRow(order)}<tr>
                <td colspan="2" style="padding:10px 8px;text-align:right;font-weight:bold;">Total:</td>
                <td style="padding:10px 8px;text-align:right;font-weight:bold;color:#E8322A;">${formatPrice(order.totalAmount)}</td>
              </tr></tfoot>
            </table>

            ${isPickup ? pickupBlock() : order.shippingMethod !== 'digital' ? `
            <div style="background:#fff;border:1px solid #e5e5e5;border-radius:8px;padding:16px;margin:20px 0;">
              <p style="font-size:13px;color:#888;margin:0 0 8px;font-weight:bold;">MORADA DE ENTREGA</p>
              <p style="font-size:14px;color:#333;margin:0;line-height:1.8;">
                ${esc(order.street)}<br>
                ${esc(order.postalCode)} ${esc(order.city)}<br>
                ${esc(order.country)}
                ${order.shippingMethod ? `<br><span style="color:#888;">Envio: ${esc(order.shippingMethod)}</span>` : ''}
              </p>
            </div>` : ''}

            ${order.wantsInvoice && order.nif ? `
            <div style="background:#fff;border:1px solid #e5e5e5;border-radius:8px;padding:16px;margin:20px 0;">
              <p style="font-size:13px;color:#888;margin:0 0 8px;font-weight:bold;">DADOS DE FATURAÇÃO</p>
              <p style="font-size:14px;color:#333;margin:0;line-height:1.8;">
                ${order.companyName ? `${esc(order.companyName)}<br>` : ''}
                NIF: <strong>${esc(order.nif)}</strong>
              </p>
            </div>` : ''}

            ${notesBlock(order.notes)}
            ${paymentInstructions}
            ${googleReviewBlock()}
            ${this.contactBlock(settings)}
            ${this.footer()}
          </div>
        </div>`,
    });

    if (error) throw new Error(JSON.stringify(error));
    this.logger.log(`Confirmação de encomenda #${shortId} enviada para ${order.email}`);
  }

  // ─── Pagamento confirmado (com detalhes completos) ───────────────────────

  async sendPaymentConfirmed(order: {
    id: string;
    firstName: string;
    email: string;
    totalAmount: number;
    street: string;
    city: string;
    postalCode: string;
    country: string;
    shippingMethod?: string | null;
    items: MailItem[];
  }): Promise<void> {
    const shortId  = order.id.slice(-8).toUpperCase();
    const settings = await this.settingsService.getPublicSettings();

    const itemsHtml = order.items.map(itemRow).join('');

    const { error } = await this.resend.emails.send({
      from:    this.from,
      to:      [order.email],
      subject: `✅ Pagamento confirmado #${shortId} — ReaxOne`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;">
          <div style="background:#0F0F0F;padding:24px;border-radius:8px 8px 0 0;">
            <h1 style="color:#88C900;margin:0;font-size:22px;">Pagamento confirmado!</h1>
          </div>
          <div style="background:#f9f9f9;padding:24px;border-radius:0 0 8px 8px;border:1px solid #e5e5e5;">
            <p style="font-size:15px;line-height:1.6;">Olá <strong>${esc(order.firstName)}</strong>,</p>
            <p style="font-size:15px;line-height:1.6;">
              O pagamento da tua encomenda <strong>#${shortId}</strong> foi confirmado. Estamos a preparar o teu pedido!
            </p>

            <h3 style="font-size:14px;color:#333;margin:20px 0 8px;">Produtos</h3>
            <table style="width:100%;border-collapse:collapse;font-size:14px;">
              <thead><tr style="background:#efefef;">
                <th style="padding:6px 8px;text-align:left;">Produto</th>
                <th style="padding:6px 8px;text-align:center;">Qty</th>
                <th style="padding:6px 8px;text-align:right;">Total</th>
              </tr></thead>
              <tbody>${itemsHtml}</tbody>
              <tfoot><tr>
                <td colspan="2" style="padding:10px 8px;text-align:right;font-weight:bold;">Total pago:</td>
                <td style="padding:10px 8px;text-align:right;font-weight:bold;color:#16A34A;">${formatPrice(order.totalAmount)}</td>
              </tr></tfoot>
            </table>

            ${order.shippingMethod === PICKUP_METHOD_ID ? pickupBlock() : order.shippingMethod === 'digital' || !order.street?.trim() ? '' : `
            <div style="background:#fff;border:1px solid #e5e5e5;border-radius:8px;padding:16px;margin:20px 0;">
              <p style="font-size:13px;color:#888;margin:0 0 8px;font-weight:bold;">MORADA DE ENTREGA</p>
              <p style="font-size:14px;color:#333;margin:0;line-height:1.8;">
                ${esc(order.street)}<br>
                ${esc(order.postalCode)} ${esc(order.city)}<br>
                ${esc(order.country)}
                ${order.shippingMethod ? `<br><span style="color:#888;">Envio: ${esc(order.shippingMethod)}</span>` : ''}
              </p>
            </div>`}

            ${this.contactBlock(settings)}
            ${this.footer()}
          </div>
        </div>`,
    });

    if (error) throw new Error(JSON.stringify(error));
    this.logger.log(`Email de pagamento confirmado #${shortId} enviado para ${order.email}`);
  }

  // ─── Notificação de nova encomenda ao admin ───────────────────────────────

  async sendNewOrderNotification(order: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    totalAmount: number;
    paymentMethod?: string;
    shippingMethod?: string | null;
    street: string;
    city: string;
    postalCode: string;
    country: string;
    wantsInvoice?: boolean | null;
    nif?: string | null;
    companyName?: string | null;
    discountCode?: string | null;
    discountAmount?: number | null;
    notes?: string | null;
    items: MailItem[];
  }): Promise<void> {
    const adminEmail = process.env.ADMIN_NOTIFICATION_EMAIL;
    if (!adminEmail) return;

    const shortId      = order.id.slice(-8).toUpperCase();
    const paymentLabel = PAYMENT_LABELS[order.paymentMethod ?? ''] ?? order.paymentMethod ?? '—';
    const frontendUrl  = process.env.FRONTEND_URL ?? 'https://reaxone.com';
    const isPickup     = order.shippingMethod === PICKUP_METHOD_ID;
    const pickupText   = isPickup ? (await this.settingsService.getPublicSettings()).pickupWhatsappMessage : '';
    const scheduleUrl  = isPickup
      ? customerWhatsappUrl(order.phone, pickupWhatsappMessage(order.firstName, shortId, order.items, pickupText))
      : null;
    const pickupRow    = isPickup
      ? `<tr><td style="padding:6px 0;color:#888;font-size:13px;">Entrega</td><td style="padding:6px 0;"><strong>Levantamento — agendar com o cliente</strong>${scheduleUrl ? `<br><a href="${scheduleUrl}" style="color:#E8322A;">Enviar WhatsApp ao cliente →</a>` : ''}</td></tr>`
      : '';

    const itemsHtml = order.items.map(itemRow).join('');

    const { error } = await this.resend.emails.send({
      from:    this.from,
      to:      [adminEmail],
      subject: `🛒 Nova encomenda #${shortId} — ${formatPrice(order.totalAmount)}`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;">
          <div style="background:#0F0F0F;padding:20px 24px;border-radius:8px 8px 0 0;">
            <h1 style="color:#88C900;margin:0;font-size:20px;">Nova encomenda recebida!</h1>
          </div>
          <div style="background:#f9f9f9;padding:24px;border-radius:0 0 8px 8px;border:1px solid #e5e5e5;">
            <table style="width:100%;border-collapse:collapse;margin-bottom:20px;">
              <tr><td style="padding:6px 0;color:#888;font-size:13px;width:140px;">Referência</td><td style="padding:6px 0;font-weight:bold;">#${shortId}</td></tr>
              <tr><td style="padding:6px 0;color:#888;font-size:13px;">Cliente</td><td style="padding:6px 0;">${esc(order.firstName)} ${esc(order.lastName)}</td></tr>
              <tr><td style="padding:6px 0;color:#888;font-size:13px;">Email</td><td style="padding:6px 0;"><a href="mailto:${esc(order.email)}" style="color:#E8322A;">${esc(order.email)}</a></td></tr>
              ${order.phone?.trim() ? `<tr><td style="padding:6px 0;color:#888;font-size:13px;">Telefone</td><td style="padding:6px 0;">${esc(order.phone)}</td></tr>` : ''}
              <tr><td style="padding:6px 0;color:#888;font-size:13px;">Pagamento</td><td style="padding:6px 0;">${paymentLabel}</td></tr>
              ${isPickup ? pickupRow : order.shippingMethod ? `<tr><td style="padding:6px 0;color:#888;font-size:13px;">Envio</td><td style="padding:6px 0;">${esc(order.shippingMethod)}</td></tr>` : ''}
              ${order.street?.trim()
                ? `<tr><td style="padding:6px 0;color:#888;font-size:13px;">Morada</td><td style="padding:6px 0;">${esc(order.street)}, ${esc(order.postalCode)} ${esc(order.city)}, ${esc(order.country)}</td></tr>`
                : order.shippingMethod === 'digital'
                  ? `<tr><td style="padding:6px 0;color:#888;font-size:13px;">Entrega</td><td style="padding:6px 0;">Digital (só ebooks)</td></tr>`
                  : ''}
              ${order.wantsInvoice && order.nif ? `<tr><td style="padding:6px 0;color:#888;font-size:13px;">NIF</td><td style="padding:6px 0;">${order.companyName ? `${esc(order.companyName)} — ` : ''}${esc(order.nif)}</td></tr>` : ''}
            </table>
            <h3 style="font-size:14px;color:#333;margin:0 0 8px;">Itens</h3>
            <table style="width:100%;border-collapse:collapse;font-size:14px;">
              <thead><tr style="background:#efefef;">
                <th style="padding:6px 8px;text-align:left;">Produto</th>
                <th style="padding:6px 8px;text-align:center;">Qty</th>
                <th style="padding:6px 8px;text-align:right;">Total</th>
              </tr></thead>
              <tbody>${itemsHtml}</tbody>
              <tfoot>${discountRow(order)}<tr>
                <td colspan="2" style="padding:10px 8px;text-align:right;font-weight:bold;">Total:</td>
                <td style="padding:10px 8px;text-align:right;font-weight:bold;font-size:16px;color:#E8322A;">${formatPrice(order.totalAmount)}</td>
              </tr></tfoot>
            </table>
            ${notesBlock(order.notes)}
            <p style="margin-top:24px;font-size:13px;color:#888;">
              <a href="${frontendUrl}/pt/admin/encomendas" style="color:#E8322A;">Ver no backoffice →</a>
            </p>
          </div>
        </div>`,
    });

    if (error) throw new Error(JSON.stringify(error));
    this.logger.log(`Notificação de nova encomenda #${shortId} enviada para ${adminEmail}`);
  }

  // ─── Produto esgotado (aviso ao admin) ────────────────────────────────────

  async sendOutOfStockNotification(products: Array<{ id: string; name: string }>): Promise<void> {
    const adminEmail = process.env.ADMIN_NOTIFICATION_EMAIL;
    if (!adminEmail || products.length === 0) return;

    const frontendUrl = process.env.FRONTEND_URL ?? 'https://reaxone.com';
    const names = products.map((p) => p.name);
    const listHtml = names.map((n) => `<li>${n}</li>`).join('');

    const { error } = await this.resend.emails.send({
      from:    this.from,
      to:      [adminEmail],
      subject: `⚠️ Esgotado no site: ${names.join(', ')}`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;">
          <div style="background:#0F0F0F;padding:20px 24px;border-radius:8px 8px 0 0;">
            <h1 style="color:#F59E0B;margin:0;font-size:20px;">Produto esgotado</h1>
          </div>
          <div style="background:#f9f9f9;padding:24px;border-radius:0 0 8px 8px;border:1px solid #e5e5e5;">
            <p style="font-size:15px;line-height:1.6;">O stock destes produtos chegou a 0 com a última encomenda:</p>
            <ul style="font-size:15px;line-height:1.8;color:#333;">${listHtml}</ul>
            <p style="font-size:14px;color:#555;line-height:1.6;">
              Os clientes já não os conseguem comprar nem escolher como oferta. Atualiza o stock no backoffice quando houver reposição.
            </p>
            <p style="margin-top:24px;font-size:13px;color:#888;">
              <a href="${frontendUrl}/pt/admin/produtos" style="color:#E8322A;">Ver produtos no backoffice →</a>
            </p>
          </div>
        </div>`,
    });

    if (error) throw new Error(JSON.stringify(error));
    this.logger.log(`Aviso de produto esgotado enviado para ${adminEmail}: ${names.join(', ')}`);
  }

  // ─── Pagamento recebido depois de a encomenda ser cancelada ───────────────

  async sendLatePaymentAlert(order: { id: string; firstName: string; lastName: string; email: string; totalAmount: number }): Promise<void> {
    const adminEmail = process.env.ADMIN_NOTIFICATION_EMAIL;
    if (!adminEmail) return;
    const shortId = order.id.slice(-8).toUpperCase();
    const frontendUrl = process.env.FRONTEND_URL ?? 'https://reaxone.com';

    const { error } = await this.resend.emails.send({
      from:    this.from,
      to:      [adminEmail],
      subject: `⚠️ Pagamento recebido numa encomenda cancelada #${shortId}`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;">
          <div style="background:#0F0F0F;padding:20px 24px;border-radius:8px 8px 0 0;">
            <h1 style="color:#F59E0B;margin:0;font-size:20px;">Pagamento fora de prazo</h1>
          </div>
          <div style="background:#f9f9f9;padding:24px;border-radius:0 0 8px 8px;border:1px solid #e5e5e5;">
            <p style="font-size:15px;line-height:1.6;">
              A encomenda <strong>#${shortId}</strong> de ${escapeHtml(order.firstName)} ${escapeHtml(order.lastName)}
              (${escapeHtml(order.email)}) tinha sido cancelada por falta de pagamento, mas a IfthenPay confirmou
              agora o pagamento de <strong>${formatPrice(order.totalAmount)}</strong>.
            </p>
            <p style="font-size:14px;color:#555;line-height:1.6;">
              A encomenda foi reativada como paga e o stock voltou a ser descontado. Confirma se há stock para a enviar;
              se não houver, contacta o cliente e faz o reembolso no backoffice da IfthenPay.
            </p>
            <p style="margin-top:24px;font-size:13px;color:#888;">
              <a href="${frontendUrl}/pt/admin/encomendas" style="color:#E8322A;">Ver encomendas no backoffice →</a>
            </p>
          </div>
        </div>`,
    });

    if (error) throw new Error(JSON.stringify(error));
    this.logger.log(`Alerta de pagamento fora de prazo #${shortId} enviado para ${adminEmail}`);
  }

  // ─── Notificação de mudança de estado ao cliente ──────────────────────────

  async sendOrderStatusUpdate(order: {
    id: string;
    firstName: string;
    email: string;
    status: string;
    totalAmount: number;
  }): Promise<void> {
    if (['PENDING', 'PAID'].includes(order.status)) return;

    const shortId  = order.id.slice(-8).toUpperCase();
    const settings = await this.settingsService.getPublicSettings();

    // askReview: o cliente já tem os produtos — melhor momento para pedir a review no Google
    const STATUS_INFO: Record<string, { subject: string; title: string; color: string; body: string; askReview?: boolean }> = {
      SHIPPED: {
        subject: `A tua encomenda #${shortId} foi enviada! 📦`,
        title:   'Encomenda enviada!',
        color:   '#7C3AED',
        body:    `A tua encomenda <strong>#${shortId}</strong> saiu do nosso armazém e está a caminho. Deverás recebê-la em breve.`,
      },
      DELIVERED: {
        subject: `Encomenda #${shortId} entregue — obrigado! 🎉`,
        title:   'Encomenda entregue!',
        color:   '#16A34A',
        body:    `A tua encomenda <strong>#${shortId}</strong> foi marcada como entregue. Esperamos que estejas a gostar dos teus produtos ReaxOne!`,
        askReview: true,
      },
      CANCELLED: {
        subject: `Encomenda #${shortId} cancelada`,
        title:   'Encomenda cancelada',
        color:   '#DC2626',
        body:    `A tua encomenda <strong>#${shortId}</strong> foi cancelada. Se não pediste o cancelamento ou tens alguma dúvida, fala connosco.`,
      },
    };

    const info = STATUS_INFO[order.status];
    if (!info) return;

    const { error } = await this.resend.emails.send({
      from:    this.from,
      to:      [order.email],
      subject: info.subject,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;">
          <div style="background:#0F0F0F;padding:24px;border-radius:8px 8px 0 0;">
            <h1 style="color:${info.color};margin:0;font-size:22px;">${info.title}</h1>
          </div>
          <div style="background:#f9f9f9;padding:24px;border-radius:0 0 8px 8px;border:1px solid #e5e5e5;">
            <p style="font-size:15px;line-height:1.6;">Olá <strong>${esc(order.firstName)}</strong>,</p>
            <p style="font-size:15px;line-height:1.6;">${info.body}</p>
            <table style="width:100%;border-collapse:collapse;font-size:14px;margin:16px 0;">
              <tr><td style="padding:6px 0;color:#888;width:140px;">Referência</td><td style="padding:6px 0;font-weight:bold;">#${shortId}</td></tr>
              <tr><td style="padding:6px 0;color:#888;">Total</td><td style="padding:6px 0;">${formatPrice(order.totalAmount)}</td></tr>
            </table>
            ${info.askReview ? `
            <p style="font-size:15px;line-height:1.6;text-align:center;margin:24px 0 0;">A tua opinião ajuda outros atletas a conhecer a ReaxOne. Deixas-nos uma avaliação no Google? Demora menos de um minuto.</p>
            ${googleReviewBlock()}` : ''}
            ${this.contactBlock(settings)}
            ${this.footer()}
          </div>
        </div>`,
    });

    if (error) throw new Error(JSON.stringify(error));
    this.logger.log(`Email de estado (${order.status}) para #${shortId} enviado a ${order.email}`);
  }

  // ─── Reset de password ────────────────────────────────────────────────────

  async sendPasswordReset(to: string, firstName: string, resetLink: string): Promise<void> {
    const settings = await this.settingsService.getPublicSettings();
    const { error } = await this.resend.emails.send({
      from:    this.from,
      to:      [to],
      subject: 'Recuperação de palavra-passe — ReaxOne',
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
          <div style="background:#0F0F0F;padding:24px;border-radius:8px 8px 0 0;">
            <h1 style="color:#88C900;margin:0;font-size:22px;">Recuperar palavra-passe</h1>
          </div>
          <div style="background:#f9f9f9;padding:24px;border-radius:0 0 8px 8px;border:1px solid #e5e5e5;">
            <p style="font-size:15px;line-height:1.6;">Olá <strong>${esc(firstName)}</strong>,</p>
            <p style="font-size:15px;line-height:1.6;">
              Recebemos um pedido para recuperar a palavra-passe da tua conta ReaxOne.
              Clica no botão abaixo para definir uma nova palavra-passe.
            </p>
            <p style="text-align:center;margin:32px 0;">
              <a href="${resetLink}" style="background:#E8322A;color:white;padding:14px 32px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px;display:inline-block;">
                Definir nova palavra-passe
              </a>
            </p>
            <p style="font-size:13px;color:#888;line-height:1.6;">
              Este link é válido durante <strong>15 minutos</strong>.
              Se não pediste a recuperação, ignora este email.
            </p>
            ${this.contactBlock(settings)}
            ${this.footer()}
          </div>
        </div>`,
    });

    if (error) throw new Error(JSON.stringify(error));
    this.logger.log(`Email de reset de password enviado para ${to}`);
  }
}
