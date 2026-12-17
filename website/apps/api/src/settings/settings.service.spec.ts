import { BadRequestException } from '@nestjs/common';
import { SettingsService } from './settings.service';
import { DEFAULT_PICKUP_WHATSAPP_MESSAGE, PICKUP_WHATSAPP_MESSAGE_MAX_LENGTH } from '../orders/pickup';

function createService(stored: Record<string, string> = {}) {
  const rows = new Map(Object.entries(stored));
  const prisma = {
    settings: {
      findMany: jest.fn(async () => [...rows].map(([key, value]) => ({ id: key, key, value }))),
      upsert: jest.fn(async ({ where, update }: { where: { key: string }; update: { value: string } }) => {
        rows.set(where.key, update.value);
      }),
    },
  };
  return { service: new SettingsService(prisma as never), prisma };
}

describe('SettingsService — pickup WhatsApp message', () => {
  it('returns the default message when none is stored', async () => {
    const { service } = createService();

    const settings = await service.getPublicSettings();

    expect(settings.pickupWhatsappMessage).toBe(DEFAULT_PICKUP_WHATSAPP_MESSAGE);
  });

  it('saves a trimmed custom message', async () => {
    const { service, prisma } = createService();

    const settings = await service.updateSettings({ pickupWhatsappMessage: '  Olá {nome}!  ' });

    expect(prisma.settings.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { key: 'pickup_whatsapp_message' } }));
    expect(settings.pickupWhatsappMessage).toBe('Olá {nome}!');
  });

  it('falls back to the default message after saving an empty text', async () => {
    const { service } = createService({ pickup_whatsapp_message: 'Antiga' });

    const settings = await service.updateSettings({ pickupWhatsappMessage: '' });

    expect(settings.pickupWhatsappMessage).toBe(DEFAULT_PICKUP_WHATSAPP_MESSAGE);
  });

  it('rejects a message over the maximum length', async () => {
    const { service } = createService();

    await expect(service.updateSettings({ pickupWhatsappMessage: 'x'.repeat(PICKUP_WHATSAPP_MESSAGE_MAX_LENGTH + 1) }))
      .rejects.toBeInstanceOf(BadRequestException);
  });
});
