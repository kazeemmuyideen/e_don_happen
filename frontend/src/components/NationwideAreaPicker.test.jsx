import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NationwideAreaPicker from './NationwideAreaPicker.jsx';
import { fetchLgas, fetchStates } from '../lib/geography.js';

vi.mock('../lib/geography.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    fetchStates: vi.fn(),
    fetchLgas: vi.fn(),
  };
});

const lagos = { code: '24', name: 'Lagos', lgaCount: 20, wardCount: 245 };
const ikeja = {
  id: '24-11',
  stateCode: '24',
  name: 'Ikeja',
  latitude: 6.6,
  longitude: 3.35,
  wardCount: 10,
};

describe('NationwideAreaPicker', () => {
  beforeEach(() => {
    fetchStates.mockReset();
    fetchLgas.mockReset();
    fetchStates.mockResolvedValue([lagos]);
    fetchLgas.mockResolvedValue([ikeja]);
  });

  it('loads LGAs after a state is selected and adds a fallback area', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(<NationwideAreaPicker value={[]} onChange={onChange} />);

    await screen.findByRole('option', { name: 'Lagos' });
    await user.selectOptions(screen.getByLabelText('State'), '24');

    const ikejaButton = await screen.findByRole('button', { name: 'Ikeja' });
    await user.click(ikejaButton);

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith([
        {
          stateCode: '24',
          stateName: 'Lagos',
          lgaId: '24-11',
          lgaName: 'Ikeja',
          latitude: 6.6,
          longitude: 3.35,
        },
      ]),
    );
    expect(fetchLgas).toHaveBeenCalledWith('24');
  });

  it('removes a selected area without clearing the required first selection', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const value = [
      {
        stateCode: '24',
        stateName: 'Lagos',
        lgaId: '24-11',
        lgaName: 'Ikeja',
        latitude: 6.6,
        longitude: 3.35,
      },
      {
        stateCode: '24',
        stateName: 'Lagos',
        lgaId: '24-14',
        lgaName: 'Lagos Island',
        latitude: 6.45,
        longitude: 3.39,
      },
    ];

    render(<NationwideAreaPicker value={value} onChange={onChange} />);

    await user.click(screen.getByRole('button', { name: 'Remove Lagos Island' }));

    expect(onChange).toHaveBeenCalledWith([value[0]]);
  });
});
