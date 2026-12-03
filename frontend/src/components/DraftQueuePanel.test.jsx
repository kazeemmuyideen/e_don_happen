import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import DraftQueuePanel from './DraftQueuePanel.jsx';

const drafts = [
  {
    id: 'draft-1',
    status: 'queued',
    attempts: 2,
    error: 'Network error',
    body: { category: 'road', description: 'Deep pothole on Allen Avenue' },
  },
  {
    id: 'draft-2',
    status: 'pending',
    body: {},
  },
];

describe('DraftQueuePanel', () => {
  it('renders nothing when there are no drafts', () => {
    const { container } = render(<DraftQueuePanel />);

    expect(container).toBeEmptyDOMElement();
  });

  it('renders draft details and attempt/error metadata', () => {
    render(<DraftQueuePanel drafts={drafts} />);

    expect(
      screen.getByRole('heading', {
        name: 'Reports waiting to send (2)',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('road')).toBeInTheDocument();
    expect(
      screen.getByText('Deep pothole on Allen Avenue'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('queued • 2 attempt(s) • Network error'),
    ).toBeInTheDocument();
    expect(screen.getByText('pending')).toBeInTheDocument();
    expect(screen.getByText('Queued report')).toBeInTheDocument();
  });

  it('calls onRetry from the retry button', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<DraftQueuePanel drafts={drafts} onRetry={onRetry} />);

    await user.click(screen.getByRole('button', { name: 'Retry now' }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('calls onDiscard with the draft id', async () => {
    const user = userEvent.setup();
    const onDiscard = vi.fn();
    render(<DraftQueuePanel drafts={drafts} onDiscard={onDiscard} />);

    await user.click(screen.getAllByRole('button', { name: 'Discard' })[1]);

    expect(onDiscard).toHaveBeenCalledWith('draft-2');
  });

  it('disables actions while busy', () => {
    render(
      <DraftQueuePanel
        drafts={drafts}
        onRetry={vi.fn()}
        onDiscard={vi.fn()}
        busy
      />,
    );

    expect(screen.getByRole('button', { name: 'Retry now' })).toBeDisabled();
    for (const button of screen.getAllByRole('button', { name: 'Discard' })) {
      expect(button).toBeDisabled();
    }
  });
});
