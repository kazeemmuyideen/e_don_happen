import { mkdir, writeFile, rm, readFile } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import ffmpegPath from 'ffmpeg-static';

const root = process.cwd();
const outDir = path.join(root, 'artifacts', 'demo-video');
const tmp = path.join(outDir, 'tmp-simple');
const frames = path.join(tmp, 'frames');
const slides = path.join(tmp, 'slides');
const base = 'http://127.0.0.1:5173';
const api = 'http://127.0.0.1:3000/api';
const chrome = '/usr/bin/google-chrome';
const fps = 30;
const W = 1440, H = 900;
let n = 1;

const run = (cmd, args) => new Promise((res, rej) => {
  const p = spawn(cmd, args, { stdio: 'inherit' });
  p.on('exit', c => c === 0 ? res() : rej(new Error(`${cmd} ${c}`)));
});

function randomPhone() {
  const digits = Math.floor(10000000 + Math.random() * 90000000);
  return `+23481${digits}`;
}

async function getSession() {
  const phone = randomPhone();
  const r = await fetch(`${api}/auth/send-otp`, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({phone}) });
  if (!r.ok) throw new Error(`${phone} send-otp ${r.status}`);
  const raw = JSON.parse(await readFile(path.join(root,'backend/.local/demo-otps.json'),'utf8'));
  const code = raw.codes.find(c=>c.phone===phone)?.code;
  const v = await fetch(`${api}/auth/verify-otp`, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({phone,otp:code}) });
  if (!v.ok) throw new Error(`${phone} verify ${v.status}`);
  return v.json();
}

async function hold(file, seconds) {
  const count = Math.round(seconds * fps);
  for (let i=0;i<count;i++) {
    const dst = path.join(frames, `frame-${String(n++).padStart(5,'0')}.png`);
    await fsCopy(file, dst);
  }
}
async function fsCopy(src,dst){ await writeFile(dst, await readFile(src)); }

async function slide(name, title, bullets, footer='') {
  const html = `<!doctype html><meta charset=utf-8>
  <body style="margin:0;background:#0f172a;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif">
  <div style="padding:72px 88px;height:100vh;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;background:radial-gradient(circle at top right,#14532d33,transparent 35%),#0f172a">
    <div>
      <div style="font-size:22px;font-weight:700;color:#86efac;letter-spacing:.04em">E DON HAPPEN · PHASE 1 DEMO</div>
      <h1 style="font-size:64px;line-height:1.05;margin:28px 0 34px;max-width:1100px">${title}</h1>
      <ul style="font-size:30px;line-height:1.55;color:#e2e8f0;max-width:1100px;padding-left:34px">
        ${bullets.map(b=>`<li style="margin:0 0 14px">${b}</li>`).join('')}
      </ul>
    </div>
    <div style="font-size:20px;color:#94a3b8">${footer}</div>
  </div></body>`;
  const file = path.join(slides, `${name}.html`);
  const png = path.join(slides, `${name}.png`);
  await writeFile(file, html);
  return {file, png};
}

async function shot(page, url, png, prep) {
  await page.goto(url, { waitUntil:'networkidle2', timeout:30000 });
  await page.waitForTimeout?.(1200);
  if (prep) await prep(page);
  await new Promise(r=>setTimeout(r,1200));
  await page.screenshot({ path: png });
  return png;
}

