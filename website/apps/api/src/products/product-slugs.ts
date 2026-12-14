/** Slug PT vazio (ou só espaços) = sem URL próprio em português. */
export function normalizeSlugPt(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/** Relacionados sem o próprio produto e sem repetidos, mantendo a ordem escolhida. */
export function relatedIdsFor(productId: string, ids: string[]): string[] {
  return [...new Set(ids)].filter((id) => id !== productId);
}

/** Troca a relação `relatedTo` (já ordenada) por uma lista simples de ids. */
export function withRelatedIds<T extends { relatedTo?: Array<{ relatedId: string }> }>(product: T) {
  const { relatedTo, ...rest } = product;
  return { ...rest, relatedIds: (relatedTo ?? []).map((r) => r.relatedId) };
}
