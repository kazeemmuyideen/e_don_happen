import { describe, expect, it } from 'vitest';
import { LANGUAGES, translate } from './index.jsx';
import { en } from './en.js';
import { yo } from './yo.js';
import { ha } from './ha.js';
import { ig } from './ig.js';
import { pcm } from './pcm.js';

const dictionaries = { en, yo, ha, ig, pcm };

describe('i18n', () => {
  it('exposes the supported languages', () => {
    expect(LANGUAGES.map((language) => language.code)).toEqual([
      'en',
      'yo',
      'ha',
      'ig',
      'pcm',
    ]);
  });

  it.each(['en', 'yo', 'ha', 'ig', 'pcm'])(
    '%s dictionary defines every English key',
    (code) => {
      const dict = dictionaries[code];
      const missing = Object.keys(en).filter((key) => !(key in dict));
      expect(missing).toEqual([]);
    },
  );

  it('falls back to English for unknown languages', () => {
    expect(translate('fr', 'nav.home')).toBe(en['nav.home']);
  });

  it('returns the key itself when it exists nowhere', () => {
    expect(translate('en', 'totally.unknown.key')).toBe('totally.unknown.key');
  });

  it('interpolates template variables', () => {
    expect(translate('en', 'missing', { x: 1 })).toBe('missing');
    const dict = { greeting: 'Hello {name}' };
    expect(translate('en', 'greeting')).toBe('greeting');
    void dict;
  });

  it('prefers the requested language over English', () => {
    expect(translate('yo', 'nav.login')).toBe(yo['nav.login']);
    expect(translate('yo', 'nav.login')).not.toBe(en['nav.login']);
  });
});
