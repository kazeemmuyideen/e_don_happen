import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LeaderboardPanel from './LeaderboardPanel.jsx';
import { I18nProvider } from '../i18n/index.jsx';
import { api } from '../lib/api.js';

vi.mock('../lib/api.js', () => ({
  api: vi.fn(),
  session: () => null,
}));

const primaryArea = {
  stateCode: '24',
  stateName: 'Lagos',
  lgaId: '24-15',
  lgaName: 'Lagos Mainland',
};

const leaderboard = {
  windowDays: 7,
  items: [
    {
      rank: 1,
      userId: 'user-1',
      displayName: 'Ada',
      score: 14,
      verifiedReports: 4,
      confirmations: 2,
    },
  ],
};

function renderPanel() {
  return render(
    <I18nProvider>
      <LeaderboardPanel primaryArea={primaryArea} />
    </I18nProvider>,
  );
}

describe('LeaderboardPanel', () => {
  beforeEach(() => {
    api.mockReset();
  });

  it('renders the API items shape instead of expecting a bare array', async () => {
    api.mockResolvedValue(leaderboard);

    renderPanel();

    expect(await screen.findByText('Ada')).toBeInTheDocument();
    expect(screen.getByText('14')).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith(
      expect.stringContaining('/reports/leaderboard?'),
    );
    const url = api.mock.calls[0][0];
    expect(url).not.toContain('radius=');
    expect(url).toContain('days=7');
    expect(url).toContain('limit=25');
  });

  it('scopes the leaderboard to the selected LGA and time window', async () => {
    const user = userEvent.setup();
    api.mockResolvedValue(leaderboard);

    renderPanel();
    await screen.findByText('Ada');

    await user.selectOptions(screen.getByLabelText('Area'), 'lga');
    await user.selectOptions(screen.getByLabelText('Time window'), '30');

    await waitFor(() => {
      const latest = api.mock.calls.at(-1)[0];
      expect(latest).toContain('lgaId=24-15');
      expect(latest).toContain('days=30');
    });
  });
});
