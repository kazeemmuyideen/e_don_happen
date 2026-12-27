import { useCallback, useEffect, useState } from 'react';
import { useT } from '../i18n/index.jsx';
import { api } from '../lib/api.js';

const field =
  'w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary';
const panel = 'rounded-3xl border border-ink/10 bg-white p-5 shadow-sm sm:p-6';
const ADMIN_ROLES = ['moderator', 'super_admin'];

function Skeleton({ className }) {
  return (
    <div
      aria-hidden
      className={`animate-pulse rounded-xl bg-ink/10 ${className}`}
    />
  );
}

function money(amount, currency) {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: currency || 'NGN',
  }).format((Number(amount) || 0) / 100);
}

function normalizePhone(value) {
  const cleaned = value.trim().replace(/[\s()-]/g, '');
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) return cleaned;
  if (/^0\d{10}$/.test(cleaned)) return `+234${cleaned.slice(1)}`;
  if (/^234\d{10}$/.test(cleaned)) return `+${cleaned}`;
  return cleaned;
}

function squareAround(point) {
  const { latitude: lat, longitude: lng } = point;
  const d = 0.01;
  return {
    type: 'Polygon',
    coordinates: [
      [
        [lng - d, lat - d],
        [lng + d, lat - d],
        [lng + d, lat + d],
        [lng - d, lat + d],
        [lng - d, lat - d],
      ],
    ],
  };
}

