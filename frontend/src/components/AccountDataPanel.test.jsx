import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AccountDataPanel from './AccountDataPanel.jsx';
import { api, clearSession } from '../lib/api.js';
import { disablePush } from '../lib/push.js';

vi.mock('../lib/api.js', () => ({
  api: vi.fn(),
  clearSession: vi.fn(),
}));

vi.mock('../lib/push.js', () => ({
  disablePush: vi.fn(),
}));

describe('AccountDataPanel', () => {
  beforeEach(() => {
    api.mockReset();
    clearSession.mockReset();
    disablePush.mockReset();
    disablePush.mockResolvedValue(undefined);
    URL.createObjectURL = vi.fn(() => 'blob:account-export');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('downloads the account export without leaking it into the page', async () => {
    const user = userEvent.setup();
    const onNotice = vi.fn();
    api.mockResolvedValue({ profile: { id: 'user-1' } });

    render(<AccountDataPanel onNotice={onNotice} />);
    await user.click(screen.getByRole('button', { name: /download my data/i }));

    expect(api).toHaveBeenCalledWith('/auth/account/export');
    expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    expect(onNotice).toHaveBeenCalledWith(
      'Your account export was downloaded.',
    );
    expect(document.body.textContent).not.toContain('user-1');
  });

  it('requires DELETE before permanently deleting and then clears the session', async () => {
    const user = userEvent.setup();
    const onDeleted = vi.fn();
    api.mockResolvedValue({ success: true });

    render(<AccountDataPanel onDeleted={onDeleted} />);
    await user.click(screen.getByRole('button', { name: /delete my account/i }));

    const confirm = screen.getByRole('button', {
      name: /permanently delete/i,
    });
    expect(confirm).toBeDisabled();

    await user.type(screen.getByLabelText(/type delete to confirm/i), 'delete');
    expect(confirm).toBeDisabled();

    await user.clear(screen.getByLabelText(/type delete to confirm/i));
    await user.type(screen.getByLabelText(/type delete to confirm/i), 'DELETE');
    expect(confirm).toBeEnabled();

    await user.click(confirm);

    expect(api).toHaveBeenCalledWith('/auth/account', {
      method: 'DELETE',
      body: { confirmation: 'DELETE' },
    });
    expect(disablePush).toHaveBeenCalledTimes(1);
    expect(clearSession).toHaveBeenCalledTimes(1);
    expect(onDeleted).toHaveBeenCalledTimes(1);
  });

  it('pauses the account, clears the session and signs out', async () => {
    const user = userEvent.setup();
    const onDeactivated = vi.fn();
    api.mockResolvedValue({ accountStatus: 'deactivated' });

    render(<AccountDataPanel onDeactivated={onDeactivated} />);
    await user.click(screen.getByRole('button', { name: /pause my account/i }));

    expect(
      screen.getByText(/admin can reactivate/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^pause account$/i }));

    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/auth/deactivate', {
        method: 'POST',
      }),
    );
    expect(disablePush).toHaveBeenCalledTimes(1);
    expect(clearSession).toHaveBeenCalledTimes(1);
    expect(onDeactivated).toHaveBeenCalledTimes(1);
  });

  it('reports delete failures and keeps the session', async () => {
    const user = userEvent.setup();
    const onError = vi.fn();
    api.mockRejectedValue(new Error('Server unavailable'));

    render(<AccountDataPanel onError={onError} />);
    await user.click(screen.getByRole('button', { name: /delete my account/i }));
    await user.type(screen.getByLabelText(/type delete to confirm/i), 'DELETE');
    await user.click(screen.getByRole('button', { name: /permanently delete/i }));

    expect(onError).toHaveBeenLastCalledWith(
      expect.objectContaining({ message: 'Server unavailable' }),
    );
    expect(clearSession).not.toHaveBeenCalled();
  });
});
