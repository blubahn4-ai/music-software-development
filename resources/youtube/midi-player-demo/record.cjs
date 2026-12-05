// Records the online MIDI player demo from the live production site (no audio: Playwright video is silent).
const { chromium } = require('playwright');
const OUT = process.argv[2];
(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, acceptDownloads: true, recordVideo: { dir: OUT, size: { width: 1280, height: 720 } } });
  const p = await ctx.newPage();
  // Caption overlay, added with the CSSOM (allowed by the site's CSP) only inside this recording.
  const caption = (text) => p.evaluate((t) => {
    let c = document.getElementById('demo-caption');
    if (!c) {
      c = document.createElement('div'); c.id = 'demo-caption';
      Object.assign(c.style, { position: 'fixed', left: '50%', bottom: '28px', transform: 'translateX(-50%)', maxWidth: '1100px', padding: '14px 26px', background: 'rgba(15,14,26,.92)', color: '#fff', font: '600 30px/1.25 system-ui, sans-serif', borderRadius: '14px', border: '2px solid #c9a7ff', zIndex: 99999, textAlign: 'center' });
      document.body.append(c);
    }
    c.textContent = t;
  }, text);
  const scrollTo = (sel) => p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'start', behavior: 'instant' }), sel);
  await p.goto('https://music-software-development.com/tools/midi-player/', { waitUntil: 'load' });
  await caption('Have a MIDI file you can’t preview? Play it online, free.');
  await p.waitForTimeout(4000);
  await scrollTo('#mp');
  await caption('Load the sample song (or drop in your own .mid file)');
  await p.waitForTimeout(1200);
  await p.click('#mp-sample');
  await p.waitForSelector('#mp-ui:not([hidden])');
  await scrollTo('#mp-info');
  await p.click('#mp-play');
  await caption('Every bar on the piano roll is a note. Nothing is uploaded.');
  await p.waitForTimeout(5000);
  await caption('Mute or solo any channel, for example the drums on channel 10');
  await p.evaluate(() => document.querySelector('#mp-channels').scrollIntoView({ block: 'center', behavior: 'instant' }));
  await p.waitForTimeout(800);
  await p.locator('#mp-channels li', { hasText: 'Channel 10' }).getByRole('button', { name: /Mute/ }).click();
  await p.waitForTimeout(3000);
  await scrollTo('#mp-info');
  await p.click('#mp-play'); // pause
  await caption('Download exactly what you hear as a WAV file');
  await p.evaluate(() => document.querySelector('#mp-wav').scrollIntoView({ block: 'center', behavior: 'instant' }));
  await p.waitForTimeout(1000);
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('#mp-wav')]);
  await p.waitForTimeout(2500);
  await caption((await p.innerText('#mp-wav-status')).replace(/^Saved /, 'Saved: '));
  await p.waitForTimeout(3500);
  await caption('Free online MIDI player: music-software-development.com/tools/midi-player/');
  await p.waitForTimeout(4500);
  console.log('download', d.suggestedFilename());
  await ctx.close(); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
