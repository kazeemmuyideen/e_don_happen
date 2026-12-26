import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import WardPicker from './WardPicker.jsx';
import { I18nProvider } from '../i18n/index.jsx';
import { fetchWards } from '../lib/geography.js';

vi.mock('../lib/geography.js', () => ({
  fetchWards: vi.fn(),
}));

const wards = [
  { id: '24-15-01', lgaId: '24-15', stateCode: '24', code: '01', name: 'A' },
  { id: '24-15-02', lgaId: '24-15', stateCode: '24', code: '02', name: 'B' },
];

function renderPicker(props = {}) {
  return render(
    <I18nProvider>
      <WardPicker lgaId="24-15" value="" onChange={vi.fn()} {...props} />
    </I18nProvider>,
  );
}

describe('WardPicker', () => {
  beforeEach(() => {
    fetchWards.mockReset();
  });

  it('renders nothing without an LGA', () => {
    fetchWards.mockResolvedValue([]);
    const { container } = renderPicker({ lgaId: '' });
    expect(container.innerHTML).toBe('');
    expect(fetchWards).not.toHaveBeenCalled();
  });

  it('loads wards for the LGA and emits the selection', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    fetchWards.mockResolvedValue(wards);
    renderPicker({ onChange });

    await waitFor(() => expect(fetchWards).toHaveBeenCalledWith('24-15'));
    await user.selectOptions(await screen.findByRole('combobox'), '24-15-02');
    expect(onChange).toHaveBeenCalledWith('24-15-02');
  });
});
