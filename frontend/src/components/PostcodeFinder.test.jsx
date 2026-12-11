import { render, screen } from '@testing-library/react';
import PostcodeFinder from './PostcodeFinder.jsx';
import { api } from '../lib/api.js';

vi.mock('../lib/api.js', () => ({ api: vi.fn() }));

describe('PostcodeFinder', () => {
  beforeEach(() => {
    api.mockReset();
    api.mockResolvedValue({ configured: true });
  });

  it('does not create a nested form when embedded in another form', async () => {
    const { container } = render(
      <form>
        <PostcodeFinder onChange={vi.fn()} compact />
      </form>,
    );

    await screen.findByText('Postcode lookup available');
    expect(container.querySelectorAll('form')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Find postcode' })).toHaveAttribute(
      'type',
      'button',
    );
  });
});
