import { mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import ffmpegPath from 'ffmpeg-static';

const root = process.cwd();
const outDir = path.join(root, 'artifacts', 'demo-video');
const tmpDir = path.join(outDir, 'tmp');
const frameDir = path.join(tmpDir, 'frames');
const audioDir = path.join(tmpDir, 'audio');
const base = process.env.DEMO_BASE_URL || 'http://127.0.0.1:5173';
const api = process.env.DEMO_API_URL || 'http://127.0.0.1:3000/api';
const chrome = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const fps = 30;
const width = 1440;
const height = 900;

const scenes = [
  { id: 'landing', title: 'E don happen — Community Signal', body: 'A local reporting app for Lagos neighbourhoods. Residents share observations, verify them together, and get alerts.', action: landing },
  { id: 'report', title: 'Report an observation', body: 'Residents find their location with a NIPOST postcode, describe what they saw, and use areas only as a fallback. Reports start unverified.', action: reportFlow },
  { id: 'map', title: 'Live map awareness', body: 'Operators and residents see approximate clustered activity across selected areas without exposing private exact locations.', action: mapFlow },
  { id: 'notifications', title: 'Multi-area alerts and inbox', body: 'Users can monitor up to three areas and receive inbox updates for matching reports.', action: notificationsFlow },
  { id: 'offline', title: 'Offline draft queue', body: 'If the network drops, reports are saved on-device and sent automatically after reconnect.', action: offlineFlow },
  { id: 'moderation', title: 'Trust and moderation', body: 'Neighbours confirm firsthand, dispute, and moderators review reports with audit trails. Confidence is earned, not assumed.', action: moderationFlow },
];

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit', ...opts });
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))));
  });
}

async function apiCall(pathname, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${api}${pathname}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) throw new Error(`${method} ${pathname} ${res.status}: ${text}`);
  return data;
}

const sessionCache = new Map();

async function getSession(phone) {
  if (sessionCache.has(phone)) return sessionCache.get(phone);
  await apiCall('/auth/send-otp', { method: 'POST', body: { phone } });
  const raw = await readFile(path.join(root, 'backend/.local/demo-otps.json'), 'utf8');
  const parsed = JSON.parse(raw);
  const code = parsed.codes?.find((c) => c.phone === phone)?.code;
  if (!code) throw new Error(`No OTP for ${phone}`);
  const session = await apiCall('/auth/verify-otp', { method: 'POST', body: { phone, otp: code } });
  sessionCache.set(phone, session);
  return session;
}

async function login(page, phone) {
  const session = await getSession(phone);
  await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
  await page.evaluate((session) => {
    sessionStorage.setItem('signal:session', JSON.stringify(session));
  }, session);
  await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => location.pathname.includes('/dashboard'), { timeout: 20000 });
  await sleep(1500);
}

async function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function ensureCaption(page) {
  await page.evaluate(() => {
    if (document.getElementById('demo-caption')) return;
    const el = document.createElement('div');
    el.id = 'demo-caption';
    Object.assign(el.style, {
      position: 'fixed', left: '24px', right: '24px', bottom: '24px', zIndex: '2147483647',
      background: 'rgba(17,24,39,0.88)', color: '#fff', padding: '16px 20px', borderRadius: '16px',
      fontFamily: 'system-ui, -apple-system, sans-serif', boxShadow: '0 12px 40px rgba(0,0,0,.28)',
      maxWidth: '980px', margin: '0 auto',
    });
    el.innerHTML = '<div id="demo-caption-title" style="font-size:24px;font-weight:800;margin-bottom:4px"></div><div id="demo-caption-body" style="font-size:16px;line-height:1.45;color:#e5e7eb"></div>';
    document.body.appendChild(el);
  });
}

async function setCaption(page, title, body) {
  await ensureCaption(page);
  await page.evaluate(({ title, body }) => {
    document.getElementById('demo-caption-title').textContent = title;
    document.getElementById('demo-caption-body').textContent = body;
  }, { title, body });
}

async function capture(page, sceneId, seconds) {
  const frames = Math.max(1, Math.round(seconds * fps));
  for (let i = 0; i < frames; i++) {
    const index = String(frameCounter++).padStart(5, '0');
    await page.screenshot({ path: path.join(frameDir, `frame-${index}.png`) });
    await sleep(1000 / fps);
  }
  console.log(`captured ${sceneId}: ${frames} frames`);
}

let frameCounter = 1;

async function landing(page) {
  await page.goto(base, { waitUntil: 'networkidle2' });
  await sleep(1200);
  await setCaption(page, scenes[0].title, scenes[0].body);
  await capture(page, 'landing', 2.5);
  await page.evaluate(() => window.scrollTo({ top: 900, behavior: 'instant' }));
  await sleep(500);
  await capture(page, 'landing-scroll', 2.5);
}

