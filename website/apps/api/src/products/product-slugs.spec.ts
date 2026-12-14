import { normalizeSlugPt, relatedIdsFor, withRelatedIds } from './product-slugs';

describe('normalizeSlugPt', () => {
  it('limpa espaços e trata vazio como sem slug PT', () => {
    expect(normalizeSlugPt('  pack-padel-sem-lesoes ')).toBe('pack-padel-sem-lesoes');
    expect(normalizeSlugPt('   ')).toBeNull();
    expect(normalizeSlugPt(null)).toBeNull();
    expect(normalizeSlugPt(undefined)).toBeNull();
  });
});

describe('relatedIdsFor', () => {
  it('mantém a ordem, tira repetidos e o próprio produto', () => {
    expect(relatedIdsFor('a', ['c', 'a', 'b', 'c'])).toEqual(['c', 'b']);
  });
});

describe('withRelatedIds', () => {
  it('expõe os ids relacionados pela ordem e esconde a relação', () => {
    const result = withRelatedIds({ id: 'a', relatedTo: [{ relatedId: 'x' }, { relatedId: 'y' }] });
    expect(result).toEqual({ id: 'a', relatedIds: ['x', 'y'] });
  });

  it('devolve lista vazia quando não há relacionados', () => {
    expect(withRelatedIds({ id: 'a', relatedTo: undefined })).toEqual({ id: 'a', relatedIds: [] });
  });
});
