/**
 * Packs para grupos (ex.: Pack Turma = 12 bolas): o cliente reparte as unidades
 * pelas cores do pack; sem escolha vão sortidas. A encomenda e a fatura têm uma
 * só linha (o pack), com as cores em `OrderItem.packContents`; o stock e a Batch
 * usam as bolas de cada cor (ver expandPackLines). Funções puras.
 */

export interface PackComponentRef {
  id: string;
  name: string;
}

export interface PackSelection {
  productId: string;
  quantity: number;
}

/** Cores de UM pack, guardadas na linha da encomenda (type, para ser JSON do Prisma). */
export type PackContent = {
  productId: string;
  name: string;
  quantity: number;
};

export class PackSelectionError extends Error {}

/** Repartição sortida: igual por cor, o resto vai para as primeiras (20 / 3 = 7 + 7 + 6). */
export function defaultPackSplit(packSize: number, colours: number): number[] {
  if (colours <= 0) return [];
  const base = Math.floor(packSize / colours);
  const remainder = packSize % colours;
  return Array.from({ length: colours }, (_, i) => base + (i < remainder ? 1 : 0));
}

/**
 * Valida a escolha do cliente e devolve as cores do pack pela ordem configurada,
 * sem linhas a zero. Sem escolha, devolve a repartição sortida.
 */
export function resolvePackContents(
  packSize: number,
  components: PackComponentRef[],
  selection: PackSelection[] | undefined,
): PackContent[] {
  if (components.length === 0) {
    throw new PackSelectionError('Este pack ainda não tem cores configuradas.');
  }
  if (!selection || selection.length === 0) {
    const split = defaultPackSplit(packSize, components.length);
    return components
      .map((c, i) => ({ productId: c.id, name: c.name, quantity: split[i] }))
      .filter((c) => c.quantity > 0);
  }

  const allowed = new Set(components.map((c) => c.id));
  const chosen = new Map<string, number>();
  for (const s of selection) {
    if (!allowed.has(s.productId)) throw new PackSelectionError('Uma das cores escolhidas não faz parte do pack.');
    if (!Number.isInteger(s.quantity) || s.quantity < 0) throw new PackSelectionError('Quantidade de cor inválida.');
    chosen.set(s.productId, (chosen.get(s.productId) ?? 0) + s.quantity);
  }

  const total = [...chosen.values()].reduce((a, b) => a + b, 0);
  if (total !== packSize) {
    throw new PackSelectionError(`As cores do pack têm de somar ${packSize} unidades (escolheste ${total}).`);
  }

  return components
    .filter((c) => (chosen.get(c.id) ?? 0) > 0)
    .map((c) => ({ productId: c.id, name: c.name, quantity: chosen.get(c.id)! }));
}

/** Lê `packContents` vindo da base de dados (Json), descartando entradas inválidas. */
export function parsePackContents(value: unknown): PackContent[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((c): c is PackContent =>
      !!c && typeof c === 'object'
      && typeof (c as PackContent).productId === 'string'
      && Number.isInteger((c as PackContent).quantity) && (c as PackContent).quantity > 0)
    .map((c) => ({ productId: c.productId, name: typeof c.name === 'string' ? c.name : '', quantity: c.quantity }));
}

interface LineWithPack {
  productId: string;
  name: string;
  quantity: number;
  packContents?: unknown;
}

/**
 * Troca cada linha de pack pelas bolas de cada cor (× número de packs).
 * As outras linhas passam sem alterações.
 */
export function expandPackLines<T extends LineWithPack>(lines: T[]): Array<T | PackContent> {
  return lines.flatMap((line): Array<T | PackContent> => {
    if (line.packContents == null) return [line];
    return parsePackContents(line.packContents).map((c) => ({
      productId: c.productId,
      name: c.name,
      quantity: c.quantity * line.quantity,
    }));
  });
}

/** Nome da linha com as cores do pack, para emails e backoffice. */
export function packLabel(name: string, packContents: unknown): string {
  const contents = parsePackContents(packContents);
  if (contents.length === 0) return name;
  return `${name} (${contents.map((c) => `${c.quantity}× ${c.name}`).join(', ')})`;
}
