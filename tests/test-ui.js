#!/usr/bin/env node
/* End-to-end UI check in headless Chromium (Playwright) against a local mock of YouTube Music,
   the phone proxy, the phone stream endpoint and ntfy pairing. Produces docs/screens/*.png.
   Run: node tests/test-ui.js   (needs playwright-core, see /tmp/pw; pictures are stubbed covers) */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || '/tmp/pw/node_modules/playwright-core');

const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'www');
const SCREENS = path.join(ROOT, 'docs', 'screens');
const zlib = require('zlib');
const fx = (n) => {
  const p = path.join(ROOT, 'fixtures', n);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : zlib.gunzipSync(fs.readFileSync(p + '.gz')).toString('utf8');
};
const HOME = fx('home.json'), CHARTS = fx('charts.json'), NEWREL = fx('newrel.json'), SEARCH = fx('search.json'), PLAYLIST = fx('playlist.json');
const BOOT = JSON.parse(fx('boot.json'));
const TOKEN = 'KEY1234567890abcdef';

function makeWav(seconds, freq) {
  const sr = 22050, n = sr * seconds;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin((2 * Math.PI * freq * i) / sr) * 6000), 44 + i * 2);
  return buf;
}
const WAV = makeWav(8, 330);

const state = { playerCalls: [], streamCalls: 0, ntfy: {} };

