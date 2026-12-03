import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ConnectionStatus from './ConnectionStatus.jsx';

describe('ConnectionStatus', () => {
  it('shows the online state by default', () => {
    render(<ConnectionStatus />);

    expect(screen.getByRole('status')).toHaveTextContent('Online');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('reacts to offline and online events', () => {
    render(<ConnectionStatus />);

    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByRole('status')).toHaveTextContent('Offline');

    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.getByRole('status')).toHaveTextContent('Online');
  });

  it('shows the queued count and calls onRetry when online', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<ConnectionStatus drafts={[{ id: 'draft-1' }]} onRetry={onRetry} />);

    expect(screen.getByRole('status')).toHaveTextContent('Online · 1 queued');

    const retry = screen.getByRole('button', {
      name: 'Retry sending queued reports',
    });
    expect(retry).toBeEnabled();

    await user.click(retry);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('disables retry while busy', () => {
    render(
      <ConnectionStatus
        drafts={[{ id: 'draft-1' }]}
        onRetry={vi.fn()}
        busy
      />,
    );

    expect(
      screen.getByRole('button', { name: 'Retry sending queued reports' }),
    ).toBeDisabled();
  });

  it('disables retry while offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);

    render(<ConnectionStatus drafts={[{ id: 'draft-1' }]} onRetry={vi.fn()} />);

    expect(screen.getByRole('status')).toHaveTextContent('Offline · 1 queued');
    expect(
      screen.getByRole('button', { name: 'Retry sending queued reports' }),
    ).toBeDisabled();
  });
});