async function main() {
  await rm(tmp, { recursive:true, force:true });
  await mkdir(frames,{recursive:true}); await mkdir(slides,{recursive:true});
  const browser = await puppeteer.launch({ executablePath: chrome, headless:'new', defaultViewport:{width:W,height:H}, args:['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({width:W,height:H,deviceScaleFactor:1});

  const auth = await getSession().catch(()=>null);

  const s1 = await slide('intro','Community reporting, made trustworthy',['Residents find an official NIPOST postcode by code, current location, or map link.','Reports start unverified and gain confidence through confirmations and moderation.','The resolved postcode drives feeds, maps and alerts; selected areas are a fallback.'],'Local pilot demo · postcode-first');
  const s2 = await slide('report','How reporting works',['Find a building-level postcode, then add category, description, and observed time.','Public reports show only the area-level postcode, never the building-level code.','If offline, the report is saved on-device and queued for automatic send.'],'Privacy: public feed uses area-level postcode and approximate point');
  const s3 = await slide('trust','Trust, moderation, and operations',['Neighbours confirm firsthand or dispute; one vote per account per report.','Moderators review queue, mark verified/resolved/removed, and leave audit reasons.','Operators get live clustered map, cursor feed, indexes, and request metrics.'],'Scalable foundation for later auth/jobs/observability phases');

  for (const s of [s1,s2,s3]) {
    await page.goto('file://'+s.file, { waitUntil:'load' });
    await new Promise(r=>setTimeout(r,400));
    await page.screenshot({ path: s.png });
  }

  const pLanding = path.join(slides,'landing.png');
  await shot(page, base, pLanding, async p=>{ await p.evaluate(()=>window.scrollTo(0,0)); });

  const pLogin = path.join(slides,'login.png');
  await shot(page, `${base}/login`, pLogin);

  if (auth?.accessToken) {
    await page.goto(base, {waitUntil:'domcontentloaded'});
    await page.evaluate((session)=>sessionStorage.setItem('signal:session', JSON.stringify(session)), auth);
  }
  const pDash = path.join(slides,'dashboard.png');
  await shot(page, `${base}/dashboard`, pDash, async p => {
    await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.textContent?.includes('Nearby')); b?.click(); });
  });
  const pMap = path.join(slides,'map.png');
  await shot(page, `${base}/dashboard`, pMap, async p => {
    await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.textContent?.includes('Map')); b?.click(); });
  });
  const pReport = path.join(slides,'report.png');
  await shot(page, `${base}/dashboard`, pReport, async p => {
    await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.textContent?.includes('Report')); b?.click(); });
  });
  const pPrefs = path.join(slides,'prefs.png');
  await shot(page, `${base}/dashboard`, pPrefs, async p => {
    await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.textContent?.includes('Preferences')); b?.click(); });
  });

  await browser.close();

  await hold(s1.png, 4);
  await hold(pLanding, 4);
  await hold(pLogin, 3);
  await hold(s2.png, 4);
  await hold(pDash, 4);
  await hold(pReport, 4);
  await hold(pMap, 4);
  await hold(pPrefs, 3);
  await hold(s3.png, 5);

  const total = n-1;
  const audio = path.join(tmp,'silent.wav');
  await run(ffmpegPath, ['-y','-f','lavfi','-i','anullsrc=r=48000:cl=stereo','-t',String(total/fps),audio]);
  const out = path.join(outDir,'e-don-happen-phase1-demo.mp4');
  await run(ffmpegPath, ['-y','-framerate',String(fps),'-i',path.join(frames,'frame-%05d.png'),'-i',audio,'-c:v','libx264','-pix_fmt','yuv420p','-r',String(fps),'-c:a','aac','-shortest',out]);
  await writeFile(path.join(outDir,'README.md'), `# E don happen Phase 1 demo\n\nFile: \`e-don-happen-phase1-demo.mp4\`\n\nThis video is a scripted product walkthrough generated from live local app screenshots and explanatory slides.\n\nCovers:\n- Landing/auth\n- Postcode-first reporting with NIPOST entry, current location, and map link\n- Nearby feed\n- Live map\n- Preferences/subscriptions\n- Offline draft, moderation, and trust model (explained on slides)\n\nRegenerate:\n\`\`\`bash\nnpm run db:up && npm run build && npm run demo:seed\nnpm run dev\nnode scripts/make-demo-video-simple.mjs\n\`\`\`\n`);
  console.log('video', out, 'frames', total);
}

main().catch(e=>{ console.error(e); process.exit(1); });
