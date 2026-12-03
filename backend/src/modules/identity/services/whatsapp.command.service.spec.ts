import { WhatsAppCommandService } from './whatsapp-command.service.js';

const PHONE = '+2348012345678';

function message(body: string, overrides: Record<string, any> = {}) {
  return {
    id: 'wamid.1',
    type: 'text',
    from: '2348012345678',
    text: { body },
    ...overrides,
  };
}

function makeUser(metadata: Record<string, any> = {}) {
  return {
    id: 'user-1',
    phone: PHONE,
    language: 'en',
    metadata,
  };
}

describe('WhatsAppCommandService', () => {
  let users: any;
  let reportRepo: any;
  let db: any;
  let whatsapp: any;
  let service: WhatsAppCommandService;
  let user: ReturnType<typeof makeUser>;

  beforeEach(() => {
    user = makeUser();
    users = {
      findByPhone: vi.fn().mockResolvedValue(user),
      update: vi.fn().mockResolvedValue(user),
    };
    reportRepo = { findOne: vi.fn().mockResolvedValue(null) };
    db = { getRepository: vi.fn().mockReturnValue(reportRepo) };
    whatsapp = { sendText: vi.fn().mockResolvedValue(undefined) };
    service = new WhatsAppCommandService(users, db, whatsapp);
  });

  afterEach(() => vi.clearAllMocks());

  it('ignores non-text and unknown users without replying', async () => {
    const nonText = await service.handleInboundMessages([
      { id: 'wamid.2', type: 'image', from: '2348012345678' },
    ]);
    expect(nonText).toEqual({
      handled: 0,
      replied: 0,
      ignored: 1,
      failed: 0,
    });
    expect(whatsapp.sendText).not.toHaveBeenCalled();

    users.findByPhone.mockResolvedValueOnce(null);
    const unknown = await service.handleInboundMessages([message('HELP')]);
    expect(unknown).toMatchObject({ handled: 0, ignored: 1 });
    expect(whatsapp.sendText).not.toHaveBeenCalled();
  });

  it('ignores messages with an invalid sender', async () => {
    const result = await service.handleInboundMessages([
      message('HELP', { from: 'abc' }),
    ]);
    expect(result).toMatchObject({ ignored: 1, handled: 0 });
    expect(users.findByPhone).not.toHaveBeenCalled();
  });

  it('replies to HELP with the available commands', async () => {
    const result = await service.handleInboundMessages([message('help')]);

    expect(result).toEqual({
      handled: 1,
      replied: 1,
      ignored: 0,
      failed: 0,
    });
    expect(whatsapp.sendText).toHaveBeenCalledTimes(1);
    const [phone, text] = whatsapp.sendText.mock.calls[0];
    expect(phone).toBe(PHONE);
    expect(text).toContain('STATUS');
    expect(text).toContain('STOP');
    expect(text).toContain('START');
    expect(text).toContain('LANG');
  });

  it('replies to an unknown command with a help hint', async () => {
    const result = await service.handleInboundMessages([message('NOPE')]);
    expect(result).toMatchObject({ handled: 1, replied: 1 });
    expect(whatsapp.sendText.mock.calls[0][1]).toContain('HELP');
  });

  describe('STATUS', () => {
    it('returns public report details without descriptions or coordinates', async () => {
      reportRepo.findOne.mockResolvedValue({
        id: '123e4567-e89b-12d3-a456-426614174000',
        category: 'fire',
        state: 'verified',
        submittedAt: new Date('2026-01-02T10:30:00.000Z'),
        description: 'A secret detailed description',
        coordinatesOrArea: { type: 'Point', coordinates: [3.4, 6.5] },
        metadata: { areaName: 'Ikeja', postcodeArea: 'LA 01 A03' },
      });

      const result = await service.handleInboundMessages([
        message('status 123e4567-e89b-12d3-a456-426614174000'),
      ]);

      expect(result).toMatchObject({ handled: 1, replied: 1, failed: 0 });
      expect(db.getRepository).toHaveBeenCalled();
      const reply = whatsapp.sendText.mock.calls[0][1];
      expect(reply).toContain('123e4567');
      expect(reply).toContain('fire');
      expect(reply).toContain('verified');
      expect(reply).toContain('Ikeja');
      expect(reply).toContain('2026-01-02');
      expect(reply).not.toContain('secret detailed description');
      expect(reply).not.toContain('3.4');
    });

    it('does not query for an invalid id and replies not found', async () => {
      const result = await service.handleInboundMessages([
        message('STATUS not-a-uuid'),
      ]);

      expect(result).toMatchObject({ handled: 1, replied: 1 });
      expect(db.getRepository).not.toHaveBeenCalled();
      expect(whatsapp.sendText.mock.calls[0][1]).toBe('Report not found.');
    });

    it('replies not found when the report is missing or not public', async () => {
      await service.handleInboundMessages([
        message('STATUS 123e4567-e89b-12d3-a456-426614174000'),
      ]);
      expect(whatsapp.sendText.mock.calls[0][1]).toBe('Report not found.');
    });
  });

  describe('opt-out', () => {
    it('STOP opts the user out and START opts them back in', async () => {
      const stopped = await service.handleInboundMessages([message('stop')]);
      expect(stopped).toMatchObject({ handled: 1, replied: 1 });
      expect(users.update).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({
          metadata: expect.objectContaining({ whatsappOptOut: true }),
        }),
      );
      expect(whatsapp.sendText.mock.calls[0][1]).toContain(
        'no longer receive',
      );

      vi.clearAllMocks();
      user.metadata = { whatsappOptOut: true };
      users.findByPhone.mockResolvedValue(user);
      const started = await service.handleInboundMessages([message('start')]);
      expect(started).toMatchObject({ handled: 1, replied: 1 });
      expect(users.update).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({
          metadata: expect.objectContaining({ whatsappOptOut: false }),
        }),
      );
      expect(whatsapp.sendText.mock.calls[0][1]).toBe(
        'WhatsApp updates resumed.',
      );
    });

    it('only allows START and HELP once opted out', async () => {
      user.metadata = { whatsappOptOut: true };
      users.findByPhone.mockResolvedValue(user);

      const result = await service.handleInboundMessages([
        message('STATUS 123e4567-e89b-12d3-a456-426614174000'),
        message('STOP'),
        message('LANG yo'),
      ]);

      expect(result).toEqual({
        handled: 0,
        replied: 0,
        ignored: 3,
        failed: 0,
      });
      expect(users.update).not.toHaveBeenCalled();
      expect(whatsapp.sendText).not.toHaveBeenCalled();
    });
  });

  describe('LANG', () => {
    it('updates a supported language', async () => {
      const result = await service.handleInboundMessages([message('LANG yo')]);

      expect(result).toMatchObject({ handled: 1, replied: 1 });
      expect(users.update).toHaveBeenCalledWith('user-1', { language: 'yo' });
      expect(whatsapp.sendText.mock.calls[0][1]).toContain('yo');
    });

    it('lists supported languages for an unsupported code', async () => {
      const result = await service.handleInboundMessages([message('LANG fr')]);

      expect(result).toMatchObject({ handled: 1, replied: 1 });
      expect(users.update).not.toHaveBeenCalled();
      const reply = whatsapp.sendText.mock.calls[0][1];
      for (const code of ['en', 'ha', 'yo', 'ig', 'pcm']) {
        expect(reply).toContain(code);
      }
    });
  });

  it('counts send failures without throwing or double replying', async () => {
    whatsapp.sendText.mockRejectedValue(new Error('provider down'));

    const result = await service.handleInboundMessages([
      message('HELP'),
      message('START'),
    ]);

    expect(result).toEqual({
      handled: 2,
      replied: 0,
      ignored: 0,
      failed: 2,
    });
    expect(whatsapp.sendText).toHaveBeenCalledTimes(2);
  });
});
