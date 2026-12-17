import { pickupWhatsappMessage } from './pickup';

const MORNING_IN_LISBON = new Date('2026-12-17T10:30:00Z');
const AFTERNOON_IN_LISBON = new Date('2026-12-17T15:00:00Z');
const NIGHT_IN_LISBON = new Date('2026-12-17T21:00:00Z');

describe('pickupWhatsappMessage', () => {
  it('builds the default pickup message with greeting, products and order reference', () => {
    const message = pickupWhatsappMessage(
      ' Marcelo ',
      'Z8C5KMNS',
      [{ name: 'Bola de Reação ReaxOne – Rosa Choque', quantity: 1 }],
      MORNING_IN_LISBON,
    );

    expect(message).toBe([
      'Olá Marcelo, bom dia! 👋',
      'Sou o João, da ReaxOne®. Obrigado pela tua encomenda: 1 bola de reação Rosa Choque (ref. #Z8C5KMNS) 🦈',
      '',
      'Escolheste levantamento, por isso vamos combinar a entrega. Posso entregar no Spin Padel, em Fitares. Que dia e hora te dão mais jeito?',
      '',
      'Qualquer dúvida, diz.',
      'João · ReaxOne®',
    ].join('\n'));
  });

  it('uses a plain ® without emoji variation selectors', () => {
    const message = pickupWhatsappMessage('Ana', 'X', [], MORNING_IN_LISBON);

    expect(message).not.toMatch(/[\uFE0E\uFE0F]/);
  });

  it('greets according to the time of day in Lisbon', () => {
    expect(pickupWhatsappMessage('Ana', 'X', [], AFTERNOON_IN_LISBON)).toMatch(/^Olá Ana, boa tarde!/);
    expect(pickupWhatsappMessage('Ana', 'X', [], NIGHT_IN_LISBON)).toMatch(/^Olá Ana, boa noite!/);
  });

  it('lists several products, pluralises quantities and leaves out gifts', () => {
    const message = pickupWhatsappMessage('Ana', 'AB12', [
      { name: 'Bola de Reação ReaxOne – Rosa Choque', quantity: 2 },
      { name: 'Bola de Reação ReaxOne – Azul', quantity: 1 },
      { name: 'Bola de Reação ReaxOne – Verde', quantity: 1, isGift: true },
    ], MORNING_IN_LISBON);

    expect(message).toContain('encomenda: 2 bolas de reação Rosa Choque e 1 bola de reação Azul (ref. #AB12) 🦈');
  });

  it('falls back to the reference alone when there are no products', () => {
    expect(pickupWhatsappMessage('Ana', 'AB12', [], MORNING_IN_LISBON)).toContain('encomenda: ref. #AB12 🦈');
  });
});
