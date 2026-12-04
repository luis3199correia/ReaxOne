import { contactError, normalizeContact } from './order-contact';

const FULL = { phone: '912345678', street: 'Rua A, 1', city: 'Porto', postalCode: '4000-001' };

describe('contactError', () => {
  it('encomenda com envio: aceita quando tem telemóvel e morada completa', () => {
    expect(contactError({ ...FULL, paymentMethod: 'CARD' }, false)).toBeNull();
  });

  it('encomenda com envio: exige telemóvel, morada, localidade e código postal', () => {
    for (const field of ['phone', 'street', 'city', 'postalCode'] as const) {
      expect(contactError({ ...FULL, [field]: '  ', paymentMethod: 'CARD' }, false)).not.toBeNull();
      expect(contactError({ ...FULL, [field]: undefined, paymentMethod: 'CARD' }, false)).not.toBeNull();
    }
  });

  it('só ebooks: não exige telemóvel nem morada', () => {
    expect(contactError({ paymentMethod: 'CARD' }, true)).toBeNull();
    expect(contactError({ paymentMethod: 'MULTIBANCO' }, true)).toBeNull();
  });

  it('só ebooks com fatura com NIF: exige morada, localidade e código postal', () => {
    const invoice = { paymentMethod: 'CARD', wantsInvoice: true, nif: '509999999' };
    expect(contactError(invoice, true)).not.toBeNull();
    expect(contactError({ ...invoice, street: 'Rua A, 1', city: 'Porto' }, true)).not.toBeNull();
    expect(contactError({ ...invoice, street: 'Rua A, 1', city: 'Porto', postalCode: '4000-001' }, true)).toBeNull();
  });

  it('só ebooks: sem NIF (ou sem pedir fatura) não exige morada', () => {
    expect(contactError({ paymentMethod: 'CARD', wantsInvoice: true, nif: '  ' }, true)).toBeNull();
    expect(contactError({ paymentMethod: 'CARD', wantsInvoice: false, nif: '509999999' }, true)).toBeNull();
  });

  it('levantamento no local sem NIF: exige telemóvel mas não a morada', () => {
    expect(contactError({ phone: '912345678', paymentMethod: 'CASH' }, false, true)).toBeNull();
    expect(contactError({ phone: '912345678', paymentMethod: 'CARD', wantsInvoice: true, nif: ' ' }, false, true)).toBeNull();
    expect(contactError({ paymentMethod: 'CASH' }, false, true)).not.toBeNull();
  });

  it('levantamento no local com fatura com NIF: exige morada, localidade e código postal', () => {
    const invoice = { phone: '912345678', paymentMethod: 'CASH', wantsInvoice: true, nif: '509999999' };
    expect(contactError(invoice, false, true)).not.toBeNull();
    expect(contactError({ ...invoice, street: 'Rua A, 1', city: 'Porto', postalCode: '4000-001' }, false, true)).toBeNull();
  });

  it('só ebooks com MB WAY: exige um número (telemóvel ou número MB WAY)', () => {
    expect(contactError({ paymentMethod: 'MBWAY' }, true)).not.toBeNull();
    expect(contactError({ paymentMethod: 'MBWAY', phone: '912345678' }, true)).toBeNull();
    expect(contactError({ paymentMethod: 'MBWAY', mbwayPhone: '912345678' }, true)).toBeNull();
  });
});

describe('país', () => {
  it('só ebooks: aceita qualquer código ISO de 2 letras (Brasil, Reino Unido, EUA…)', () => {
    for (const country of ['BR', 'GB', 'US', 'pt']) {
      expect(contactError({ paymentMethod: 'CARD', country }, true)).toBeNull();
    }
  });

  it('rejeita um país que não é um código ISO', () => {
    expect(contactError({ paymentMethod: 'CARD', country: 'Brasil' }, true)).not.toBeNull();
    expect(contactError({ ...FULL, paymentMethod: 'CARD', country: '<b>' }, false)).not.toBeNull();
  });

  it('guarda o país em maiúsculas; Portugal quando não vem', () => {
    expect(normalizeContact({ country: ' br ' }).country).toBe('BR');
    expect(normalizeContact({}).country).toBe('PT');
  });
});

describe('normalizeContact', () => {
  it('guarda textos vazios quando os dados não vêm (só ebooks)', () => {
    expect(normalizeContact({})).toEqual({ phone: '', street: '', city: '', postalCode: '', country: 'PT' });
  });

  it('usa o número MB WAY como telefone quando o telefone não vem', () => {
    expect(normalizeContact({ mbwayPhone: ' 912345678 ' }).phone).toBe('912345678');
  });

  it('tira espaços à volta dos dados', () => {
    expect(normalizeContact({ ...FULL, street: '  Rua A, 1 ' })).toEqual({ ...FULL, country: 'PT' });
  });
});
