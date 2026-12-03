import { WhatsAppWebhookController } from './whatsapp-webhook.controller.js';

describe('WhatsAppWebhookController', () => {
  let whatsapp: any;
  let commands: any;
  let controller: WhatsAppWebhookController;

  beforeEach(() => {
    whatsapp = {
      verifySignature: vi.fn(),
      verifyChallenge: vi.fn(),
    };
    commands = {
      handleInboundMessages: vi.fn().mockResolvedValue({
        handled: 0,
        replied: 0,
        ignored: 0,
        failed: 0,
      }),
    };
    controller = new WhatsAppWebhookController(whatsapp, commands);
  });

  afterEach(() => vi.clearAllMocks());

  it('keeps status-only webhooks working', async () => {
    const result = await controller.receive(
      { rawBody: Buffer.from('{}'), headers: {} },
      {
        entry: [
          {
            changes: [{ value: { statuses: [{ id: 'wamid.1' }] } }],
          },
        ],
      },
    );

    expect(commands.handleInboundMessages).toHaveBeenCalledWith([]);
    expect(result).toEqual({
      received: true,
      statuses: 1,
      messages: 0,
      commands: { handled: 0, replied: 0, ignored: 0, failed: 0 },
    });
  });

  it('processes inbound messages and returns command counts', async () => {
    commands.handleInboundMessages.mockResolvedValue({
      handled: 1,
      replied: 1,
      ignored: 0,
      failed: 0,
    });
    const inbound = [{ id: 'wamid.2', type: 'text' }];

    const result = await controller.receive(
      { rawBody: Buffer.from('{}'), headers: {} },
      {
        entry: [
          {
            changes: [{ value: { messages: inbound } }],
          },
        ],
      },
    );

    expect(commands.handleInboundMessages).toHaveBeenCalledWith(inbound);
    expect(result).toEqual({
      received: true,
      statuses: 0,
      messages: 1,
      commands: { handled: 1, replied: 1, ignored: 0, failed: 0 },
    });
  });

  it('still returns 200-equivalent results when command handling fails', async () => {
    commands.handleInboundMessages.mockRejectedValue(new Error('boom'));

    const result = await controller.receive(
      { rawBody: Buffer.from('{}'), headers: {} },
      {
        entry: [
          {
            changes: [
              {
                value: {
                  messages: [{ id: 'wamid.3', type: 'text' }],
                  statuses: [{ id: 'wamid.4' }],
                },
              },
            ],
          },
        ],
      },
    );

    expect(result).toEqual({
      received: true,
      statuses: 1,
      messages: 1,
      commands: { handled: 0, replied: 0, ignored: 0, failed: 0 },
    });
  });
});
