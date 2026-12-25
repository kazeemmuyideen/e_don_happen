import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ReportDetailPanel from './ReportDetailPanel.jsx';
import { I18nProvider } from '../i18n/index.jsx';
import { api } from '../lib/api.js';

vi.mock('../lib/api.js', () => ({ api: vi.fn(), session: () => null }));

const report = {
  id: 'report-1',
  reporterId: 'user-1',
  category: 'traffic',
  description: 'A blocked road near the market.',
  areaName: 'Yaba',
  state: 'removed',
  observedAt: '2026-01-01T00:00:00Z',
  submittedAt: '2026-01-01T00:00:00Z',
  coordinates: { type: 'Point', coordinates: [3.37, 6.51] },
  confirmationsCount: 0,
  disputesCount: 0,
};

const moderationAction = {
  id: 'action-1',
  action: 'remove',
  newState: 'removed',
  reason: 'The report was not useful.',
  timestamp: '2026-01-02T00:00:00Z',
  appealStatus: 'none',
};

describe('ReportDetailPanel appeals', () => {
  beforeEach(() => {
    api.mockReset();
    api.mockImplementation((path, options) => {
      if (path === '/reports/report-1/evidence') return Promise.resolve([]);
      if (path === '/moderation/reports/report-1/actions')
        return Promise.resolve([moderationAction]);
      if (path === '/moderation/appeals' && options?.method === 'POST')
        return Promise.resolve({});
      throw new Error(`Unexpected request: ${path} ${options?.method || 'GET'}`);
    });
  });

  it('lets the report author appeal a moderator decision', async () => {
    const user = userEvent.setup();
    render(
      <I18nProvider>
        <ReportDetailPanel
          report={report}
          profile={{ id: 'user-1' }}
          moderator={false}
          onClose={vi.fn()}
        />
      </I18nProvider>,
    );

    expect(
      await screen.findByText('Appeal a moderation decision'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('radio'));
    await user.type(
      screen.getByLabelText('Appeal reason'),
      'New evidence shows this report was valid and should be restored.',
    );
    await user.click(screen.getByRole('button', { name: 'Submit appeal' }));

    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/moderation/appeals', {
        method: 'POST',
        body: {
          moderationActionId: 'action-1',
          reason: 'New evidence shows this report was valid and should be restored.',
        },
      }),
    );
    expect(
      await screen.findByText('Appeal submitted for moderator review.'),
    ).toBeInTheDocument();
  });
});
