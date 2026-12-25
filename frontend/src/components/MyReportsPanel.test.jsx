import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MyReportsPanel from './MyReportsPanel.jsx';
import { I18nProvider } from '../i18n/index.jsx';
import { api } from '../lib/api.js';

vi.mock('../lib/api.js', () => ({
  api: vi.fn(),
  isOfflineError: vi.fn(() => false),
  session: () => null,
}));

function renderReport(report) {
  return <p key={report.id}>{report.description}</p>;
}

function renderPanel() {
  return render(
    <I18nProvider>
      <MyReportsPanel renderReport={renderReport} />
    </I18nProvider>,
  );
}

describe('MyReportsPanel', () => {
  beforeEach(() => {
    api.mockReset();
  });

  it('loads the first page and appends older reports with the cursor', async () => {
    const user = userEvent.setup();
    api
      .mockResolvedValueOnce({
        items: [{ id: 'report-1', description: 'First report' }],
        nextCursor: 'cursor-1',
      })
      .mockResolvedValueOnce({
        items: [{ id: 'report-2', description: 'Second report' }],
        nextCursor: null,
      });

    renderPanel();

    expect(await screen.findByText('First report')).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith('/reports/mine?limit=20');

    await user.click(
      screen.getByRole('button', { name: 'Load more reports' }),
    );

    expect(await screen.findByText('Second report')).toBeInTheDocument();
    expect(api).toHaveBeenLastCalledWith(
      '/reports/mine?limit=20&cursor=cursor-1',
    );
    expect(
      screen.queryByRole('button', { name: 'Load more reports' }),
    ).not.toBeInTheDocument();
  });

  it('filters by status and can clear the filters', async () => {
    const user = userEvent.setup();
    api.mockResolvedValue({ items: [], nextCursor: null });

    renderPanel();
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/reports/mine?limit=20'),
    );
    expect(await screen.findByText('No reports yet')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Status'), 'removed');

    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith(
        '/reports/mine?limit=20&state=removed',
      ),
    );
    expect(
      await screen.findByText('No reports match these filters'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith('/reports/mine?limit=20'),
    );
    expect(await screen.findByText('No reports yet')).toBeInTheDocument();
  });

  it('shows a load failure and retries the first page', async () => {
    const user = userEvent.setup();
    api
      .mockRejectedValueOnce(new Error('Server unavailable'))
      .mockResolvedValueOnce({
        items: [{ id: 'report-3', description: 'Recovered report' }],
        nextCursor: null,
      });

    renderPanel();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Server unavailable');
    await user.click(within(alert).getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Recovered report')).toBeInTheDocument();
  });
});
