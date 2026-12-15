import { formatPrice } from './money';

// pt-PT usa um espaço não separável antes do €
const NBSP = ' ';

describe('formatPrice', () => {
  it('formata em PT com vírgula decimal e € no fim', () => {
    expect(formatPrice(109.8)).toBe(`109,80${NBSP}€`);
  });

  it('mostra sempre os cêntimos, mesmo em valores redondos', () => {
    expect(formatPrice(35)).toBe(`35,00${NBSP}€`);
  });

  it('arredonda a 2 casas decimais', () => {
    expect(formatPrice(9.899)).toBe(`9,90${NBSP}€`);
  });

  it('formata zero', () => {
    expect(formatPrice(0)).toBe(`0,00${NBSP}€`);
  });
});
