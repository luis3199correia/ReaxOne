import { packStock, withPackComponents } from './pack-view';

const ball = (id: string, stock: number, active = true) => ({
  component: {
    id, name: `Bola ${id}`, nameEn: null, color: id, colorEn: null,
    stock, images: [], active, slug: `ball-${id}`, slugPt: null,
  },
});

describe('packStock', () => {
  it('counts how many full packs the balls of all colours make', () => {
    expect(packStock(12, [{ stock: 10 }, { stock: 10 }, { stock: 5 }])).toBe(2);
  });

  it('ignores negative stock', () => {
    expect(packStock(12, [{ stock: -3 }, { stock: 12 }])).toBe(1);
  });

  it('returns 0 for an invalid pack size', () => {
    expect(packStock(0, [{ stock: 10 }])).toBe(0);
  });
});

describe('withPackComponents', () => {
  it('lists only active colours and derives the stock of a pack', () => {
    const view = withPackComponents({
      packSize: 12, stock: 999,
      packComponents: [ball('red', 10), ball('blue', 10), ball('old', 50, false)],
    });
    expect(view.stock).toBe(1);
    expect(view.packComponents.map((c) => c.id)).toEqual(['red', 'blue']);
    expect(view.packComponentIds).toEqual(['red', 'blue', 'old']);
  });

  it('leaves normal products untouched, with empty pack lists', () => {
    const view = withPackComponents({ packSize: null, stock: 7, packComponents: [] });
    expect(view).toEqual({ packSize: null, stock: 7, packComponents: [], packComponentIds: [] });
  });
});
