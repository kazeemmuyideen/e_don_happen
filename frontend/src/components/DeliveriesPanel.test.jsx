import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DeliveriesPanel from './DeliveriesPanel.jsx';
import { I18nProvider } from '../i18n/index.jsx';
import { api } from '../lib/api.js';

vi.mock('../lib/api.js', () => ({
  api: vi.fn(),
  session: () => null,
}));

const pageOne = {
  data: [
    {
      id: '11111111-2222-3333-4444-555555555555',
      deliveryState: 'failed',
      channel: 'push',
      provider: 'web-push',
      attempt: 3,
      payload: { title: 'Flood alert' },
      createdAt: '2026-01-01T10:00:00.000Z',
    },
  ],
  total: 1,
};

function renderPanel() {
  return render(
    <I18nProvider>
      <DeliveriesPanel />
    </I18nProvider>,
  );
}

describe('DeliveriesPanel', () => {
  beforeEach(() => {
    api.mockReset();
  });

  it('loads deliveries and stats together', async () => {
    api.mockImplementation((path) => {
      if (path.startsWith('/notifications/deliveries?'))
        return Promise.resolve(pageOne);
      if (path === '/notifications/stats')
        return Promise.resolve({ failed: 1, queued: 4 });
      return Promise.reject(new Error(`unexpected ${path}`));
    });
    renderPanel();

    expect(await screen.findByText('Flood alert')).toBeInTheDocument();
    expect(screen.getAllByText('failed').length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getByText('4')).toBeInTheDocument());
    expect(api).toHaveBeenCalledWith(
      expect.stringContaining('/notifications/deliveries?'),
    );
  });

  it('retries failed deliveries', async () => {
    const user = userEvent.setup();
    api.mockImplementation((path, options) => {
      if (options?.method === 'POST')
        return Promise.resolve({ retried: 2 });
      if (path.startsWith('/notifications/deliveries?'))
        return Promise.resolve(pageOne);
      return Promise.resolve({});
    });
    renderPanel();

    await user.click(await screen.findByRole('button', { name: 'Retry failed' }));
    expect(
      await screen.findByText('2 delivery(ies) queued for retry.'),
    ).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith(
      '/notifications/deliveries/retry?maxAttempts=3',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('requests delivery stats for the selected time window', async () => {
    const user = userEvent.setup();
    const statsPaths = [];
    api.mockImplementation((path) => {
      if (path.startsWith('/notifications/deliveries?'))
        return Promise.resolve(pageOne);
      if (path.startsWith('/notifications/stats')) {
        statsPaths.push(path);
        return Promise.resolve({ queued: 2 });
      }
      return Promise.resolve({});
    });
    renderPanel();

    await screen.findByText('Flood alert');
    await user.selectOptions(screen.getByLabelText('Stats window'), '7');

    await waitFor(() =>
      expect(
        statsPaths.some((path) => path.startsWith('/notifications/stats?since=')),
      ).toBe(true),
    );
    const last = statsPaths[statsPaths.length - 1];
    const since = new URL(`http://localhost${last}`).searchParams.get('since');
    expect(Number.isFinite(Date.parse(since))).toBe(true);
    expect(Date.now() - Date.parse(since)).toBeGreaterThan(6 * 86_400_000);
  });

  it('filters deliveries by recipient and incident/SOS id', async () => {
    const user = userEvent.setup();
    api.mockImplementation((path) => {
      if (path.startsWith('/notifications/deliveries?'))
        return Promise.resolve(pageOne);
      return Promise.resolve({});
    });
    renderPanel();

    await screen.findByText('Flood alert');
    await user.type(
      screen.getByLabelText('Recipient ID'),
      '11111111-2222-3333-4444-555555555555',
    );
    await user.type(
      screen.getByLabelText('Incident / SOS ID'),
      '66666666-2222-3333-4444-555555555555',
    );
    await user.click(screen.getByRole('button', { name: 'Apply lookup' }));

    await waitFor(() => {
      const calls = api.mock.calls.map(([path]) => path);
      expect(
        calls.some(
          (path) =>
            path.includes('recipientId=11111111-2222-3333-4444-555555555555') &&
            path.includes(
              'incidentIdOrSosId=66666666-2222-3333-4444-555555555555',
            ),
        ),
      ).toBe(true);
    });
  });

  it('opens a delivery detail with recipient and provider metadata', async () => {
    const user = userEvent.setup();
    api.mockImplementation((path) => {
      if (path.startsWith('/notifications/deliveries?'))
        return Promise.resolve(pageOne);
      if (
        path === '/notifications/deliveries/11111111-2222-3333-4444-555555555555'
      ) {
        return Promise.resolve({
          ...pageOne.data[0],
          recipientId: 'u-9',
          incidentIdOrSosId: 'inc-9',
          pushState: 'sent',
          pushAttempts: 2,
          timestamps: { sentAt: '2026-01-01T10:05:00Z' },
          payload: { title: 'Flood alert', body: 'Water on the road.' },
        });
      }
      return Promise.resolve({});
    });
    renderPanel();

    await screen.findByText('Flood alert');
    await user.click(screen.getByRole('button', { name: 'Details' }));

    expect(await screen.findByText(/u-9/)).toBeInTheDocument();
    expect(screen.getByText(/Water on the road/)).toBeInTheDocument();
    expect(screen.getByText(/sentAt/)).toBeInTheDocument();
    expect(
      api,
    ).toHaveBeenCalledWith(
      '/notifications/deliveries/11111111-2222-3333-4444-555555555555',
    );

    await user.click(screen.getByRole('button', { name: 'Hide' }));
    expect(screen.queryByText(/u-9/)).not.toBeInTheDocument();
  });

  it('marks a delivery acknowledged', async () => {
    const user = userEvent.setup();
    api.mockImplementation((path, options) => {
      if (options?.method === 'PUT')
        return Promise.resolve({ deliveryState: 'acknowledged' });
      if (path.startsWith('/notifications/deliveries?'))
        return Promise.resolve(pageOne);
      return Promise.resolve({});
    });
    renderPanel();

    await user.click(await screen.findByRole('button', { name: 'Mark read' }));
    expect(
      await screen.findByText('Delivery marked acknowledged.'),
    ).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith(
      '/notifications/deliveries/11111111-2222-3333-4444-555555555555/acknowledged',
      expect.objectContaining({ method: 'PUT' }),
    );
  });
});
