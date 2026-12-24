import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { session, api } from '../lib/api.js';
import { en } from './en.js';
import { yo } from './yo.js';
import { ha } from './ha.js';
import { ig } from './ig.js';
import { pcm } from './pcm.js';

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'yo', label: 'Yorùbá' },
  { code: 'ha', label: 'Hausa' },
  { code: 'ig', label: 'Igbo' },
  { code: 'pcm', label: 'Nigerian Pidgin' },
];

const dictionaries = { en, yo, ha, ig, pcm };
const STORAGE_KEY = 'signal:language';

const I18nContext = createContext(null);

export function translate(lang, key, vars) {
  const dict = dictionaries[lang] || en;
  let text = dict[key] ?? en[key] ?? key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.split(`{${name}}`).join(String(value));
    }
  }
  return text;
}

function readStoredLanguage() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored && dictionaries[stored] ? stored : 'en';
  } catch {
    return 'en';
  }
}

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(readStoredLanguage);

  useEffect(() => {
    document.documentElement.lang = lang === 'pcm' ? 'en-NG' : lang;
  }, [lang]);

  const setLang = useCallback((code) => {
    if (!dictionaries[code]) return;
    setLangState(code);
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      /* private mode */
    }
    if (session()) {
      api('/auth/profile', { method: 'PUT', body: { language: code } }).catch(
        () => undefined,
      );
    }
  }, []);

  // Adopt the profile language on first load when the user has not chosen yet.
  useEffect(() => {
    let cancelled = false;
    let stored = null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {
      stored = null;
    }
    if (stored || !session()) return undefined;
    api('/auth/profile')
      .then((profile) => {
        if (
          !cancelled &&
          profile?.language &&
          dictionaries[profile.language] &&
          profile.language !== 'en'
        ) {
          setLangState(profile.language);
          try {
            localStorage.setItem(STORAGE_KEY, profile.language);
          } catch {
            /* ignore */
          }
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [setLang]);

  const value = useMemo(
    () => ({
      lang,
      setLang,
      t: (key, vars) => translate(lang, key, vars),
    }),
    [lang, setLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used inside I18nProvider');
  return context;
}

export function useT() {
  return useI18n().t;
}