export default function CommunityPanel({ area, location, profile, onProfileChanged }) {
  const t = useT();
  const [communities, setCommunities] = useState([]);
  const [settings, setSettings] = useState({ name: '', status: 'active', plan: '' });
  const [transferPhone, setTransferPhone] = useState('');
  const [transferCandidate, setTransferCandidate] = useState(null);
  const [subscriptionPlans, setSubscriptionPlans] = useState({});
  const [detail, setDetail] = useState(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [candidate, setCandidate] = useState(null);
  const [plan, setPlan] = useState('standard');
  const [paymentEmail, setPaymentEmail] = useState('');
  const [payment, setPayment] = useState(null);
  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [pending, setPending] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const center =
    location &&
    Number.isFinite(Number(location.latitude)) &&
    Number.isFinite(Number(location.longitude))
      ? {
          latitude: Number(location.latitude),
          longitude: Number(location.longitude),
        }
      : null;
  const areaLabel = location?.lgaName || area || 'Lagos';
  const isAdmin =
    detail &&
    (detail.adminId === profile?.id || ADMIN_ROLES.includes(profile?.role));

  useEffect(() => {
    if (!detail) return;
    setSettings({
      name: detail.name || '',
      status: detail.status || 'active',
      plan: detail.plan || '',
    });
  }, [detail]);

  const loadDetail = useCallback(async (id) => {
    const [community, plans] = await Promise.all([
      api(`/communities/${id}`),
      api(`/billing/subscriptions/community/${id}`).catch(() => []),
    ]);
    setDetail(community);
    setSubscriptions(plans);
  }, []);

  const loadList = useCallback(async () => {
    const list = await api('/communities');
    setCommunities(list);
    if (list.length) await loadDetail(list[0].id);
    return list;
  }, [loadDetail]);

  useEffect(() => {
    let active = true;
    loadList()
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadList]);

  async function run(key, work, success) {
    setPending((current) => ({ ...current, [key]: true }));
    setError('');
    setNotice('');
    try {
      const result = await work();
      if (success) {
        setNotice(
          typeof success === 'function' ? success(result) : success,
        );
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setPending((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
    }
  }

  async function selectCommunity(id) {
    await run('select', async () => {
      setPayment(null);
      setCandidate(null);
      setLoadingDetail(true);
      try {
        await loadDetail(id);
      } finally {
        setLoadingDetail(false);
      }
    });
  }

  async function createCommunity(event) {
    event.preventDefault();
    await run('create', async () => {
      if (!center)
        throw new Error(
          'Select a postcode or primary state/LGA before creating a community.',
        );
      const created = await api('/communities', {
        method: 'POST',
        body: { name: name.trim(), boundary: squareAround(center) },
      });
      setName('');
      await loadList();
      await loadDetail(created.id);
      await onProfileChanged?.();
    }, `Community created around ${areaLabel}. You are its admin.`);
  }

  async function lookup(event) {
    event.preventDefault();
    const normalized = normalizePhone(phone);
    if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
      setPhoneError('Use 08012345678 or +2348012345678.');
      return;
    }
    setPhoneError('');
    await run('lookup', async () => {
      const found = await api(
        `/communities/${detail.id}/users/lookup?phone=${encodeURIComponent(normalized)}`,
      );
      setCandidate(found);
    });
  }

  async function saveSettings(event) {
    event.preventDefault();
    await run(
      'settings',
      async () => {
        const body = {
          name: settings.name.trim(),
          status: settings.status,
          plan: settings.plan.trim() || undefined,
        };
        if (!body.plan) delete body.plan;
        const updated = await api(`/communities/${detail.id}`, {
          method: 'PUT',
          body,
        });
        setDetail(updated);
        return updated;
      },
      t('community.settingsSaved'),
    );
  }

  async function lookupTransfer(event) {
    event.preventDefault();
    const normalized = normalizePhone(transferPhone);
    if (!normalized) {
      setError('Enter a phone number to find an account.');
      return;
    }
    await run('transferLookup', async () => {
      const found = await api(
        `/communities/${detail.id}/users/lookup?phone=${encodeURIComponent(normalized)}`,
      );
      setTransferCandidate(found);
    });
  }

  async function transferAdmin() {
    if (!transferCandidate) return;
    const confirmMessage = t('community.transferConfirm', {
      name: transferCandidate.displayName || transferCandidate.phone,
    });
    if (!window.confirm(confirmMessage)) return;
    await run(
      'transfer',
      async () => {
        const updated = await api(`/communities/${detail.id}/admin`, {
          method: 'PUT',
          body: { userId: transferCandidate.id },
        });
        setDetail(updated);
        setTransferCandidate(null);
        setTransferPhone('');
        onProfileChanged?.();
        return updated;
      },
      t('community.transferred', {
        name: transferCandidate.displayName || transferCandidate.phone,
      }),
    );
  }

  async function addResponder() {
    await run('add', async () => {
      if (!center)
        throw new Error(
          'Select a postcode or primary state/LGA before adding a responder coverage area.',
        );
      await api(`/communities/${detail.id}/responders`, {
        method: 'POST',
        body: {
          userId: candidate.id,
          coverageArea: squareAround(center),
        },
      });
      setCandidate(null);
      setPhone('');
      setPhoneError('');
      await loadDetail(detail.id);
    }, `${candidate.displayName} can now receive SOS alerts for ${detail.name}.`);
  }

  async function updateResponderStatus(userId, status) {
    await run(
      `status:${userId}`,
      async () => {
        const updated = await api(
          `/communities/${detail.id}/responders/${userId}`,
          { method: 'PUT', body: { status } },
        );
        setDetail(updated);
      },
      'Responder status updated.',
    );
  }

  async function removeResponder(userId) {
    await run(`remove:${userId}`, async () => {
      await api(`/communities/${detail.id}/responders/${userId}`, {
        method: 'DELETE',
      });
      await loadDetail(detail.id);
    }, 'Responder removed.');
  }

  async function createSubscription(event) {
    event.preventDefault();
    await run('subscription', async () => {
      await api('/billing/subscriptions', {
        method: 'POST',
        body: { communityId: detail.id, plan },
      });
      await loadDetail(detail.id);
    }, `${plan} billing record created for ${detail.name}.`);
  }

  async function updateSubscription(id, body, message) {
    await run(`update:${id}`, async () => {
      await api(`/billing/subscriptions/${id}`, { method: 'PUT', body });
      setSubscriptionPlans((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      await loadDetail(detail.id);
    }, message);
  }

  async function cancelSubscription(id) {
    await run(`cancel:${id}`, async () => {
      await api(`/billing/subscriptions/${id}/cancel`, { method: 'PUT' });
      await loadDetail(detail.id);
    }, 'Subscription cancelled.');
  }

  async function initializePayment(event) {
    event.preventDefault();
    await run('payment', async () => {
      const result = await api('/billing/payments/checkout', {
        method: 'POST',
        body: {
          communityId: detail.id,
          plan,
          ...(paymentEmail.trim() ? { email: paymentEmail.trim() } : {}),
        },
      });
      setPayment(result);
    }, 'Payment initialized. Open the authorization link in a new tab to pay, then verify it here.');
  }

  async function refreshPayment() {
    await run('payment-refresh', async () => {
      setPayment(
        await api(`/billing/payments/${encodeURIComponent(payment.reference)}`),
      );
    });
  }

  async function verifyPayment() {
    await run('payment-verify', async () => {
      const result = await api('/billing/payments/verify', {
        method: 'POST',
        body: { reference: payment.reference },
      });
      setPayment(result);
      await loadDetail(detail.id);
      return result;
    }, (result) =>
      result.status === 'succeeded'
        ? 'Payment verified. The subscription is active.'
        : `Payment status: ${result.status}. Complete checkout and verify again if needed.`,
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-green-200 bg-white p-3 text-sm text-green-800"
        >
          {notice}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-5">
          <form onSubmit={createCommunity} className={`${panel} space-y-4`}>
            <div>
              <h2 className="text-xl font-bold">Start a community</h2>
              <p className="mt-2 text-sm text-ink-soft">
                Creates a demo boundary around {areaLabel} and makes you its admin.
              </p>
              {!center && (
                <p
                  role="status"
                  className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900"
                >
                  Choose a primary postcode or state/LGA in Preferences before
                  creating a community.
                </p>
              )}
            </div>
            <label className="block text-sm font-bold">
              Community name
              <input
                className={`${field} mt-2`}
                required
                minLength={2}
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`${areaLabel} Neighbourhood Watch`}
              />
            </label>
            <button className="btn-primary" disabled={Boolean(pending.create)}>
              {pending.create ? 'Creating…' : 'Create community'}
            </button>
          </form>

          <div className={panel}>
            <h2 className="text-xl font-bold">Communities</h2>
            <div className="mt-3 space-y-2">
              {loading ? (
                <div role="status" aria-live="polite" className="space-y-2">
                  <p className="text-sm text-ink-soft">Loading communities…</p>
                  <Skeleton className="h-14" />
                  <Skeleton className="h-14" />
                </div>
              ) : communities.length ? (
                communities.map((community) => {
                  const selected = detail?.id === community.id;
                  return (
                    <button
                      key={community.id}
                      className={`w-full rounded-xl border px-3 py-2 text-left text-sm ${
                        selected ? 'border-primary bg-primary-soft' : 'border-ink/10'
                      }`}
                      aria-current={selected ? 'true' : undefined}
                      disabled={Boolean(pending.select)}
                      onClick={() => selectCommunity(community.id)}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span>
                          <span className="font-bold">{community.name}</span>
                          <span className="ml-2 text-xs text-ink-soft">
                            {community.status} | {community.plan}
                          </span>
                        </span>
                        {selected && (
                          <span className="shrink-0 rounded-full bg-primary px-2 py-1 text-[10px] font-black text-ink">
                            Selected
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })
              ) : (
                <p className="text-sm text-ink-soft">
                  No communities yet. Create the first one.
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-5">
          {loading || loadingDetail ? (
            <div
              role="status"
              aria-live="polite"
              className={`${panel} space-y-3`}
            >
              <p className="text-sm text-ink-soft">
                {loading ? 'Loading community details…' : 'Switching community…'}
              </p>
              <Skeleton className="h-8 w-1/2" />
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </div>
          ) : detail ? (
            <>
              <div className={panel}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xl font-bold">{detail.name}</h2>
                  <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-bold text-primary-dark">
                    {detail.status} | {detail.plan}
                  </span>
                </div>
                <p className="mt-2 text-sm text-ink-soft">
                  Selected community | Admin:{' '}
                  {detail.admin?.displayName || 'Unknown'} |{' '}
                  {detail.responders?.length || 0} responders
                </p>
                <ul className="mt-4 space-y-2">
                  {detail.responders?.length ? (
                    detail.responders.map((responder) => {
                      const removeKey = `remove:${responder.userId}`;
                      return (
                        <li
                          key={responder.userId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/10 px-3 py-2 text-sm"
                        >
                          <span>
                            {responder.displayName || responder.userId}
                            {!isAdmin && ` | ${responder.status}`}
                          </span>
                          {isAdmin && (
                            <span className="flex items-center gap-2">
                              <select
                                className="rounded-lg border border-ink/15 bg-white px-2 py-1 text-xs outline-none focus:ring-2 focus:ring-primary"
                                aria-label={`Duty status for ${responder.displayName || responder.userId}`}
                                value={responder.status || 'active'}
                                disabled={Boolean(pending[`status:${responder.userId}`])}
                                onChange={(event) =>
                                  updateResponderStatus(
                                    responder.userId,
                                    event.target.value,
                                  )
                                }
                              >
                                <option value="active">active</option>
                                <option value="inactive">inactive</option>
                                <option value="suspended">suspended</option>
                              </select>
                              <button
                                className="text-xs font-bold text-red-700 underline disabled:cursor-not-allowed disabled:no-underline disabled:text-ink-soft"
                                disabled={Boolean(pending[removeKey])}
                                onClick={() => removeResponder(responder.userId)}
                              >
                                {pending[removeKey] ? 'Removing…' : 'Remove'}
                              </button>
                            </span>
                          )}
                        </li>
                      );
                    })
                  ) : (
                    <li className="text-sm text-ink-soft">
                      No responders yet. Add a responder below to receive SOS
                      alerts for this community.
                    </li>
                  )}
                </ul>
              </div>

              {isAdmin && (
                <div className={`${panel} space-y-4`}>
                  <h2 className="text-xl font-bold">
                    {t('community.settingsTitle')}
                  </h2>
                  <form onSubmit={saveSettings} className="space-y-3">
                    <label className="block text-sm font-bold">
                      Name
                      <input
                        className={`${field} mt-1`}
                        required
                        maxLength={100}
                        value={settings.name}
                        onChange={(e) =>
                          setSettings({ ...settings, name: e.target.value })
                        }
                      />
                    </label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block text-sm font-bold">
                        Status
                        <select
                          className={`${field} mt-1`}
                          value={settings.status}
                          onChange={(e) =>
                            setSettings({ ...settings, status: e.target.value })
                          }
                        >
                          <option value="active">active</option>
                          <option value="suspended">suspended</option>
                          <option value="archived">archived</option>
                        </select>
                      </label>
                      <label className="block text-sm font-bold">
                        Plan
                        <input
                          className={`${field} mt-1`}
                          maxLength={50}
                          value={settings.plan}
                          onChange={(e) =>
                            setSettings({ ...settings, plan: e.target.value })
                          }
                          placeholder="standard"
                        />
                      </label>
                    </div>
                    <button
                      type="submit"
                      className="btn-primary text-sm"
                      disabled={Boolean(pending.settings)}
                    >
                      {pending.settings ? '…' : t('community.saveSettings')}
                    </button>
                  </form>

                  <div className="border-t border-ink/10 pt-4">
                    <h3 className="font-bold">{t('community.transferTitle')}</h3>
                    <p className="mt-1 text-xs text-ink-soft">
                      {t('community.transferHint')}
                    </p>
                    <form onSubmit={lookupTransfer} className="mt-3 flex flex-wrap gap-2">
                      <input
                        className={`${field} flex-1`}
                        required
                        value={transferPhone}
                        onChange={(e) => {
                          setTransferPhone(e.target.value);
                          setTransferCandidate(null);
                        }}
                        placeholder="+2348012345678"
                        aria-label="Phone number for transfer"
                      />
                      <button
                        type="submit"
                        className="btn-outline"
                        aria-label="Find account for transfer"
                        disabled={Boolean(pending.transferLookup)}
                      >
                        {pending.transferLookup
                          ? '…'
                          : t('community.findAccount')}
                      </button>
                    </form>
                    {transferCandidate && (
                      <div className="mt-3 rounded-xl bg-primary-soft p-3 text-sm">
                        <p>
                          {transferCandidate.displayName} |{' '}
                          {transferCandidate.phone} | {transferCandidate.role}
                        </p>
                        <button
                          type="button"
                          className="btn-primary mt-3 text-sm"
                          disabled={Boolean(pending.transfer)}
                          onClick={() => void transferAdmin()}
                        >
                          {pending.transfer ? '…' : t('community.transferAction')}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {isAdmin && (
                <div className={`${panel} space-y-4`}>
                  <h2 className="text-xl font-bold">Add a responder</h2>
                  <form onSubmit={lookup} className="flex flex-wrap gap-2">
                    <input
                      className={`${field} flex-1`}
                      required
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        setCandidate(null);
                        setPhoneError('');
                      }}
                      placeholder="+2348012345678"
                      aria-invalid={Boolean(phoneError)}
                      aria-describedby={
                        phoneError ? 'responder-phone-error' : 'responder-phone-help'
                      }
                    />
                    <button
                      className="btn-outline"
                      disabled={Boolean(pending.lookup)}
                    >
                      {pending.lookup ? 'Finding…' : 'Find account'}
                    </button>
                  </form>
                  <p
                    id={phoneError ? 'responder-phone-error' : 'responder-phone-help'}
                    className={`text-xs ${
                      phoneError ? 'text-red-700' : 'text-ink-soft'
                    }`}
                  >
                    {phoneError ||
                      'Use 08012345678 or +2348012345678; spaces and dashes are ignored.'}
                  </p>
                  {candidate && (
                    <div className="rounded-xl bg-primary-soft p-3 text-sm">
                      <p>
                        {candidate.displayName} | {candidate.phone} |{' '}
                        {candidate.role}
                      </p>
                      <button
                        className="btn-primary mt-3"
                        disabled={Boolean(pending.add)}
                        onClick={addResponder}
                      >
                        {pending.add
                          ? 'Adding…'
                          : `Add ${candidate.displayName} as responder`}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {isAdmin && (
                <div className={`${panel} space-y-4`}>
                  <h2 className="text-xl font-bold">Billing</h2>
                  <p className="text-sm text-ink-soft">
                    Add a demo billing record, or initialize and verify a
                    subscription payment for {detail.name}.
                  </p>
                  <label className="block text-sm font-bold">
                    Plan
                    <select
                      className={`${field} mt-2`}
                      value={plan}
                      onChange={(e) => setPlan(e.target.value)}
                    >
                      {['standard', 'premium', 'enterprise'].map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </label>
                  <form onSubmit={createSubscription}>
                    <button
                      className="btn-outline"
                      disabled={Boolean(pending.subscription)}
                    >
                      {pending.subscription
                        ? 'Adding…'
                        : 'Add demo subscription'}
                    </button>
                  </form>
                  <form onSubmit={initializePayment} className="space-y-3">
                    <label className="block text-sm font-bold">
                      Payment email{' '}
                      <span className="font-normal text-ink-soft">
                        (optional)
                      </span>
                      <input
                        className={`${field} mt-2`}
                        type="email"
                        value={paymentEmail}
                        onChange={(e) => setPaymentEmail(e.target.value)}
                        placeholder="admin@example.com"
                      />
                    </label>
                    <button
                      className="btn-primary"
                      disabled={Boolean(pending.payment)}
                    >
                      {pending.payment ? 'Initializing…' : 'Pay / Initialize'}
                    </button>
                  </form>
                  {payment && (
                    <div className="space-y-2 rounded-2xl border border-ink/10 bg-white p-3 text-sm">
                      <p className="font-bold">Reference: {payment.reference}</p>
                      <p className="text-ink-soft">
                        {payment.plan} | {money(payment.amount, payment.currency)}{' '}
                        |{' '}
                        <span
                          className={
                            payment.status === 'succeeded'
                              ? 'font-bold text-green-800'
                              : 'font-bold text-amber-800'
                          }
                        >
                          {payment.status}
                        </span>
                      </p>
                      {payment.authorizationUrl && (
                        <a
                          className="block break-all font-bold text-primary underline"
                          href={payment.authorizationUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Open payment authorization link (opens in a new tab)
                        </a>
                      )}
                      <div className="flex flex-wrap gap-2">
                        <button
                          className="btn-outline"
                          disabled={Boolean(pending['payment-verify'])}
                          onClick={verifyPayment}
                        >
                          {pending['payment-verify']
                            ? 'Verifying…'
                            : 'Verify payment'}
                        </button>
                        <button
                          className="btn-outline"
                          disabled={Boolean(pending['payment-refresh'])}
                          onClick={refreshPayment}
                        >
                          {pending['payment-refresh']
                            ? 'Checking…'
                            : 'Check status'}
                        </button>
                      </div>
                    </div>
                  )}
                  <div>
                    <h3 className="text-sm font-bold">Subscriptions</h3>
                    <ul className="mt-2 space-y-2">
                      {subscriptions.map((subscription) => {
                        const cancelKey = `cancel:${subscription.id}`;
                        const updateKey = `update:${subscription.id}`;
                        const selectedPlan =
                          subscriptionPlans[subscription.id] ?? subscription.plan;
                        return (
                          <li
                            key={subscription.id}
                            className="space-y-2 rounded-xl border border-ink/10 px-3 py-2 text-sm"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span>
                                {subscription.plan} | {subscription.status} | renews{' '}
                                {new Date(
                                  subscription.renewalDate,
                                ).toLocaleDateString('en-NG')}
                              </span>
                              <span className="flex items-center gap-2">
                                {subscription.status === 'cancelled' && (
                                  <button
                                    className="text-xs font-bold text-primary-dark underline disabled:cursor-not-allowed disabled:no-underline disabled:text-ink-soft"
                                    disabled={Boolean(pending[updateKey])}
                                    onClick={() =>
                                      void updateSubscription(
                                        subscription.id,
                                        { status: 'active' },
                                        'Subscription reactivated.',
                                      )
                                    }
                                  >
                                    {pending[updateKey] ? 'Working…' : 'Reactivate'}
                                  </button>
                                )}
                                {subscription.status === 'active' && (
                                  <button
                                    className="text-xs font-bold text-red-700 underline disabled:cursor-not-allowed disabled:no-underline disabled:text-ink-soft"
                                    disabled={Boolean(pending[cancelKey])}
                                    onClick={() => cancelSubscription(subscription.id)}
                                  >
                                    {pending[cancelKey] ? 'Cancelling…' : 'Cancel'}
                                  </button>
                                )}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                aria-label={`Plan for subscription ${subscription.id}`}
                                className="rounded-lg border border-ink/15 bg-white px-2 py-1 text-xs outline-none focus:ring-2 focus:ring-primary"
                                value={selectedPlan}
                                onChange={(e) =>
                                  setSubscriptionPlans((current) => ({
                                    ...current,
                                    [subscription.id]: e.target.value,
                                  }))
                                }
                              >
                                {['standard', 'premium', 'enterprise'].map((p) => (
                                  <option key={p} value={p}>
                                    {p}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                className="btn-outline text-xs"
                                aria-label={`Update plan for subscription ${subscription.id}`}
                                disabled={
                                  Boolean(pending[updateKey]) ||
                                  selectedPlan === subscription.plan
                                }
                                onClick={() =>
                                  void updateSubscription(
                                    subscription.id,
                                    { plan: selectedPlan },
                                    `Subscription plan changed to ${selectedPlan}.`,
                                  )
                                }
                              >
                                {pending[updateKey] ? 'Updating…' : 'Update plan'}
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className={`${panel} py-10 text-center text-sm text-ink-soft`}>
              Select or create a community to see responders and billing.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
