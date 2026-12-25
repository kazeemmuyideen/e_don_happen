import { useEffect, useState } from 'react';
import { useT } from '../i18n/index.jsx';

const MOBILE_PRIMARY = [
  { tab: 'Nearby', labelKey: 'tab.nearby', icon: 'home' },
  { tab: 'Report', labelKey: 'tab.report', icon: 'report' },
  { tab: 'Notifications', labelKey: 'tab.notifications', icon: 'bell' },
  { tab: 'SOS', labelKey: 'tab.sos', icon: 'shield' },
];

const TAB_LABEL_KEYS = {
  Nearby: 'tab.nearby',
  Map: 'tab.map',
  Report: 'tab.report',
  'My reports': 'tab.myReports',
  Leaderboard: 'tab.leaderboard',
  SOS: 'tab.sos',
  Community: 'tab.community',
  Notifications: 'tab.notifications',
  Preferences: 'tab.preferences',
  Moderation: 'tab.moderation',
  Operations: 'tab.operations',
  Admin: 'tab.admin',
};

function NavIcon({ name, className = 'size-5' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {name === 'home' && (
        <path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
      )}
      {name === 'report' && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v8M8 12h8" />
        </>
      )}
      {name === 'bell' && (
        <>
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <path d="M10 21h4" />
        </>
      )}
      {name === 'shield' && (
        <path d="M12 3.2 20 7v5.2c0 4.8-3.4 7.8-8 8.8-4.6-1-8-4-8-8.8V7z" />
      )}
      {name === 'map' && (
        <>
          <path d="m9 18-6 3V6l6-3 6 3 6-3v15l-6 3z" />
          <path d="M9 3v15M15 6v15" />
        </>
      )}
      {name === 'users' && (
        <>
          <circle cx="9" cy="8" r="3" />
          <path d="M3 20c0-3 2.5-5 6-5s6 2 6 5" />
          <path d="M16 5a3 3 0 0 1 0 6M18 15c2 .6 3 2.3 3 5" />
        </>
      )}
      {name === 'trophy' && (
        <>
          <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
          <path d="M8 6H5a3 3 0 0 0 3 3M16 6h3a3 3 0 0 1-3 3" />
          <path d="M12 13v4M9 21h6M10 17h4" />
        </>
      )}
      {name === 'more' && (
        <>
          <circle cx="5" cy="12" r="1" />
          <circle cx="12" cy="12" r="1" />
          <circle cx="19" cy="12" r="1" />
        </>
      )}
    </svg>
  );
}

function tabIcon(tab) {
  if (tab === 'Map') return 'map';
  if (tab === 'Leaderboard') return 'trophy';
  if (tab === 'Report') return 'report';
  if (tab === 'Notifications') return 'bell';
  if (tab === 'SOS') return 'shield';
  if (tab === 'Nearby') return 'home';
  if (tab === 'Admin') return 'users';
  return 'more';
}

export default function DashboardNav({ tabs, tab, onChange, unread = 0 }) {
  const t = useT();
  const [moreOpen, setMoreOpen] = useState(false);
  const label = (name) => t(TAB_LABEL_KEYS[name] || name);
  const primaryTabs = new Set(MOBILE_PRIMARY.map((item) => item.tab));

  useEffect(() => {
    if (!primaryTabs.has(tab)) return;
    setMoreOpen(false);
  }, [tab]);

  useEffect(() => {
    if (!moreOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setMoreOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [moreOpen]);

  function select(nextTab) {
    setMoreOpen(false);
    onChange(nextTab);
  }

  return (
    <>
      <nav
        aria-label="Dashboard sections"
        className="my-7 hidden gap-2 overflow-x-auto pb-2 lg:flex"
      >
        {tabs.map((item) => (
          <button
            key={item}
            type="button"
            aria-current={tab === item ? 'page' : undefined}
            className={`shrink-0 rounded-full px-5 py-2.5 text-sm font-bold transition ${
              tab === item
                ? 'bg-ink text-white shadow-sm ring-1 ring-ink'
                : 'border border-ink/10 bg-white text-ink-soft hover:border-primary/40 hover:bg-primary-soft hover:text-ink'
            }`}
            onClick={() => onChange(item)}
          >
            {label(item)}
            {item === 'Notifications' && unread > 0 ? ` (${unread})` : ''}
          </button>
        ))}
      </nav>

      <nav
        aria-label="Dashboard quick navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-ink/10 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_30px_rgba(48,50,52,0.08)] backdrop-blur lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {MOBILE_PRIMARY.map((item) => {
            const active = tab === item.tab;
            return (
              <button
                key={item.tab}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => select(item.tab)}
                className={`relative flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-2 text-[10px] font-bold ${
                  active ? 'text-primary-dark' : 'text-ink-soft'
                }`}
              >
                <NavIcon name={item.icon} />
                <span>{t(item.labelKey)}</span>
                {item.tab === 'Notifications' && unread > 0 && (
                  <span className="absolute top-1.5 right-[calc(50%-1.25rem)] grid min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[9px] leading-4 font-bold text-white">
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            aria-expanded={moreOpen}
            aria-controls="dashboard-more-menu"
            onClick={() => setMoreOpen((value) => !value)}
            className={`flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-2 text-[10px] font-bold ${
              !primaryTabs.has(tab) || moreOpen
                ? 'text-primary-dark'
                : 'text-ink-soft'
            }`}
          >
            <NavIcon name="more" />
            <span>More</span>
          </button>
        </div>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-ink/45"
            onClick={() => setMoreOpen(false)}
          />
          <div
            id="dashboard-more-menu"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dashboard-more-title"
            className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl"
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-ink/15" />
            <div className="flex items-center justify-between gap-4">
              <h2 id="dashboard-more-title" className="text-lg font-extrabold">
                All sections
              </h2>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="rounded-full border border-ink/15 px-3 py-1.5 text-xs font-bold"
              >
                Close
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {tabs.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-current={tab === item ? 'page' : undefined}
                  onClick={() => select(item)}
                  className={`flex items-center gap-3 rounded-2xl border px-3 py-3 text-left text-sm font-bold ${
                    tab === item
                      ? 'border-primary bg-primary-soft text-ink'
                      : 'border-ink/10 bg-white text-ink-soft'
                  }`}
                >
                  <NavIcon name={tabIcon(item)} />
                  <span>
                    {label(item)}
                    {item === 'Notifications' && unread > 0
                      ? ` (${unread})`
                      : ''}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
