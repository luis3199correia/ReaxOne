import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export const QUOTE_ENTITY_TYPES = ['SCHOOL', 'CLUB', 'OTHER'] as const;
export const QUOTE_STATUSES = ['NEW', 'ANSWERED', 'WON', 'LOST'] as const;
export const QUOTE_LOCALES = ['pt', 'en'] as const;
export const QUOTE_MAX_QUANTITY = 10_000;

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Corpo de POST /quotes (formulário "Pedir orçamento"). */
export class CreateQuoteRequestDto {
  @IsIn(QUOTE_ENTITY_TYPES)
  entityType: (typeof QUOTE_ENTITY_TYPES)[number];

  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(200)
  entityName: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(20)
  nif?: string;

  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(100)
  contactName: string;

  @Transform(trim) @IsEmail() @MaxLength(254)
  email: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(30)
  phone?: string;

  @IsInt() @Min(1) @Max(QUOTE_MAX_QUANTITY)
  quantity: number;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(3000)
  message?: string;

  // "Quero entrega em mão com aula de demonstração" (tratado caso a caso)
  @IsOptional() @IsBoolean()
  handDelivery?: boolean;

  @IsOptional() @IsIn(QUOTE_LOCALES)
  locale?: (typeof QUOTE_LOCALES)[number];
}

/** Backoffice: estado do pedido. */
export class UpdateQuoteRequestDto {
  @IsIn(QUOTE_STATUSES)
  status: (typeof QUOTE_STATUSES)[number];
}
