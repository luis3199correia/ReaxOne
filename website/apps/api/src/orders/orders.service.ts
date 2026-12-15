import {
  Injectable, Logger, NotFoundException, BadRequestException, ConflictException, ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BATCH_STATUS, BatchService } from '../batch/batch.service';
import { MailService } from '../mail/mail.service';
import { PublicSettings, SettingsService, activeFreeShippingThresholds } from '../settings/settings.service';
import { paymentAvailability } from '../payments/payment-availability';
import { DiscountsService } from '../discounts/discounts.service';
import { PromotionsService } from '../promotions/promotions.service';
import { ShippingQuote, batchServiceCode, detectZone, isCanaryIslands, quoteShipping } from './shipping-rates';
import { batchCart, batchCountryName, canMarkReadyForPickup, needsBatchShipment } from './batch-shipment';
import { PICKUP_METHOD_ID } from './pickup';
import { contactError, normalizeContact } from './order-contact';
import { OnlinePaymentService, PaymentAction } from './online-payment.service';
import { IfthenpayClient } from '../payments/ifthenpay.client';
import { InvoicingService } from '../invoicing/invoicing.service';
import { isEbookProduct, isFreeEbook } from '../products/free-ebook';
import { EbooksService } from '../ebooks/ebooks.service';
import { StockMove, orderStockLines, stockMoveForDelete, stockMoveForStatus } from './order-stock';
import { PackSelectionError, expandPackLines, packLabel, resolvePackContents } from './pack-contents';
import {
  OnlineMethod, amountMatches, enabledOnlineMethods, isOnlineMethod, normalizeMbwayPhone,
} from '../payments/ifthenpay.rules';

export const MAX_QUANTITY_PER_ITEM = 100;
const BATCH_ORDER_WEIGHT_GRAMS = 900; // peso fixo de cada envio na Batch, qualquer que seja o conteúdo
const BATCH_ORDER_VOLUMES = 1;        // cada encomenda segue numa só caixa
export const NOTES_MAX_LENGTH = 500;

export const PAYMENT_METHODS = ['MBWAY', 'BANK_TRANSFER', 'CASH', 'MULTIBANCO', 'CARD', 'APPLE_PAY', 'GOOGLE_PAY'] as const;
type PaymentMethodInput = (typeof PAYMENT_METHODS)[number];

function roundCents(value: number) {
  return Math.round(value * 100) / 100;
}

/** Notas do cliente: opcionais, sem espaços a mais e com tamanho limitado. */
function parseNotes(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new BadRequestException('Notas inválidas.');
  const notes = value.trim();
  if (notes.length > NOTES_MAX_LENGTH) {
    throw new BadRequestException(`As notas não podem ter mais de ${NOTES_MAX_LENGTH} caracteres.`);
  }
  return notes || null;
}

