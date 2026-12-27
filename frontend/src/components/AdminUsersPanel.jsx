import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { formatTimestamp } from "../lib/format.js";

const panel = "rounded-3xl border border-ink/10 bg-white p-5 shadow-sm sm:p-6";
const field =
  "w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary";
const LIMIT = 20;

const ROLE_LABELS = {
  resident: "Resident",
  responder: "Responder",
  moderator: "Moderator",
  community_admin: "Community admin",
  super_admin: "Super admin",
};

const STATUS_STYLES = {
  active: "bg-green-100 text-green-800",
  pending_verification: "bg-amber-100 text-amber-800",
  suspended: "bg-orange-100 text-orange-800",
  deactivated: "bg-gray-100 text-gray-700",
  banned: "bg-red-100 text-red-800",
};

function roleLabel(role) {
  return ROLE_LABELS[role] || role || "Unknown";
}

function statusLabel(status) {
  return (status || "unknown").replaceAll("_", " ");
}

function Badge({ children, className }) {
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-bold capitalize ${className || "bg-ink/5 text-ink-soft"}`}
    >
      {children}
    </span>
  );
}

function Stat({ label, value, hint }) {
  return (
    <div className="rounded-2xl bg-primary-soft/60 p-3">
      <p className="text-xs font-bold uppercase tracking-wider text-ink-soft">
        {label}
      </p>
      <p className="mt-1 text-2xl font-extrabold">{value ?? "—"}</p>
      {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
    </div>
  );
}

function ErrorNotice({ error, onRetry }) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-red-50 p-3 text-sm text-red-700"
    >
      <span>{error instanceof Error ? error.message : String(error)}</span>
      {onRetry && (
        <button type="button" className="font-bold underline" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

function UserRow({ user, selected, onSelect }) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(user.id)}
        className={`w-full rounded-2xl border p-3 text-left transition ${
          selected
            ? "border-primary bg-primary-soft/70"
            : "border-ink/10 bg-white hover:border-primary/40 hover:bg-primary-soft/30"
        }`}
      >
        <span className="flex flex-wrap items-start justify-between gap-2">
          <span className="min-w-0">
            <span className="block truncate font-bold">{user.displayName}</span>
            <span className="mt-0.5 block text-xs text-ink-soft">
              {user.phone}
            </span>
          </span>
          <span className="flex flex-wrap gap-1.5">
            <Badge>{roleLabel(user.role)}</Badge>
            <Badge className={STATUS_STYLES[user.accountStatus]}>
              {statusLabel(user.accountStatus)}
            </Badge>
          </span>
        </span>
        <span className="mt-3 grid gap-1 text-xs text-ink-soft sm:grid-cols-2">
          <span>Joined {formatTimestamp(user.createdAt)}</span>
          <span>Last seen {formatTimestamp(user.lastLoginAt)}</span>
        </span>
      </button>
    </li>
  );
}

function DetailField({ label, value, mono = false }) {
  return (
    <div>
      <dt className="text-xs font-bold uppercase tracking-wider text-ink-soft">
        {label}
      </dt>
      <dd
        className={`mt-0.5 break-words text-sm font-semibold ${mono ? "font-mono text-xs" : ""}`}
      >
        {value || "—"}
      </dd>
    </div>
  );
}

function UserDeliveries({ userId }) {
  const [items, setItems] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api(`/notifications/deliveries/user/${userId}`);
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold">Notification deliveries</h3>
        <button
          type="button"
          className="btn-outline text-xs"
          disabled={loading}
          onClick={() => void load()}
        >
          {loading ? "Loading…" : items ? "Refresh deliveries" : "Load deliveries"}
        </button>
      </div>
      {error && (
        <div className="mt-2">
          <ErrorNotice error={error} onRetry={() => void load()} />
        </div>
      )}
      {items &&
        (items.length ? (
          <ul className="mt-2 space-y-2">
            {items.slice(0, 10).map((item) => (
              <li
                key={item.id}
                className="rounded-xl border border-ink/10 p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold capitalize">
                    {item.deliveryState}
                  </span>
                  <span className="text-ink-soft">
                    {item.channel} · {item.provider || "local"}
                  </span>
                </div>
                <p className="mt-1 text-ink-soft">
                  {item.payload?.title || item.payload?.body || "No message preview"}
                </p>
                <p className="mt-1 text-ink-soft">
                  {formatTimestamp(item.createdAt)} · attempt {item.attempt ?? 1}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-ink-soft">
            No notification deliveries for this account yet.
          </p>
        ))}
      {items && items.length > 10 && (
        <p className="mt-1 text-[11px] text-ink-soft">
          Showing 10 of {items.length} deliveries.
        </p>
      )}
    </div>
  );
}

function UserDetail({
  detail,
  loading,
  error,
  profile,
  reason,
  setReason,
  busy,
  onAction,
  communities,
  communityId,
  setCommunityId,
}) {
  if (loading) {
    return (
      <div aria-busy="true" className={`${panel} animate-pulse space-y-3`}>
        <div className="h-5 w-1/2 rounded bg-ink/10" />
        <div className="h-4 w-2/3 rounded bg-ink/10" />
        <div className="h-28 rounded-2xl bg-ink/5" />
        <span className="sr-only">Loading account detail</span>
      </div>
    );
  }
  if (error) {
    return (
      <div className={panel}>
        <h2 className="text-xl font-bold">Account detail</h2>
        <div className="mt-3">
          <ErrorNotice error={error} />
        </div>
      </div>
    );
  }
  if (!detail) {
    return (
      <div className={`${panel} py-12 text-center`}>
        <h2 className="text-xl font-bold">Account detail</h2>
        <p className="mx-auto mt-2 max-w-xs text-sm text-ink-soft">
          Select a user to see their account status, activity, saved areas and
          moderation actions.
        </p>
      </div>
    );
  }

  const self = detail.id === profile?.id;
  const canRestrict =
    !self &&
    !["suspended", "banned", "deactivated"].includes(detail.accountStatus);
  const canReactivate =
    !self &&
    ["suspended", "banned", "deactivated"].includes(detail.accountStatus);
  const canPromote =
    !self && !["moderator", "super_admin"].includes(detail.role);
  const canAssignCommunity = canPromote;
  const selectedCommunity = (communities || []).find(
    (community) => community.id === communityId,
  );

  return (
    <div className={`${panel} space-y-5`}>
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold">{detail.displayName}</h2>
            <p className="mt-0.5 text-sm text-ink-soft">{detail.phone}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Badge>{roleLabel(detail.role)}</Badge>
            <Badge className={STATUS_STYLES[detail.accountStatus]}>
              {statusLabel(detail.accountStatus)}
            </Badge>
          </div>
        </div>
        {self && (
          <p className="mt-2 text-xs font-bold text-ink-soft">
            This is your account.
          </p>
        )}
        {detail.restriction && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <p className="font-bold capitalize">
              {statusLabel(detail.accountStatus)} since{" "}
              {formatTimestamp(detail.restriction.since)}
            </p>
            <p className="mt-1">
              {detail.restriction.reason || "No reason was recorded."}
            </p>
          </div>
        )}
      </div>

      <dl className="grid gap-3 sm:grid-cols-2">
        <DetailField label="Account ID" value={detail.id} mono />
        <DetailField label="Joined" value={formatTimestamp(detail.createdAt)} />
        <DetailField
          label="Last login"
          value={formatTimestamp(detail.lastLoginAt)}
        />
        <DetailField label="Language" value={detail.language} />
        <DetailField
          label="Community"
          value={
            detail.community
              ? `${detail.community.name} · ${detail.community.status}`
              : detail.communityId
          }
        />
        <DetailField
          label="Trusted contributor"
          value={detail.trustedContributor ? "Yes" : "No"}
        />
        <DetailField
          label="Updated"
          value={formatTimestamp(detail.updatedAt)}
        />
      </dl>

      <div>
        <h3 className="text-sm font-bold">Activity</h3>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <Stat
            label="Verified reports"
            value={detail.verifiedReports}
            hint={`${detail.totalReports ?? 0} submitted in total`}
          />
          <Stat
            label="Subscriptions"
            value={detail.notificationSubscriptions}
            hint={`${detail.confirmations ?? 0} confirmations`}
          />
          <Stat
            label="SOS requests"
            value={detail.sosRequests}
            hint="Created by this account"
          />
          <Stat
            label="Saved areas"
            value={detail.nationalAreas?.length ?? 0}
            hint={detail.lgas?.join(", ") || "No legacy LGA names"}
          />
        </div>
      </div>

      {detail.nationalAreas?.length > 0 && (
        <div>
          <h3 className="text-sm font-bold">Saved national areas</h3>
          <ul className="mt-2 space-y-1 text-sm text-ink-soft">
            {detail.nationalAreas.map((area) => (
              <li key={`${area.stateCode}-${area.lgaId}`}>
                {[area.lgaName || area.lgaId, area.stateName || area.stateCode]
                  .filter(Boolean)
                  .join(", ")}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <h3 className="text-sm font-bold">Recent reports</h3>
        {detail.recentReports?.length ? (
          <ul className="mt-2 space-y-2">
            {detail.recentReports.map((report) => (
              <li
                key={report.id}
                className="rounded-xl border border-ink/10 p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold capitalize">
                    {report.category} · {report.state}
                  </span>
                  <a
                    className="font-bold text-primary-dark underline"
                    href={`/dashboard?tab=Nearby&report=${report.id}`}
                  >
                    Open report
                  </a>
                </div>
                <p className="mt-1 line-clamp-2 text-ink-soft">
                  {report.description || "No description."}
                </p>
                <p className="mt-1 text-ink-soft">
                  {report.areaName || report.lgaId || "Unknown area"} ·{" "}
                  {formatTimestamp(report.submittedAt)}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-ink-soft">
            This account has not submitted reports.
          </p>
        )}
      </div>

      <UserDeliveries userId={detail.id} />

      <div>
        <h3 className="text-sm font-bold">Account history</h3>
        {detail.auditHistory?.length ? (
          <ul className="mt-2 space-y-2">
            {detail.auditHistory.map((entry) => (
              <li
                key={entry.id}
                className="rounded-xl border border-ink/10 p-3 text-xs"
              >
                <p className="font-bold">
                  {entry.action.replaceAll(".", " · ").replaceAll("_", " ")}
                </p>
                <p className="mt-1 text-ink-soft">
                  {entry.actorName || "System"} ·{" "}
                  {formatTimestamp(entry.timestamp)}
                </p>
                {entry.reason && (
                  <p className="mt-1 text-ink-soft">{entry.reason}</p>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-ink-soft">
            No audit actions recorded for this account yet.
          </p>
        )}
      </div>

      <div className="border-t border-ink/10 pt-4">
        <h3 className="text-sm font-bold">Community role</h3>
        <p className="mt-1 text-xs text-ink-soft">
          Assign this account to a community as a responder or its community
          admin. Assigning a new role replaces the current community role.
        </p>
        <label
          htmlFor="admin-community"
          className="mt-2 block text-xs font-bold text-ink-soft"
        >
          Community
        </label>
        <select
          id="admin-community"
          className={`${field} mt-1`}
          value={communityId}
          disabled={busy || !canAssignCommunity}
          onChange={(event) => setCommunityId(event.target.value)}
        >
          <option value="">Select a community</option>
          {(communities || []).map((community) => (
            <option key={community.id} value={community.id}>
              {community.name} | {community.status}
            </option>
          ))}
        </select>
        {canAssignCommunity ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-outline"
              disabled={busy || !selectedCommunity}
              onClick={() =>
                onAction(
                  "responder",
                  detail,
                  undefined,
                  selectedCommunity?.name,
                )
              }
            >
              Make responder
            </button>
            <button
              type="button"
              className="btn-outline"
              disabled={busy || !selectedCommunity}
              onClick={() =>
                onAction(
                  "community_admin",
                  detail,
                  undefined,
                  selectedCommunity?.name,
                )
              }
            >
              Make community admin
            </button>
          </div>
        ) : (
          <p className="mt-2 text-xs text-ink-soft">
            Moderator and super-admin roles cannot be replaced from this panel.
          </p>
        )}
      </div>

      <div className="border-t border-ink/10 pt-4">
        <h3 className="text-sm font-bold">Account actions</h3>
        <label
          htmlFor="admin-action-reason"
          className="mt-2 block text-xs font-bold text-ink-soft"
        >
          Reason for suspension or ban (optional)
        </label>
        <input
          id="admin-action-reason"
          className={`${field} mt-1`}
          value={reason}
          maxLength={500}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Shared with the audit log"
        />
        <div className="mt-3 flex flex-wrap gap-2">
          {canRestrict && (
            <>
              <button
                type="button"
                className="btn-outline"
                disabled={busy}
                onClick={() =>
                  onAction("suspend", detail, reason.trim() || undefined)
                }
              >
                Suspend account
              </button>
              <button
                type="button"
                className="rounded-full border border-red-300 px-5 py-2.5 text-sm font-bold text-red-700 transition hover:bg-red-50"
                disabled={busy}
                onClick={() =>
                  onAction("ban", detail, reason.trim() || undefined)
                }
              >
                Ban account
              </button>
            </>
          )}
          {canReactivate && (
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() => onAction("reactivate", detail)}
            >
              Reactivate account
            </button>
          )}
          {canPromote && (
            <button
              type="button"
              className="btn-outline"
              disabled={busy}
              onClick={() => onAction("moderator", detail)}
            >
              Make moderator
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AdminUsersPanel({ profile }) {
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState({ items: [], total: 0, limit: LIMIT });
  const [summary, setSummary] = useState(null);
  const [communities, setCommunities] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [communityId, setCommunityId] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [detailError, setDetailError] = useState(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      limit: String(LIMIT),
      offset: String(offset),
    });
    if (appliedSearch) params.set("search", appliedSearch);
    if (role) params.set("role", role);
    if (status) params.set("status", status);
    try {
      const [list, totals, communityList] = await Promise.all([
        api(`/admin/users?${params.toString()}`),
        api("/admin/users/summary"),
        api("/communities").catch(() => []),
      ]);
      setPage(list);
      setSummary(totals);
      setCommunities(Array.isArray(communityList) ? communityList : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, offset, role, status]);

  const loadDetail = useCallback(async (id) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const data = await api(`/admin/users/${id}`);
      setDetail(data);
      setCommunityId(data.communityId || data.community?.id || "");
    } catch (err) {
      setDetailError(err);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function submitSearch(event) {
    event.preventDefault();
    setOffset(0);
    setAppliedSearch(search.trim());
  }

  function selectUser(id) {
    setSelectedId(id);
    setReason("");
    setCommunityId("");
    setNotice("");
    setDetail(null);
    void loadDetail(id);
  }

  function statusCount(key) {
    return summary?.byStatus?.find((row) => row.key === key)?.count ?? 0;
  }

  async function act(kind, user, actionReason, communityName) {
    if (
      (kind === "responder" || kind === "community_admin") &&
      !communityId
    ) {
      setDetailError(new Error("Select a community first."));
      return;
    }
    const prompts = {
      suspend: `Suspend ${user.displayName}? They will be signed out immediately.`,
      ban: `Ban ${user.displayName}? They will not be able to sign in again.`,
      reactivate: `Reactivate ${user.displayName}?`,
      moderator: `Make ${user.displayName} a moderator?`,
      responder: `Make ${user.displayName} a responder for ${communityName}?`,
      community_admin: `Make ${user.displayName} community admin for ${communityName}?`,
    };
    if (!window.confirm(prompts[kind])) return;

    const requests = {
      suspend: ["/auth/suspend", { userId: user.id, reason: actionReason }],
      ban: ["/auth/ban", { userId: user.id, reason: actionReason }],
      reactivate: ["/auth/reactivate", { userId: user.id }],
      moderator: ["/auth/assign-moderator", { userId: user.id }],
      responder: [
        "/auth/assign-responder",
        { userId: user.id, communityId },
      ],
      community_admin: [
        "/auth/assign-community-admin",
        { userId: user.id, communityId },
      ],
    };
    const [path, body] = requests[kind];
    setBusy(true);
    setDetailError(null);
    setNotice("");
    try {
      await api(path, { method: "POST", body });
      setReason("");
      await load();
      await loadDetail(user.id);
      setNotice(`Account updated: ${user.displayName}.`);
    } catch (err) {
      setDetailError(err);
    } finally {
      setBusy(false);
    }
  }

  const start = page.total ? offset + 1 : 0;
  const end = Math.min(offset + page.items.length, page.total);

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.65fr)]">
      <div className="space-y-4">
        <section className={panel}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold">App users</h1>
              <p className="mt-1 text-sm text-ink-soft">
                Search accounts, review activity, and apply moderation actions.
              </p>
            </div>
            <button
              type="button"
              className="btn-outline"
              disabled={loading}
              onClick={() => void load()}
            >
              {loading ? "Loading…" : "Refresh"}
            </button>
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Total users"
              value={summary?.total}
              hint={`${summary?.newLast7Days ?? 0} joined in 7 days`}
            />
            <Stat
              label="Active 7d"
              value={summary?.activeLast7Days}
              hint="Signed in this week"
            />
            <Stat
              label="Suspended"
              value={statusCount("suspended") + statusCount("banned")}
              hint={`${statusCount("banned")} banned`}
            />
            <Stat
              label="Moderators"
              value={
                (summary?.byRole?.find((row) => row.key === "moderator")
                  ?.count ?? 0) +
                (summary?.byRole?.find((row) => row.key === "super_admin")
                  ?.count ?? 0)
              }
              hint={`${summary?.byRole?.find((row) => row.key === "super_admin")?.count ?? 0} super admin`}
            />
          </div>
          <form
            onSubmit={submitSearch}
            className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]"
          >
            <label className="sr-only" htmlFor="admin-user-search">
              Search by name or phone
            </label>
            <input
              id="admin-user-search"
              className={field}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search display name or phone"
            />
            <button type="submit" className="btn-primary">
              Search
            </button>
          </form>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <label className="text-xs font-bold text-ink-soft">
              Role
              <select
                className={`${field} mt-1`}
                value={role}
                onChange={(event) => {
                  setRole(event.target.value);
                  setOffset(0);
                }}
              >
                <option value="">All roles</option>
                {Object.entries(ROLE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-bold text-ink-soft">
              Account status
              <select
                className={`${field} mt-1`}
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setOffset(0);
                }}
              >
                <option value="">All statuses</option>
                {Object.keys(STATUS_STYLES).map((value) => (
                  <option key={value} value={value}>
                    {statusLabel(value)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="mt-4">
            <ErrorNotice error={error} onRetry={() => void load()} />
          </div>
          {loading && !page.items.length ? (
            <p role="status" className="py-8 text-center text-sm text-ink-soft">
              Loading users…
            </p>
          ) : page.items.length ? (
            <ul className="mt-4 space-y-2">
              {page.items.map((user) => (
                <UserRow
                  key={user.id}
                  user={user}
                  selected={selectedId === user.id}
                  onSelect={selectUser}
                />
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-2xl bg-primary-soft/40 py-10 text-center text-sm text-ink-soft">
              No users match those filters.
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-soft">
            <span>
              Showing {start}–{end} of {page.total}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn-outline"
                disabled={loading || offset === 0}
                onClick={() => setOffset(Math.max(0, offset - LIMIT))}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn-outline"
                disabled={loading || offset + LIMIT >= page.total}
                onClick={() => setOffset(offset + LIMIT)}
              >
                Next
              </button>
            </div>
          </div>
        </section>
        {notice && (
          <p
            role="status"
            className="rounded-xl border border-green-200 bg-white p-3 text-sm text-green-800"
          >
            {notice}
          </p>
        )}
      </div>

      <div className="xl:sticky xl:top-6 xl:self-start">
        <UserDetail
          detail={detail}
          loading={detailLoading}
          error={detailError}
          profile={profile}
          reason={reason}
          setReason={setReason}
          busy={busy}
          onAction={act}
          communities={communities}
          communityId={communityId}
          setCommunityId={setCommunityId}
        />
      </div>
    </div>
  );
}
