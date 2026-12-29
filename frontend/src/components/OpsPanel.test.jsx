import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import OpsPanel from './OpsPanel.jsx';
import { api } from '../lib/api.js';

vi.mock('../lib/api.js', () => ({ api: vi.fn() }));

const incident = {
  id: 'inc-1',
  canonicalCategory: 'weather',
  summary: 'Market drain overflow affecting two streets.',
  severity: 'High',
  status: 'Open',
  verificationState: 'Unverified',
  reportLinks: [],
  canonicalLocation: { type: 'Point', coordinates: [3.37, 6.51] },
  firstSeenAt: '2026-01-01T00:00:00Z',
  lastUpdatedAt: '2026-01-01T00:00:00Z',
};

const recentReport = {
  id: 'rep-1',
  category: 'traffic',
  description: 'Slow traffic near the market',
  coordinates: { type: 'Point', coordinates: [3.37, 6.51] },
};

const appeal = {
  id: 'act-1',
  targetId: 'rep-2',
  action: 'remove',
  newState: 'removed',
  reason: 'The report was not useful.',
  timestamp: '2026-01-02T00:00:00Z',
  appealStatus: 'pending',
  metadata: {
    appeal: {
      reason: 'This was a valid report about a blocked road.',
      submittedAt: '2026-01-03T00:00:00Z',
    },
  },
};

function mockApi() {
  api.mockImplementation((path, options) => {
    if (path === '/analytics/reports?sinceDays=7')
      return Promise.resolve({
        total: 2,
        last24h: 1,
        byState: [{ key: 'verified', count: 1 }],
        byCategory: [{ key: 'traffic', count: 1 }],
      });
    if (path === '/analytics/notifications?sinceDays=7')
      return Promise.resolve({ total: 3, last24h: 1, byDeliveryState: [] });
    if (path === '/analytics/incidents')
      return Promise.resolve({
        total: 1,
        byVerification: [{ key: 'Verified', count: 0 }],
      });
    if (path === '/analytics/sos?sinceDays=7')
      return Promise.resolve({ total: 0, last24h: 0, byState: [] });
    if (path === '/incidents?limit=50')
      return Promise.resolve({ total: 1, items: [incident] });
    if (path === '/reports?limit=20') return Promise.resolve([recentReport]);
    if (path === '/moderation/appeals/pending')
      return Promise.resolve([appeal]);
    if (path === '/incidents' && options?.method === 'POST')
      return Promise.resolve({ ...incident, id: 'inc-2' });
    if (path === '/moderation/appeals/act-1/review')
      return Promise.resolve({ id: 'act-1', appealStatus: 'approved' });
    throw new Error(`Unexpected request: ${path} ${options?.method || 'GET'}`);
  });
}

describe('OpsPanel', () => {
  beforeEach(() => {
    api.mockReset();
    mockApi();
  });

  it('creates an incident with a selected report and manages appeals', async () => {
    const user = userEvent.setup();
    render(<OpsPanel />);

    expect(await screen.findByText('Operations snapshot')).toBeInTheDocument();
    expect(screen.getByText(/Market drain overflow/i)).toBeInTheDocument();

    await user.type(
      screen.getByPlaceholderText(/describe the shared incident/i),
      'Flooding near market.',
    );
    await user.click(screen.getAllByRole('checkbox')[0]);
    expect(screen.getByLabelText('Latitude')).toHaveValue(6.51);
    expect(screen.getByLabelText('Longitude')).toHaveValue(3.37);

    await user.click(screen.getByRole('button', { name: 'Create incident' }));

    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/incidents', {
        method: 'POST',
        body: {
          canonicalCategory: 'traffic',
          summary: 'Flooding near market.',
          severity: 'Medium',
          latitude: 6.51,
          longitude: 3.37,
          reportIds: ['rep-1'],
        },
      }),
    );

    expect(
      await screen.findByText(/This was a valid report about a blocked road/i),
    ).toBeInTheDocument();
    await user.type(
      screen.getByLabelText('Review reason'),
      'Incorrect removal.',
    );
    await user.click(screen.getByRole('button', { name: 'Approve appeal' }));

    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/moderation/appeals/act-1/review', {
        method: 'PUT',
        body: { decision: 'approved', reason: 'Incorrect removal.' },
      }),
    );
  });

  it('queues a super-admin incident alert to matching subscribers', async () => {
    const user = userEvent.setup();
    const base = api.getMockImplementation();
    api.mockImplementation((path, options) => {
      if (path === '/notifications/enqueue' && options?.method === 'POST')
        return Promise.resolve([
          {
            deliveryId: 'd1',
            channel: 'push',
            recipientId: 'u1',
            status: 'enqueued',
          },
          {
            deliveryId: '',
            channel: 'sms',
            recipientId: 'u2',
            status: 'skipped_duplicate',
          },
        ]);
      return base(path, options);
    });
    render(<OpsPanel superAdmin />);

    await screen.findByText(/Market drain overflow/i);
    expect(
      screen.getByRole('button', { name: 'Send alert' }),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText('Alert title'), 'Drain overflow update');
    await user.type(
      screen.getByLabelText('Alert message'),
      'Avoid the market road until noon.',
    );
    await user.selectOptions(screen.getByLabelText('Alert priority'), 'high');
    await user.click(screen.getByRole('button', { name: 'Send alert' }));

    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/notifications/enqueue', {
        method: 'POST',
        body: {
          incidentIdOrSosId: 'inc-1',
          category: 'weather',
          latitude: 6.51,
          longitude: 3.37,
          priority: 'high',
          title: 'Drain overflow update',
          body: 'Avoid the market road until noon.',
        },
      }),
    );
    expect(
      await screen.findByText('Alert queued for 1 subscriber(s).'),
    ).toBeInTheDocument();
  });

  it('hides the alert composer from moderators', () => {
    render(<OpsPanel />);
    expect(
      screen.queryByRole('button', { name: 'Send alert' }),
    ).not.toBeInTheDocument();
  });

  it('loads notification deliveries for an incident', async () => {
    const user = userEvent.setup();
    const base = api.getMockImplementation();
    api.mockImplementation((path, options) => {
      if (path === '/notifications/deliveries/incident/inc-1')
        return Promise.resolve([
          {
            id: 'del-1',
            deliveryState: 'sent',
            channel: 'push',
            provider: 'web-push',
            createdAt: '2026-01-02T00:00:00Z',
            payload: { title: 'Flood warning' },
          },
        ]);
      return base(path, options);
    });
    render(<OpsPanel />);

    await screen.findByText(/Market drain overflow/i);
    await user.click(
      screen.getByRole('button', { name: 'View deliveries' }),
    );

    expect(await screen.findByText('Flood warning')).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith(
      '/notifications/deliveries/incident/inc-1',
    );
  });
});
