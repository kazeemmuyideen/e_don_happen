import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CommunityPanel from './CommunityPanel.jsx';
import { I18nProvider } from '../i18n/index.jsx';
import { api } from '../lib/api.js';

vi.mock('../lib/api.js', () => ({
  api: vi.fn(),
  session: () => null,
}));

const community = {
  id: 'comm-1',
  name: 'Mainland Watch',
  status: 'active',
  plan: 'standard',
  adminId: 'user-admin',
  admin: { displayName: 'Ada' },
  responders: [],
};

function route(path, options = {}) {
  if (options.method === 'PUT' && path === '/communities/comm-1')
    return Promise.resolve({ ...community, name: 'Renamed' });
  if (options.method === 'PUT' && path === '/communities/comm-1/admin')
    return Promise.resolve({ ...community, adminId: 'user-new' });
  if (path.startsWith('/communities/comm-1/users/lookup'))
    return Promise.resolve({
      id: 'user-new',
      displayName: 'Bola',
      phone: '+2348012345678',
      role: 'community_admin',
    });
  if (
    options.method === 'PUT' &&
    path === '/communities/comm-1/responders/user-resp'
  )
    return Promise.resolve({
      ...community,
      responders: [
        { userId: 'user-resp', displayName: 'Chidi', status: 'inactive' },
      ],
    });
  if (options.method === 'PUT' && path === '/billing/subscriptions/sub-1')
    return Promise.resolve({
      id: 'sub-1',
      plan: options.body?.plan || 'premium',
      status: options.body?.status || 'active',
    });
  if (path === '/communities') return Promise.resolve([community]);
  if (path === '/communities/comm-1') return Promise.resolve(community);
  if (path.startsWith('/billing/')) return Promise.resolve([]);
  return Promise.reject(new Error(`unexpected ${path}`));
}

function renderPanel() {
  return render(
    <I18nProvider>
      <CommunityPanel
        area="Lagos Mainland"
        location={{ latitude: 6.5, longitude: 3.38, lgaName: 'Lagos Mainland' }}
        profile={{ id: 'user-admin', role: 'community_admin' }}
      />
    </I18nProvider>,
  );
}

describe('CommunityPanel settings and transfer', () => {
  beforeEach(() => {
    api.mockReset();
    api.mockImplementation((path, options = {}) => route(path, options));
  });

  it('saves community settings through PUT /communities/:id', async () => {
    const user = userEvent.setup();
    renderPanel();

    const nameInput = await screen.findByDisplayValue('Mainland Watch');
    await user.clear(nameInput);
    await user.type(nameInput, 'Renamed');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    await waitFor(() =>
      expect(
        api.mock.calls.some(
          ([path, options]) =>
            path === '/communities/comm-1' && options?.method === 'PUT',
        ),
      ).toBe(true),
    );
    const call = api.mock.calls.find(
      ([path, options]) => path === '/communities/comm-1' && options?.method === 'PUT',
    );
    expect(call[1].body.name).toBe('Renamed');
    expect(call[1].body.status).toBe('active');
  });

  it('looks up and transfers community admin', async () => {
    const user = userEvent.setup();
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);
    renderPanel();

    const phone = await screen.findByLabelText('Phone number for transfer');
    await user.type(phone, '08012345678');
    await user.click(
      screen.getByRole('button', { name: 'Find account for transfer' }),
    );

    const transferButton = await screen.findByRole('button', {
      name: 'Transfer admin',
    });
    await user.click(transferButton);

    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/communities/comm-1/admin', {
        method: 'PUT',
        body: { userId: 'user-new' },
      }),
    );
    expect(confirm).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('updates a responder duty status through PUT', async () => {
    const user = userEvent.setup();
    api.mockImplementation((path, options = {}) => {
      if (options.method === 'PUT' && path.includes('/responders/'))
        return route(path, options);
      if (path === '/communities/comm-1')
        return Promise.resolve({
          ...community,
          responders: [
            { userId: 'user-resp', displayName: 'Chidi', status: 'active' },
          ],
        });
      return route(path, options);
    });
    renderPanel();

    const select = await screen.findByLabelText('Duty status for Chidi');
    await user.selectOptions(select, 'inactive');

    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        '/communities/comm-1/responders/user-resp',
        { method: 'PUT', body: { status: 'inactive' } },
      ),
    );
  });

  it('updates a billing subscription plan and reactivates cancelled plans', async () => {
    const user = userEvent.setup();
    api.mockImplementation((path, options = {}) => {
      if (path === '/billing/subscriptions/community/comm-1')
        return Promise.resolve([
          {
            id: 'sub-1',
            plan: 'standard',
            status: 'active',
            renewalDate: '2026-02-01T00:00:00.000Z',
          },
          {
            id: 'sub-2',
            plan: 'premium',
            status: 'cancelled',
            renewalDate: '2026-02-01T00:00:00.000Z',
          },
        ]);
      if (options.method === 'PUT' && path === '/billing/subscriptions/sub-2') {
        return Promise.resolve({
          id: 'sub-2',
          plan: 'premium',
          status: 'active',
        });
      }
      return route(path, options);
    });
    renderPanel();

    const planSelect = await screen.findByLabelText(
      'Plan for subscription sub-1',
    );
    await user.selectOptions(planSelect, 'premium');
    await user.click(
      screen.getByRole('button', {
        name: 'Update plan for subscription sub-1',
      }),
    );

    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/billing/subscriptions/sub-1', {
        method: 'PUT',
        body: { plan: 'premium' },
      }),
    );
    expect(
      await screen.findByText('Subscription plan changed to premium.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reactivate' }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/billing/subscriptions/sub-2', {
        method: 'PUT',
        body: { status: 'active' },
      }),
    );
  });
});
