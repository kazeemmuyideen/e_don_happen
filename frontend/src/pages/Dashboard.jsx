import PhoneNotifications from '../components/PhoneNotifications.jsx';
import SosPanel from '../components/SosPanel.jsx';
import CommunityPanel from '../components/CommunityPanel.jsx';
import OpsPanel from '../components/OpsPanel.jsx';
import EvidencePanel from '../components/EvidencePanel.jsx';
import LiveMapPanel from '../components/LiveMapPanel.jsx';
import DraftQueuePanel from '../components/DraftQueuePanel.jsx';
import AnalyticsPanel from '../components/AnalyticsPanel.jsx';
import AdminUsersPanel from '../components/AdminUsersPanel.jsx';
import ConnectionStatus from '../components/ConnectionStatus.jsx';
import ReportDetailPanel from '../components/ReportDetailPanel.jsx';
import ComposerEvidence, { uploadStagedFiles } from '../components/ComposerEvidence.jsx';
import DeliveriesPanel from '../components/DeliveriesPanel.jsx';
import ModerationHistoryPanel from '../components/ModerationHistoryPanel.jsx';
import AuditLogPanel from '../components/AuditLogPanel.jsx';
import WardPicker from '../components/WardPicker.jsx';
import { QUICK_ACTIONS, confirmQuickAction } from '../lib/moderation.js';
import SavedPlaces from '../components/SavedPlaces.jsx';
import AccountDataPanel from '../components/AccountDataPanel.jsx';
import MyReportsPanel from '../components/MyReportsPanel.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import CategoryBadge from '../components/CategoryBadge.jsx';
import CategoryPicker from '../components/CategoryPicker.jsx';
import DashboardNav from '../components/DashboardNav.jsx';
import LocationSetup from '../components/LocationSetup.jsx';
import SafetyNotice from '../components/SafetyNotice.jsx';
import { disablePush } from '../lib/push.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useT } from '../i18n/index.jsx';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api, isOfflineError, logout, session } from '../lib/api.js';
import {
  enqueueDraft,
  flushDrafts,
  listDrafts,
  removeDraft,
} from '../lib/drafts.js';
import {
  labelSavedPlace,
  listSavedPlaces,
  removeSavedPlace,
  saveSavedPlace,
} from '../lib/savedPlaces.js';
import { formatTimestamp as when } from '../lib/format.js';
import { reportSubscription } from '../lib/reportAlerts.js';
import {
  AREAS,
  CATEGORIES,
  STATUS_HELP,
  categoryMeta,
} from '../data/areas.js';
import { PREFERENCE_CATEGORIES } from '../data/preferences.js';
import { formatPostcodeInput } from '../lib/postcode.js';

const field =
  'w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary';
const panel = 'rounded-3xl border border-ink/10 bg-white p-5 shadow-[0_6px_24px_rgba(48,50,52,0.04)] sm:p-6';
const DEMO_MODE =
  import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === 'true';

function toError(value) {
  return value instanceof Error
    ? value
    : new Error(value || 'Something went wrong. Please try again.');
}

function PanelError({ error, onRetry }) {
  if (!error) return null;
  const message = error instanceof Error ? error.message : String(error);
  return (
    <div
      role="alert"
      className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
    >
      <span>{message}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-full border border-red-300 px-3 py-1.5 text-xs font-bold hover:bg-red-100"
        >
          {isOfflineError(error) ? 'Reconnect and retry' : 'Retry'}
        </button>
      )}
    </div>
  );
}

