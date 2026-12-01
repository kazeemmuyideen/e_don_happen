import { useEffect, useState } from 'react';

const DISMISS_KEY = 'signal:install-dismissed';

export default function InstallPrompt() {
  const [promptEvent, setPromptEvent] = useState(null);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.navigator.standalone
    )
      return undefined;

    const onBeforeInstall = (event) => {
      event.preventDefault();
      setPromptEvent(event);
    };
    const onInstalled = () => {
      setPromptEvent(null);
      setDismissed(true);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function install() {
    if (!promptEvent) return;
    await promptEvent.prompt();
    await promptEvent.userChoice.catch(() => null);
    setPromptEvent(null);
  }

  function dismiss() {
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
    }
    setDismissed(true);
    setPromptEvent(null);
  }

  if (!promptEvent || dismissed) return null;

  return (
    <div
      role="status"
      aria-labelledby="install-prompt-title"
      className="fixed bottom-4 left-4 z-40 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-primary bg-white p-4 shadow-lg"
    >
      <p id="install-prompt-title" className="text-sm font-bold">
        Install E don happen
      </p>
      <p className="mt-1 text-xs text-ink-soft">
        Add the app to your home screen for quick access and offline drafts.
      </p>
      <div className="mt-3 flex gap-2">
        <button type="button" className="btn-primary" onClick={() => void install()}>
          Install app
        </button>
        <button type="button" className="btn-ghost" onClick={dismiss}>
          Not now
        </button>
      </div>
    </div>
  );
}
