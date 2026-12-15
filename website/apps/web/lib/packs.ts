/**
 * Packs para grupos (ex.: Pack Turma = 12 bolas): o cliente reparte as bolas
 * pelas cores do pack; sem escolha vão sortidas. Funções puras, partilhadas
 * pela página do produto, carrinho e checkout (a API valida tudo de novo).
 */

/** Cor de um pack, como vem da API pública (GET /products). */
export interface PackComponent {
  id: string;
  name: string;
  nameEn?: string | null;
  color?: string | null;
  colorEn?: string | null;
  stock: number;
  images?: string[];
  slug?: string;
  slugPt?: string | null;
}

/** Quantas bolas de cada cor leva UM pack (enviado à API como `packColors`). */
export interface PackColor {
  productId: string;
  quantity: number;
}

/** Repartição sortida: igual por cor, o resto vai para as primeiras (20 / 3 = 7 + 7 + 6). Igual à da API. */
export function defaultPackSplit(packSize: number, colours: number): number[] {
  if (colours <= 0 || packSize <= 0) return [];
  const base = Math.floor(packSize / colours);
  const remainder = packSize % colours;
  return Array.from({ length: colours }, (_, i) => base + (i < remainder ? 1 : 0));
}

/** Cores sortidas de um pack, pela ordem configurada (sem cores a zero). */
export function assortedPackColors(packSize: number, components: PackComponent[]): PackColor[] {
  const split = defaultPackSplit(packSize, components.length);
  return components
    .map((c, i) => ({ productId: c.id, quantity: split[i] }))
    .filter((c) => c.quantity > 0);
}

export function packColorsTotal(colors: PackColor[]): number {
  return colors.reduce((sum, c) => sum + c.quantity, 0);
}

/** Só cores com quantidade, pela ordem das cores do pack (para comparar e enviar). */
export function normalizePackColors(colors: PackColor[], components?: PackComponent[]): PackColor[] {
  const order = new Map((components ?? []).map((c, i) => [c.id, i]));
  return colors
    .filter((c) => c.quantity > 0)
    .map((c) => ({ productId: c.productId, quantity: c.quantity }))
    .sort((a, b) => (order.get(a.productId) ?? 0) - (order.get(b.productId) ?? 0) || a.productId.localeCompare(b.productId));
}

/** Identidade da mistura de cores (duas misturas iguais dão a mesma linha do carrinho). */
export function packColorsKey(colors?: PackColor[]): string {
  if (!colors || colors.length === 0) return '';
  return [...colors]
    .filter((c) => c.quantity > 0)
    .sort((a, b) => a.productId.localeCompare(b.productId))
    .map((c) => `${c.productId}:${c.quantity}`)
    .join(',');
}

/**
 * Cores a guardar na linha do carrinho: sem nada quando a escolha é a sortida,
 * para que "sortidas" seja sempre a mesma linha e a API faça a repartição.
 */
export function packColorsForCart(packSize: number, components: PackComponent[], colors: PackColor[]): PackColor[] | undefined {
  const chosen = normalizePackColors(colors, components);
  const assorted = assortedPackColors(packSize, components);
  return packColorsKey(chosen) === packColorsKey(assorted) ? undefined : chosen;
}

/** A escolha serve para este pack: só cores do pack e soma igual ao tamanho. */
export function isValidPackSelection(packSize: number, components: PackComponent[], colors: PackColor[]): boolean {
  const allowed = new Set(components.map((c) => c.id));
  return colors.every((c) => allowed.has(c.productId) && Number.isInteger(c.quantity) && c.quantity >= 0)
    && packColorsTotal(colors) === packSize;
}

/** Nome da cor no idioma da página (cor → nome do produto; em inglês, sem tradução cai para o PT). */
export function packColourName(component: PackComponent, locale: string): string {
  if (locale === 'en') {
    return component.colorEn || component.nameEn || component.color || component.name;
  }
  return component.color || component.name;
}

/** "4× Vermelha, 4× Verde, 4× Azul" (sem a lista de cores, cai para o id). */
export function packColorsLabel(colors: PackColor[], components: PackComponent[] | undefined, locale: string): string {
  const byId = new Map((components ?? []).map((c) => [c.id, c]));
  return normalizePackColors(colors, components)
    .map((c) => {
      const component = byId.get(c.productId);
      return `${c.quantity}× ${component ? packColourName(component, locale) : '—'}`;
    })
    .join(', ');
}

/** Preço por bola de um pack, arredondado ao cêntimo. */
export function pricePerBall(price: number, packSize: number): number {
  return packSize > 0 ? Math.round((price / packSize) * 100) / 100 : price;
}
