import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AuditLogPanel from './AuditLogPanel.jsx';
import { api } from '../lib/api.js';

vi.mock('../lib/api.js', () => ({
  api: vi.fn(),
}));

const response = {
  total: 1,
  items: [
    {
      id: 'log-1',
      actorId: '11111111-2222-3333-4444-555555555555',
      actorName: 'Super Admin',
      action: 'moderation.approve',
      targetId: '99999999-2222-3333-4444-555555555555',
      source: 'api',
      reason: 'Verified',
      timestamp: '2026-01-01T10:00:00.000Z',
    },
  ],
};

describe('AuditLogPanel', () => {
  beforeEach(() => {
    api.mockReset();
  });

  it('loads audit logs with actor names and totals', async () => {
    api.mockImplementation(() => Promise.resolve(response));

    render(<AuditLogPanel />);

    expect(await screen.findByText('moderation.approve')).toBeInTheDocument();
    expect(screen.getByText('Super Admin')).toBeInTheDocument();
    expect(screen.getByText('Verified')).toBeInTheDocument();
    expect(screen.getByText('1 event')).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith(
      expect.stringContaining('/analytics/audit-logs?limit=20&offset=0'),
    );
  });

  it('filters by action and source', async () => {
    const user = userEvent.setup();
    api.mockImplementation(() => Promise.resolve({ total: 0, items: [] }));

    render(<AuditLogPanel />);

    await user.type(screen.getByLabelText('Action contains'), 'auth');
    await user.selectOptions(screen.getByLabelText('Source'), 'sos');

    await waitFor(() => {
      const calls = api.mock.calls.map(([path]) => path);
      expect(
        calls.some(
          (path) => path.includes('action=auth') && path.includes('source=sos'),
        ),
      ).toBe(true);
    });
  });
});
