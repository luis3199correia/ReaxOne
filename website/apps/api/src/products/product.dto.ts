import { PartialType } from '@nestjs/mapped-types';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  Max,
  Min,
  ValidateBy,
} from 'class-validator';
import { isValidEbookKey } from '../ebooks/ebook-files';

const MAX_FEATURED_REORDER = 200;
export const MAX_RELATED_PRODUCTS = 12;
export const MAX_PACK_COMPONENTS = 12;
const MAX_PACK_SIZE = 500;
const SKU_FORMAT = /^[A-Za-z0-9._-]{1,64}$/;

const DOWNLOAD_URL_OPTIONS ={ protocols: ['http', 'https'], require_protocol: true };

/** Chave do PDF no bucket R2 privado, ex: ebooks/padel-pt.pdf */
function IsEbookKey() {
  return ValidateBy({
    name: 'isEbookKey',
    validator: {
      validate: (value: unknown) => typeof value === 'string' && isValidEbookKey(value),
      defaultMessage: () => 'Ficheiro do ebook inválido: indica o nome no bucket, ex: ebooks/nome.pdf',
    },
  });
}

// Campos aceites na criação/edição de produtos (backoffice).
// O ValidationPipe global (whitelist + forbidNonWhitelisted) rejeita o resto.
export class CreateProductDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  nameEn?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  slug: string;

  // URL em português (opcional). Vazio/null = o PT usa o `slug`.
  @IsOptional()
  @IsString()
  @MaxLength(200)
  slugPt?: string | null;

  // Referência do artigo na Batch; vazio na criação → gerado automaticamente (RX-0001…)
  @IsOptional()
  @IsString()
  @Matches(SKU_FORMAT, { message: 'SKU inválido: usa só letras, números, ponto, hífen ou underscore (máx. 64).' })
  sku?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  descriptionEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  color?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  colorEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  groupId?: string;

  @IsNumber()
  @Min(0)
  price: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @IsOptional()
  @IsInt()
  @Min(0)
  stock?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  // Aparece primeiro na loja (ordenação por omissão), ex.: o Pack nos Ebooks
  @IsOptional()
  @IsBoolean()
  pinnedInShop?: boolean;

  @IsOptional()
  @IsString()
  categoryId?: string;

  // Produtos relacionados, pela ordem em que aparecem (substitui a lista atual)
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_RELATED_PRODUCTS)
  @ArrayUnique()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  relatedIds?: string[];

  // Pack para grupos: nº de unidades (ex.: 12) a repartir pelas cores (null = não é pack)
  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(MAX_PACK_SIZE)
  packSize?: number | null;

  // Cores do pack (produtos físicos), pela ordem do seletor (substitui a lista atual)
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_PACK_COMPONENTS)
  @ArrayUnique()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  packComponentIds?: string[];

  // Guia do pack (professor/treinador): PDF no R2, enviado como os ebooks (null limpa)
  @IsOptional()
  @IsEbookKey()
  guideFile?: string | null;

  @IsOptional()
  @IsEbookKey()
  guideFileEn?: string | null;

  // Ebooks pagos: PDF no bucket R2 privado, enviado em anexo após o pagamento (null limpa)
  @IsOptional()
  @IsEbookKey()
  ebookFile?: string | null;

  @IsOptional()
  @IsEbookKey()
  ebookFileEn?: string | null;

  // Links públicos de download dos ebooks gratuitos (null limpa o valor)
  @IsOptional()
  @IsUrl(DOWNLOAD_URL_OPTIONS)
  @MaxLength(500)
  downloadUrl?: string | null;

  @IsOptional()
  @IsUrl(DOWNLOAD_URL_OPTIONS)
  @MaxLength(500)
  downloadUrlEn?: string | null;
}

export class UpdateProductDto extends PartialType(CreateProductDto) {}

/** Nova ordem dos produtos em destaque: ids pela ordem pretendida. */
export class ReorderFeaturedDto {
  @IsArray()
  @ArrayMaxSize(MAX_FEATURED_REORDER)
  @ArrayUnique()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  ids: string[];
}
