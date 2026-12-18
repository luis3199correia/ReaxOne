import { Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductDto, UpdateProductDto } from './product.dto';
import { isEbookProduct, isFreeEbook } from './free-ebook';
import { buildBatchCatalogCsv, nextSku } from './batch-catalog';
import { relatedIdsFor, normalizeSlugPt, withRelatedIds } from './product-slugs';
import { PACK_INCLUDE, withPackComponents } from './pack-view';
import { frontendBaseUrl } from '../common/frontend-url';

const RELATED_INCLUDE = { relatedTo: { select: { relatedId: true }, orderBy: { position: 'asc' as const } } };

/**
 * Versão pública do produto: nunca expõe o caminho do ficheiro do ebook
 * (seria um download grátis). Indica apenas se é ebook.
 */
function toPublic<T extends {
  price: number;
  ebookFile?: string | null;
  ebookFileEn?: string | null;
  downloadUrl?: string | null;
  downloadUrlEn?: string | null;
  guideFile?: string | null;
  guideFileEn?: string | null;
  category?: { slug: string } | null;
}>(product: T) {
  const { ebookFile, ebookFileEn, downloadUrl, downloadUrlEn, guideFile, guideFileEn, ...rest } = product;
  const free = isFreeEbook(product);
  // Os links de download só são públicos quando o ebook é gratuito
  const links = free ? { downloadUrl: downloadUrl ?? null, downloadUrlEn: downloadUrlEn ?? null } : {};
  return { ...rest, ...links, isEbook: isEbookProduct(product), isFreeEbook: free };
}

@Injectable()
export class ProductsService {
  constructor(private prisma: PrismaService) {}

  // Pública — produtos ativos, sem ebookFile
  async findAllPublic(featured?: boolean) {
    const products = await this.findAll(true, featured);
    return products.map(toPublic);
  }

  // Pública — produto por slug, sem ebookFile
  async findBySlugPublic(slug: string) {
    return toPublic(await this.findBySlug(slug));
  }

  async findAll(active = true, featured?: boolean) {
    const products = await this.prisma.product.findMany({
      where: {
        ...(active ? { active: true } : {}),
        ...(featured !== undefined ? { featured } : {}),
      },
      include: { category: true, ...RELATED_INCLUDE, ...PACK_INCLUDE },
      // Destaques seguem a ordem definida no backoffice
      orderBy: featured
        ? [{ featuredOrder: 'asc' }, { createdAt: 'desc' }]
        : { createdAt: 'desc' },
    });
    return products.map((p) => withPackComponents(withRelatedIds(p)));
  }

  /** Grava a ordem dos destaques: a posição no array passa a ser o featuredOrder. */
  async reorderFeatured(ids: string[]) {
    const count = await this.prisma.product.count({ where: { id: { in: ids }, featured: true } });
    if (count !== ids.length) {
      throw new BadRequestException('A lista contém produtos inexistentes ou que não estão em destaque.');
    }
    await this.prisma.$transaction(
      ids.map((id, index) =>
        this.prisma.product.update({ where: { id }, data: { featuredOrder: index } }),
      ),
    );
    return { ok: true };
  }

  /** Posição para um novo destaque: vai para o fim da lista. */
  private async nextFeaturedOrder() {
    const { _max } = await this.prisma.product.aggregate({
      where: { featured: true },
      _max: { featuredOrder: true },
    });
    return (_max.featuredOrder ?? -1) + 1;
  }

  /** Aceita o slug (EN e URLs antigos) ou o slugPt; a página redireciona para o do idioma. */
  async findBySlug(slug: string) {
    const product = await this.prisma.product.findFirst({
      where:   { OR: [{ slug }, { slugPt: slug }] },
      include: { category: true, variants: true, ...RELATED_INCLUDE, ...PACK_INCLUDE },
    });
    if (!product) throw new NotFoundException('Produto não encontrado');
    return withPackComponents(withRelatedIds(product));
  }

