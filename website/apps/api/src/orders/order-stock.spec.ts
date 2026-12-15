import { orderStockLines, stockMoveForDelete, stockMoveForStatus } from './order-stock';

describe('stockMoveForStatus', () => {
  it('devolve o stock ao cancelar', () => {
    expect(stockMoveForStatus('PENDING', 'CANCELLED')).toBe('restock');
    expect(stockMoveForStatus('PAID', 'CANCELLED')).toBe('restock');
    expect(stockMoveForStatus('SHIPPED', 'CANCELLED')).toBe('restock');
  });

  it('volta a descontar ao reativar uma encomenda cancelada', () => {
    expect(stockMoveForStatus('CANCELLED', 'PENDING')).toBe('consume');
    expect(stockMoveForStatus('CANCELLED', 'PAID')).toBe('consume');
  });

  it('não mexe no stock entre estados ativos nem quando o estado não muda', () => {
    expect(stockMoveForStatus('PENDING', 'PAID')).toBeNull();
    expect(stockMoveForStatus('PAID', 'SHIPPED')).toBeNull();
    expect(stockMoveForStatus('CANCELLED', 'CANCELLED')).toBeNull();
  });
});

describe('stockMoveForDelete', () => {
  it('devolve o stock ao apagar uma encomenda ativa', () => {
    expect(stockMoveForDelete('PENDING')).toBe('restock');
    expect(stockMoveForDelete('DELIVERED')).toBe('restock');
  });

  it('não devolve duas vezes se a encomenda já estava cancelada', () => {
    expect(stockMoveForDelete('CANCELLED')).toBeNull();
  });
});

describe('orderStockLines', () => {
  it('ignora ebooks (ficheiro ou categoria) e soma o mesmo produto', () => {
    const lines = orderStockLines([
      { productId: 'bola', quantity: 2, product: { ebookFile: null, category: { slug: 'bolas' } } },
      { productId: 'bola', quantity: 1, product: { ebookFile: null, category: { slug: 'bolas' } } }, // oferta
      { productId: 'ebook-pago', quantity: 1, product: { ebookFile: 'ebooks/a.pdf' } },
      { productId: 'ebook-cat', quantity: 1, product: { category: { slug: 'ebooks' } } },
      { productId: 'meias', quantity: 3, product: null },
    ]);

    expect(lines).toEqual([
      { productId: 'bola', quantity: 3 },
      { productId: 'meias', quantity: 3 },
    ]);
  });

  it('ignora quantidades inválidas', () => {
    expect(orderStockLines([{ productId: 'x', quantity: 0 }])).toEqual([]);
  });

  it('desdobra os packs nas bolas de cada cor (× número de packs) e soma às bolas soltas', () => {
    const lines = orderStockLines([
      { productId: 'pack-turma', quantity: 2, packContents: [
        { productId: 'vermelha', name: 'Bola Vermelha', quantity: 8 },
        { productId: 'azul', name: 'Bola Azul', quantity: 4 },
      ], product: { ebookFile: null, category: { slug: 'packs' } } },
      { productId: 'azul', quantity: 1, product: null },
    ]);

    expect(lines).toEqual([
      { productId: 'vermelha', quantity: 16 },
      { productId: 'azul', quantity: 9 },
    ]);
  });
});
