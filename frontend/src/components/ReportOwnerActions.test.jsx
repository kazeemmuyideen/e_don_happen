import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ReportOwnerActions from './ReportOwnerActions.jsx';
import { I18nProvider } from '../i18n/index.jsx';
import { api } from '../lib/api.js';

vi.mock('../lib/api.js', () => ({
  api: vi.fn(),
  session: () => null,
}));

const report = {
  id: 'report-1',
  description: 'Slow traffic around the junction.',
  category: 'traffic',
  state: 'unverified',
  observedAt: '2026-01-01T09:00:00.000Z',
};

function renderActions(props = {}) {
  return render(
    <I18nProvider>
      <ReportOwnerActions report={report} {...props} />
    </I18nProvider>,
  );
}

describe('ReportOwnerActions', () => {
  beforeEach(() => {
    api.mockReset();
  });

  it('saves an edit through PUT /reports/:id', async () => {
    const user = userEvent.setup();
    const onUpdated = vi.fn();
    api.mockResolvedValue({ ...report, description: 'Updated description here.' });
    renderActions({ onUpdated });

    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const textarea = screen.getByRole('textbox');
    await user.clear(textarea);
    await user.type(textarea, 'Updated description here.');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onUpdated).toHaveBeenCalled());
    expect(api).toHaveBeenCalledWith('/reports/report-1', expect.anything());
    const [, options] = api.mock.calls[0];
    expect(options.method).toBe('PUT');
    expect(options.body.description).toBe('Updated description here.');
  });

  it('withdraws a report through DELETE after confirm', async () => {
    const user = userEvent.setup();
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);
    const onUpdated = vi.fn();
    api.mockResolvedValue({ message: 'Report deleted successfully' });
    renderActions({ onUpdated });

    await user.click(screen.getByRole('button', { name: 'Withdraw' }));
    await waitFor(() => expect(onUpdated).toHaveBeenCalled());
    expect(confirm).toHaveBeenCalled();
    expect(api).toHaveBeenCalledWith('/reports/report-1', { method: 'DELETE' });
    expect(onUpdated.mock.calls[0][0].state).toBe('removed');
    vi.unstubAllGlobals();
  });

  it('hides edit controls once the report is reviewed', () => {
    renderActions({ report: { ...report, state: 'verified' } });
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Withdraw' })).toBeInTheDocument();
    expect(screen.getByText(/no longer be edited/i)).toBeInTheDocument();
  });
});