function mockProxy(env) {
  const url = env.url || '';
  if (url === 'https://music.youtube.com/' && (env.method || 'GET') === 'GET') {
    return { status: 200, body: '<html><script>ytcfg.set({"INNERTUBE_CLIENT_VERSION":"' + BOOT.ver + '","VISITOR_DATA":"' + BOOT.vis + '"});</script></html>' };
  }
  let body = {};
  try { body = JSON.parse(env.body || '{}'); } catch (e) { body = {}; }
  if (url.indexOf('/youtubei/v1/browse') >= 0) {
    const id = body.browseId;
    if (id === 'FEmusic_home') return { status: 200, body: HOME };
    if (id === 'FEmusic_charts') return { status: 200, body: CHARTS };
    if (id === 'FEmusic_new_releases') return { status: 200, body: NEWREL };
    if (id === 'FEmusic_moods_and_genres') return { status: 200, body: CHARTS };
    return { status: 200, body: PLAYLIST };
  }
  if (url.indexOf('/youtubei/v1/search') >= 0) return { status: 200, body: SEARCH };
  if (url.indexOf('/youtubei/v1/player') >= 0) {
    const client = ((body.context || {}).client || {});
    state.playerCalls.push(client.clientName);
    if (client.clientName === 'VISIONOS' || client.clientName === 'ANDROID_VR') {
      return { status: 200, body: { playabilityStatus: { status: 'LOGIN_REQUIRED', reason: 'Melde dich an, damit wir sehen, dass du kein Bot bist' } } };
    }
    return {
      status: 200,
      body: {
        playabilityStatus: { status: 'OK' },
        streamingData: { adaptiveFormats: [
          { mimeType: 'audio/webm; codecs="opus"', bitrate: 160000, itag: 251, url: 'https://rr1---sn-test.googlevideo.com/videoplayback?id=audio' },
          { mimeType: 'video/mp4; codecs="avc1"', bitrate: 2000000, itag: 137, url: 'https://rr1---sn-test.googlevideo.com/videoplayback?id=video' }
        ] }
      }
    };
  }
  return { status: 404, body: '{"error":"unknown mock url"}' };
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer(async (req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      const p = u.pathname;
      const send = (code, type, body, extra) => {
        res.writeHead(code, Object.assign({ 'Content-Type': type, 'Access-Control-Allow-Origin': '*' }, extra || {}));
        res.end(body);
      };
      if (req.method === 'OPTIONS') return send(204, 'text/plain', '');
      if (p === '/proxy' && req.method === 'POST') {
        let env = {};
        try { env = JSON.parse(await readBody(req)); } catch (e) { env = {}; }
        const r = mockProxy(env);
        const body = typeof r.body === 'string' ? r.body : JSON.stringify(r.body);
        return send(200, 'application/json', JSON.stringify({ status: r.status, body: body }));
      }
      if (p === '/ping') {
        if (u.searchParams.get('k') !== TOKEN) return send(403, 'application/json', '{"error":"key"}');
        return send(200, 'application/json', JSON.stringify({ app: 'RoomDeck Music', version: '1.0.0', ok: true }));
      }
      if (p === '/stream') {
        state.streamCalls++;
        const range = req.headers.range;
        const m = range ? /bytes=(\d+)-(\d*)/.exec(range) : null;
        if (m) {
          const a = parseInt(m[1], 10);
          const b = m[2] ? Math.min(parseInt(m[2], 10), WAV.length - 1) : WAV.length - 1;
          const chunk = WAV.slice(a, b + 1);
          return send(206, 'audio/wav', chunk, { 'Accept-Ranges': 'bytes', 'Content-Range': 'bytes ' + a + '-' + b + '/' + WAV.length, 'Content-Length': chunk.length });
        }
        return send(200, 'audio/wav', WAV, { 'Accept-Ranges': 'bytes', 'Content-Length': WAV.length });
      }
      if (p.startsWith('/ntfy/')) {
        const rest = p.slice('/ntfy/'.length);
        if (rest.endsWith('/json')) {
          const topic = rest.slice(0, -'/json'.length);
          const msgs = state.ntfy[topic] || [];
          const lines = msgs.map((m, i) => JSON.stringify({ id: 'm' + i, event: 'message', topic: topic, message: m })).join('\n');
          return send(200, 'application/x-ndjson', lines ? lines + '\n' : '');
        }
        if (req.method === 'POST') {
          const text = await readBody(req);
          (state.ntfy[rest] = state.ntfy[rest] || []).push(text.trim());
          return send(200, 'application/json', '{"id":"m0"}');
        }
      }
      // static: /app/* and /tv/*
      let rel = null, tv = false;
      if (p.startsWith('/app/')) rel = p.slice(5);
      else if (p.startsWith('/tv/')) { rel = p.slice(4); tv = true; }
      if (rel) {
        if (rel === '' || rel === '/') rel = 'index.html';
        const file = path.join(WWW, rel);
        if (!file.startsWith(WWW) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(404, 'text/plain', 'not found');
        let data = fs.readFileSync(file);
        const type = rel.endsWith('.html') ? 'text/html; charset=utf-8' : rel.endsWith('.css') ? 'text/css; charset=utf-8' : rel.endsWith('.js') ? 'application/javascript; charset=utf-8' : 'application/octet-stream';
        if (tv && rel === 'index.html') {
          data = data.toString('utf8').replace('<script src="js/app.js"></script>', '<script>window.RD_TV = true; window.RD_NTFY = "/ntfy/";</script>\n<script src="js/app.js"></script>');
        }
        if (!tv && rel === 'index.html') {
          // Stub of the Android JS bridge (same method names/signatures as MainActivity.Bridge).
          const bridge = '<script>window.AndroidMusic = {' +
            'info: function () { return JSON.stringify({ ip: "192.168.1.50", port: 8787, key: "' + TOKEN + '", version: "1.0.0", helper: true }); },' +
            'http: function (method, url, headersJson, body, cbId) { fetch("/proxy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: url, method: method, headers: JSON.parse(headersJson || "{}"), body: body || "" }) }).then(function (r) { return r.text(); }).then(function (t) { window.__rdNative(cbId, t); }).catch(function (e) { window.__rdNative(cbId, JSON.stringify({ status: 0, error: String(e) })); }); },' +
            'connectTv: function (code, cbId) { window.__lastTvCode = code; window.__rdNative(cbId, JSON.stringify({ ok: true })); },' +
            'openHelper: function (cbId) { window.__helperOpened = true; window.__rdNative(cbId, JSON.stringify({ ok: true })); },' +
            'downloadHelper: function (cbId) { window.__helperOpened = true; window.__rdNative(cbId, JSON.stringify({ ok: true })); },' +
            'openTvSource: function (cbId) { window.__tvSourceOpened = true; window.__rdNative(cbId, JSON.stringify({ ok: true })); },' +
            'copy: function (t) { window.__copied = t; return true; },' +
            'setTheme: function (t) { window.__theme = t; }' +
            '};</script>\n';
          data = data.toString('utf8').replace('<script src="js/core.js"></script>', bridge + '<script src="js/core.js"></script>');
        }
        return send(200, type, data);
      }
      send(404, 'text/plain', 'not found');
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

async function stubImages(ctx, base) {
  await ctx.route('**/*', (route) => {
    const req = route.request();
    const u = req.url();
    if (u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
    if (req.resourceType() === 'image') {
      let h = 0;
      for (let i = 0; i < u.length; i++) h = (h * 31 + u.charCodeAt(i)) % 360;
      const c1 = 'hsl(' + h + ',68%,56%)';
      const c2 = 'hsl(' + ((h + 70) % 360) + ',70%,24%)';
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient></defs><rect width="300" height="300" fill="url(#g)"/><circle cx="225" cy="70" r="95" fill="rgba(255,255,255,0.16)"/><circle cx="55" cy="255" r="115" fill="rgba(0,0,0,0.2)"/></svg>';
      return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg });
    }
    return route.abort();
  });
}

let pass = 0, fail = 0;
function check(name, cond, info) {
  if (cond) { pass++; console.log('  ok  ' + name); }
  else { fail++; console.error('FAIL  ' + name + (info !== undefined ? '  → ' + info : '')); }
}
function trackErrors(page) {
  const errs = [];
  page.on('pageerror', (e) => { errs.push('pageerror: ' + e.message); if (process.env.UI_DEBUG) console.log('PAGEERROR: ' + e.message); });
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push('console: ' + m.text()); });
  return errs;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function phoneFlow(browser, base) {
  console.log('\n== Phone (Android WebView mock, 412×915) ==');
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 });
  await stubImages(ctx, base);
  const page = await ctx.newPage();
  const errs = trackErrors(page);

  await page.goto(base + '/app/index.html');
  await page.waitForSelector('#scr-home.on .shelf .card', { timeout: 15000 });
  check('home greeting is shown', /Guten|Hallo|Schönen|Nacht/.test(await page.textContent('.hero-hi')));
  check('home shows 2 shelves with real YT Music titles', JSON.stringify(await page.$$eval('#scr-home .shelf-title', (els) => els.map((e) => e.textContent))) === JSON.stringify(['Musik für die Weihnachtszeit', 'Song-Mixe']));
  check('home renders 30 cover cards (10 + 20)', (await page.$$eval('#scr-home .card', (els) => els.length)) === 30);
  check('mini player starts idle', (await page.textContent('#mini-title')) === 'Nichts läuft');
  await sleep(450);
  await page.screenshot({ path: path.join(SCREENS, 'phone-home.png') });

  // open playlist → collection → play all
  await page.click('#scr-home .card:has-text("Christmas Hits")');
  await page.waitForSelector('#scr-collection.on .col-actions .pillbtn.accent', { timeout: 10000 });
  const colTitle = await page.textContent('#scr-collection .col-title');
  check('collection opens with title from the browse response', colTitle === 'Top 100 Live-Performances – USA', colTitle);
  check('collection lists 99 tracks', (await page.$$eval('#scr-collection .rows .row', (els) => els.length)) === 99);
  await sleep(350);
  await page.screenshot({ path: path.join(SCREENS, 'phone-collection.png') });

  await page.click('#scr-collection [data-act="col-play"]');
  await page.waitForSelector('#player.on', { timeout: 5000 });
  await page.waitForFunction(() => {
    const mini = document.getElementById('mini');
    const hint = document.getElementById('pl-hint');
    return mini.className.indexOf('playing') >= 0 && hint.textContent === '';
  }, null, { timeout: 15000 });
  await sleep(900);
  const firstTitle = await page.textContent('#pl-title');
  check('player shows the first track of the collection', firstTitle.length > 3, firstTitle);
  const audioState = await page.evaluate(() => { const a = document.getElementById('audio'); return { t: a.currentTime, d: a.duration, paused: a.paused, src: a.getAttribute('src') || '' }; });
  check('audio element is really playing through /stream', audioState.t > 0.25 && audioState.d > 5 && !audioState.paused, JSON.stringify(audioState));
  check('stream URL points at the same-origin proxy with the resolved googlevideo URL', audioState.src.indexOf('/stream?') === 0 && audioState.src.indexOf('googlevideo.com') > 0, audioState.src.slice(0, 80));
  check('player resolved after skipping the LOGIN_REQUIRED clients', state.playerCalls.indexOf('VISIONOS') >= 0 && state.playerCalls.indexOf('ANDROID_MUSIC') >= 0, state.playerCalls.join(','));
  check('mini player mirrors the current track', (await page.textContent('#mini-title')) === firstTitle);
  await page.screenshot({ path: path.join(SCREENS, 'phone-player.png') });

  // next
  await page.click('#player [data-act="next"]');
  await page.waitForFunction((prev) => document.getElementById('pl-title').textContent !== prev && document.getElementById('mini').className.indexOf('playing') >= 0 && document.getElementById('pl-hint').textContent === '', firstTitle, { timeout: 15000 });
  const secondTitle = await page.textContent('#pl-title');
  check('next plays the following track', secondTitle !== firstTitle, secondTitle);

  // queue
  await page.click('#player [data-act="queue"]');
  await page.waitForSelector('#sheet-queue.on .q-item', { timeout: 5000 });
  check('queue lists all 99 tracks and marks the current one', (await page.$$eval('#sheet-queue .q-item', (els) => els.length)) === 99 && (await page.$$eval('#sheet-queue .q-item.now', (els) => els.length)) === 1);
  await sleep(350);
  await page.screenshot({ path: path.join(SCREENS, 'phone-queue.png') });
  await page.click('#sheet-queue .q-item[data-it="2"]');
  await page.waitForFunction((prev) => document.getElementById('pl-title').textContent !== prev && document.getElementById('mini').className.indexOf('playing') >= 0 && document.getElementById('pl-hint').textContent === '', secondTitle, { timeout: 15000 });
  const thirdTitle = await page.textContent('#pl-title');
  check('picking a queue row jumps to that track', thirdTitle !== secondTitle, thirdTitle);
  await page.click('#sheet-queue [data-act="close-sheet"]');
  await sleep(200);
  check('closing the queue returns to the player', (await page.$('#sheet-queue.on')) === null && (await page.$('#player.on')) !== null);
  await page.click('#player [data-act="close-player"]');
  await sleep(200);
  check('closing the player keeps the music in the mini player', (await page.$('#player.on')) === null && (await page.textContent('#mini-title')) === thirdTitle);
  check('music still plays after closing the player', (await page.evaluate(() => !document.getElementById('audio').paused)) === true);

  // HUGE: explore
  await page.click('.tab[data-tab="explore"]');
  await page.waitForSelector('#scr-explore.on .shelf .card', { timeout: 10000 });
  const exTitles = await page.$$eval('#scr-explore .shelf-title', (els) => els.map((e) => e.textContent));
  check('explore loads charts shelves', exTitles.length === 5 && exTitles[0] === 'Video-Charts' && exTitles[2] === 'Top-Alben', exTitles.join(' | '));
  await page.click('[data-act="explore-tab"][data-val="newrel"]');
  await page.waitForFunction(() => { const t = document.querySelector('#scr-explore .shelf-title'); return !!t && t.textContent === 'Alben & Singles' && document.querySelectorAll('#scr-explore .card').length === 25; }, null, { timeout: 10000 });
  check('new releases tab shows 24 albums/singles plus the mix card', (await page.$$eval('#scr-explore .card', (els) => els.length)) === 25);
  await page.evaluate(() => document.getElementById('main').scrollTo(0, 0));
  await sleep(350);
  await page.screenshot({ path: path.join(SCREENS, 'phone-explore.png') });

  // search
  await page.click('.tab[data-tab="search"]');
  await page.fill('#search-input', 'daft punk');
  await page.click('[data-act="search-go"]');
  await page.waitForSelector('#search-results .card', { timeout: 10000 });
  await page.waitForSelector('#search-results .rows .row', { timeout: 10000 });
  check('search shows "Top-Treffer" card Daft Punk', (await page.textContent('#search-results .card-title')) === 'Daft Punk');
  check('search shows one merged list of 32 results', (await page.$$eval('#search-results .rows .row', (els) => els.length)) === 32);
  await sleep(350);
  await page.screenshot({ path: path.join(SCREENS, 'phone-search.png') });
  await page.click('#search-results .row:has-text("Random Access Memories")');
  await page.waitForSelector('#scr-collection.on .col-actions .pillbtn', { timeout: 10000 });
  check('album row opens a collection view', (await page.$('#scr-collection.on')) !== null);
  const backHandled = await page.evaluate(() => window.__rdBack());
  await page.waitForSelector('#scr-search.on', { timeout: 5000 });
  check('hardware back from collection returns to search', backHandled === true && (await page.$('#scr-collection.on')) === null);

  // library
  await page.click('.tab[data-tab="library"]');
  await page.waitForSelector('#scr-library.on .rows .row', { timeout: 5000 });
  check('library lists recently played tracks', (await page.$$eval('#scr-library .rows .row', (els) => els.length)) >= 3);
  await sleep(350);
  await page.screenshot({ path: path.join(SCREENS, 'phone-library.png') });

  // design
  await page.click('#topbar [data-act="design"]');
  await page.waitForSelector('#sheet-design.on .opt-group', { timeout: 5000 });
  check('design sheet offers 8 option groups', (await page.$$eval('#design-body .opt-group', (els) => els.length)) === 8);
  for (const [g, v] of [['bg', 'rose'], ['accent', 'pink'], ['radius', 'round'], ['glass', 'strong'], ['font', 'l'], ['cover', 'm'], ['motion', 'off'], ['clock', 'off']]) {
    await page.click('#design-body .chip[data-group="' + g + '"][data-val="' + v + '"]');
  }
  const cls = await page.evaluate(() => document.body.className);
  check('all eight design options apply live', ['bg-rose', 'acc-pink', 'rad-round', 'gl-strong', 'fs-l', 'cv-m', 'mot-off', 'clk-off'].every((c) => cls.indexOf(c) >= 0), cls);
  await sleep(350);
  await page.screenshot({ path: path.join(SCREENS, 'phone-design.png') });
  await page.reload();
  await page.waitForSelector('#scr-home.on .shelf .card', { timeout: 15000 });
  const cls2 = await page.evaluate(() => document.body.className);
  check('design choices survive an app restart (localStorage)', cls2.indexOf('bg-rose') >= 0 && cls2.indexOf('acc-pink') >= 0 && cls2.indexOf('rad-round') >= 0 && cls2.indexOf('mot-off') >= 0, cls2);
  await sleep(350);
  await page.screenshot({ path: path.join(SCREENS, 'phone-home-rose.png') });
  await page.click('#topbar [data-act="design"]');
  await page.waitForSelector('#sheet-design.on .opt-reset', { timeout: 5000 });
  await page.click('#design-body .opt-reset');
  const cls3 = await page.evaluate(() => document.body.className);
  check('reset restores the default design', ['bg-aurora', 'acc-mint', 'rad-soft', 'gl-medium', 'fs-m', 'cv-l', 'mot-on', 'clk-on'].every((c) => cls3.indexOf(c) >= 0), cls3);
  await page.click('#sheet-design [data-act="close-sheet"]');
  await sleep(200);

  // TV sheet (phone)
  await page.click('#topbar [data-act="tv"]');
  await page.waitForSelector('#sheet-tv.on #tv-code', { timeout: 5000 });
  const tvText = await page.textContent('#tv-body');
  check('TV sheet explains pairing, developer mode and Apps2Samsung', tvText.indexOf('Fernseher koppeln') >= 0 && tvText.indexOf('Entwicklermodus') >= 0 && tvText.indexOf('1 · 2 · 3 · 4 · 5') >= 0 && tvText.indexOf('Apps2Samsung') >= 0);
  check('TV sheet shows the LAN address of the bundled TV app', tvText.indexOf('http://192.168.1.50:8787/tv.wgt') >= 0);
  await page.fill('#tv-code', 'ab');
  await page.click('[data-act="tv-connect"]');
  check('wrong pairing code shows a clear hint', (await page.textContent('#tv-status')).indexOf('6-stelligen Code') >= 0);
  await page.fill('#tv-code', 'abc234');
  await page.click('[data-act="tv-connect"]');
  await sleep(150);
  check('pairing sends the uppercase code to the bridge', (await page.evaluate(() => window.__lastTvCode)) === 'ABC234' && (await page.textContent('#tv-status')).indexOf('Verbunden') >= 0);
  await page.click('[data-act="tv-open-helper"]');
  await sleep(120);
  check('helper button launches Apps2Samsung through the bridge', (await page.evaluate(() => window.__helperOpened === true)) && (await page.textContent('#tv-install-status')).indexOf('Apps2Samsung wurde geöffnet') >= 0);
  await page.click('[data-act="tv-send"]');
  await sleep(120);
  check('send button opens the apps2samsung://source deep link', (await page.evaluate(() => window.__tvSourceOpened === true)) && (await page.textContent('#tv-install-status')).indexOf('Installieren') >= 0);
  await page.click('[data-act="tv-copy"]');
  await sleep(120);
  check('copy button hands the LAN URL to the clipboard bridge', (await page.evaluate(() => window.__copied)) === 'http://192.168.1.50:8787/tv.wgt');
  await sleep(300);
  await page.screenshot({ path: path.join(SCREENS, 'phone-tv.png') });
  await page.click('#sheet-tv [data-act="close-sheet"]');
  check('design sheet called the native theme hook', (await page.evaluate(() => window.__theme)) === 'aurora');

  check('no JavaScript errors on the phone flow', errs.length === 0, errs.join(' || '));
  await ctx.close();
}

