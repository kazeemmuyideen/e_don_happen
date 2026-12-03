import { createHmac } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { WhatsAppService } from './whatsapp.service.js';

describe('WhatsAppService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('accepts a valid webhook signature and rejects a bad one', () => {
    const service = new WhatsAppService(
      new ConfigService({ WHATSAPP_APP_SECRET: 'app-secret' }),
    );
    const body = Buffer.from(JSON.stringify({ hello: 'world' }));
    const signature = `sha256=${createHmac('sha256', 'app-secret')
      .update(body)
      .digest('hex')}`;
    expect(() => service.verifySignature(body, signature)).not.toThrow();
    expect(() => service.verifySignature(body, 'sha256=deadbeef')).toThrow();
  });

  it('requires the configured verify token and subscribe mode', () => {
    const service = new WhatsAppService(
      new ConfigService({ WHATSAPP_VERIFY_TOKEN: 'verify-me' }),
    );
    expect(() => service.verifyChallenge('subscribe', 'verify-me')).not.toThrow();
    expect(() => service.verifyChallenge('subscribe', 'wrong')).toThrow();
    expect(() => service.verifyChallenge('other', 'verify-me')).toThrow();
  });

  it('fails closed in production without secrets', () => {
    const service = new WhatsAppService(
      new ConfigService({ NODE_ENV: 'production' }),
    );
    expect(() =>
      service.verifySignature(Buffer.from('{}'), undefined),
    ).toThrow();
    expect(() => service.verifyChallenge('subscribe', 'anything')).toThrow();
  });

  describe('sendText', () => {
    const config = {
      WHATSAPP_ACCESS_TOKEN: 'test-token',
      WHATSAPP_PHONE_NUMBER_ID: '123456',
      WHATSAPP_API_VERSION: 'v21.0',
    };

    it('sends a text message to the Graph API', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify({}), { status: 200 }));
      vi.stubGlobal('fetch', fetchMock);
      const service = new WhatsAppService(new ConfigService(config));

      await service.sendText('+234 801 234 5678', 'Hello there');

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, request] = fetchMock.mock.calls[0];
      expect(url).toBe(
        'https://graph.facebook.com/v21.0/123456/messages',
      );
      expect(request.method).toBe('POST');
      expect(request.signal).toBeInstanceOf(AbortSignal);
      expect(JSON.parse(request.body)).toEqual({
        messaging_product: 'whatsapp',
        to: '2348012345678',
        type: 'text',
        text: { preview_url: false, body: 'Hello there' },
      });
    });

    it('throws a service unavailable error when the provider rejects it', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(new Response('nope', { status: 401 })),
      );
      const service = new WhatsAppService(new ConfigService(config));

      await expect(service.sendText('+2348012345678', 'Hi')).rejects.toMatchObject(
        { status: 503 },
      );
    });

    it('throws a service unavailable error when the provider is unreachable', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
      const service = new WhatsAppService(new ConfigService(config));

      await expect(service.sendText('+2348012345678', 'Hi')).rejects.toMatchObject(
        { status: 503 },
      );
    });

    it('requires credentials', async () => {
      const service = new WhatsAppService(new ConfigService({}));

      await expect(service.sendText('+2348012345678', 'Hi')).rejects.toMatchObject(
        { status: 503 },
      );
    });
  });
});
