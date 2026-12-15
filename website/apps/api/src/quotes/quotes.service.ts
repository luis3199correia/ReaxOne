import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Resend } from 'resend';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { CreateQuoteRequestDto, UpdateQuoteRequestDto } from './quote-request.dto';
import { QuoteEmailData, quoteAdminEmail, quoteCustomerEmail } from './quote-emails';

const ADMIN_LIST_LIMIT = 500;

/** Pedidos de orçamento (escolas e clubes): guardados na BD e avisados por email. */
@Injectable()
export class QuotesService {
  private readonly logger = new Logger(QuotesService.name);
  private resend = new Resend(process.env.RESEND_API_KEY || process.env.SMTP_PASS);

  constructor(
    private prisma: PrismaService,
    private settingsService: SettingsService,
  ) {}

  private get from(): string {
    const addr = process.env.SMTP_FROM || process.env.CONTACT_EMAIL || 'noreply@reaxone.com';
    return `ReaxOne <${addr}>`;
  }

  /** Grava primeiro: se o email falhar, o pedido continua no backoffice. */
  async create(dto: CreateQuoteRequestDto) {
    const quote = await this.prisma.quoteRequest.create({
      data: {
        entityType:   dto.entityType,
        entityName:   dto.entityName,
        nif:          dto.nif || null,
        contactName:  dto.contactName,
        email:        dto.email,
        phone:        dto.phone || null,
        quantity:     dto.quantity,
        message:      dto.message || null,
        handDelivery: dto.handDelivery ?? false,
        locale:       dto.locale ?? 'pt',
      },
    });
    await this.sendEmails(quote).catch((e) => this.logger.error(`[Orçamento] Erro ao enviar emails do pedido ${quote.id}`, e));
    return { ok: true, id: quote.id };
  }

  private async sendEmails(quote: QuoteEmailData) {
    const settings = await this.settingsService.getPublicSettings();
    const admin = quoteAdminEmail(quote);
    await this.resend.emails.send({
      from: this.from, to: [settings.contactEmail], replyTo: quote.email, subject: admin.subject, html: admin.html,
    });
    const customer = quoteCustomerEmail(quote);
    await this.resend.emails.send({
      from: this.from, to: [quote.email], replyTo: settings.contactEmail, subject: customer.subject, html: customer.html,
    });
  }

  findAll() {
    return this.prisma.quoteRequest.findMany({ orderBy: { createdAt: 'desc' }, take: ADMIN_LIST_LIMIT });
  }

  async updateStatus(id: string, dto: UpdateQuoteRequestDto) {
    const exists = await this.prisma.quoteRequest.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('Pedido de orçamento não encontrado');
    return this.prisma.quoteRequest.update({ where: { id }, data: { status: dto.status } });
  }
}