  async findById(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: { category: true, variants: true },
    });
    if (!product) throw new NotFoundException('Produto não encontrado');
    return product;
  }

  async create(data: CreateProductDto) {
    const { relatedIds, packComponentIds, slugPt, ...rest } = data;
    const order = data.featured ? { featuredOrder: await this.nextFeaturedOrder() } : {};
    const sku = data.sku?.trim() || await this.generateSku();
    const slugPtData = slugPt !== undefined ? { slugPt: normalizeSlugPt(slugPt) } : {};
    await this.assertSlugsFree(null, rest.slug, slugPtData.slugPt);
    if (relatedIds !== undefined) await this.assertRelatedExist(relatedIdsFor('', relatedIds));
    if (packComponentIds !== undefined) await this.assertPackComponents(null, packComponentIds);
    const product = await this.withSkuConflict(() => this.prisma.product.create({ data: { ...rest, ...slugPtData, sku, ...order } }));
    if (relatedIds !== undefined) await this.setRelated(product.id, relatedIds);
    if (packComponentIds !== undefined) await this.setPackComponents(product.id, packComponentIds);
    return product;
  }

  async update(id: string, data: UpdateProductDto) {
    let order = {};
    if (data.featured === true) {
      const current = await this.prisma.product.findUnique({ where: { id }, select: { featured: true } });
      if (current && !current.featured) order = { featuredOrder: await this.nextFeaturedOrder() };
    }
    // SKU vazio na edição = manter o atual (a Batch identifica o artigo por ele)
    const { sku, relatedIds, packComponentIds, slugPt, ...rest } = data;
    const skuData = sku?.trim() ? { sku: sku.trim() } : {};
    const slugPtData = slugPt !== undefined ? { slugPt: normalizeSlugPt(slugPt) } : {};
    await this.assertSlugsFree(id, rest.slug, slugPtData.slugPt);
    // Validados antes de gravar: um erro nos relacionados não deixa o produto meio guardado
    if (relatedIds !== undefined) await this.assertRelatedExist(relatedIdsFor(id, relatedIds));
    if (packComponentIds !== undefined) await this.assertPackComponents(id, packComponentIds);
    const product = await this.withSkuConflict(
      () => this.prisma.product.update({ where: { id }, data: { ...rest, ...slugPtData, ...skuData, ...order } }),
    );
    if (relatedIds !== undefined) await this.setRelated(id, relatedIds);
    if (packComponentIds !== undefined) await this.setPackComponents(id, packComponentIds);
    return product;
  }

  /** Substitui os relacionados de um produto; a posição no array é a ordem de apresentação. */
  private async setRelated(productId: string, ids: string[]) {
    const relatedIds = relatedIdsFor(productId, ids);
    await this.prisma.$transaction([
      this.prisma.productRelation.deleteMany({ where: { productId } }),
      this.prisma.productRelation.createMany({
        data: relatedIds.map((relatedId, position) => ({ productId, relatedId, position })),
      }),
    ]);
  }

  /** Substitui as cores de um pack; a posição no array é a ordem no seletor. */
  private async setPackComponents(packId: string, ids: string[]) {
    const componentIds = relatedIdsFor(packId, ids);
    await this.prisma.$transaction([
      this.prisma.packComponent.deleteMany({ where: { packId } }),
      this.prisma.packComponent.createMany({
        data: componentIds.map((componentId, position) => ({ packId, componentId, position })),
      }),
    ]);
  }

  /** As cores de um pack são produtos físicos normais (nem packs nem ebooks). */
  private async assertPackComponents(packId: string | null, ids: string[]) {
    const unique = relatedIdsFor(packId ?? '', ids);
    const components = await this.prisma.product.findMany({
      where:  { id: { in: unique } },
      select: { packSize: true, ebookFile: true, ebookFileEn: true, category: { select: { slug: true } } },
    });
    if (components.length !== unique.length) {
      throw new BadRequestException('As cores do pack contêm produtos inexistentes.');
    }
    if (components.some((c) => c.packSize || isEbookProduct(c))) {
      throw new BadRequestException('As cores de um pack têm de ser produtos físicos (não podem ser packs nem ebooks).');
    }
  }

  private async assertRelatedExist(ids: string[]) {
    const count = await this.prisma.product.count({ where: { id: { in: ids } } });
    if (count !== ids.length) {
      throw new BadRequestException('A lista de relacionados contém produtos inexistentes.');
    }
  }

  /**
   * O slug e o slugPt partilham o mesmo espaço de URLs (/loja/<x> procura nos dois),
   * por isso nenhum pode repetir o slug ou o slugPt de outro produto.
   */
  private async assertSlugsFree(id: string | null, slug?: string, slugPt?: string | null) {
    const values = [slug, slugPt].filter((v): v is string => !!v);
    if (values.length === 0) return;
    if (slug && slugPt && slug === slugPt) {
      throw new BadRequestException('O slug PT tem de ser diferente do slug principal.');
    }
    const clash = await this.prisma.product.findFirst({
      where: {
        ...(id ? { id: { not: id } } : {}),
        OR: [{ slug: { in: values } }, { slugPt: { in: values } }],
      },
      select: { name: true },
    });
    if (clash) throw new ConflictException(`O URL já é usado pelo produto "${clash.name}".`);
  }

  /** CSV do catálogo (produtos físicos) para importar na Batch. */
  async exportBatchCsv(): Promise<string> {
    const products = await this.prisma.product.findMany({
      select: {
        id: true, name: true, sku: true, price: true, images: true, ebookFile: true, ebookFileEn: true, packSize: true,
        category: { select: { slug: true } },
      },
      orderBy: { sku: 'asc' },
    });
    return buildBatchCatalogCsv(products, frontendBaseUrl());
  }

  private async generateSku(): Promise<string> {
    const rows = await this.prisma.product.findMany({ where: { sku: { not: null } }, select: { sku: true } });
    return nextSku(rows.map((r) => r.sku));
  }

  /** SKU repetido (P2002 no campo sku) → 409 com mensagem clara. */
  private async withSkuConflict<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error: any) {
      if (error?.code === 'P2002' && String(error?.meta?.target ?? '').includes('sku')) {
        throw new ConflictException('Já existe um produto com este SKU.');
      }
      throw error;
    }
  }

  async delete(id: string) {
    try {
      return await this.prisma.product.delete({ where: { id } });
    } catch (error: any) {
      // P2003 = foreign key constraint (produto tem encomendas associadas)
      if (error?.code === 'P2003' || error?.code === 'P2014') {
        throw new ConflictException(
          'Este produto tem encomendas associadas e não pode ser apagado. Desativa-o em vez disso.',
        );
      }
      throw error;
    }
  }
}
