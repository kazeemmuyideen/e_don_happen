import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { STATUS_HELP } from '../data/areas.js';
import StatusBadge from './StatusBadge.jsx';

describe('StatusBadge', () => {
  it.each([
    ['verified', 'bg-green-100'],
    ['disputed', 'bg-red-100'],
    ['corroborated', 'bg-blue-100'],
    ['unverified', 'bg-amber-100'],
  ])('renders the %s state with its help text', (state, colorClass) => {
    render(<StatusBadge state={state} />);

    const badge = screen.getByText(state);
    expect(badge).toHaveClass('rounded-full', 'capitalize', colorClass);
    expect(badge).toHaveAttribute('title', STATUS_HELP[state]);
  });
});