// Campos do cliente que podem ir para o backoffice (nunca a password)
const USER_PUBLIC_FIELDS = { id: true, email: true, firstName: true, lastName: true, phone: true } as const;

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private prisma: PrismaService,
    private batchService: BatchService,
    private mailService: MailService,
    private settingsService: SettingsService,
    private discountsService: DiscountsService,
    private promotionsService: PromotionsService,
    private onlinePayments: OnlinePaymentService,
    private ifthenpay: IfthenpayClient,
    private invoicing: InvoicingService,
    private ebooks: EbooksService,
  ) {}

  /**
   * Corre uma tarefa em background sem nunca deixar o seu erro propagar-se
   * para o pedido em curso — mesmo que a tarefa rejeite a promise ou rebente
   * de forma síncrona (ex.: cliente de email mal configurado).
   */
  private fireAndForget(task: () => Promise<unknown>, errorContext: string) {
    try {
      Promise.resolve(task()).catch((e) => this.logger.error(errorContext, e));
    } catch (e) {
      this.logger.error(errorContext, e);
    }
  }

  async create(data: {
    userId?: string;
    email: string;
    firstName: string;
    lastName: string;
    // Opcionais só em encomendas só de ebooks (ver order-contact.ts)
    phone?: string;
    street?: string;
    city?: string;
    postalCode?: string;
    country?: string;
    wantsInvoice?: boolean;
    nif?: string;
    companyName?: string;
    paymentMethod: PaymentMethodInput;
    mbwayPhone?: string; // número MB WAY (se vazio usa o telefone do cliente)
    locale?: string;     // idioma da página de pagamento (cartão / Apple Pay)
    shippingMethod?: string;
    discountCode?: string;
    notes?: string;
    digitalWaiver?: boolean; // obrigatório com ebooks pagos
    // Ofertas escolhidas pelo cliente (cor das meias); validadas no servidor
    gifts?: Array<{ productId: string; quantity: number }>;
    // price, name e shippingCost podem vir no body mas são ignorados — recalculados no servidor
    items: Array<{
      productId: string;
      quantity: number;
      size?: string;
      packColors?: Array<{ productId: string; quantity: number }>; // só em packs
    }>;
  }) {
    const { items, itemsTotal } = await this.priceItems(data.items);

    // Conteúdo digital (UE): sem a aceitação expressa o cliente mantém os 14 dias de livre resolução
    const hasEbooks = items.some((i) => i.isEbook);
    if (hasEbooks && data.digitalWaiver !== true) {
      throw new BadRequestException('Para comprar ebooks tens de aceitar a entrega imediata do conteúdo digital.');
    }
    const notes = parseNotes(data.notes);
    const giftLines = await this.promotionsService.resolveOrderGifts(items, data.gifts);
    const isAllDigital = items.every((i) => i.isEbook);
    const isPickup = !isAllDigital && data.shippingMethod === PICKUP_METHOD_ID;

    // Com envio: telemóvel e morada. Só ebooks ou levantamento: morada só com fatura com NIF
    const missingContact = contactError(data, isAllDigital, isPickup);
    if (missingContact) throw new BadRequestException(missingContact);
    const contact = normalizeContact(data);
    const country = contact.country;

    if (!PAYMENT_METHODS.includes(data.paymentMethod)) {
      throw new BadRequestException('Método de pagamento inválido.');
    }
    if (data.paymentMethod === 'CASH' && !isPickup) {
      throw new BadRequestException('O pagamento em mão só está disponível com levantamento da encomenda.');
    }
    const settings = await this.settingsService.getPublicSettings();
    const online = this.resolveOnlinePayment(settings, data.paymentMethod, data.mbwayPhone || contact.phone);

    // Levantamento não tem portes. Os limites de portes grátis contam o subtotal
    // dos produtos antes do desconto.
    let shippingCost = 0;
    let shippingMethodName: string | null = null;
    if (!isAllDigital && !isPickup) {
      const quote = await this.quoteShipping(country, contact.postalCode, data.shippingMethod, itemsTotal, settings);
      shippingCost = quote.price;
      shippingMethodName = quote.serviceName;
    }
    const shippingMethod = isAllDigital ? 'digital' : data.shippingMethod;

    const order = await this.prisma.$transaction(async (tx) => {
      // Valida e consome o código na mesma transação do stock: se algo falhar,
      // a utilização do código é revertida.
      const discount = await this.discountsService.redeem(tx, data.discountCode, itemsTotal);
      const discountAmount = discount?.amount ?? 0;
      const totalAmount = roundCents(itemsTotal - discountAmount + shippingCost);

      // Packs: descontam as bolas de cada cor, não o próprio pack
      const stockLines = expandPackLines([...items.filter((i) => !i.isEbook), ...giftLines]);
      for (const item of stockLines) {
        // Decremento condicional e atómico: só desconta se ainda houver stock
        // suficiente, evitando vender a mesma unidade a dois clientes em simultâneo.
        const updated = await tx.product.updateMany({
          where: { id: item.productId, stock: { gte: item.quantity } },
          data:  { stock: { decrement: item.quantity } },
        });
        if (updated.count === 0) {
          throw new BadRequestException(`Sem stock suficiente para "${item.name}".`);
        }
      }

      return tx.order.create({
        data: {
          userId:        data.userId,
          email:         data.email,
          firstName:     data.firstName,
          lastName:      data.lastName,
          ...contact,
          country,
          wantsInvoice:  data.wantsInvoice ?? false,
          nif:           data.nif,
          companyName:   data.companyName,
          shippingMethod,
          shippingMethodName,
          shippingCost,
          discountCode:   discount?.code ?? null,
          discountAmount,
          totalAmount,
          notes,
          digitalWaiverAt: hasEbooks ? new Date() : null,
          ...(online ? { status: 'AWAITING_PAYMENT' as const } : {}),
          items: {
            create: [
              ...items.map((item) => ({
                productId: item.productId,
                name:      item.name,
                price:     item.price,
                quantity:  item.quantity,
                size:      item.size,
                packContents: item.packContents ?? undefined,
              })),
              ...giftLines.map((gift) => ({
                productId: gift.productId,
                name:      gift.name,
                price:     0,
                quantity:  gift.quantity,
                isGift:    true,
              })),
            ],
          },
          payment: {
            create: {
              method: data.paymentMethod,
              status: 'PENDING',
            },
          },
        },
        include: { items: true, payment: true },
      });
    });

    // Pagamento online: pede-o à IfthenPay. Se falhar, a encomenda é cancelada
    // (stock e código de desconto repostos) e o cliente pode tentar de novo.
    let paymentAction: PaymentAction | null = null;
    if (online) {
      try {
        paymentAction = await this.onlinePayments.start({
          order, method: online.method, mbwayPhone: online.mbwayPhone, lang: data.locale === 'en' ? 'en' : 'pt',
        });
      } catch (e) {
        await this.onlinePayments.cancelUnpaid(order.id, 'FAILED')
          .catch((err) => this.logger.error('[Pagamentos] Erro ao cancelar encomenda falhada', err));
        throw e;
      }
    }

    // Email ao cliente: nos pagamentos online só sai já com o pagamento feito,
    // exceto Multibanco, que precisa de levar a entidade e a referência.
    if (!online || paymentAction?.type === 'multibanco') {
      this.fireAndForget(
        () => this.mailService.sendOrderConfirmation({
          ...this.mailOrder(order),
          paymentMethod: data.paymentMethod,
          multibanco: paymentAction?.type === 'multibanco'
            ? { entity: paymentAction.entity, reference: paymentAction.reference, expiresAt: paymentAction.expiresAt ? new Date(paymentAction.expiresAt) : null }
            : null,
        }),
        '[Mail] Erro ao enviar confirmação ao cliente',
      );
    }

    // Admin: nos pagamentos online só depois de pago (ver confirmOnlinePayment).
    // A Batch recebe a encomenda sempre só depois de paga (ver afterPaid).
    if (!online) this.notifyAdminOfOrder(order);

    // Avisar o admin dos produtos que esgotaram com esta encomenda
    const physicalIds = [...new Set(expandPackLines([...items.filter((i) => !i.isEbook), ...giftLines]).map((i) => i.productId))];
    if (physicalIds.length > 0) {
      this.fireAndForget(() => this.notifySoldOut(physicalIds), '[Mail] Erro ao avisar produtos esgotados');
    }

    return { ...order, paymentAction };
  }

  /**
   * Valida um método IfthenPay. MB WAY sem chave configurada continua no modo
   * manual (envio para o número da loja), como antes da integração.
   */
  private resolveOnlinePayment(
    settings: PublicSettings, method: PaymentMethodInput, rawPhone: unknown,
  ): { method: OnlineMethod; mbwayPhone: string | null } | null {
    const available = paymentAvailability(settings, enabledOnlineMethods(this.ifthenpay.config));
    if (!available[method]) throw new BadRequestException('Este método de pagamento não está disponível.');
    if (!isOnlineMethod(method)) return null;
    if (method === 'MBWAY' && !available.mbwayAuto) return null; // MB WAY manual
    if (method !== 'MBWAY') return { method, mbwayPhone: null };
    const mbwayPhone = normalizeMbwayPhone(rawPhone);
    if (!mbwayPhone) {
      throw new BadRequestException('Indica um número de telemóvel português válido para o MB WAY (ex.: 912345678).');
    }
    return { method, mbwayPhone };
  }

  /** Dados comuns aos emails de encomenda. */
  private mailOrder(order: any) {
    return {
      id:             order.id,
      firstName:      order.firstName,
      lastName:       order.lastName,
      email:          order.email,
      phone:          order.phone,
      totalAmount:    order.totalAmount,
      paymentMethod:  order.payment?.method ?? '',
      discountCode:   order.discountCode,
      discountAmount: order.discountAmount,
      notes:          order.notes,
      // Nome do método (ex.: ponto de recolha) para os emails; encomendas antigas só têm o id
      shippingMethod: order.shippingMethodName || order.shippingMethod,
      street:         order.street,
      city:           order.city,
      postalCode:     order.postalCode,
      country:        order.country,
      wantsInvoice:   order.wantsInvoice,
      nif:            order.nif,
      companyName:    order.companyName,
      // Packs: o nome leva as cores (ex.: "Pack Turma (4× Bola Vermelha, …)")
      items:          (order.items ?? []).map((i: any) => ({ ...i, name: packLabel(i.name, i.packContents) })),
    };
  }

  private notifyAdminOfOrder(order: any) {
    this.fireAndForget(
      () => this.mailService.sendNewOrderNotification(this.mailOrder(order)),
      '[Mail] Erro ao notificar admin de nova encomenda',
    );
  }

  /** Encomenda na Batch em background — só produtos físicos enviados por transportadora. */
  private sendToBatch(order: any) {
    if (process.env.BATCH_DISABLED === 'true') return;
    this.fireAndForget(() => this.createBatchOrder(order), '[Batch] Erro ao criar encomenda');
  }

  /**
   * O decremento de stock é condicional (stock >= quantidade), por isso só a
   * encomenda que leva a última unidade vê o stock a 0 — o aviso sai uma vez.
   */
  private async notifySoldOut(productIds: string[]) {
    const soldOut = await this.prisma.product.findMany({
      where:  { id: { in: productIds }, stock: { lte: 0 } },
      select: { id: true, name: true },
    });
    if (soldOut.length > 0) await this.mailService.sendOutOfStockNotification(soldOut);
  }

  /**
   * Preço, nome e tipo de cada linha vêm da base de dados — do browser só se
   * aproveitam o produto, a quantidade e o tamanho.
   */
  private async priceItems(rawItems: Array<{
    productId: string; quantity: number; size?: string; packColors?: Array<{ productId: string; quantity: number }>;
  }>) {
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      throw new BadRequestException('A encomenda não tem produtos.');
    }
    for (const i of rawItems) {
      if (!Number.isInteger(i?.quantity) || i.quantity < 1 || i.quantity > MAX_QUANTITY_PER_ITEM) {
        throw new BadRequestException('Quantidade inválida.');
      }
    }

    const products = await this.prisma.product.findMany({
      where:  { id: { in: rawItems.map((i) => i.productId) }, active: true },
      select: {
        id: true, name: true, price: true, ebookFile: true, ebookFileEn: true, packSize: true,
        category: { select: { slug: true } },
        packComponents: {
          where: { component: { active: true } },
          orderBy: { position: 'asc' },
          select: { component: { select: { id: true, name: true } } },
        },
      },
    });
    const byId = new Map(products.map((p) => [p.id, p]));

    const items = rawItems.map((i) => {
      const product = byId.get(i.productId);
      if (!product) throw new BadRequestException('Um dos produtos já não está disponível.');
      if (isFreeEbook(product)) {
        throw new BadRequestException('Os ebooks gratuitos descarregam-se na página do produto e não podem ser encomendados.');
      }
      return {
        productId: product.id,
        name:      product.name,
        price:     product.price,
        quantity:  i.quantity,
        size:      typeof i.size === 'string' ? i.size : undefined,
        isEbook:   isEbookProduct(product),
        packContents: product.packSize ? this.packContents(product, i.packColors) : null,
      };
    });
    const itemsTotal = roundCents(items.reduce((acc, i) => acc + i.price * i.quantity, 0));
    return { items, itemsTotal };
  }

  /** Cores de um pack escolhidas pelo cliente (ou sortidas), validadas contra o pack. */
  private packContents(
    product: { packSize: number | null; packComponents: Array<{ component: { id: string; name: string } }> },
    selection: Array<{ productId: string; quantity: number }> | undefined,
  ) {
    try {
      return resolvePackContents(product.packSize!, product.packComponents.map((pc) => pc.component), selection);
    } catch (e) {
      if (e instanceof PackSelectionError) throw new BadRequestException(e.message);
      throw e;
    }
  }

  /**
   * Portes do método escolhido, a partir das opções da Batch para a morada.
   * Sem resposta da Batch a encomenda não é criada (portes por confirmar).
   */
  private async quoteShipping(
    country: string, postalCode: string, serviceCode: string | undefined, itemsTotal: number, settings: PublicSettings,
  ): Promise<ShippingQuote> {
    const zone = detectZone(country, postalCode);
    if (zone === 'BLOCKED') {
      throw new BadRequestException(isCanaryIslands(country, postalCode)
        ? 'Não fazemos envios para as Ilhas Canárias.'
        : 'Ainda não enviamos para este país.');
    }
    let options;
    try {
      options = await this.batchService.getAvailability(country, postalCode);
    } catch (e) {
      this.logger.error(`[Batch] Opções de envio indisponíveis (${country} ${postalCode}): ${(e as Error).message}`);
      throw new ServiceUnavailableException('Não foi possível calcular os portes. Tenta novamente dentro de momentos.');
    }
    const quote = quoteShipping(options, serviceCode, zone, itemsTotal, activeFreeShippingThresholds(settings));
    if (!quote) throw new BadRequestException('Método de envio indisponível para esta morada. Escolhe outra opção.');
    return quote;
  }

  private async createBatchOrder(order: any) {
    // Buscar os produtos para verificar quais são ebooks (digitais)
    const productIds: string[] = order.items.map((i: any) => i.productId);
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, sku: true, ebookFile: true, ebookFileEn: true, category: { select: { slug: true } } },
    });
    const byId = new Map(products.map((p) => [p.id, p]));

    // Só os itens físicos vão para a Batch; se todos forem ebooks não há envio.
    // Os packs seguem desdobrados nas bolas de cada cor (SKU de cada cor).
    const physicalItems = expandPackLines(order.items.filter((i: any) => {
      const product = byId.get(i.productId);
      return product && !isEbookProduct(product);
    }));
    if (physicalItems.length === 0) return;

    const skus = await this.prisma.product.findMany({
      where:  { id: { in: [...new Set(physicalItems.map((i: any) => i.productId))] } },
      select: { id: true, sku: true },
    });
    const skuById = new Map(skus.map((p) => [p.id, p.sku]));
    const cart = batchCart(physicalItems.map((i: any) => ({ ...i, sku: skuById.get(i.productId) ?? null })));
    if (cart.missingSku.length > 0) {
      this.logger.error(`[Batch] Encomenda ${order.id}: produtos sem SKU (${cart.missingSku.join(', ')}) — a Batch vai recusar o envio`);
    }

    // Método da Batch escolhido no checkout (BL-…); encomendas antigas usam a entrega ao domicílio
    let platform: string | null = order.shippingMethod;
    if (!/^BL-/.test(order.shippingMethod ?? '')) {
      const options = await this.batchService.getAvailability(order.country, order.postalCode).catch(() => []);
      platform = batchServiceCode(order.shippingMethod, options);
    }
    if (!platform) {
      this.logger.error(`[Batch] Encomenda ${order.id}: sem método de envio da Batch para ${order.country} ${order.postalCode}`);
      return;
    }

    const batchOrderNumber = await this.batchService.createOrder({
      phone:       order.phone,
      email:       order.email,
      clientname:  `${order.firstName} ${order.lastName}`,
      address:     order.street,
      zipcode:     order.postalCode,
      city:        order.city,
      country:     batchCountryName(order.country),
      external_id: order.id,
      weight:      BATCH_ORDER_WEIGHT_GRAMS,
      volumes:     BATCH_ORDER_VOLUMES,
      total:       order.totalAmount,
      platform,
      obs:         order.notes || undefined,
      cart:        cart.items,
    });

    if (batchOrderNumber) {
      await this.prisma.order.update({
        where: { id: order.id },
        data:  { batchOrderNumber, batchStatus: BATCH_STATUS.ON_HOLD },
      });
    }
  }

  /** Backoffice: a encomenda está embalada — passa a "pronta para recolha" na Batch. */
  async markReadyForPickup(id: string) {
    const order = await this.prisma.order.findUnique({
      where:  { id },
      select: { status: true, batchOrderNumber: true, batchStatus: true },
    });
    if (!order) throw new NotFoundException('Encomenda não encontrada');
    if (!canMarkReadyForPickup(order)) {
      throw new BadRequestException('Esta encomenda não está em espera na Batch.');
    }

    let batchStatus: string;
    try {
      batchStatus = await this.batchService.changeOrderStatus(order.batchOrderNumber!, BATCH_STATUS.READY);
    } catch (e) {
      this.logger.error(`[Batch] Encomenda ${id}: falhou a passagem a pronta para recolha — ${(e as Error).message}`);
      throw new ServiceUnavailableException(`A Batch não aceitou a mudança de estado: ${(e as Error).message}`);
    }

    return this.prisma.order.update({
      where:  { id },
      data:   { batchStatus },
      select: { batchOrderNumber: true, batchStatus: true },
    });
  }

  async findByUser(userId: string) {
    return this.prisma.order.findMany({
      where:   { userId },
      include: { items: true, payment: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findAll() {
    return this.prisma.order.findMany({
      include: { items: true, payment: true, user: { select: USER_PUBLIC_FIELDS } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findById(id: string) {
    const order = await this.prisma.order.findUnique({
      where:   { id },
      include: { items: true, payment: true, user: { select: USER_PUBLIC_FIELDS } },
    });
    if (!order) throw new NotFoundException('Encomenda não encontrada');
    return order;
  }

  async updateStatus(id: string, status: string) {
    // Marcar como Pago sem pagamento confirmado = confirmar o pagamento, para
    // correrem os passos seguintes (emails, ebooks, fatura).
    if (status === 'PAID') {
      const payment = await this.prisma.payment.findUnique({ where: { orderId: id }, select: { status: true } });
      if (payment && payment.status !== 'CONFIRMED') {
        const [, order] = await this.confirmPayment(id);
        return order;
      }
    }

    const order = await this.prisma.$transaction(async (tx) => {
      const current = await tx.order.findUnique({ where: { id }, select: { status: true } });
      if (!current) throw new NotFoundException('Encomenda não encontrada');
      // Só muda se o estado ainda for o lido: dois pedidos em simultâneo não devolvem o stock duas vezes
      const updated = await tx.order.updateMany({
        where: { id, status: current.status },
        data:  { status: status as any },
      });
      if (updated.count === 0) {
        throw new ConflictException('A encomenda mudou entretanto. Atualiza a página e tenta de novo.');
      }
      await this.applyStockMove(tx, id, stockMoveForStatus(current.status, status));
      return tx.order.findUniqueOrThrow({ where: { id } });
    });

    // Notificar cliente por email em background
    this.fireAndForget(
      () => this.mailService.sendOrderStatusUpdate({
        id:          order.id,
        firstName:   order.firstName,
        email:       order.email,
        status,
        totalAmount: order.totalAmount,
      }),
      '[Mail] Erro ao notificar cliente de mudança de estado',
    );

    return order;
  }

  async remove(id: string) {
    const deleted = await this.deleteOrders([id]);
    if (deleted === 0) throw new NotFoundException('Encomenda não encontrada');
    return { id };
  }

  async removeMany(ids: string[]) {
    await this.deleteOrders(ids);
    return { ids };
  }

  /** Apaga encomendas e devolve o stock das que ainda não estavam canceladas. */
  private async deleteOrders(ids: string[]): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      // Bloqueia as encomendas: um duplo clique ou um cancelamento em paralelo esperam e não devolvem o stock duas vezes
      await this.lockOrders(tx, ids);
      const orders = await tx.order.findMany({ where: { id: { in: ids } }, select: { id: true, status: true } });
      for (const order of orders) {
        await this.applyStockMove(tx, order.id, stockMoveForDelete(order.status));
      }
      const found = orders.map((o) => o.id);
      await tx.payment.deleteMany({ where: { orderId: { in: found } } });
      await tx.orderItem.deleteMany({ where: { orderId: { in: found } } });
      const { count } = await tx.order.deleteMany({ where: { id: { in: found } } });
      return count;
    });
  }

  /** SELECT … FOR UPDATE: as outras transações sobre estas encomendas esperam por esta. */
  private async lockOrders(tx: Prisma.TransactionClient, ids: string[]) {
    if (ids.length === 0) return;
    await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Order" WHERE "id" IN (${Prisma.join(ids)}) FOR UPDATE`);
  }

  /**
   * Devolve (restock) ou volta a descontar (consume) o stock das linhas físicas da encomenda.
   * Ao reativar, só desconta se houver stock: o admin tem de o repor primeiro.
   */
  private async applyStockMove(tx: Prisma.TransactionClient, orderId: string, move: StockMove) {
    if (!move) return;
    const items = await tx.orderItem.findMany({
      where:   { orderId },
      include: { product: { select: { name: true, ebookFile: true, ebookFileEn: true, category: { select: { slug: true } } } } },
    });
    for (const line of orderStockLines(items)) {
      if (move === 'restock') {
        await tx.product.update({ where: { id: line.productId }, data: { stock: { increment: line.quantity } } });
        continue;
      }
      const updated = await tx.product.updateMany({
        where: { id: line.productId, stock: { gte: line.quantity } },
        data:  { stock: { decrement: line.quantity } },
      });
      if (updated.count === 0) {
        const name = items.find((i) => i.productId === line.productId)?.product?.name ?? 'uma das cores de um pack';
        throw new BadRequestException(`Sem stock suficiente de "${name}" para reativar a encomenda.`);
      }
    }
  }

  async updateManyStatus(ids: string[], status: string) {
    return Promise.all(ids.map((id) => this.updateStatus(id, status)));
  }

  /** Backoffice: confirmar à mão (transferência, dinheiro, MB WAY manual ou falha do callback). */
  async confirmPayment(orderId: string) {
    const existing = await this.prisma.order.findUnique({ where: { id: orderId }, select: { status: true } });
    if (!existing) throw new NotFoundException('Encomenda não encontrada');
    const [payment, order] = await this.prisma.$transaction(async (tx) => {
      // Estado relido com a encomenda bloqueada (pode ter sido cancelada entretanto).
      // Encomenda cancelada (stock já devolvido) que afinal foi paga: o stock volta a sair
      await this.lockOrders(tx, [orderId]);
      const current = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { status: true } });
      await this.applyStockMove(tx, orderId, stockMoveForStatus(current.status, 'PAID'));
      return Promise.all([
        tx.payment.update({
          where: { orderId },
          data:  { status: 'CONFIRMED', confirmedAt: new Date() },
        }),
        tx.order.update({
          where: { id: orderId },
          data:  { status: 'PAID' },
          include: { items: true, payment: true },
        }),
      ]);
    });
    // Encomenda online que nunca chegou a ser confirmada: falta o admin e a Batch
    this.afterPaid(order, { isOnline: existing.status === 'AWAITING_PAYMENT' && payment.providerRef !== null });
    return [payment, order];
  }

  /**
   * Callback da IfthenPay. Valida método e valor; é idempotente (a IfthenPay
   * pode repetir a notificação). Se a encomenda já tinha sido cancelada por
   * falta de pagamento, é reativada, o stock volta a ser descontado e o admin é avisado.
   */
  async confirmOnlinePayment(input: { providerRef: string; methods: OnlineMethod[]; amount: unknown }) {
    const payment = await this.prisma.payment.findUnique({
      where:   { providerRef: input.providerRef },
      include: { order: { include: { items: { include: { product: { select: { ebookFile: true, ebookFileEn: true, category: { select: { slug: true } } } } } } } } },
    });
    if (!payment || !input.methods.includes(payment.method as OnlineMethod)) {
      throw new NotFoundException('Pagamento não encontrado');
    }
    if (!amountMatches(payment.order.totalAmount, input.amount)) {
      this.logger.warn(`[Pagamentos] Valor diferente no callback da encomenda ${payment.orderId}`);
      throw new BadRequestException('Valor não corresponde à encomenda');
    }
    if (payment.status === 'CONFIRMED') return { ok: true, already: true };

    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.payment.updateMany({
        where: { id: payment.id, status: { not: 'CONFIRMED' } },
        data:  { status: 'CONFIRMED', confirmedAt: new Date() },
      });
      if (updated.count === 0) return null; // outra notificação chegou primeiro
      // Estado relido com a encomenda bloqueada: o admin pode tê-la cancelado (e devolvido o stock) entretanto.
      // O pagamento já foi recebido, por isso o stock sai mesmo que fique negativo.
      await this.lockOrders(tx, [payment.orderId]);
      const current = await tx.order.findUniqueOrThrow({ where: { id: payment.orderId }, select: { status: true } });
      const wasCancelled = current.status === 'CANCELLED';
      if (wasCancelled) {
        for (const line of orderStockLines(payment.order.items)) {
          await tx.product.update({ where: { id: line.productId }, data: { stock: { decrement: line.quantity } } });
        }
      }
      const order = await tx.order.update({
        where:   { id: payment.orderId },
        data:    { status: 'PAID' },
        include: { items: true, payment: true },
      });
      return { order, wasCancelled };
    });
    if (!result) return { ok: true, already: true };
    const { order, wasCancelled } = result;

    this.afterPaid(order, { isOnline: true });
    if (wasCancelled) {
      this.fireAndForget(() => this.mailService.sendLatePaymentAlert(order), '[Mail] Erro ao avisar pagamento fora de prazo');
    }
    return { ok: true };
  }

  /** Emails, ebooks, fatura, envio para a Batch e (nos pagamentos online) aviso ao admin. */
  private afterPaid(order: any, { isOnline }: { isOnline: boolean }) {
    this.fireAndForget(
      () => this.mailService.sendPaymentConfirmed({
        id:             order.id,
        firstName:      order.firstName,
        email:          order.email,
        totalAmount:    order.totalAmount,
        street:         order.street,
        city:           order.city,
        postalCode:     order.postalCode,
        country:        order.country,
        shippingMethod: order.shippingMethod,
        items:          order.items ?? [],
      }),
      '[Mail] Erro ao enviar confirmação de pagamento',
    );

    this.fireAndForget(
      () => this.ebooks.deliverForOrder(order.id),
      '[Mail] Erro ao entregar ebooks',
    );

    this.fireAndForget(
      () => this.invoicing.issueForOrder(order.id),
      '[Faturação] Erro ao emitir fatura',
    );

    if (isOnline) this.notifyAdminOfOrder(order);
    // Transferência e MB WAY manual também só vão para a Batch quando confirmadas
    if (needsBatchShipment(order)) this.sendToBatch(order);
  }
}