async function tvFlow(browser, base, ntfyPost) {
  console.log('\n== TV (Tizen widget mock, 1920×1080) ==');
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await stubImages(ctx, base);
  const page = await ctx.newPage();
  const errs = trackErrors(page);

  await page.goto(base + '/tv/index.html');
  await page.waitForSelector('#pair.on .pair-code', { timeout: 10000 });
  const code = (await page.textContent('.pair-code')).replace(/\s+/g, '');
  check('TV starts with a 6-character pairing code', /^[A-Z2-9]{6}$/.test(code), code);
  check('TV stage is a 1920×1080 canvas scaled to the viewport', (await page.evaluate(() => { const s = document.getElementById('stage'); const r = s.getBoundingClientRect(); return Math.round(r.width) + 'x' + Math.round(r.height); })) === '1920x1080');
  check('pairing screen is in TV mode with hidden phone-only controls', (await page.evaluate(() => document.body.className.indexOf('tv') >= 0 && document.getElementById('btn-tv').style.display === 'none')));
  await sleep(400);
  await page.screenshot({ path: path.join(SCREENS, 'tv-pair.png') });

  // phone publishes the LAN base address to the ntfy topic of the code
  ntfyPost('rdm-tv-' + code.toLowerCase(), 'RDMUSIC ' + base + ' ' + TOKEN);
  await page.waitForSelector('#scr-home.on .shelf .card', { timeout: 20000 });
  check('TV pairs through ntfy + /ping and shows the home shelves', JSON.stringify(await page.$$eval('#scr-home .shelf-title', (els) => els.map((e) => e.textContent))) === JSON.stringify(['Musik für die Weihnachtszeit', 'Song-Mixe']));
  check('pairing overlay is gone after pairing', (await page.$('#pair.on')) === null);
  await sleep(500);
  await page.screenshot({ path: path.join(SCREENS, 'tv-home.png') });

  // remote focus navigation
  const f0 = await page.evaluate(() => { const e = document.querySelector('.focused'); return e ? e.textContent.slice(0, 30) : null; });
  check('first card gets remote focus after loading', !!f0, f0);
  await page.keyboard.press('ArrowRight');
  const f1 = await page.evaluate(() => { const e = document.querySelector('.focused'); return e ? e.textContent.slice(0, 30) : null; });
  check('ArrowRight moves the focus ring', !!f1 && f1 !== f0, f0 + ' → ' + f1);
  await page.keyboard.press('ArrowLeft');
  const f2 = await page.evaluate(() => { const e = document.querySelector('.focused'); return e ? e.textContent.slice(0, 30) : null; });
  check('ArrowLeft moves it back', f2 === f0, f2);
  await page.keyboard.press('ArrowDown');
  const f3 = await page.evaluate(() => { const e = document.querySelector('.focused'); return e ? e.textContent.slice(0, 30) : null; });
  check('ArrowDown jumps to another row', !!f3 && f3 !== f0, f3);
  await page.keyboard.press('ArrowUp');
  const f4 = await page.evaluate(() => { const e = document.querySelector('.focused'); return e ? e.textContent.slice(0, 30) : null; });
  check('ArrowUp returns to the first shelf', f4 === f0, f4);
  // Enter on the second (playlist) card opens it
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#scr-collection.on .col-actions .pillbtn', { timeout: 10000 });
  check('OK opens the focused card as a collection', (await page.textContent('#scr-collection .col-title')) === 'Top 100 Live-Performances – USA');
  await sleep(450);
  await page.screenshot({ path: path.join(SCREENS, 'tv-collection.png') });
  await page.keyboard.press('Backspace');
  await page.waitForSelector('#scr-home.on', { timeout: 5000 });
  check('Back returns from the collection to the previous screen', (await page.$('#scr-collection.on')) === null);

  // explore
  await page.click('.tab[data-tab="explore"]');
  await page.waitForSelector('#scr-explore.on .shelf .card', { timeout: 10000 });
  await sleep(450);
  await page.screenshot({ path: path.join(SCREENS, 'tv-explore.png') });

  // play from charts → player
  await page.click('#scr-explore .card');
  await page.waitForSelector('#scr-collection.on [data-act="col-play"]', { timeout: 10000 });
  await page.click('#scr-collection [data-act="col-play"]');
  await page.waitForSelector('#player.on', { timeout: 5000 });
  await page.waitForFunction(() => document.getElementById('mini').className.indexOf('playing') >= 0 && document.getElementById('pl-hint').textContent === '', null, { timeout: 15000 });
  await sleep(900);
  const a = await page.evaluate(() => { const au = document.getElementById('audio'); return { t: au.currentTime, d: au.duration, paused: au.paused }; });
  check('TV plays audio through the phone stream proxy', a.t > 0.25 && a.d > 5 && !a.paused, JSON.stringify(a));
  await page.screenshot({ path: path.join(SCREENS, 'tv-player.png') });
  await page.keyboard.press('Backspace');
  await sleep(300);
  check('Back closes the player on TV', (await page.$('#player.on')) === null);

  // design sheet on TV
  await page.click('#topbar [data-act="design"]');
  await page.waitForSelector('#sheet-design.on .chip', { timeout: 5000 });
  await sleep(400);
  await page.screenshot({ path: path.join(SCREENS, 'tv-design.png') });
  await page.click('#design-body .chip[data-group="bg"][data-val="ocean"]');
  check('design chip changes the TV background live', (await page.evaluate(() => document.body.className.indexOf('bg-ocean') >= 0)));
  await page.click('#design-body .opt-reset');
  await page.keyboard.press('Backspace');
  await sleep(300);
  check('Back closes the design sheet on TV', (await page.$('#sheet-design.on')) === null);

  // search with the on-screen keyboard (input focus + Enter)
  await page.click('.tab[data-tab="search"]');
  await page.waitForSelector('#search-input', { timeout: 5000 });
  await page.click('#search-input');
  await page.type('#search-input', 'daft punk');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#search-results .rows .row', { timeout: 10000 });
  check('TV search lists 32 merged results', (await page.$$eval('#search-results .rows .row', (els) => els.length)) === 32);
  check('focus moves to the results after searching', await page.evaluate(() => { const f = document.querySelector('.focused'); return !!f && !!f.closest('#search-results'); }));
  await sleep(450);
  await page.screenshot({ path: path.join(SCREENS, 'tv-search.png') });

  // queue on TV from the player
  await page.evaluate(() => document.querySelector('#search-results .row').click());
  await page.waitForFunction(() => document.getElementById('mini').className.indexOf('playing') >= 0, null, { timeout: 15000 });
  await page.click('#player [data-act="queue"]');
  await page.waitForSelector('#sheet-queue.on .q-item', { timeout: 5000 });
  await sleep(400);
  await page.screenshot({ path: path.join(SCREENS, 'tv-queue.png') });
  await page.keyboard.press('Backspace');
  await sleep(250);
  check('Back from the queue returns to the player on TV', (await page.$('#sheet-queue.on')) === null && (await page.$('#player.on')) !== null);
  await page.keyboard.press('Backspace');

  check('no JavaScript errors on the TV flow', errs.length === 0, errs.join(' || '));
  await ctx.close();
}

