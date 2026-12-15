import { defaultPackSplit, expandPackLines, packLabel, resolvePackContents } from './pack-contents';

const balls = [
  { id: 'red', name: 'Bola Vermelha' },
  { id: 'green', name: 'Bola Verde' },
  { id: 'blue', name: 'Bola Azul' },
];

describe('defaultPackSplit', () => {
  it('splits evenly when the pack size divides by the number of colours', () => {
    expect(defaultPackSplit(12, 3)).toEqual([4, 4, 4]);
  });

  it('gives the remainder to the first colours', () => {
    expect(defaultPackSplit(20, 3)).toEqual([7, 7, 6]);
  });

  it('returns an empty split without colours', () => {
    expect(defaultPackSplit(12, 0)).toEqual([]);
  });
});

describe('resolvePackContents', () => {
  it('uses the assorted split when the customer chose nothing', () => {
    expect(resolvePackContents(12, balls, undefined)).toEqual([
      { productId: 'red', name: 'Bola Vermelha', quantity: 4 },
      { productId: 'green', name: 'Bola Verde', quantity: 4 },
      { productId: 'blue', name: 'Bola Azul', quantity: 4 },
    ]);
  });

  it('keeps the chosen quantities, in the pack order, without zero lines', () => {
    const contents = resolvePackContents(12, balls, [
      { productId: 'blue', quantity: 2 },
      { productId: 'red', quantity: 10 },
      { productId: 'green', quantity: 0 },
    ]);
    expect(contents).toEqual([
      { productId: 'red', name: 'Bola Vermelha', quantity: 10 },
      { productId: 'blue', name: 'Bola Azul', quantity: 2 },
    ]);
  });

  it('adds up repeated colours', () => {
    const contents = resolvePackContents(12, balls, [
      { productId: 'red', quantity: 6 },
      { productId: 'red', quantity: 6 },
    ]);
    expect(contents).toEqual([{ productId: 'red', name: 'Bola Vermelha', quantity: 12 }]);
  });

  it('rejects a selection that does not add up to the pack size', () => {
    expect(() => resolvePackContents(12, balls, [{ productId: 'red', quantity: 11 }])).toThrow(/12/);
  });

  it('rejects a colour that is not part of the pack', () => {
    expect(() => resolvePackContents(12, balls, [{ productId: 'socks', quantity: 12 }])).toThrow();
  });

  it('rejects negative or fractional quantities', () => {
    expect(() => resolvePackContents(12, balls, [{ productId: 'red', quantity: 13 }, { productId: 'blue', quantity: -1 }])).toThrow();
    expect(() => resolvePackContents(12, balls, [{ productId: 'red', quantity: 11.5 }, { productId: 'blue', quantity: 0.5 }])).toThrow();
  });

  it('rejects a pack without colours configured', () => {
    expect(() => resolvePackContents(12, [], undefined)).toThrow();
  });
});

describe('expandPackLines', () => {
  it('replaces each pack line by its colours, multiplied by the number of packs', () => {
    const lines = expandPackLines([
      { productId: 'pack-turma', name: 'Pack Turma', quantity: 2, packContents: [
        { productId: 'red', name: 'Bola Vermelha', quantity: 8 },
        { productId: 'blue', name: 'Bola Azul', quantity: 4 },
      ] },
      { productId: 'socks', name: 'Meias', quantity: 1 },
    ]);
    expect(lines).toEqual([
      { productId: 'red', name: 'Bola Vermelha', quantity: 16 },
      { productId: 'blue', name: 'Bola Azul', quantity: 8 },
      { productId: 'socks', name: 'Meias', quantity: 1 },
    ]);
  });

  it('keeps the other fields of normal lines', () => {
    const line = { productId: 'socks', name: 'Meias', quantity: 1, size: 'M', packContents: null };
    expect(expandPackLines([line])).toEqual([line]);
  });

  it('ignores malformed pack contents coming from the database', () => {
    const lines = expandPackLines([
      { productId: 'pack', name: 'Pack', quantity: 1, packContents: [{ productId: 'red', quantity: 'x' }, null] as any },
    ]);
    expect(lines).toEqual([]);
  });
});

describe('packLabel', () => {
  it('appends the colours to the pack name', () => {
    expect(packLabel('Pack Turma', [
      { productId: 'red', name: 'Bola Vermelha', quantity: 8 },
      { productId: 'blue', name: 'Bola Azul', quantity: 4 },
    ])).toBe('Pack Turma (8× Bola Vermelha, 4× Bola Azul)');
  });

  it('keeps the name of normal lines', () => {
    expect(packLabel('Meias', null)).toBe('Meias');
  });
});
