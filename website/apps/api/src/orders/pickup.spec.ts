import { PICKUP_ADDRESS, PICKUP_PLACE, pickupWhatsappMessage } from './pickup';

describe('pickupWhatsappMessage', () => {
  it('builds the default pickup message with the customer name and order reference', () => {
    const message = pickupWhatsappMessage(' Ana ', 'Z8C5KMNS');

    expect(message).toBe([
      'Olá Ana! ',
      `Sou o João, da ReaxOne®︎! Obrigado pela tua encomenda: #Z8C5KMNS. 🦈 O levantamento é no ${PICKUP_PLACE} (${PICKUP_ADDRESS}). Que dia e hora te dão jeito?`,
      '',
      'Qualquer dúvida, diz.',
      'João • ReaxOne®︎',
    ].join('\n'));
  });
});