(async () => {
  fs.mkdirSync(SCREENS, { recursive: true });
  const srv = await startServer();
  const port = srv.address().port;
  const base = 'http://127.0.0.1:' + port;
  const exe = process.env.CHROMIUM_PATH || path.join(os.homedir(), '.cache/ms-playwright/chromium-1260/chrome-linux64/chrome');
  const browser = await chromium.launch({
    executablePath: exe,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--force-color-profile=srgb']
  });
  const ntfyPost = (topic, text) => { (state.ntfy[topic] = state.ntfy[topic] || []).push(text); };
  try {
    await phoneFlow(browser, base);
    await tvFlow(browser, base, ntfyPost);
  } catch (e) {
    fail++;
    console.error('ABORTED: ' + (e && e.stack ? e.stack : e));
    if (process.env.UI_DEBUG) { for (const pg of browser.contexts().flatMap((c) => c.pages())) { try { console.log('DEBUG state: ' + await pg.evaluate(() => document.body.innerText.slice(0, 400))); } catch (er) { console.log('debug fail', er.message); } } }
  } finally {
    await browser.close();
    srv.close();
  }
  console.log('\nUI checks: ' + pass + ' passed, ' + fail + ' failed; stream requests: ' + state.streamCalls + '; player clients tried: ' + state.playerCalls.join(', '));
  process.exit(fail ? 1 : 0);
})();
