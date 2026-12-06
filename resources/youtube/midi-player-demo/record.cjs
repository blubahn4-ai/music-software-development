// Records the online MIDI player demo from the live production site, with the page's own audio.
// Usage: node record.cjs <out-dir>   (then run build-video.sh <out-dir> to mux the MP4)
//
// Video: Playwright's screen recording (silent). Audio: the player's Web Audio output, tapped inside the page.
// An init script wraps AudioContext so every connection to the speakers is also sent to a MediaStreamDestination,
// which MediaRecorder captures. Nothing is added to the site; the tap exists only in this recording browser.
// Captions are drawn with the CSSOM (allowed by the site's CSP) and their times are written to timing.json.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2];
const SITE = process.env.DEMO_SITE || 'https://music-software-development.com';

const audioTap = () => {
  const Base = window.AudioContext;
  const connect = AudioNode.prototype.connect;
  window.__demoAudio = { chunks: [], start: null, recorder: null };
  window.AudioContext = class extends Base {
    constructor(...args) {
      super(...args);
      this.__tap = this.createMediaStreamDestination();
      const recorder = new MediaRecorder(this.__tap.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 });
      recorder.ondataavailable = (e) => e.data.size && window.__demoAudio.chunks.push(e.data);
      recorder.start(250);
      window.__demoAudio.start = Date.now();
      window.__demoAudio.recorder = recorder;
    }
  };
  AudioNode.prototype.connect = function (target, ...rest) {
    const result = connect.call(this, target, ...rest);
    if (target instanceof AudioDestinationNode && this.context.__tap) connect.call(this, this.context.__tap, ...rest);
    return result;
  };
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'], proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, acceptDownloads: true, recordVideo: { dir: OUT, size: { width: 1280, height: 720 } } });
  // Usage beacons from this recording are marked as synthetic so they never count as visitors.
  await ctx.route('**/api/usage', (r) => r.continue({ headers: { ...r.request().headers(), 'x-usage-test': '1' } }));
  await ctx.addInitScript(audioTap);
  const p = await ctx.newPage();
  const t0 = Date.now();
  const marks = {};
  const mark = (name) => { marks[name] = (Date.now() - t0) / 1000; };
  const caps = [];
  const caption = (text) => { caps.push([(Date.now() - t0) / 1000, text]); return p.evaluate((t) => {
    let c = document.getElementById('demo-caption');
    if (!c) {
      c = document.createElement('div'); c.id = 'demo-caption';
      Object.assign(c.style, { position: 'fixed', left: '50%', bottom: '28px', transform: 'translateX(-50%)', maxWidth: '1100px', padding: '14px 26px', background: 'rgba(15,14,26,.92)', color: '#fff', font: '600 30px/1.25 system-ui, sans-serif', borderRadius: '14px', border: '2px solid #c9a7ff', zIndex: 99999, textAlign: 'center' });
      document.body.append(c);
    }
    c.textContent = t;
  }, text); };
  const center = (sel) => p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center', behavior: 'instant' }), sel);
  const top = (sel) => p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'start', behavior: 'instant' }), sel);

  await p.goto(`${SITE}/tools/midi-player/`, { waitUntil: 'load' });
  await caption('Have a MIDI file you can’t preview? Play it online, free.');
  await p.waitForTimeout(3500);
  await top('#mp');
  await caption('Load the sample song, or drop in your own .mid file. Nothing is uploaded.');
  await p.waitForTimeout(1500);
  await p.click('#mp-sample');
  await p.waitForSelector('#mp-ui:not([hidden])');
  await top('#mp-info');
  await p.click('#mp-play');
  mark('play');
  await caption('Every bar on the piano roll is a note');
  await p.waitForTimeout(4000);
  await center('.mp-practice');
  await caption('Practise a part: slow it down to 75%');
  await p.waitForTimeout(1000);
  await p.selectOption('#mp-speed', '0.75');
  mark('speed');
  await p.waitForTimeout(3000);
  await caption('Loop a passage: set the start and end, snapped to bar lines');
  await p.click('#mp-loop-a');
  mark('loopA');
  await p.waitForTimeout(2600);
  await p.click('#mp-loop-b');
  mark('loopB');
  await p.waitForTimeout(800);
  await caption((await p.innerText('#mp-loop-status')).replace(/^Loop on: /, 'Looping ').replace(/\.$/, ''));
  await p.waitForTimeout(4000);
  await caption('Transpose to your key, up or down 12 semitones; drums stay put');
  await p.selectOption('#mp-transpose', '3');
  mark('transpose');
  await p.waitForTimeout(4000);
  await caption('Mute or solo any channel, for example the drums on channel 10');
  await center('#mp-channels');
  await p.waitForTimeout(700);
  await p.locator('#mp-channels li', { hasText: 'Channel 10' }).getByRole('button', { name: /Mute/ }).click();
  mark('mute');
  await p.waitForTimeout(3500);
  await top('#mp-info');
  await p.click('#mp-play'); // pause
  mark('pause');
  // Collect the recorded page audio before leaving the page.
  const audio = await p.evaluate(() => new Promise((resolve) => {
    const a = window.__demoAudio;
    a.recorder.onstop = () => {
      const blob = new Blob(a.chunks, { type: 'audio/webm' });
      const reader = new FileReader();
      reader.onload = () => resolve({ start: a.start, data: reader.result.split(',')[1] });
      reader.readAsDataURL(blob);
    };
    a.recorder.stop();
  }));
  fs.writeFileSync(path.join(OUT, 'page-audio.webm'), Buffer.from(audio.data, 'base64'));
  marks.audioStart = (audio.start - t0) / 1000;
  await caption('Save as WAV: original speed and key, only the channels you hear');
  await center('#mp-wav');
  await p.waitForTimeout(900);
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('#mp-wav')]);
  await d.saveAs(path.join(OUT, 'export.wav'));
  await p.waitForTimeout(1800);
  mark('saved');
  await caption((await p.innerText('#mp-wav-status')).replace(/^Saved /, 'Saved: '));
  await p.waitForTimeout(3000);
  await caption('Open the same file in other tools without choosing it again, such as MIDI cleanup');
  await center('#mp-hub');
  await p.waitForTimeout(2200);
  await p.click('#mp-hub a[href="/tools/midi-cleanup/"]');
  await p.waitForSelector('#mcl-options:not([hidden])');
  await p.evaluate(() => document.querySelector('#mcl-status').scrollIntoView({ block: 'start', behavior: 'instant' }));
  mark('handoff');
  await caption(`Cleanup opened it straight away: ${(await p.innerText('#mcl-status')).split(':')[0]}`);
  await p.waitForTimeout(3500);
  await caption('Free online MIDI player: music-software-development.com/tools/midi-player/');
  await p.waitForTimeout(4500);
  mark('end');
  await ctx.close(); await b.close();
  fs.writeFileSync(path.join(OUT, 'timing.json'), JSON.stringify({ marks, captions: caps }, null, 1));
  console.log(JSON.stringify(marks));
})().catch((e) => { console.error(e); process.exit(1); });
