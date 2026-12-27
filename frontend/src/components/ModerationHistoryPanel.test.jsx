import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ModerationHistoryPanel from './ModerationHistoryPanel.jsx';
import { api } from '../lib/api.js';

vi.mock('../lib/api.js', () => ({
  api: vi.fn(),
}));

const pageOne = {
  data: [
    {
      id: 'action-1',
      action: 'approve',
      targetType: 'report',
      targetId: '11111111-2222-3333-4444-555555555555',
      actorId: '99999999-2222-3333-4444-555555555555',
      reason: 'Verified on ground',
      appealStatus: 'none',
      timestamp: '2026-01-01T10:00:00.000Z',
    },
  ],
  total: 1,
};

describe('ModerationHistoryPanel', () => {
  beforeEach(() => {
    api.mockReset();
  });

  it('loads moderation actions and the moderator stats', async () => {
    api.mockImplementation((path) => {
      if (path.startsWith('/moderation/actions?'))
        return Promise.resolve(pageOne);
      if (path === '/moderation/stats/mod-1')
        return Promise.resolve({ approve: 3, reject: 1 });
      return Promise.reject(new Error(`unexpected ${path}`));
    });

    render(<ModerationHistoryPanel moderatorId="mod-1" />);

    expect(await screen.findByText('Verified on ground')).toBeInTheDocument();
    expect(screen.getAllByText('approve').length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getByText('3')).toBeInTheDocument());
    expect(api).toHaveBeenCalledWith(
      expect.stringContaining('/moderation/actions?'),
    );
    expect(api).toHaveBeenCalledWith('/moderation/stats/mod-1');
  });

  it('lets the owning moderator edit the reason and appeal status', async () => {
    const user = userEvent.setup();
    const ownAction = {
      ...pageOne.data[0],
      id: 'action-2',
      actorId: 'mod-1',
    };
    api.mockImplementation((path, options) => {
      if (
        path === '/moderation/actions/action-2' &&
        options?.method === 'PUT'
      ) {
        return Promise.resolve({ ...ownAction, appealStatus: 'pending' });
      }
      if (path.startsWith('/moderation/actions?'))
        return Promise.resolve({ data: [ownAction], total: 1 });
      if (path === '/moderation/stats/mod-1') return Promise.resolve({});
      return Promise.reject(new Error(`unexpected ${path}`));
    });

    render(<ModerationHistoryPanel moderatorId="mod-1" />);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const reason = screen.getByLabelText('Reason');
    await user.clear(reason);
    await user.type(reason, 'Verified with photos on site');
    await user.selectOptions(
      screen.getByLabelText('Update appeal status'),
      'pending',
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/moderation/actions/action-2', {
        method: 'PUT',
        body: {
          appealStatus: 'pending',
          reason: 'Verified with photos on site',
        },
      }),
    );
    expect(
      await screen.findByText('Moderation action updated.'),
    ).toBeInTheDocument();
  });

  it('sends action, target type and appeal status filters', async () => {
    const user = userEvent.setup();
    api.mockImplementation((path) => {
      if (path.startsWith('/moderation/actions?'))
        return Promise.resolve({ data: [], total: 0 });
      return Promise.resolve({});
    });

    render(<ModerationHistoryPanel moderatorId="mod-1" />);

    await user.selectOptions(screen.getByLabelText('Action'), 'reject');
    await user.selectOptions(screen.getByLabelText('Target type'), 'report');
    await user.selectOptions(
      screen.getByLabelText('Appeal status'),
      'pending',
    );

    await waitFor(() => {
      const calls = api.mock.calls.map(([path]) => path);
      expect(
        calls.some(
          (path) =>
            path.includes('action=reject') &&
            path.includes('targetType=report') &&
            path.includes('appealStatus=pending'),
        ),
      ).toBe(true);
    });
  });
});