function Skeleton({ label }) {
  return (
    <div
      aria-busy="true"
      aria-label={label}
      className={`${panel} animate-pulse space-y-3`}
    >
      <div className="h-4 w-1/3 rounded bg-ink/10" />
      <div className="h-4 w-2/3 rounded bg-ink/10" />
      <div className="h-24 rounded-2xl bg-ink/5" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export default function Dashboard() {
  const t = useT();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const locationRef = useRef({ pathname, search });
  locationRef.current = { pathname, search };
  const params = new URLSearchParams(search);
  const tabParam = params.get('tab');
  const reportParam = params.get('report');
  const focusSosId = params.get('sos');

  const defaultNationalArea = {
    stateCode: '24',
    stateName: 'Lagos',
    lgaId: '24-15',
    lgaName: 'Lagos Mainland',
    latitude: 6.500481,
    longitude: 3.381052,
  };
  const [profile, setProfile] = useState(null);
  const [areas, setAreas] = useState([]);
  const [nationalAreas, setNationalAreas] = useState([defaultNationalArea]);
  const area = nationalAreas[0]?.lgaName || areas[0] || 'Lagos';
  const [feedPostcode, setFeedPostcode] = useState(null);
  const [reportPostcode, setReportPostcode] = useState(null);
  const [preferencesPostcode, setPreferencesPostcode] = useState(null);
  const [radius, setRadius] = useState(5);
  const [category, setCategory] = useState('');
  const [tab, setTab] = useState('Nearby');
  const [reports, setReports] = useState([]);
  const [inbox, setInbox] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [queue, setQueue] = useState([]);
  const [drafts, setDrafts] = useState([]);
  const [flushing, setFlushing] = useState(false);
  const [selected, setSelected] = useState(null);
  const [errors, setErrors] = useState({});
  const [actionError, setActionError] = useState(null);
  const [loading, setLoading] = useState({
    profile: true,
    feed: true,
    inbox: true,
    subscriptions: true,
    queue: false,
    detail: false,
    leaderboard: false,
  });
  const [loaded, setLoaded] = useState({
    profile: false,
    feed: false,
    inbox: false,
    subscriptions: false,
    queue: false,
    detail: false,
    leaderboard: false,
  });
  const [lastUpdated, setLastUpdated] = useState(null);
  const [notice, setNotice] = useState('');
  const [myReportsVersion, setMyReportsVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [form, setForm] = useState({
    category: 'traffic',
    description: '',
    observedAt: '',
    anonymous: false,
  });
  const [stagedFiles, setStagedFiles] = useState([]);
  const [wardId, setWardId] = useState('');
  const [queueFilters, setQueueFilters] = useState({
    category: '',
    status: '',
    age: '',
  });
  const [mergeSelection, setMergeSelection] = useState([]);
  const [mergeReason, setMergeReason] = useState('');
  const [mergeBusy, setMergeBusy] = useState(false);
  const [savedPlaces, setSavedPlaces] = useState(() => listSavedPlaces());
  const [leaderboard, setLeaderboard] = useState([]);
  const [leaderboardLoaded, setLeaderboardLoaded] = useState(false);
  const [inboxCursor, setInboxCursor] = useState(null);
  const [inboxLoadingMore, setInboxLoadingMore] = useState(false);

  const generations = useRef({
    profile: 0,
    feed: 0,
    inbox: 0,
    subscriptions: 0,
    queue: 0,
    detail: 0,
    leaderboard: 0,
  });
  const mounted = useRef(true);
  const initialized = useRef(false);
  const noticeTimer = useRef(null);

  const current = session();
  const moderator = ['moderator', 'super_admin'].includes(profile?.role);
  const superAdmin = profile?.role === 'super_admin';

  function hasResolvedPoint(location) {
    return (
      location &&
      Number.isFinite(Number(location.latitude)) &&
      Number.isFinite(Number(location.longitude))
    );
  }

  function legacyAreaCoordinates() {
    const name = areas.find((item) => AREAS[item]);
    return name ? AREAS[name] : null;
  }

  function hasNotificationArea(location) {
    return (
      hasResolvedPoint(location) ||
      hasResolvedPoint(nationalAreas[0]) ||
      Boolean(legacyAreaCoordinates())
    );
  }

  function subscriptionAreasFor(location) {
    const fallback = nationalAreas.length
      ? nationalAreas.filter(hasResolvedPoint).map((item) => ({
          name: item.lgaName,
          latitude: Number(item.latitude),
          longitude: Number(item.longitude),
          areaOrRadius: radius,
          stateCode: item.stateCode,
          lgaId: item.lgaId,
        }))
      : areas
          .filter((name) => AREAS[name])
          .map((name) => ({
            ...AREAS[name],
            name,
            areaOrRadius: radius,
          }));
    if (!hasResolvedPoint(location)) return fallback;
    return [
      {
        name: location.area || location.display,
        latitude: Number(location.latitude),
        longitude: Number(location.longitude),
        areaOrRadius: radius,
        postcode: location.postcode,
      },
      ...fallback,
    ];
  }

  const begin = useCallback((key) => {
    generations.current[key] += 1;
    return generations.current[key];
  }, []);
  const isCurrent = useCallback(
    (key, id) => mounted.current && generations.current[key] === id,
    [],
  );
  const setPanelLoading = useCallback((key, value) => {
    setLoading((previous) =>
      previous[key] === value ? previous : { ...previous, [key]: value },
    );
  }, []);
  const setPanelError = useCallback((key, value) => {
    setErrors((previous) => {
      const next = value ? toError(value) : null;
      return previous[key] === next ? previous : { ...previous, [key]: next };
    });
  }, []);
  const markLoaded = useCallback((key) => {
    setLoaded((previous) =>
      previous[key] ? previous : { ...previous, [key]: true },
    );
    setLastUpdated(new Date());
  }, []);
  const clearNotice = useCallback(() => {
    clearTimeout(noticeTimer.current);
    setNotice('');
  }, []);
  const showNotice = useCallback((message) => {
    clearTimeout(noticeTimer.current);
    setNotice(message);
    noticeTimer.current = setTimeout(() => setNotice(''), 5000);
  }, []);

  const applyPlace = useCallback(
    (target, place) => {
      if (target === 'feed') setFeedPostcode(place);
      if (target === 'report') setReportPostcode(place);
      if (target === 'notifications') setPreferencesPostcode(place);
      showNotice(`${place.display} applied to the ${
        target === 'notifications' ? 'notification' : target
      } postcode finder.`);
    },
    [showNotice],
  );

  const savePlace = useCallback(
    (source, place) => {
      try {
        setSavedPlaces(saveSavedPlace(place));
        showNotice(`${place.display} saved from ${source} to this device.`);
      } catch (err) {
        setPanelError('places', err);
      }
    },
    [setPanelError, showNotice],
  );

  const removePlace = useCallback(
    (id) => {
      try {
        setSavedPlaces(removeSavedPlace(id));
        showNotice('Saved place removed.');
      } catch (err) {
        setPanelError('places', err);
      }
    },
    [setPanelError, showNotice],
  );

  const renamePlace = useCallback(
    (id, label) => {
      try {
        setSavedPlaces(labelSavedPlace(id, label));
      } catch (err) {
        setPanelError('places', err);
      }
    },
    [setPanelError],
  );

  const updateParams = useCallback(
    (updates, options = {}) => {
      const next = new URLSearchParams(locationRef.current.search);
      Object.entries(updates).forEach(([key, value]) => {
        if (value === null || value === undefined || value === '')
          next.delete(key);
        else next.set(key, String(value));
      });
      const query = next.toString();
      navigate(
        {
          pathname: locationRef.current.pathname,
          search: query ? `?${query}` : '',
        },
        { replace: Boolean(options.replace) },
      );
    },
    [navigate],
  );

  const fetchProfile = useCallback(async () => {
    const id = begin('profile');
    setPanelLoading('profile', true);
    try {
      const data = await api('/auth/profile');
      if (!isCurrent('profile', id)) return null;
      setProfile(data);
      setPanelError('profile', null);
      markLoaded('profile');
      if (!initialized.current) {
        const savedNational = Array.isArray(data?.nationalAreas)
          ? data.nationalAreas.filter((item) => item?.lgaId)
          : [];
        if (savedNational.length) {
          initialized.current = true;
          setNationalAreas(savedNational);
        } else if (Array.isArray(data?.lgas)) {
          const saved = data.lgas.filter((name) => AREAS[name]).slice(0, 3);
          if (saved.length) {
            initialized.current = true;
            setAreas(saved);
          }
        }
      }
      return data;
    } catch (err) {
      if (isCurrent('profile', id)) setPanelError('profile', err);
      return null;
    } finally {
      if (isCurrent('profile', id)) setPanelLoading('profile', false);
    }
  }, [begin, isCurrent, markLoaded, setPanelError, setPanelLoading]);

  const fetchFeed = useCallback(async () => {
    const id = begin('feed');
    setPanelLoading('feed', true);
    const validNationalAreas = nationalAreas.filter(hasResolvedPoint);
    const selectedAreas = validNationalAreas.length ? validNationalAreas : areas;
    const postcode = feedPostcode?.postcode || '';
    try {
      const requests = hasResolvedPoint(feedPostcode)
        ? [
            new URLSearchParams({
              latitude: String(Number(feedPostcode.latitude)),
              longitude: String(Number(feedPostcode.longitude)),
              radius: String(radius * 1000),
              limit: '100',
              ...(postcode ? { postcode } : {}),
            }),
          ]
        : selectedAreas.length
          ? selectedAreas.map((item) => {
              const query = new URLSearchParams({
                ...(item.lgaId
                  ? {
                      latitude: String(Number(item.latitude)),
                      longitude: String(Number(item.longitude)),
                      stateCode: item.stateCode,
                      lgaId: item.lgaId,
                    }
                  : AREAS[item] || {}),
                radius: String(radius * 1000),
                limit: '100',
                ...(postcode ? { postcode } : {}),
              });
              if (category) query.set('category', category);
              return query;
            })
          : [
              new URLSearchParams({
                limit: '100',
                ...(postcode ? { postcode } : {}),
                ...(category ? { category } : {}),
              }),
            ];
      const batches = await Promise.all(
        requests.map(async (query) => {
          if (category && !query.has('category')) query.set('category', category);
          const data = await api(`/reports?${query}`);
          return Array.isArray(data) ? data : [];
        }),
      );
      if (!isCurrent('feed', id)) return;
      const merged = new Map();
      for (const batch of batches) {
        for (const report of batch) {
          if (!merged.has(report.id)) merged.set(report.id, report);
        }
      }
      setReports([...merged.values()]);
      setPanelError('feed', null);
      markLoaded('feed');
    } catch (err) {
      if (isCurrent('feed', id)) setPanelError('feed', err);
    } finally {
      if (isCurrent('feed', id)) setPanelLoading('feed', false);
    }
  }, [areas, begin, category, feedPostcode, isCurrent, markLoaded, nationalAreas, radius, setPanelError, setPanelLoading]);

  const fetchInbox = useCallback(async () => {
    const id = begin('inbox');
    setPanelLoading('inbox', true);
    try {
      const data = await api('/notifications/inbox?limit=50');
      if (!isCurrent('inbox', id)) return;
      setInbox(Array.isArray(data?.items) ? data.items : []);
      setInboxCursor(data?.nextCursor || null);
      setPanelError('inbox', null);
      markLoaded('inbox');
    } catch (err) {
      if (isCurrent('inbox', id)) setPanelError('inbox', err);
    } finally {
      if (isCurrent('inbox', id)) setPanelLoading('inbox', false);
    }
  }, [begin, isCurrent, markLoaded, setPanelError, setPanelLoading]);

  const loadMoreInbox = useCallback(async () => {
    if (!inboxCursor || inboxLoadingMore) return;
    setInboxLoadingMore(true);
    try {
      const data = await api(
        `/notifications/inbox?limit=50&cursor=${encodeURIComponent(inboxCursor)}`,
      );
      setInbox((previous) => {
        const seen = new Set(previous.map((item) => item.id));
        const next = (Array.isArray(data?.items) ? data.items : []).filter(
          (item) => !seen.has(item.id),
        );
        return [...previous, ...next];
      });
      setInboxCursor(data?.nextCursor || null);
      setPanelError('inbox', null);
    } catch (err) {
      setPanelError('inbox', err);
    } finally {
      setInboxLoadingMore(false);
    }
  }, [inboxCursor, inboxLoadingMore, setPanelError]);

  const fetchSubscriptions = useCallback(async () => {
    const id = begin('subscriptions');
    setPanelLoading('subscriptions', true);
    try {
      const data = await api('/notifications/subscriptions');
      if (!isCurrent('subscriptions', id)) return;
      setSubscriptions(Array.isArray(data) ? data : []);
      setPanelError('subscriptions', null);
      markLoaded('subscriptions');
    } catch (err) {
      if (isCurrent('subscriptions', id)) setPanelError('subscriptions', err);
    } finally {
      if (isCurrent('subscriptions', id)) setPanelLoading('subscriptions', false);
    }
  }, [begin, isCurrent, markLoaded, setPanelError, setPanelLoading]);

  const fetchQueue = useCallback(async () => {
    const id = begin('queue');
    setPanelLoading('queue', true);
    try {
      const data = await api('/moderation/queue?limit=100');
      if (!isCurrent('queue', id)) return;
      setQueue(Array.isArray(data) ? data : []);
      setPanelError('queue', null);
      markLoaded('queue');
    } catch (err) {
      if (isCurrent('queue', id)) setPanelError('queue', err);
    } finally {
      if (isCurrent('queue', id)) setPanelLoading('queue', false);
    }
  }, [begin, isCurrent, markLoaded, setPanelError, setPanelLoading]);

  const fetchReport = useCallback(
    async (id) => {
      const requestId = begin('detail');
      setPanelLoading('detail', true);
      try {
        const report = await api(`/reports/${id}`);
        if (!isCurrent('detail', requestId)) return;
        setSelected(report);
        setPanelError('detail', null);
        markLoaded('detail');
      } catch (err) {
        if (isCurrent('detail', requestId)) setPanelError('detail', err);
      } finally {
        if (isCurrent('detail', requestId)) setPanelLoading('detail', false);
      }
    },
    [begin, isCurrent, markLoaded, setPanelError, setPanelLoading],
  );

  const fetchLeaderboard = useCallback(async () => {
    const id = begin('leaderboard');
    setPanelLoading('leaderboard', true);
    try {
      const data = await api('/reports/leaderboard?radius=10&limit=20');
      if (!isCurrent('leaderboard', id)) return;
      setLeaderboard(Array.isArray(data) ? data : []);
      setLeaderboardLoaded(true);
      setPanelError('leaderboard', null);
      markLoaded('leaderboard');
    } catch (err) {
      if (isCurrent('leaderboard', id)) setPanelError('leaderboard', err);
    } finally {
      if (isCurrent('leaderboard', id)) setPanelLoading('leaderboard', false);
    }
  }, [begin, isCurrent, markLoaded, setPanelError, setPanelLoading]);

  const loadDrafts = useCallback(async () => {
    try {
      setDrafts(await listDrafts());
    } catch (err) {
      setPanelError('drafts', err);
    }
  }, [setPanelError]);

  const syncDraftQueue = useCallback(async () => {
    if (!session()) return;
    setFlushing(true);
    try {
      const result = await flushDrafts();
      await loadDrafts();
      if (result.sent) showNotice(`${result.sent} queued report(s) sent.`);
    } catch (err) {
      setPanelError('drafts', err);
    } finally {
      setFlushing(false);
    }
  }, [loadDrafts, setPanelError, showNotice]);

  const discardDraft = useCallback(
    async (id) => {
      setFlushing(true);
      try {
        await removeDraft(id);
        await loadDrafts();
        showNotice('Draft discarded.');
      } catch (err) {
        setPanelError('drafts', err);
      } finally {
        setFlushing(false);
      }
    },
    [loadDrafts, setPanelError, showNotice],
  );

  const reload = useCallback(async () => {
    if (!session()) return;
    const profileData = await fetchProfile();
    const tasks = [fetchFeed(), fetchInbox(), fetchSubscriptions(), loadDrafts()];
    if (['moderator', 'super_admin'].includes(profileData?.role))
      tasks.push(fetchQueue());
    await Promise.all(tasks);
    if (typeof navigator === 'undefined' || navigator.onLine !== false)
      await syncDraftQueue();
  }, [
    fetchFeed,
    fetchInbox,
    fetchProfile,
    fetchQueue,
    fetchSubscriptions,
    loadDrafts,
    syncDraftQueue,
  ]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(noticeTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!session()) return;
    reload();
  }, [reload]);

  useEffect(() => {
    if (!session()) return undefined;
    const timer = setInterval(() => reload(), 20000);
    return () => clearInterval(timer);
  }, [reload]);

  useEffect(() => {
    const onOnline = () => void syncDraftQueue();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [syncDraftQueue]);

  useEffect(() => {
    const worker = typeof navigator === 'undefined' ? null : navigator.serviceWorker;
    if (!worker) return undefined;
    const onMessage = (event) => {
      if (event.data?.type === 'FLUSH_DRAFTS') void syncDraftQueue();
    };
    worker.addEventListener('message', onMessage);
    return () => worker.removeEventListener('message', onMessage);
  }, [syncDraftQueue]);

  useEffect(() => {
    if (tab !== 'Leaderboard' || leaderboardLoaded) return;
    void fetchLeaderboard();
  }, [tab, leaderboardLoaded, fetchLeaderboard]);

  useEffect(() => {
    if (!profile?.id) return;
    const allowed = [
      'Nearby',
      'Map',
      'Report',
      'My reports',
      'Leaderboard',
      'SOS',
      'Community',
      'Notifications',
      'Preferences',
      ...(moderator ? ['Moderation', 'Operations'] : []),
      ...(superAdmin ? ['Admin'] : []),
    ];
    if (!tabParam || !allowed.includes(tabParam)) {
      if (tabParam !== tab) updateParams({ tab }, { replace: true });
      return;
    }
    if (tabParam !== tab) setTab(tabParam);
  }, [moderator, superAdmin, profile?.id, tab, tabParam, updateParams]);

  useEffect(() => {
    if (!profile?.id) return;
    if (!reportParam) {
      begin('detail');
      setSelected(null);
      setPanelError('detail', null);
      setPanelLoading('detail', false);
      return;
    }
    if (!/^[a-f0-9-]{36}$/i.test(reportParam)) {
      begin('detail');
      setSelected(null);
      setPanelError('detail', 'That report link is invalid.');
      updateParams({ report: null }, { replace: true });
      return;
    }
    fetchReport(reportParam);
  }, [
    begin,
    fetchReport,
    profile?.id,
    reportParam,
    setPanelError,
    setPanelLoading,
    updateParams,
  ]);

  if (!current) return <Navigate to={`/login${search}`} replace />;

  function changeTab(nextTab, extra = {}) {
    setTab(nextTab);
    if (!extra.report && !extra.sos) setSelected(null);
    updateParams({
      tab: nextTab,
      report: extra.report || null,
      sos: nextTab === 'SOS' ? extra.sos || null : null,
    });
  }

  function openReport(id) {
    updateParams({ report: id });
  }

  function canRecheck(report) {
    if (!report?.viewerConfirmed || !report?.viewerConfirmedAt) return false;
    if (!votable.includes(report.state)) return false;
    const age = Date.now() - Date.parse(report.viewerConfirmedAt);
    return Number.isFinite(age) && age < 30 * 60 * 1000;
  }

  function closeReport() {
    begin('detail');
    setSelected(null);
    updateParams({ report: null });
  }

  async function act(work, message) {
    setBusy(true);
    setActionError(null);
    clearNotice();
    try {
      await work();
      await reload();
      setMyReportsVersion((version) => version + 1);
      if (message) showNotice(message);
    } catch (err) {
      setActionError(err);
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    setRefreshing(true);
    clearNotice();
    try {
      await reload();
      setMyReportsVersion((version) => version + 1);
      showNotice('Feed refreshed.');
    } finally {
      setRefreshing(false);
    }
  }

  async function publish(event) {
    event.preventDefault();
    await act(async () => {
      const primaryNational = nationalAreas.find(hasResolvedPoint);
      const legacyArea = areas.find((name) => AREAS[name]);
      const fallbackCoordinates = hasResolvedPoint(reportPostcode)
        ? {
            latitude: Number(reportPostcode.latitude),
            longitude: Number(reportPostcode.longitude),
          }
        : primaryNational
          ? {
              latitude: Number(primaryNational.latitude),
              longitude: Number(primaryNational.longitude),
            }
          : legacyArea
            ? AREAS[legacyArea]
            : null;
      if (!fallbackCoordinates)
        throw new Error(
          'Choose a postcode or at least one state/LGA before publishing.',
        );
      const body = {
        category: form.category,
        description: form.description,
        ...(form.anonymous ? { anonymous: true } : {}),
        location: {
          ...fallbackCoordinates,
          areaName:
            reportPostcode?.area ||
            primaryNational?.lgaName ||
            legacyArea ||
            'Lagos',
          radius: 1000,
          ...(wardId && primaryNational ? { wardId } : {}),
          ...(hasResolvedPoint(reportPostcode)
            ? {}
            : primaryNational
              ? {
                  stateCode: primaryNational.stateCode,
                  lgaId: primaryNational.lgaId,
                }
              : {}),
          ...(reportPostcode?.postcode
            ? { postcode: reportPostcode.postcode }
            : {}),
        },
        ...(form.observedAt
          ? { observedAt: new Date(form.observedAt).toISOString() }
          : {}),
      };
      const reset = {
        category: 'traffic',
        description: '',
        observedAt: '',
        anonymous: false,
      };
      const staged = stagedFiles;
      try {
        const report = await api('/reports', { method: 'POST', body });
        setForm(reset);
        setReportPostcode(null);
        setWardId('');
        let notice = 'Report saved. It starts as unverified until review.';
        if (staged.length) {
          const result = await uploadStagedFiles(report.id, staged);
          setStagedFiles([]);
          if (result.failed === 0) {
            notice = t('composer.evidenceUploaded', {
              count: result.uploaded,
            });
          } else if (result.uploaded === 0) {
            notice = t('composer.evidenceNoneAttached');
          } else {
            notice = t('composer.evidencePartial', {
              uploaded: result.uploaded,
              failed: result.failed,
            });
          }
          const refreshed = await api(`/reports/${report.id}`).catch(
            () => report,
          );
          setSelected(refreshed);
        } else {
          setSelected(report);
        }
        changeTab('Nearby', { report: report.id });
        showNotice(notice);
      } catch (err) {
        if (!isOfflineError(err)) throw err;
        await enqueueDraft({ path: '/reports', method: 'POST', body });
        setForm(reset);
        setWardId('');
        const hadStaged = staged.length > 0;
        setStagedFiles([]);
        await loadDrafts();
        showNotice(
          hadStaged
            ? `You are offline. Your report is saved on this device and will send automatically. ${t('composer.evidenceNoneAttached')}`
            : 'You are offline. Your report is saved on this device and will send automatically.',
        );
      }
    });
  }

  async function vote(report, action) {
    if (
      action === 'confirm' &&
      !window.confirm(
        'Did you personally witness this incident? Confirm only firsthand observations.',
      )
    )
      return;
    await act(async () => {
      const updated = await api('/reports/confirm', {
        method: 'POST',
        body: { reportId: report.id, action, firsthand: action === 'confirm' },
      });
      if (selected?.id === report.id) setSelected(updated);
      setReports((previous) =>
        previous.map((item) => (item.id === updated.id ? updated : item)),
      );
    }, 'Your contribution was saved. Each account has one vote per report.');
  }

  async function recheck(report) {
    await act(async () => {
      const updated = await api(`/reports/${report.id}/recheck`, {
        method: 'POST',
      });
      if (selected?.id === report.id) setSelected(updated);
      setReports((previous) =>
        previous.map((item) => (item.id === updated.id ? updated : item)),
      );
    }, t('pulse.rechecked'));
  }

  async function moderate(report, newState, moderationReason) {
    await act(async () => {
      await api('/moderation/actions', {
        method: 'POST',
        body: {
          targetId: report.id,
          targetType: 'report',
          action:
            newState === 'verified'
              ? 'approve'
              : newState === 'removed'
                ? 'remove'
                : newState === 'under_review'
                  ? 'review'
                  : 'label',
          newState,
          reason: moderationReason,
        },
      });
      closeReport();
    }, `Report marked ${newState.replaceAll('_', ' ')}. An audit record was saved.`);
  }

  async function quickModerate(item, kind) {
    const config = QUICK_ACTIONS[kind];
    if (!config || !confirmQuickAction(kind, config.reason)) return;
    await act(async () => {
      await api(config.endpoint(item.id), {
        method: 'POST',
        body: { reason: config.reason },
      });
      setQueue((current) => current.filter((row) => row.id !== item.id));
      setMergeSelection((current) => current.filter((id) => id !== item.id));
    }, config.success);
  }

  function toggleMergeSelection(id) {
    setMergeSelection((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }

  async function mergeSelected() {
    const moderationReason = mergeReason.trim();
    if (mergeSelection.length < 2) return;
    if (moderationReason.length < 10) {
      setActionError(
        new Error('Enter a merge reason of at least 10 characters.'),
      );
      return;
    }
    setMergeBusy(true);
    setActionError(null);
    try {
      await api('/moderation/reports/merge', {
        method: 'POST',
        body: { reportIds: mergeSelection, reason: moderationReason },
      });
      setMergeSelection([]);
      setMergeReason('');
      await fetchQueue();
      showNotice('Duplicate reports merged. The first selected report was kept.');
    } catch (err) {
      setActionError(err);
    } finally {
      setMergeBusy(false);
    }
  }

  async function subscribeFromReport(report) {
    await act(
      async () => {
        await api('/notifications/subscriptions', {
          method: 'POST',
          body: reportSubscription(report),
        });
      },
      `Alerts enabled for ${report.category} around ${report.areaName || 'this area'}.`,
    );
  }

  async function toggleCategory(cat) {
    const existing = subscriptions.some((s) => s.category === cat);
    await act(
      () => {
        if (!existing && !hasNotificationArea(preferencesPostcode))
          throw new Error(
            'Select a postcode or state/LGA before enabling notifications.',
          );
        return api(`/notifications/subscriptions${existing ? `/${cat}` : ''}`, {
          method: existing ? 'DELETE' : 'POST',
          ...(!existing
            ? {
                body: {
                  category: cat,
                  areaOrRadius: radius,
                  ...(hasResolvedPoint(nationalAreas[0])
                    ? {
                        latitude: Number(nationalAreas[0].latitude),
                        longitude: Number(nationalAreas[0].longitude),
                      }
                    : legacyAreaCoordinates() || {}),
                  areas: subscriptionAreasFor(preferencesPostcode),
                  priorityThreshold: 'normal',
                },
              }
            : {}),
        });
      },
      `${cat} notifications ${existing ? 'disabled' : 'enabled'} for this account.`,
    );
  }

  const unread = inbox.filter((n) => n.deliveryState !== 'acknowledged').length;
  const tabs = [
    'Nearby',
    'Map',
    'Report',
    'My reports',
    'Leaderboard',
    'SOS',
    'Community',
    'Notifications',
    'Preferences',
    ...(moderator ? ['Moderation', 'Operations'] : []),
    ...(superAdmin ? ['Admin'] : []),
  ];
  const items = reports;
  const votable = ['unverified', 'corroborated', 'disputed'];
  const filteredQueue = queue.filter((item) => {
    if (queueFilters.category && item.category !== queueFilters.category)
      return false;
    if (queueFilters.status && item.currentState !== queueFilters.status)
      return false;
    if (!queueFilters.age || queueFilters.age === 'all') return true;
    const submitted = Date.parse(item.submittedAt || '');
    if (!Number.isFinite(submitted)) return false;
    const ageHours = (Date.now() - submitted) / 36e5;
    if (queueFilters.age === '24h') return ageHours <= 24 && ageHours >= 0;
    if (queueFilters.age === '7d') return ageHours <= 168 && ageHours >= 0;
    return ageHours <= 720 && ageHours >= 0;
  });

  function emptyState() {
    return (
      <div className={`${panel} py-14 text-center`}>
        <span
          aria-hidden
          className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary-soft"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-7 text-primary-dark"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v5M12 16h.01" />
          </svg>
        </span>
        <h3 className="mt-4 text-lg font-bold">{t('empty.feedTitle')}</h3>
        <p className="mx-auto mt-2 max-w-sm text-sm text-ink-soft">
          {t('empty.feedBody')}
        </p>
        <button
          type="button"
          className="btn-primary mt-5"
          onClick={() => changeTab('Report')}
        >
          Create a report
        </button>
      </div>
    );
  }

  function queueCard(item) {
    return (
      <article
        key={item.id}
        className={`${panel} transition hover:border-primary/40 hover:shadow-md`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 rounded-full border border-ink/10 px-3 py-1 text-xs font-bold">
            <input
              type="checkbox"
              checked={mergeSelection.includes(item.id)}
              onChange={() => toggleMergeSelection(item.id)}
              aria-label={`Select report ${item.id} for merge`}
            />
            Select for merge
          </label>
          <CategoryBadge category={item.category} />
          <span className="text-xs font-bold text-ink-soft">
            {item.areaName || 'Lagos'}
          </span>
          <StatusBadge state={item.currentState} />
          {item.flagCount > 0 && (
            <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-bold text-amber-900">
              {item.flagCount} flag{item.flagCount === 1 ? '' : 's'}
            </span>
          )}
        </div>
        <button
          className="mt-3 block text-left text-base font-bold leading-relaxed hover:underline sm:text-lg"
          onClick={() => openReport(item.id)}
        >
          {item.description || item.targetPreview}
        </button>
        <p className="mt-2 text-xs text-ink-soft">
          Reported by {item.reporterDisplayName || 'Resident'} | Submitted{' '}
          {when(item.submittedAt)}
        </p>
        <p className="mt-3 text-xs text-ink-soft">
          {STATUS_HELP[item.currentState] || 'Awaiting review.'}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-ink/10 pt-4">
          <button className="btn-outline" onClick={() => openReport(item.id)}>
            Open report and review
          </button>
          <button
            type="button"
            disabled={busy}
            className="rounded-full border border-green-300 bg-green-50 px-3 py-2 text-xs font-bold text-green-800 disabled:opacity-40"
            onClick={() => void quickModerate(item, 'approve')}
          >
            {t('mod.approve')}
          </button>
          <button
            type="button"
            disabled={busy}
            className="rounded-full border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 disabled:opacity-40"
            onClick={() => void quickModerate(item, 'flag')}
          >
            {t('mod.flag')}
          </button>
          <button
            type="button"
            disabled={busy}
            className="rounded-full border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold text-red-800 disabled:opacity-40"
            onClick={() => void quickModerate(item, 'reject')}
          >
            {t('mod.reject')}
          </button>
        </div>
      </article>
    );
  }

  function card(report) {
    const own = report.reporterId === profile?.id;
    return (
      <article
        key={report.id}
        className={`${panel} transition hover:border-primary/40 hover:shadow-md`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <CategoryBadge category={report.category} />
          {report.anonymous && (
            <span
              className="rounded-full border border-ink/15 bg-ink/5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ink-soft"
              title="Reporter chose to stay anonymous"
            >
              Anonymous
            </span>
          )}
          <span className="text-xs font-bold text-ink-soft">
            {report.areaName || report.metadata?.areaName || 'Lagos'}
            {(report.postcodeArea ||
              (report.postcode
                ? formatPostcodeInput(report.postcode)
                : '')) && (
              <span className="font-mono font-normal">
                {' '}
                ·{' '}
                {report.postcodeArea ||
                  formatPostcodeInput(report.postcode).split(' ').slice(0, 3).join(' ')}
              </span>
            )}
          </span>
          <StatusBadge state={report.state} />
        </div>
        <button
          className="mt-3 block text-left text-base font-bold leading-relaxed hover:underline sm:text-lg"
          onClick={() => openReport(report.id)}
        >
          {report.description}
        </button>
        <p className="mt-2 text-xs text-ink-soft">
          Observed {when(report.observedAt)} | Posted {when(report.submittedAt)}
        </p>
        <p className="mt-3 text-xs text-ink-soft">
          {STATUS_HELP[report.state] || 'Awaiting review.'}
        </p>
        {canRecheck(report) && (
          <p className="mt-2">
            <button
              type="button"
              disabled={busy}
              className="rounded-full border border-primary/50 bg-primary-soft px-3 py-1.5 text-xs font-bold text-primary-dark transition hover:bg-primary/20 disabled:opacity-40"
              onClick={() => recheck(report)}
            >
              {t('pulse.stillHappening')} Recheck now
            </button>
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-ink/10 pt-4">
          <span className="text-sm font-semibold">
            {report.anonymous && !own
              ? 'Anonymous resident'
              : report.reporter?.displayName ||
                (own ? profile.displayName : 'Resident')}
            {report.reporter?.trustedContributor && (
              <span
                className="ml-2 rounded-full bg-primary-soft px-2 py-1 text-xs text-primary-dark"
                title="At least 10 currently moderator-verified reports"
              >
                Trusted contributor
              </span>
            )}
          </span>
          <div className="flex gap-2">
            <button
              className="rounded-full border border-ink/15 px-3 py-2 text-xs font-bold disabled:opacity-40"
              disabled={busy || own || !votable.includes(report.state)}
              onClick={() => vote(report, 'confirm')}
              aria-label={t('action.confirm')}
            >
              {t('action.confirm')} | {report.confirmationsCount || 0}
            </button>
            <button
              className="rounded-full border border-ink/15 px-3 py-2 text-xs font-bold disabled:opacity-40"
              disabled={busy || own || !votable.includes(report.state)}
              onClick={() => vote(report, 'dispute')}
            >
              {t('action.dispute')} | {report.disputesCount || 0}
            </button>
          </div>
        </div>
        {own && (
          <p className="mt-2 text-xs text-ink-soft">
            Your report | other residents can confirm or dispute it.
          </p>
        )}
      </article>
    );
  }

  return (
    <section className="min-h-screen bg-primary-soft/30 pt-8 pb-28 lg:pb-10">
      <div className="container-app">
        {DEMO_MODE && (
          <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
            <strong>Demo mode</strong> | Seeded reports are illustrative. SMS,
            external SOS dispatch and payment capture use local demo paths.
          </div>
        )}
        <SafetyNotice className="mb-6" />
        <div className="rounded-3xl border border-ink/10 bg-white/90 p-5 shadow-sm backdrop-blur sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-primary-dark">
              Your neighbourhood, in the know
            </p>
            <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">
              Hello, {profile?.displayName || 'neighbour'}.
            </h1>
            <p className="mt-2 text-sm text-ink-soft">
              Fresh observations. Clear confidence. A more informed community.
            </p>
            <p className="mt-2 text-xs text-ink-soft" aria-live="polite">
              {lastUpdated
                ? `Last updated ${when(lastUpdated)}`
                : 'Waiting for first update'}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full border border-ink/15 bg-white px-3 py-1.5 font-semibold">
                Showing: {feedPostcode?.area || area}
              </span>
              <button
                type="button"
                className="rounded-full px-2 py-1.5 font-bold text-primary-dark hover:bg-white"
                onClick={() => {
                  changeTab('Nearby');
                  window.setTimeout(() => {
                    document
                      .getElementById('area-setup')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 50);
                }}
              >
                Change area
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ConnectionStatus
              drafts={drafts}
              busy={flushing}
              onRetry={() => void syncDraftQueue()}
            />
            <button
              type="button"
              className="btn-outline"
              disabled={busy || refreshing}
              onClick={refresh}
            >
              {refreshing ? 'Refreshing…' : t('action.refresh')}
            </button>
            <button
              className="btn-ghost"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await disablePush().catch(() => {});
                  await logout();
                  navigate('/login');
                } finally {
                  setBusy(false);
                }
              }}
            >
              {t('action.signOut')}
            </button>
          </div>
        </div>
        </div>
        <DashboardNav
          tabs={tabs}
          tab={tab}
          onChange={changeTab}
          unread={unread}
        />
        <PanelError error={actionError} />
        {notice && (
          <p
            role="status"
            className="mb-5 rounded-xl border border-green-200 bg-white p-4 text-sm text-green-800"
          >
            {notice}
          </p>
        )}
        <div className="grid gap-6 lg:grid-cols-[1fr_290px]">
          <div className="min-w-0 space-y-5">
            <PanelError error={errors.drafts} />
            <PanelError error={errors.places} />
            <DraftQueuePanel
              drafts={drafts}
              busy={flushing}
              onRetry={() => void syncDraftQueue()}
              onDiscard={(id) => void discardDraft(id)}
            />
            {tab === 'Nearby' && savedPlaces.some((place) => place.label) && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-ink-soft">Jump to:</span>
                {savedPlaces
                  .filter((place) => place.label)
                  .map((place) => (
                    <button
                      key={place.id}
                      type="button"
                      className="rounded-full border border-primary/40 bg-primary-soft px-3 py-1.5 text-xs font-bold text-primary-dark transition hover:bg-primary/20"
                      onClick={() => applyPlace('feed', place)}
                    >
                      {t(place.label)}
                      <span className="ml-1.5 font-mono font-normal opacity-70">
                        {place.display}
                      </span>
                    </button>
                  ))}
              </div>
            )}
            {['Nearby', 'Map', 'Moderation'].includes(tab) && (
              <div className={`${panel} space-y-4`}>
                <LocationSetup
                  id="area-setup"
                  title="Where should we look?"
                  description="Pick the state and LGA you care about. You can follow up to three LGAs. A postcode is optional and only adds precision."
                  areas={nationalAreas}
                  onAreasChange={setNationalAreas}
                  postcode={feedPostcode}
                  onPostcodeChange={setFeedPostcode}
                  postcodeLabel="Refine feed with a postcode"
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-bold">
                    Radius
                    <select
                      className={`${field} mt-2`}
                      value={radius}
                      onChange={(e) => setRadius(Number(e.target.value))}
                    >
                      {[1, 3, 5, 10, 25].map((r) => (
                        <option key={r} value={r}>
                          {r} km
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-bold">
                    Category
                    <select
                      className={`${field} mt-2`}
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                    >
                      <option value="">All categories</option>
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {categoryMeta(c).label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            )}
            {tab === 'Map' && (
              <LiveMapPanel
                areas={areas}
                locations={nationalAreas}
                primary={feedPostcode}
                radius={radius}
                category={category}
                onOpenReport={openReport}
              />
            )}
            {selected && (
              <ReportDetailPanel
                report={selected}
                profile={profile}
                moderator={moderator}
                busy={busy}
                loading={loading.detail}
                error={errors.detail}
                onRetry={() => fetchReport(selected.id)}
                onClose={closeReport}
                onModerate={(state, moderationReason) =>
                  moderate(selected, state, moderationReason)
                }
                onSubscribe={subscribeFromReport}
                onUpdated={(updated) => {
                  setSelected(updated);
                  setReports((previous) =>
                    previous.map((item) =>
                      item.id === updated.id ? { ...item, ...updated } : item,
                    ),
                  );
                  setMyReportsVersion((version) => version + 1);
                }}
              >
                {card(selected)}
                <EvidencePanel
                  reportId={selected.id}
                  profile={profile}
                  canUpload={selected.reporterId === profile?.id || moderator}
                  onChanged={() => fetchReport(selected.id)}
                />
              </ReportDetailPanel>
            )}
            {tab === 'Moderation' && moderator && (
              <AnalyticsPanel role={profile?.role} compact />
            )}
            {tab === 'My reports' && (
              <MyReportsPanel
                renderReport={card}
                refreshKey={myReportsVersion}
              />
            )}
            {['Nearby', 'Moderation'].includes(tab) && (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold">
                    {tab === 'Moderation'
                      ? 'Review queue'
                      : `Around ${feedPostcode?.area || area}`}
                  </h2>
                  <span className="text-sm text-ink-soft">
                    {tab === 'Moderation'
                      ? `${filteredQueue.length} of ${queue.length} reports`
                      : `${items.length} reports`}
                    {(tab === 'Moderation'
                      ? loading.queue && loaded.queue
                      : loading.feed && loaded.feed)
                      ? ' • Updating…'
                      : ''}
                  </span>
                </div>
                {tab === 'Moderation' ? (
                  <>
                    <div className={`${panel} grid gap-3 sm:grid-cols-3`}>
                      <label className="text-xs font-bold">
                        Category
                        <select
                          className={`${field} mt-2`}
                          value={queueFilters.category}
                          onChange={(event) =>
                            setQueueFilters({
                              ...queueFilters,
                              category: event.target.value,
                            })
                          }
                        >
                          <option value="">All categories</option>
                          {CATEGORIES.map((item) => (
                            <option key={item} value={item}>
                              {categoryMeta(item).label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-xs font-bold">
                        Status
                        <select
                          className={`${field} mt-2`}
                          value={queueFilters.status}
                          onChange={(event) =>
                            setQueueFilters({
                              ...queueFilters,
                              status: event.target.value,
                            })
                          }
                        >
                          <option value="">All statuses</option>
                          {[
                            ...new Set(
                              [
                                queueFilters.status,
                                ...queue.map((item) => item.currentState),
                              ].filter(Boolean),
                            ),
                          ].map((state) => (
                            <option key={state} value={state}>
                              {state}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-xs font-bold">
                        Age
                        <select
                          className={`${field} mt-2`}
                          value={queueFilters.age}
                          onChange={(event) =>
                            setQueueFilters({
                              ...queueFilters,
                              age: event.target.value,
                            })
                          }
                        >
                          <option value="">Any age</option>
                          <option value="24h">Last 24 hours</option>
                          <option value="7d">Last 7 days</option>
                          <option value="30d">Last 30 days</option>
                        </select>
                      </label>
                    </div>
                    <PanelError error={errors.queue} onRetry={fetchQueue} />
                    {mergeSelection.length > 0 && (
                      <div className={`${panel} space-y-3`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="font-bold">Merge duplicate reports</h3>
                            <p className="text-xs text-ink-soft">
                              {mergeSelection.length} selected. The first selected
                              report is kept; the others leave public feeds and
                              point to it.
                            </p>
                          </div>
                          <button
                            type="button"
                            className="text-sm font-semibold underline"
                            onClick={() => setMergeSelection([])}
                          >
                            Clear selection
                          </button>
                        </div>
                        <label className="block text-sm font-bold">
                          Merge reason
                          <textarea
                            className={`${field} mt-2`}
                            minLength={10}
                            maxLength={1000}
                            value={mergeReason}
                            onChange={(event) =>
                              setMergeReason(event.target.value)
                            }
                            placeholder="Explain why these reports are duplicates (at least 10 characters)"
                          />
                        </label>
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={
                            mergeBusy ||
                            mergeSelection.length < 2 ||
                            mergeReason.trim().length < 10
                          }
                          onClick={() => void mergeSelected()}
                        >
                          {mergeBusy ? 'Merging…' : 'Merge selected reports'}
                        </button>
                      </div>
                    )}
                    {loading.queue && !loaded.queue ? (
                      <Skeleton label="Loading the review queue" />
                    ) : filteredQueue.length ? (
                      filteredQueue.map(queueCard)
                    ) : errors.queue ? null : queue.length ? (
                      <div className={`${panel} py-10 text-center`}>
                        <h3 className="text-lg font-bold">
                          No queued reports match these filters
                        </h3>
                        <p className="mt-2 text-sm text-ink-soft">
                          Clear a filter to see more of the loaded queue.
                        </p>
                        <button
                          type="button"
                          className="btn-outline mt-4"
                          onClick={() =>
                            setQueueFilters({ category: '', status: '', age: '' })
                          }
                        >
                          Clear filters
                        </button>
                      </div>
                    ) : (
                      emptyState()
                    )}
                  </>
                ) : (
                  <>
                    <PanelError error={errors.feed} onRetry={fetchFeed} />
                    {loading.feed && !loaded.feed ? (
                      <Skeleton label="Loading nearby reports" />
                    ) : items.length ? (
                      items.map(card)
                    ) : errors.feed ? null : (
                      emptyState()
                    )}
                  </>
                )}
              </>
            )}
            {tab === 'Report' && (
              <form onSubmit={publish} className={`${panel} space-y-5`}>
                <div>
                  <h2 className="text-xl font-bold">What did you observe?</h2>
                  <p className="mt-2 text-sm text-ink-soft">
                    Tell neighbours what you saw. Pick your state and LGA first;
                    add a postcode only if you know it. Avoid names, private
                    addresses, or speculation.
                  </p>
                </div>
                <LocationSetup
                  title="Where did it happen?"
                  description="Choose the state and LGA for this report. Your public preview only shows an approximate area."
                  areas={nationalAreas}
                  onAreasChange={setNationalAreas}
                  postcode={reportPostcode}
                  onPostcodeChange={setReportPostcode}
                  postcodeLabel="Make this report more precise"
                />
                <WardPicker
                  lgaId={nationalAreas[0]?.lgaId || ''}
                  value={wardId}
                  onChange={setWardId}
                />
                <CategoryPicker
                  value={form.category}
                  onChange={(value) => setForm({ ...form, category: value })}
                />
                <label className="block text-sm font-bold">
                  Description
                  <textarea
                    className={`${field} mt-2 min-h-32`}
                    required
                    minLength={10}
                    maxLength={1500}
                    value={form.description}
                    onChange={(e) =>
                      setForm({ ...form, description: e.target.value })
                    }
                    placeholder="For example: Slow-moving traffic near the market gate after heavy rain."
                  />
                </label>
                <label className="block text-sm font-bold">
                  Observed time{' '}
                  <span className="font-normal text-ink-soft">
                    (leave blank for now)
                  </span>
                  <input
                    className={`${field} mt-2`}
                    type="datetime-local"
                    value={form.observedAt}
                    onChange={(e) =>
                      setForm({ ...form, observedAt: e.target.value })
                    }
                  />
                </label>
                <ComposerEvidence
                  files={stagedFiles}
                  onFilesChange={setStagedFiles}
                />
                <label className="flex items-start gap-3 rounded-xl border border-ink/10 bg-white p-4 text-sm">
                  <input
                    type="checkbox"
                    checked={form.anonymous}
                    onChange={(e) =>
                      setForm({ ...form, anonymous: e.target.checked })
                    }
                    className="mt-0.5 size-4 accent-[var(--color-primary,#0d7a4f)]"
                  />
                  <span>
                    <span className="font-bold">{t('anon.toggle')}</span>
                    <span className="mt-1 block text-xs text-ink-soft">
                      {t('anon.help')}
                    </span>
                  </span>
                </label>
                <div className="rounded-xl bg-primary-soft p-4 text-sm">
                  Public preview:{' '}
                  {reportPostcode?.area ||
                    nationalAreas.map((item) => item.lgaName).join(', ') ||
                    areas.join(', ') ||
                    'Lagos'}{' '}
                  | approximate location | {categoryMeta(form.category).label} | Unverified
                  {form.anonymous ? ' | Anonymous' : ''}
                </div>
                <button disabled={busy} className="btn-primary">
                  {busy ? 'Saving...' : t('action.post')}
                </button>
              </form>
            )}
            {tab === 'SOS' && (
              <SosPanel
                area={area}
                location={nationalAreas.find(hasResolvedPoint)}
                profile={profile}
                focusSosId={focusSosId}
              />
            )}
            {tab === 'Community' && (
              <CommunityPanel
                area={area}
                location={nationalAreas.find(hasResolvedPoint)}
                profile={profile}
                onProfileChanged={reload}
              />
            )}
            {tab === 'Operations' && moderator && (
              <>
                <AnalyticsPanel role={profile?.role} />
                <OpsPanel />
                <ModerationHistoryPanel moderatorId={profile?.id} />
                {superAdmin && <AuditLogPanel />}
                {superAdmin && <DeliveriesPanel />}
              </>
            )}
            {tab === 'Admin' && superAdmin && (
              <AdminUsersPanel profile={profile} />
            )}
            {tab === 'Notifications' && (
              <div className={panel}>
                <h2 className="text-xl font-bold">Your inbox</h2>
                <PhoneNotifications />
                <p className="mt-2 text-sm text-ink-soft">
                  New reports matching your saved state/LGA, postcode, radius
                  and categories. Updates appear every 20 seconds or when you
                  refresh.
                </p>
                <PanelError error={errors.inbox} onRetry={fetchInbox} />
                {loading.inbox && !loaded.inbox ? (
                  <Skeleton label="Loading notifications" />
                ) : (
                  <>
                    {loading.inbox && loaded.inbox && (
                      <p role="status" className="mt-3 text-xs text-ink-soft">
                        Updating inbox…
                      </p>
                    )}
                    <div className="mt-5 space-y-3">
                      {inbox.length ? (
                        inbox.map((n) => (
                          <article
                            key={n.id}
                            className={`rounded-2xl border p-4 ${n.deliveryState === 'acknowledged' ? 'border-ink/10' : 'border-primary bg-primary-soft'}`}
                          >
                            <h3 className="font-bold">
                              {n.payload?.title || 'Local report update'}
                            </h3>
                            <p className="mt-2 text-sm">{n.payload?.body}</p>
                            <p className="mt-2 text-xs text-ink-soft">
                              {when(n.createdAt)} |{' '}
                              {n.deliveryState === 'acknowledged' ? 'Read' : 'New'}
                            </p>
                            <div className="mt-3 flex gap-4">
                              <button
                                className="text-sm font-bold underline"
                                onClick={() => {
                                  if (n.payload?.sosId) {
                                    begin('detail');
                                    setSelected(null);
                                    changeTab('SOS', { sos: n.payload.sosId });
                                    return;
                                  }
                                  openReport(
                                    n.payload?.reportId || n.incidentIdOrSosId,
                                  );
                                }}
                              >
                                {n.payload?.sosId ? 'Open SOS' : 'Open report'}
                              </button>
                              {n.deliveryState !== 'acknowledged' && (
                                <button
                                  className="text-sm underline"
                                  disabled={busy}
                                  onClick={() =>
                                    act(() =>
                                      api(`/notifications/inbox/${n.id}/read`, {
                                        method: 'PUT',
                                      }),
                                    )
                                  }
                                >
                                  Mark read
                                </button>
                              )}
                            </div>
                          </article>
                        ))
                      ) : (
                        <div className="py-10 text-center">
                          <span
                            aria-hidden
                            className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary-soft"
                          >
                            <svg
                              viewBox="0 0 24 24"
                              className="size-6 text-primary-dark"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
                              <path d="M10 21h4" />
                            </svg>
                          </span>
                          <p className="mt-3 font-bold">{t('empty.inboxTitle')}</p>
                          <p className="mx-auto mt-1 max-w-sm text-sm text-ink-soft">
                            Turn on your alert preferences and publish a report
                            to start receiving updates for your area.
                          </p>
                          <button
                            type="button"
                            className="btn-outline mt-4"
                            onClick={() => changeTab('Preferences')}
                          >
                            Set alert preferences
                          </button>
                        </div>
                      )}
                    </div>
                    {inboxCursor && (
                      <div className="mt-4 text-center">
                        <button
                          type="button"
                          className="btn-outline text-sm"
                          disabled={inboxLoadingMore}
                          onClick={() => void loadMoreInbox()}
                        >
                          {inboxLoadingMore ? 'Loading…' : t('action.loadMore')}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
            {tab === 'Leaderboard' && (
              <div className={panel}>
                <h2 className="text-xl font-bold">{t('leader.title')}</h2>
                <p className="mt-2 text-sm text-ink-soft">
                  {t('leader.subtitle')}
                </p>
                <PanelError error={errors.leaderboard} onRetry={fetchLeaderboard} />
                {loading.leaderboard && !leaderboardLoaded ? (
                  <Skeleton label="Loading leaderboard" />
                ) : leaderboard.length ? (
                  <ol className="mt-5 divide-y divide-ink/10">
                    {leaderboard.map((entry, index) => (
                      <li
                        key={entry.userId}
                        className="flex items-center gap-4 py-3"
                      >
                        <span
                          aria-hidden
                          className={`grid size-9 shrink-0 place-items-center rounded-full text-sm font-black ${
                            index < 3
                              ? 'bg-primary-soft text-primary-dark'
                              : 'bg-ink/5 text-ink-soft'
                          }`}
                        >
                          {index + 1}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-bold">
                            {entry.displayName || 'Resident'}
                          </span>
                          <span className="block text-xs text-ink-soft">
                            {entry.verifiedReports} {t('leader.verified')} ·{' '}
                            {entry.confirmations} {t('leader.confirms')}
                          </span>
                        </span>
                        <span className="text-lg font-black text-ink">
                          {entry.score}
                        </span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-5 text-sm text-ink-soft">
                    {t('leader.empty')}
                  </p>
                )}
              </div>
            )}
            {tab === 'Preferences' && (
              <div className={`${panel} space-y-5`}>
                <h2 className="text-xl font-bold">Notification preferences</h2>
                <PhoneNotifications />
                <p className="text-sm text-ink-soft">
                  Choose the state and LGA for new alerts, then set how far away
                  those alerts should reach. A postcode is optional and only
                  makes the area more precise.
                </p>
                <LocationSetup
                  title="Where should alerts reach you?"
                  description="Your first LGA is the main alert area. Add up to three LGAs if you move between places."
                  areas={nationalAreas}
                  onAreasChange={setNationalAreas}
                  postcode={preferencesPostcode}
                  onPostcodeChange={setPreferencesPostcode}
                  postcodeLabel="Refine alerts with a postcode"
                />
                <label className="block text-sm font-bold">
                  Alert radius
                  <select
                    aria-label="Preference radius"
                    className={`${field} mt-2`}
                    value={radius}
                    onChange={(e) => setRadius(Number(e.target.value))}
                  >
                    {[1, 3, 5, 10, 25].map((r) => (
                      <option key={r} value={r}>
                        {r} km
                      </option>
                    ))}
                  </select>
                  <span className="mt-1 block text-xs font-normal text-ink-soft">
                    Five kilometres is a good default for most neighbourhoods.
                  </span>
                </label>
                <PanelError
                  error={errors.subscriptions}
                  onRetry={fetchSubscriptions}
                />
                {loading.subscriptions && !loaded.subscriptions ? (
                  <Skeleton label="Loading notification preferences" />
                ) : (
                  <>
                    {loading.subscriptions && loaded.subscriptions && (
                      <p role="status" className="text-xs text-ink-soft">
                        Updating preferences…
                      </p>
                    )}
                    <ul className="grid gap-3 sm:grid-cols-2">
                      {PREFERENCE_CATEGORIES.map((item) => {
                        const enabled = subscriptions.some(
                          (s) => s.category === item.key,
                        );
                        return (
                          <li
                            key={item.key}
                            className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-ink/10 p-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-bold">{item.label}</p>
                              <p className="mt-1 text-xs text-ink-soft">
                                {item.description}
                              </p>
                              <p className="mt-1 text-xs font-semibold">
                                {enabled
                                  ? 'Enabled for this account'
                                  : 'Disabled for this account'}
                              </p>
                            </div>
                            <button
                              type="button"
                              className="btn-outline shrink-0"
                              aria-pressed={enabled}
                              aria-label={`${enabled ? 'Disable' : 'Enable'} ${item.label} notifications`}
                              disabled={busy}
                              onClick={() => toggleCategory(item.key)}
                            >
                              {enabled ? 'Disable' : 'Enable'}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
                <button
                  className="btn-primary"
                  disabled={busy}
                  onClick={() =>
                    act(async () => {
                      if (!hasNotificationArea(preferencesPostcode))
                        throw new Error(
                          'Select a postcode or state/LGA before saving notification preferences.',
                        );
                      await api('/auth/profile', {
                        method: 'PUT',
                        body: nationalAreas.length
                          ? {
                              nationalAreas: nationalAreas.map((item) => ({
                                stateCode: item.stateCode,
                                lgaId: item.lgaId,
                              })),
                            }
                          : {
                              lgas: preferencesPostcode?.lga
                                ? [preferencesPostcode.lga, ...areas]
                                : areas,
                            },
                      });
                      await Promise.all(
                        subscriptions.map((s) =>
                          api(`/notifications/subscriptions/${s.category}`, {
                            method: 'PUT',
                            body: {
                              areaOrRadius: radius,
                              ...(hasResolvedPoint(preferencesPostcode)
                                ? {
                                    latitude: Number(
                                      preferencesPostcode.latitude,
                                    ),
                                    longitude: Number(
                                      preferencesPostcode.longitude,
                                    ),
                                  }
                                : hasResolvedPoint(nationalAreas[0])
                                  ? {
                                      latitude: Number(
                                        nationalAreas[0].latitude,
                                      ),
                                      longitude: Number(
                                        nationalAreas[0].longitude,
                                      ),
                                    }
                                  : legacyAreaCoordinates() || {}),
                              areas: subscriptionAreasFor(preferencesPostcode),
                            },
                          }),
                        ),
                      );
                    }, `Saved ${preferencesPostcode?.area || nationalAreas.map((item) => item.lgaName).join(', ') || areas.join(', ') || 'Lagos'} within ${radius} km for enabled notifications.`)
                  }
                >
                  Save location and radius
                 </button>
                <div className="text-xs text-ink-soft">
                  {subscriptions.map((s) => (
                    <p key={s.category}>
                      {PREFERENCE_CATEGORIES.find(
                        (item) => item.key === s.category,
                      )?.label || s.category}
                      : {s.areaOrRadius} km around{' '}
                      {s.areas?.length
                        ? s.areas.map((a) => a.name || 'Area').join(', ')
                        : hasResolvedPoint(s)
                          ? `${Number(s.latitude).toFixed(2)}, ${Number(s.longitude).toFixed(2)}`
                          : 'No coordinates saved'}
                    </p>
                  ))}
                </div>
                <AccountDataPanel
                  onNotice={showNotice}
                  onError={setActionError}
                  onDeleted={() => navigate('/login', { replace: true })}
                />
              </div>
            )}
          </div>
          <aside className="space-y-5">
            <PanelError
              error={errors.profile}
              onRetry={fetchProfile}
            />
            {loading.profile && !loaded.profile ? (
              <Skeleton label="Loading contribution summary" />
            ) : (
              <div className="rounded-3xl bg-ink p-6 text-white">
                <p className="text-xs font-bold uppercase tracking-wider text-white/60">
                  Your contribution
                </p>
                <h2 className="mt-3 text-xl font-bold">
                  {profile?.trustedContributor
                    ? 'Trusted contributor'
                    : 'Building local trust'}
                </h2>
                <p className="mt-3 text-sm text-white/75">
                  {profile?.verifiedReports || 0} / 10 moderator-verified reports
                </p>
                <progress
                  className="mt-4 w-full accent-primary"
                  max={10}
                  value={Math.min(profile?.verifiedReports || 0, 10)}
                />
                <p className="mt-3 text-xs leading-relaxed text-white/60">
                  Earn the badge through ten currently verified reports. It
                  reflects contribution history; every new report still needs
                  its own review.
                </p>
              </div>
            )}
            <SavedPlaces
              places={savedPlaces}
              currents={{
                feed: feedPostcode,
                report: reportPostcode,
                notifications: preferencesPostcode,
              }}
              onSave={savePlace}
              onRemove={removePlace}
              onApply={applyPlace}
              onLabel={renamePlace}
            />
            <div className={panel}>
              <h2 className="font-bold">Confidence, explained</h2>
              <dl className="mt-4 space-y-4">
                {['unverified', 'corroborated', 'verified', 'disputed'].map(
                  (state) => (
                    <div key={state}>
                      <dt>
                        <StatusBadge state={state} />
                      </dt>
                      <dd className="mt-2 text-xs leading-relaxed text-ink-soft">
                        {STATUS_HELP[state]}
                      </dd>
                    </div>
                  ),
                )}
              </dl>
            </div>
            <div className={panel}>
              <h2 className="font-bold">National coverage</h2>
              <p className="mt-3 text-xs leading-relaxed text-ink-soft">
                Choose any of the 774 LGAs across the 36 states and FCT. A
                postcode is optional; state and LGA selection works everywhere.
                Public reports show only approximate area-level locations. SOS
                alerts reach registered responders near the selected LGA; no
                external emergency service is contacted.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
