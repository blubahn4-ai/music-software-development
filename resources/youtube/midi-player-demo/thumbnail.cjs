// Builds thumbnail-1280x720.png: a real frame of the live player's piano roll (sample song, loop marked) beside the
// video's promise in large type. Usage: node thumbnail.cjs [out.png]
const { chromium } = require('playwright');
const path = require('path');
const SITE = process.env.DEMO_SITE || 'https://music-software-development.com';
const OUT = process.argv[2] || path.join(__dirname, 'thumbnail-1280x720.png');

(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined });
  const ctx = await b.newContext({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 2 });
  await ctx.route('**/api/usage', (r) => r.continue({ headers: { ...r.request().headers(), 'x-usage-test': '1' } }));
  const p = await ctx.newPage();
  await p.goto(`${SITE}/tools/midi-player/`, { waitUntil: 'networkidle' });
  await p.click('#mp-sample');
  await p.waitForSelector('#mp-ui:not([hidden])');
  // Mark a loop over bars 2–3 and move the playhead into it, so the roll shows the practice feature.
  const seek = (t) => p.evaluate((t) => { const s = document.getElementById('mp-seek'); s.value = String(t); s.dispatchEvent(new Event('input')); s.dispatchEvent(new Event('change')); }, t);
  await seek(2.5); await p.click('#mp-loop-a'); await seek(6); await p.click('#mp-loop-b'); await seek(4.1);
  await p.evaluate(() => document.getElementById('mp-roll').scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(300);
  const roll = (await p.locator('#mp-roll').screenshot()).toString('base64');

  const card = await (await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })).newPage();
  await card.setContent(`<!doctype html><html><head><style>
    html,body{margin:0;width:1280px;height:720px;background:#161524;color:#f5efff;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;overflow:hidden}
    .wrap{display:grid;grid-template-columns:560px 1fr;gap:28px;align-items:center;height:100%;padding:0 44px;box-sizing:border-box}
    h1{font-size:92px;line-height:.98;letter-spacing:-.04em;margin:0 0 26px;font-weight:850}
    h1 span{color:#d5aaff}
    p{font-size:40px;line-height:1.15;margin:0;font-weight:700;color:#ffd166}
    .tag{display:inline-block;margin-top:30px;font-size:28px;font-weight:700;background:#d5aaff;color:#161524;padding:10px 18px;border-radius:12px}
    .roll{border:4px solid #d5aaff;border-radius:18px;overflow:hidden;box-shadow:0 18px 60px rgba(0,0,0,.55)}
    .roll img{display:block;width:100%}
  </style></head><body><div class="wrap"><div>
    <h1>Slow down.<br>Loop.<br><span>Transpose.</span></h1>
    <p>Any MIDI file, in your browser</p>
    <div class="tag">Free · no upload · export WAV</div>
  </div><div class="roll"><img src="data:image/png;base64,${roll}" alt=""></div></div></body></html>`);
  await card.screenshot({ path: OUT });
  await b.close();
  console.log('wrote', OUT);
})().catch((e) => { console.error(e); process.exit(1); });
