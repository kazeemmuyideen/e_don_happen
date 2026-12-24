import { DigestService } from './digest.service.js';

function makeService(options: {
  configured?: boolean;
  queryResults?: any[][];
  redisOk?: boolean;
} = {}) {
  const configured = options.configured ?? true;
  const redisOk = options.redisOk ?? true;
  const queryResults = options.queryResults ?? [];
  const whatsapp = {
    isConfigured: vi.fn().mockReturnValue(configured),
    sendText: vi.fn().mockResolvedValue(undefined),
  };
  const redis = {
    set: vi.fn().mockImplementation(async () => (redisOk ? 'OK' : null)),
    eval: vi.fn().mockResolvedValue(1),
  };
  const dataSource = {
    query: vi.fn().mockImplementation(async () => queryResults.shift() ?? []),
  };
  const config = {
    get: vi.fn((key: string) => {
      const map: Record<string, any> = {
        'digest.enabled': true,
        'digest.intervalMs': 604800000,
        'digest.windowDays': 7,
        'digest.maxUsersPerCycle': 200,
        'digest.reportsPerDigest': 5,
        environment: 'test',
      };
      return map[key];
    }),
  };
  const service = new DigestService(
    config as any,
    dataSource as any,
    redis as any,
    whatsapp as any,
  );
  return { service, whatsapp, redis, dataSource, config };
}

const subscriberRow = {
  id: 'user-1',
  phone: '+2348000000001',
  language: 'yo',
  latitude: 6.5,
  longitude: 3.37,
  area_or_radius: 5,
};

const reportRow = {
  id: 'report-1',
  category: 'traffic',
  description: 'Heavy traffic around the bridge after the rain',
  state: 'verified',
  confirmations_count: 6,
  metadata: { areaName: 'Lagos Mainland' },
};

describe('DigestService', () => {
  it('sends a localized digest with top reports to each subscriber', async () => {
    const { service, whatsapp, dataSource } = makeService({
      queryResults: [[subscriberRow], [reportRow]],
    });

    const sent = await service.runCycle(new Date('2026-01-05T12:00:00Z'));

    expect(sent).toBe(1);
    expect(whatsapp.sendText).toHaveBeenCalledTimes(1);
    const [phone, message] = whatsapp.sendText.mock.calls[0];
    expect(phone).toBe('+2348000000001');
    expect(message).toContain('Àkójọpọ̀ àwọn ìjìlẹ̀ ọ̀sẹ̀');
    expect(message).toContain('Heavy traffic around the bridge');
    expect(message).toContain('6 confirmations');
    expect(dataSource.query).toHaveBeenCalledTimes(2);
  });

  it('skips sending when WhatsApp is not configured', async () => {
    const { service, whatsapp } = makeService({ configured: false });

    const sent = await service.runCycle();

    expect(sent).toBe(0);
    expect(whatsapp.sendText).not.toHaveBeenCalled();
  });

  it('does not message subscribers with no recent reports', async () => {
    const { service, whatsapp } = makeService({
      queryResults: [[subscriberRow], []],
    });

    const sent = await service.runCycle();

    expect(sent).toBe(0);
    expect(whatsapp.sendText).not.toHaveBeenCalled();
  });

  it('skips the cycle when the distributed lock is held', async () => {
    const { service, whatsapp, dataSource } = makeService({ redisOk: false });

    const sent = await service.runCycle();

    expect(sent).toBe(0);
    expect(whatsapp.sendText).not.toHaveBeenCalled();
    expect(dataSource.query).not.toHaveBeenCalled();
  });

  it('falls back to English for unsupported languages', async () => {
    const { service, whatsapp } = makeService({
      queryResults: [
        [{ ...subscriberRow, language: 'fr' }],
        [reportRow],
      ],
    });

    await service.runCycle();

    const [, message] = whatsapp.sendText.mock.calls[0];
    expect(message).toContain('Weekly community digest');
  });
});