async function reportFlow(page) {
  await login(page, '+2348000000001');
  await page.waitForFunction(() => document.querySelectorAll('button').length > 5, { timeout: 15000 });
  await clickTab(page, 'Report');
  await setCaption(page, scenes[1].title, scenes[1].body);
  await capture(page, 'report-open', 2);
  await page.waitForSelector('textarea', { timeout: 10000 });
  await page.type('textarea', 'Road flooding near Herbert Macaulay Way. Vehicles moving slowly; pedestrians using the edge.', { delay: 10 });
  const postcode = await page.$('input[placeholder*="EK 01"], input[placeholder*="FC 02"]');
  if (postcode) await postcode.type('FC 02 A09 DB 09', { delay: 15 });
  await capture(page, 'report-filled', 3);
  await clickButton(page, 'Publish report');
  await sleep(1800);
  await capture(page, 'report-saved', 2);
}

async function mapFlow(page) {
  await clickTab(page, 'Map');
  await setCaption(page, scenes[2].title, scenes[2].body);
  await sleep(1800);
  await capture(page, 'map', 6);
}

async function notificationsFlow(page) {
  await clickTab(page, 'Preferences');
  await setCaption(page, scenes[3].title, scenes[3].body);
  await sleep(1200);
  await capture(page, 'preferences', 2.5);
  await clickTab(page, 'Notifications');
  await sleep(1200);
  await capture(page, 'notifications', 2.5);
}

async function offlineFlow(page) {
  await clickTab(page, 'Report');
  await setCaption(page, scenes[4].title, scenes[4].body);
  await page.waitForSelector('textarea', { timeout: 10000 });
  await page.evaluate(() => {
    const ta = document.querySelector('textarea');
    if (ta) {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
      setter?.call(ta, '');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await page.type('textarea', 'Power outage reported around the junction. Shops using generators.', { delay: 10 });
  await page.setOfflineMode(true);
  await clickButton(page, 'Publish report');
  await sleep(2200);
  await capture(page, 'offline-queued', 3);
  await page.setOfflineMode(false);
  await sleep(2500);
  await capture(page, 'offline-reconnect', 3);
}

async function moderationFlow(page) {
  await page.goto(`${base}/login`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });
  await login(page, '+2348000000004');
  await clickTab(page, 'Moderation');
  await setCaption(page, scenes[5].title, scenes[5].body);
  await sleep(2000);
  await capture(page, 'moderation', 3);
  await clickTab(page, 'Nearby');
  await sleep(1500);
  await capture(page, 'nearby', 3);
}

async function clickTab(page, name) {
  const clicked = await page.evaluate((name) => {
    const btn = [...document.querySelectorAll('button, a')].find((el) => el.textContent?.trim().includes(name));
    if (btn) { btn.click(); return true; }
    return false;
  }, name);
  if (!clicked) console.warn(`tab not found: ${name}`);
  await sleep(900);
}

async function clickButton(page, name) {
  const clicked = await page.evaluate((name) => {
    const btn = [...document.querySelectorAll('button')].find((el) => el.textContent?.trim().includes(name));
    if (btn) { btn.click(); return true; }
    return false;
  }, name);
  if (!clicked) console.warn(`button not found: ${name}`);
}

async function makeAudio(totalFrames) {
  const duration = Math.max(1, totalFrames / fps);
  const out = path.join(audioDir, 'silent.wav');
  await run(ffmpegPath, ['-y', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-t', String(duration), out]);
  return out;
}

async function encode(totalFrames) {
  const audio = await makeAudio(totalFrames);
  const videoPath = path.join(outDir, 'e-don-happen-phase1-demo.mp4');
  await run(ffmpegPath, [
    '-y',
    '-framerate', String(fps),
    '-i', path.join(frameDir, 'frame-%05d.png'),
    '-i', audio,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-r', String(fps),
    '-c:a', 'aac', '-shortest',
    videoPath,
  ]);
  return videoPath;
}

async function main() {
  await rm(tmpDir, { recursive: true, force: true });
  await mkdir(frameDir, { recursive: true });
  await mkdir(audioDir, { recursive: true });

  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: 'new',
    defaultViewport: { width, height },
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  let captureError;
  try {
    const page = await browser.newPage();
    await page.setViewport({ width, height, deviceScaleFactor: 1 });
    for (const phone of ['+2348000000001', '+2348000000004']) {
      try { await getSession(phone); } catch (e) { console.warn('prefetch failed', phone, e.message); }
    }
    for (const scene of scenes) {
      console.log(`scene ${scene.id}`);
      await scene.action(page);
    }
  } catch (err) {
    captureError = err;
    console.error('capture failed:', err?.stack || err);
  } finally {
    await browser.close();
  }

  const totalFrames = frameCounter - 1;
  if (totalFrames < 1) throw captureError || new Error('No frames captured');
  const videoPath = await encode(totalFrames);
  await writeFile(path.join(outDir, 'README.md'), `# Demo video\n\nGenerated file: \`e-don-happen-phase1-demo.mp4\`\n\nRegenerate:\n\n\`\`\`bash\nnpm run db:up && npm run build && npm run demo:seed\nnpm run dev\nnpm run demo:video\n\`\`\`\n\nNotes:\n- Uses Chrome at \`/usr/bin/google-chrome\` and \`ffmpeg-static\`.\n- Captures scripted UI scenes with on-screen explanatory captions.\n- Assumes the local app is running at http://127.0.0.1:5173 and API at http://127.0.0.1:3000/api.\n`);
  console.log(`video: ${videoPath}`);
  if (captureError) {
    console.warn('Video was generated from partial capture.');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
