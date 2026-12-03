const KEY = 'signal:device-id';
const PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

function createId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
    return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function')
    crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.random() * 256;
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function deviceId() {
  try {
    const existing = localStorage.getItem(KEY);
    if (existing && PATTERN.test(existing)) return existing;
    const next = createId();
    localStorage.setItem(KEY, next);
    return next;
  } catch {
    return '';
  }
}
