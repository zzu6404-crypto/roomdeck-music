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
const SUGGEST = fx('suggestions.json'), RADIO = fx('radio.json'), NEXTFX = fx('next.json'), LYRICS = fx('lyrics.json'), LYRICS_TIMED = fx('lyrics-timed.json'), SEARCH_SONGS = fx('search-songs.json'), SEARCH_VIDEOS = fx('search-videos.json');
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
const WAV = makeWav(30, 330);

const state = { playerCalls: [], visitorCalls: [], streamCalls: 0, streamUrls: [], ntfy: {}, tvState: '', tvStateGets: 0, tvNow: '', tvCmds: [], tvLive: '', tvLiveAt: 0, tvLiveGets: 0, tvCtrl: [], tvCtrlPosts: 0, tvCtrlGets: 0, fakeTv: null, lyricsTimedOff: false, timedLyricsCalls: 0, lyricsNone: false, lrclibCalls: 0 };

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
    // personal library feeds (only requested while signed in)
    state.browseCalls = state.browseCalls || [];
    state.browseCalls.push(id);
    if (id === 'FEmusic_liked_videos') return { status: 200, body: SEARCH };
    if (id === 'FEmusic_liked_playlists' || id === 'FEmusic_liked_albums') return { status: 200, body: HOME };
    if (id === 'FEmusic_library_corpus_track_artists') return { status: 200, body: CHARTS };
    if (String(id).indexOf('MPLYt') === 0) {
      const client = ((body.context || {}).client || {}).clientName || '';
      if (client === 'ANDROID_MUSIC') {
        state.timedLyricsCalls++;
        return { status: 200, body: state.lyricsTimedOff ? {} : LYRICS_TIMED };
      }
      return { status: 200, body: LYRICS };
    }
    return { status: 200, body: PLAYLIST };
  }
  if (url.indexOf('/youtubei/v1/search') >= 0) {
    state.searchCalls = state.searchCalls || [];
    state.searchCalls.push({ query: body.query || '', params: body.params || '' });
    if (body.params === 'EgWKAQIIAWoKEAkQBRAKEAMQBA==') return { status: 200, body: SEARCH_SONGS };
    if (body.params === 'EgWKAQIQAQ==') return { status: 200, body: SEARCH_VIDEOS };
    return { status: 200, body: SEARCH };
  }
  if (url.indexOf('/music/get_search_suggestions') >= 0) {
    state.suggestCalls = (state.suggestCalls || 0) + 1;
    return { status: 200, body: SUGGEST };
  }
  if (url.indexOf('/youtubei/v1/next') >= 0) {
    if (String(body.playlistId || '').indexOf('RDAMVM') === 0) return { status: 200, body: RADIO };
    if (state.lyricsNone) return { status: 200, body: {} };
    return { status: 200, body: NEXTFX };
  }
  if (url.indexOf('/youtubei/v1/visitor_id') >= 0) {
    const vc = ((body.context || {}).client || {});
    state.visitorCalls.push(vc.clientName + ' ' + vc.clientVersion + '|' + ((env.headers || {})['X-Goog-Api-Format-Version'] || ''));
    if (!vc.clientName || !vc.clientVersion || !vc.userAgent) return { status: 200, body: {} };
    return { status: 200, body: { responseContext: { visitorData: 'VIS-' + vc.clientName + '-' + state.visitorCalls.length } } };
  }
  if (url.indexOf('/youtubei/v1/player') >= 0) {
    const client = ((body.context || {}).client || {});
    const hdr = env.headers || {};
    const visOk = !!client.visitorData && hdr['X-Goog-Visitor-Id'] === client.visitorData && hdr['X-Goog-Api-Format-Version'] === '2' && hdr.Origin === 'https://www.youtube.com';
    state.playerCalls.push(client.clientName + ' ' + client.clientVersion + (visOk ? ' vis' : ' NOVIS'));
    if (!visOk) {
      // like the real API without visitor data: formats exist but carry no playable url
      return { status: 200, body: { playabilityStatus: { status: 'OK' }, streamingData: { adaptiveFormats: [
        { mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 130000, itag: 140, signatureCipher: 's=abc' }
      ] } } };
    }
    if (client.clientName === 'VISIONOS' || client.clientName === 'ANDROID_VR') {
      return { status: 200, body: { playabilityStatus: { status: 'LOGIN_REQUIRED', reason: 'Melde dich an, damit wir sehen, dass du kein Bot bist' } } };
    }
    // IOS_PRODUCER: plain AAC audio URLs (no cipher, no PO token)
    return {
      status: 200,
      body: {
        playabilityStatus: { status: 'OK' },
        videoDetails: { lengthSeconds: '20' },
        streamingData: { adaptiveFormats: [
          { mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 130677, itag: 140, url: 'https://rr1---sn-test.googlevideo.com/videoplayback?id=audio140' },
          { mimeType: 'audio/mp4; codecs="mp4a.40.5"', bitrate: 48000, itag: 139, url: 'https://rr1---sn-test.googlevideo.com/videoplayback?id=audio139' },
          { mimeType: 'video/mp4; codecs="avc1"', bitrate: 2000000, itag: 137, url: 'https://rr1---sn-test.googlevideo.com/videoplayback?id=video' }
        ] }
      }
    };
  }
  if (url.indexOf('lrclib.net/api/get') >= 0 || url.indexOf('lrclib.net/api/search') >= 0) {
    state.lrclibCalls++;
    const rec = { id: 7, trackName: 'Snowman', artistName: 'Sia', albumName: 'Everyday Is Christmas', duration: 166, instrumental: false,
      syncedLyrics: '[00:01.00] LRCLIB Zeile eins\n[00:03.00] LRCLIB Zeile zwei\n[00:20.00] LRCLIB letzte Zeile', plainLyrics: 'LRCLIB Zeile eins\nLRCLIB Zeile zwei' };
    return { status: 200, body: url.indexOf('/api/get') >= 0 ? rec : [rec] };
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
        return send(200, 'application/json', JSON.stringify({ app: 'RoomDeck Music', version: '1.5.0', ok: true, loggedIn: true, name: 'Test Konto' }));
      }
      if (p === '/tvstate') {
        if (u.searchParams.get('k') !== TOKEN) return send(403, 'application/json', '{"error":"key"}');
        if (req.method === 'POST') {
          state.tvState = await readBody(req);
          return send(200, 'application/json', '{"ok":true}');
        }
        state.tvStateGets++;
        return send(200, 'application/json', state.tvState || '{}');
      }
      if (p === '/tvlive') {
        if (u.searchParams.get('k') !== TOKEN) return send(403, 'application/json', '{"error":"key"}');
        if (req.method === 'POST') { state.tvLive = await readBody(req); state.tvLiveAt = Date.now(); return send(200, 'application/json', '{"ok":true}'); }
        state.tvLiveGets++;
        if (!state.tvLive) return send(200, 'application/json', '{}');
        try { const j = JSON.parse(state.tvLive); j.ageMs = Math.max(0, Date.now() - state.tvLiveAt); return send(200, 'application/json', JSON.stringify(j)); } catch (e) { return send(200, 'application/json', state.tvLive); }
      }
      if (p === '/tvcmd') {
        if (u.searchParams.get('k') !== TOKEN) return send(403, 'application/json', '{"error":"key"}');
        if (req.method === 'POST') { let b = {}; try { b = JSON.parse(await readBody(req)); } catch (e) { b = {}; } state.tvCtrl.push(b); state.tvCtrlPosts++; return send(200, 'application/json', '{"ok":true}'); }
        state.tvCtrlGets++;
        return send(200, 'application/json', JSON.stringify({ cmds: state.tvCtrl.splice(0) }));
      }
      if (p === '/tvnow') {
        if (u.searchParams.get('k') !== TOKEN) return send(403, 'application/json', '{"error":"key"}');
        if (req.method === 'POST') { state.tvNow = await readBody(req); return send(200, 'application/json', '{"ok":true}'); }
        return send(200, 'application/json', state.tvNow || '{}');
      }
      if (p === '/tvnowcmd') {
        if (u.searchParams.get('k') !== TOKEN) return send(403, 'application/json', '{"error":"key"}');
        if (req.method === 'POST') { let b = {}; try { b = JSON.parse(await readBody(req)); } catch (e) { b = {}; } state.tvCmds.push(b.cmd); return send(200, 'application/json', '{"ok":true}'); }
        return send(200, 'application/json', JSON.stringify({ cmds: state.tvCmds.splice(0) }));
      }
      if (p === '/stream') {
        state.streamCalls++;
        state.streamUrls.push(u.searchParams.get('u') || '');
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
      // static: /app/* and /tv/* (TV app in tv/, sharing www/js/core.js)
      let rel = null, tv = false;
      if (p.startsWith('/app/')) rel = p.slice(5);
      else if (p.startsWith('/tv/')) { rel = p.slice(4); tv = true; }
      if (rel) {
        if (rel === '' || rel === '/') rel = 'index.html';
        const file = (tv && rel === 'js/core.js') ? path.join(WWW, 'js', 'core.js') : path.join(tv ? path.join(ROOT, 'tv') : WWW, rel);
        if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(404, 'text/plain', 'not found');
        let data = fs.readFileSync(file);
        const type = rel.endsWith('.html') ? 'text/html; charset=utf-8' : rel.endsWith('.css') ? 'text/css; charset=utf-8' : rel.endsWith('.js') ? 'application/javascript; charset=utf-8' : 'application/octet-stream';
        if (tv && rel === 'index.html') {
          data = data.toString('utf8').replace('<script src="js/tv.js"></script>', '<script>window.RD_NTFY = "/ntfy/";</script>\n<script src="js/tv.js"></script>');
        }
        if (!tv && rel === 'index.html') {
          // Stub of the Android JS bridge (same method names/signatures as MainActivity.Bridge).
          const bridge = '<script>window.AndroidMusic = {' +
            'info: function () { return JSON.stringify({ ip: "192.168.1.50", port: 8787, key: "' + TOKEN + '", version: "1.3.0", helper: true }); },' +
            'netType: function (cbId) { window.__netTypeCalls = (window.__netTypeCalls || 0) + 1; window.__rdNative(cbId, JSON.stringify({ ok: true, type: window.__netMode || "wifi" })); },' +
            'loginStatus: function (cbId) { window.__rdNative(cbId, JSON.stringify({ ok: true, loggedIn: !!window.__loginState, name: window.__loginState || "" })); },' +
            'loginStart: function (cbId) { window.__loginStartCalls = (window.__loginStartCalls || 0) + 1; setTimeout(function () { window.__loginState = "Test Konto"; window.__rdNative(cbId, JSON.stringify({ ok: true, loggedIn: true, name: "Test Konto" })); }, 60); },' +
            'loginPaste: function (text, cbId) { window.__lastPaste = text; if (String(text).indexOf("SAPISID=") >= 0) { window.__loginState = "Cookie Konto"; window.__rdNative(cbId, JSON.stringify({ ok: true, loggedIn: true, name: "Cookie Konto" })); } else { window.__rdNative(cbId, JSON.stringify({ ok: false, error: "Im Cookie fehlen SAPISID bzw. __Secure-3PAPISID" })); } },' +
            'loginLogout: function (cbId) { window.__loginState = ""; window.__rdNative(cbId, JSON.stringify({ ok: true })); },' +
            'http: function (method, url, headersJson, body, cbId) { fetch("/proxy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: url, method: method, headers: JSON.parse(headersJson || "{}"), body: body || "" }) }).then(function (r) { return r.text(); }).then(function (t) { window.__rdNative(cbId, t); }).catch(function (e) { window.__rdNative(cbId, JSON.stringify({ status: 0, error: String(e) })); }); },' +
            'connectTv: function (code, cbId) { window.__lastTvCode = code; window.__rdNative(cbId, JSON.stringify({ ok: true })); },' +
            'connectRoomTv: function (code, cbId) { window.__lastRoomTvCode = code; window.__rdNative(cbId, JSON.stringify({ ok: true })); },' +
            'openHelper: function (cbId) { window.__helperOpened = true; window.__rdNative(cbId, JSON.stringify({ ok: true })); },' +
            'downloadHelper: function (cbId) { window.__helperOpened = true; window.__rdNative(cbId, JSON.stringify({ ok: true })); },' +
            'openTvSource: function (cbId) { window.__tvSourceOpened = true; window.__rdNative(cbId, JSON.stringify({ ok: true })); },' +
            'playback: function (j) { (window.__pb || (window.__pb = [])).push(JSON.parse(j)); },' +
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
  check('phone shows the real track length from the player response (0:20), not the media pipeline value (0:30)', (await page.textContent('#pl-dur')) === '0:20' && Math.abs(audioState.d - 30) < 1, (await page.textContent('#pl-dur')) + ' / audio.duration ' + audioState.d);
  check('stream URL points at the same-origin proxy with the resolved googlevideo URL', audioState.src.indexOf('/stream?') === 0 && audioState.src.indexOf('googlevideo.com') > 0, audioState.src.slice(0, 80));
  check('stream resolution asks for a visitor id per client and falls back to IOS_PRODUCER', state.visitorCalls.some((v) => /^VISIONOS 1\.04\|2$/.test(v)) && state.playerCalls.some((p) => /^VISIONOS 1\.04 vis$/.test(p)) && state.playerCalls.some((p) => /^IOS_PRODUCER 0\.147\.945 vis$/.test(p)), state.visitorCalls.join(',') + ' || ' + state.playerCalls.join(','));
  check('audio uses the highest AAC stream (itag 140) from the resolved url', /audio140/.test(audioState.src), audioState.src.slice(0, 140));
  check('mini player mirrors the current track', (await page.textContent('#mini-title')) === firstTitle);
  await sleep(500);
  const pb1 = await page.evaluate(() => (window.__pb || []).slice(-1)[0] || null);
  await sleep(700);
  const pb2 = await page.evaluate(() => (window.__pb || []).slice(-1)[0] || null);
  check('phone reports live playback to the background service (active, playing, position, rate, title)', !!pb1 && pb1.active === true && pb1.playing === true && pb1.pos > 0.2 && pb1.rate === 1 && pb1.title === firstTitle && !!pb2 && pb2.pos > pb1.pos, JSON.stringify([pb1, pb2]));
  await page.screenshot({ path: path.join(SCREENS, 'phone-player.png') });

  // lyrics sheet: time-synced lines, active line highlighted and centered, tap to seek
  await page.click('#player [data-act="lyrics"]');
  await page.waitForSelector('#sheet-lyrics.on .lyr-line', { timeout: 10000 });
  const lyrCount = await page.$$eval('#sheet-lyrics .lyr-line', (els) => els.length);
  const lyrText = await page.textContent('#sheet-lyrics');
  check('lyrics sheet shows time-synced lines from YouTube Music', lyrCount >= 30 && lyrText.indexOf("Don't cry, snowman") >= 0, 'lines ' + lyrCount);
  check('lyrics sheet names the source (LyricFind)', (await page.textContent('#sheet-lyrics .lyr-src')) === 'Quelle: LyricFind');
  await page.evaluate(() => { const a = document.getElementById('audio'); a.pause(); a.currentTime = 0.2; });
  await sleep(250);
  const pbPaused = await page.evaluate(() => (window.__pb || []).slice(-1)[0] || null);
  check('phone tells the service when playback pauses (still active, not playing)', !!pbPaused && pbPaused.active === true && pbPaused.playing === false, JSON.stringify(pbPaused));
  await page.waitForFunction(() => { const on = document.querySelector('#lyr-list .lyr-line.on'); return !!on && on.className.indexOf('instr') >= 0; }, null, { timeout: 5000 });
  check('instrumental intro is shown as three pulsing dots', (await page.$$eval('#lyr-list .lyr-line.instr .lyr-dots i', (els) => els.length)) === 3);
  await sleep(300);
  const off0 = await page.getAttribute('#lyr-track', 'data-off');
  await page.evaluate(() => { document.getElementById('audio').currentTime = 6.8; });
  await page.waitForFunction(() => { const on = document.querySelector('#lyr-list .lyr-line.on'); return !!on && on.textContent.indexOf("Don't cry, snowman") >= 0; }, null, { timeout: 5000 });
  await sleep(550);
  const hl = await page.evaluate(() => {
    const on = document.querySelector('#lyr-list .lyr-line.on');
    const off = document.querySelector('#lyr-list .lyr-line:not(.on)');
    const wrap = document.getElementById('lyr-wrap').getBoundingClientRect();
    const r = on.getBoundingClientRect();
    return { onWeight: parseInt(getComputedStyle(on).fontWeight, 10), offWeight: parseInt(getComputedStyle(off).fontWeight, 10), onOp: parseFloat(getComputedStyle(on).opacity), offOp: parseFloat(getComputedStyle(off).opacity), offFilter: getComputedStyle(off).filter, centerDelta: Math.abs((r.top + r.height / 2) - (wrap.top + wrap.height / 2)), was: document.querySelectorAll('#lyr-list .lyr-line.was').length, off: document.getElementById('lyr-track').getAttribute('data-off') };
  });
  check('active line is bright, bold and larger than the dimmed, blurred neighbours', hl.onWeight >= 800 && hl.offWeight < 800 && hl.onOp > 0.9 && hl.offOp < 0.5 && /blur/.test(hl.offFilter) && hl.was === 1, JSON.stringify(hl));
  check('active line is centered and the list scrolls along', hl.centerDelta < 40 && hl.off !== off0, 'delta ' + hl.centerDelta + ' off ' + off0 + ' → ' + hl.off);
  await page.screenshot({ path: path.join(SCREENS, 'phone-lyrics.png') });
  await page.evaluate(() => { document.getElementById('audio').currentTime = 0.1; });
  await page.waitForFunction(() => { const on = document.querySelector('#lyr-list .lyr-line.on'); return !!on && on.className.indexOf('instr') >= 0; }, null, { timeout: 5000 });
  await page.click('#lyr-list .lyr-line[data-lyr="1"]');
  await sleep(200);
  const jumped = await page.evaluate(() => ({ t: document.getElementById('audio').currentTime, on: (document.querySelector('#lyr-list .lyr-line.on') || {}).textContent || '' }));
  check('tapping a line jumps the song to its start time', jumped.t >= 6.2 && jumped.t <= 6.6 && jumped.on.indexOf("Don't cry, snowman") >= 0, JSON.stringify(jumped));
  await page.click('#sheet-lyrics [data-act="close-sheet"]');
  await sleep(200);
  check('closing lyrics returns to the player', (await page.$('#sheet-lyrics.on')) === null && (await page.$('#player.on')) !== null);

  // LRCLIB fallback: YouTube offers no lyrics at all → timed lines come from LRCLIB /api/get
  state.lyricsNone = true;
  await page.click('#player [data-act="next"]');
  await page.waitForFunction((prev) => document.getElementById('pl-title').textContent !== prev && document.getElementById('mini').className.indexOf('playing') >= 0 && document.getElementById('pl-hint').textContent === '', firstTitle, { timeout: 15000 });
  await page.click('#player [data-act="lyrics"]');
  await page.waitForSelector('#sheet-lyrics.on .lyr-line', { timeout: 10000 });
  const lrcLines = await page.$$eval('#sheet-lyrics .lyr-line', (els) => els.map((e) => e.textContent));
  check('without any YouTube lyrics the sheet falls back to timed LRCLIB lines', lrcLines.length === 3 && lrcLines[0].indexOf('LRCLIB Zeile eins') >= 0 && (await page.textContent('#sheet-lyrics .lyr-src')) === 'Quelle: LRCLIB' && state.lrclibCalls >= 1, JSON.stringify({ lines: lrcLines, calls: state.lrclibCalls }));
  state.lyricsNone = false;
  await page.click('#sheet-lyrics [data-act="close-sheet"]');
  await sleep(200);
  check('closing the LRCLIB lyrics returns to the player', (await page.$('#sheet-lyrics.on')) === null && (await page.$('#player.on')) !== null);

  // (phone -> TV hand-off and the two-way TV link are checked in the "TV sync" section below)

  // next (timed lyrics switched off in the mock: the sheet must fall back to plain text)
  state.lyricsTimedOff = true;
  await page.click('#player [data-act="next"]');
  await page.waitForFunction((prev) => document.getElementById('pl-title').textContent !== prev && document.getElementById('mini').className.indexOf('playing') >= 0 && document.getElementById('pl-hint').textContent === '', firstTitle, { timeout: 15000 });
  const secondTitle = await page.textContent('#pl-title');
  check('next plays the following track', secondTitle !== firstTitle, secondTitle);
  await page.click('#player [data-act="lyrics"]');
  await page.waitForSelector('#sheet-lyrics.on .lyr-text', { timeout: 10000 });
  const plainLyr = await page.textContent('#sheet-lyrics');
  check('without timed lines the sheet falls back to plain text and says so', plainLyr.indexOf("Don't cry, snowman") >= 0 && plainLyr.indexOf('keine Zeitmarken') >= 0 && (await page.textContent('#sheet-lyrics .lyr-src')) === 'Quelle: LyricFind' && (await page.$$eval('#sheet-lyrics .lyr-line', (els) => els.length)) === 0, plainLyr.slice(0, 90));
  state.lyricsTimedOff = false;
  await page.click('#sheet-lyrics [data-act="close-sheet"]');
  await sleep(200);
  check('closing the plain-text lyrics returns to the player', (await page.$('#sheet-lyrics.on')) === null && (await page.$('#player.on')) !== null);

  // queue
  await page.click('#player [data-act="queue"]');
  await page.waitForSelector('#sheet-queue.on .q-item', { timeout: 5000 });
  check('queue lists all 99 tracks and marks the current one', (await page.$$eval('#sheet-queue .q-item', (els) => els.length)) === 99 && (await page.$$eval('#sheet-queue .q-item.now', (els) => els.length)) === 1);
  await sleep(350);
  await page.screenshot({ path: path.join(SCREENS, 'phone-queue.png') });
  await page.click('#sheet-queue .q-item[data-it="3"]');
  await page.waitForFunction((prev) => document.getElementById('pl-title').textContent !== prev && document.getElementById('mini').className.indexOf('playing') >= 0 && document.getElementById('pl-hint').textContent === '', secondTitle, { timeout: 15000 });
  const thirdTitle = await page.textContent('#pl-title');
  check('picking a queue row jumps to that track', thirdTitle !== secondTitle, thirdTitle);

  // queue tools: move up/down, play next, recent history
  const qTitles = () => page.$$eval('#queue-body .q-item .row-title', (els) => els.slice(0, 6).map((e) => e.textContent));
  const q0 = await qTitles();
  await page.click('#queue-body [data-act="q-down"][data-it="0"]');
  const q1 = await qTitles();
  check('queue rows move down', q1[0] === q0[1] && q1[1] === q0[0], q0.slice(0, 2).join(' | ') + ' → ' + q1.slice(0, 2).join(' | '));
  await page.click('#queue-body [data-act="q-up"][data-it="1"]');
  const q2 = await qTitles();
  check('queue rows move up again', JSON.stringify(q2) === JSON.stringify(q0), q2.slice(0, 3).join(' | '));
  await page.click('#queue-body [data-act="q-nextmove"][data-it="5"]');
  await sleep(120);
  const q3 = await qTitles();
  check('„Als Nächstes“ moves a track right behind the current one', q3[4] === q0[5] && q3[3] === q0[3] && q3[5] === q0[4] && (await page.textContent('#toast')).indexOf('Als Nächstes') >= 0, q3.slice(0, 6).join(' | '));
  await page.click('#queue-body [data-act="q-down"][data-it="4"]');
  const q4 = await qTitles();
  check('queue order can be restored after play-next', JSON.stringify(q4) === JSON.stringify(q0), q4.slice(0, 5).join(' | '));
  check('queue sheet also lists the recent history', (await page.textContent('#queue-body .q-sep')) === 'Zuletzt gespielt' && (await page.$$eval('#queue-body .q-hist-row', (els) => els.length)) >= 3);
  await sleep(300);
  await page.screenshot({ path: path.join(SCREENS, 'phone-queue-tools.png') });
  await page.click('#sheet-queue [data-act="close-sheet"]');
  await sleep(200);
  check('closing the queue returns to the player', (await page.$('#sheet-queue.on')) === null && (await page.$('#player.on')) !== null);
  await page.click('#player [data-act="close-player"]');
  await sleep(200);
  check('closing the player keeps the music in the mini player', (await page.$('#player.on')) === null && (await page.textContent('#mini-title')) === thirdTitle);
  check('music still plays after closing the player', (await page.evaluate(() => !document.getElementById('audio').paused)) === true);
  await sleep(500);
  const pbBg = await page.evaluate(() => (window.__pb || []).slice(-1)[0] || null);
  check('background report stays active while the player is closed', !!pbBg && pbBg.active === true && pbBg.playing === true && pbBg.pos > 0, JSON.stringify(pbBg));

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

  // search: suggestions, filters, recent searches
  await page.click('.tab[data-tab="search"]');
  await page.fill('#search-input', 'snow');
  await page.waitForSelector('#search-suggest .suggest-item', { timeout: 5000 });
  const sugg = await page.$$eval('#search-suggest .suggest-item span', (els) => els.map((e) => e.textContent));
  check('typing shows autocomplete suggestions from YouTube Music', sugg.indexOf('snowman') >= 0 && sugg.indexOf('snowman sia') >= 0, sugg.join(' | '));
  await sleep(250);
  await page.screenshot({ path: path.join(SCREENS, 'phone-search-suggest.png') });
  await page.click('#search-suggest .suggest-item:has-text("snowman sia")');
  await page.waitForSelector('#search-results .card', { timeout: 10000 });
  await page.waitForSelector('#search-results .rows .row', { timeout: 10000 });
  check('choosing a suggestion fills the input, closes the list and searches', (await page.inputValue('#search-input')) === 'snowman sia' && (await page.$eval('#search-suggest', (e) => e.style.display)) === 'none');
  check('search shows "Top-Treffer" card Daft Punk', (await page.textContent('#search-results .card-title')) === 'Daft Punk');
  check('search shows one merged list of 32 results', (await page.$$eval('#search-results .rows .row', (els) => els.length)) === 32);
  const filterLabels = await page.$$eval('#search-filters .segbtn', (els) => els.map((e) => e.textContent));
  check('search offers filter chips (Alle, Titel, Alben, Interpreten, Playlists, Videos)', JSON.stringify(filterLabels) === JSON.stringify(['Alle', 'Titel', 'Alben', 'Interpreten', 'Playlists', 'Videos']), filterLabels.join(', '));
  await sleep(300);
  await page.screenshot({ path: path.join(SCREENS, 'phone-search.png') });
  await page.click('#search-filters [data-act="search-filter"][data-val="songs"]');
  await page.waitForFunction(() => { const b = document.querySelector('#search-filters .segbtn.on'); return !!b && b.textContent === 'Titel' && !document.querySelector('#search-results .card') && document.querySelectorAll('#search-results .rows .row').length > 0; }, null, { timeout: 10000 });
  const songRows = await page.$$eval('#search-results .rows .row', (els) => els.length);
  const lastSearch = state.searchCalls[state.searchCalls.length - 1];
  check('filter „Titel“ asks YouTube Music for songs only', songRows === 20 && lastSearch.params === 'EgWKAQIIAWoKEAkQBRAKEAMQBA==' && lastSearch.query === 'snowman sia', songRows + ' / ' + JSON.stringify(lastSearch));
  await page.click('#search-filters [data-act="search-filter"][data-val="videos"]');
  await sleep(300);
  check('filter „Videos“ sends the video params', state.searchCalls[state.searchCalls.length - 1].params === 'EgWKAQIQAQ==' && (await page.$$eval('#search-results .rows .row', (els) => els.length)) > 0, JSON.stringify(state.searchCalls[state.searchCalls.length - 1]));
  await page.click('#search-filters [data-act="search-filter"][data-val="all"]');
  await page.waitForFunction(() => document.querySelectorAll('#search-results .rows .row').length === 32 && !!document.querySelector('#search-results .card'), null, { timeout: 10000 });
  check('filter „Alle“ brings back the mixed results', (await page.$$eval('#search-results .rows .row', (els) => els.length)) === 32);
  await page.fill('#search-input', '');
  await page.waitForSelector('#search-recent .chip', { timeout: 5000 });
  const recent = await page.$$eval('#search-recent .chip', (els) => els.map((e) => e.textContent));
  check('clearing the input shows „Zuletzt gesucht“', recent[0] === 'snowman sia', recent.join(' | '));
  await page.fill('#search-input', 'daft punk');
  await page.click('[data-act="search-go"]');
  await page.waitForSelector('#search-results .card', { timeout: 10000 });
  await page.waitForSelector('#search-results .rows .row', { timeout: 10000 });
  check('a second search is remembered for next time', await page.evaluate(() => JSON.parse(localStorage.getItem('rdm.recentSearch') || '[]').join('|')) === 'daft punk|snowman sia');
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

  // account: login with YouTube Music → personal library
  await page.click('#topbar [data-act="account"]');
  await page.waitForSelector('#sheet-account.on .tv-card', { timeout: 5000 });
  const accText = await page.textContent('#account-body');
  check('account sheet offers YouTube Music login and cookie fallback', accText.indexOf('Mit YouTube Music anmelden') >= 0 && accText.indexOf('Cookie einfügen') >= 0);
  check('top bar carries a Konto button', (await page.$('#topbar [data-act="account"]')) !== null);
  await sleep(300);
  await page.screenshot({ path: path.join(SCREENS, 'phone-account.png') });
  await page.click('#account-body [data-act="account-paste-toggle"]');
  await page.waitForSelector('#acct-cookie', { timeout: 3000 });
  await page.fill('#acct-cookie', 'foo=bar');
  await page.click('#account-body [data-act="account-paste-save"]');
  await sleep(120);
  check('cookie fallback rejects input without SAPISID', (await page.textContent('#acct-status')).indexOf('fehlen SAPISID') >= 0);
  await page.click('#account-body [data-act="account-login"]');
  await page.waitForSelector('#account-body .acct-card.on', { timeout: 5000 });
  check('login via bridge signs the account in and shows the name', (await page.textContent('#account-body .acct-name')) === 'Test Konto' && (await page.evaluate(() => window.__loginStartCalls)) === 1);
  await page.click('#sheet-account [data-act="close-sheet"]');
  await sleep(200);
  await page.click('.tab[data-tab="library"]');
  await page.waitForFunction(() => { const t = document.querySelectorAll('#scr-library .shelf-title'); return Array.prototype.some.call(t, (e) => e.textContent === 'Gelikte Titel'); }, null, { timeout: 10000 });
  await page.waitForSelector('#scr-library .rows .row', { timeout: 10000 });
  const libTitles = await page.$$eval('#scr-library .shelf-title', (els) => els.map((e) => e.textContent));
  check('signed-in library lists personal feeds (songs, playlists, albums, artists)', ['Gelikte Titel', 'Playlists', 'Alben', 'Interpreten'].every((x) => libTitles.indexOf(x) >= 0), libTitles.join(' | '));
  check('personal feed asked YouTube Music for the liked songs', (state.browseCalls || []).indexOf('FEmusic_liked_videos') >= 0);
  await sleep(350);
  await page.screenshot({ path: path.join(SCREENS, 'phone-library-login.png') });
  await page.click('.tab[data-tab="home"]');
  await page.waitForSelector('#scr-home.on .shelf .card', { timeout: 10000 });
  check('home greets the signed-in account', (await page.textContent('#scr-home .hero-date')).indexOf('Angemeldet als Test Konto') >= 0);

  // „Kein Interesse“ hides a home shelf
  await page.click('#scr-home .shelf-hide[data-title="Musik für die Weihnachtszeit"]');
  await page.waitForFunction(() => document.querySelectorAll('#scr-home .shelf').length === 1 && document.querySelector('#scr-home .shelf-title').textContent === 'Song-Mixe', null, { timeout: 5000 });
  check('„Kein Interesse“ hides a home shelf', JSON.stringify(await page.$$eval('#scr-home .shelf-title', (els) => els.map((e) => e.textContent))) === JSON.stringify(['Song-Mixe']));

  // design & settings: 28 groups in 9 sections
  await page.click('#topbar [data-act="design"]');
  await page.waitForSelector('#sheet-design.on .opt-group', { timeout: 5000 });
  check('design sheet offers 28 option groups in 9 sections', (await page.$$eval('#design-body .opt-group', (els) => els.length)) === 28 && (await page.$$eval('#design-body .opt-section', (els) => els.length)) === 9);
  const designCases = [['bg', 'rose'], ['accent', 'pink'], ['glass', 'strong'], ['radius', 'round'], ['typeface', 'serif'], ['font', 'l'], ['density', 'compact'], ['artSize', 'l'], ['cover', 'xl'], ['coverShape', 'round'], ['glow', 'strong'], ['playerBg', 'solid'], ['line', 'thick'], ['eq', 'off'], ['greet', 'off'], ['clock', 'off'], ['date', 'off'], ['motion', 'off'], ['tvDim', 'off'], ['qualityWifi', 'low'], ['qualityMobile', 'low'], ['speed', '1.25'], ['xfade', '3'], ['autoplay', 'off'], ['sleep', '30'], ['eqPreset', 'bass'], ['norm', 'on'], ['privacy', 'on']];
  for (const [g, v] of designCases) {
    await page.click('#design-body .chip[data-group="' + g + '"][data-val="' + v + '"]');
  }
  const cls = await page.evaluate(() => document.body.className);
  check('all 18 look options apply live as body classes', ['bg-rose', 'acc-pink', 'gl-strong', 'rad-round', 'tf-serif', 'fs-l', 'den-compact', 'as-l', 'cv-xl', 'cs-round', 'gw-strong', 'pb-solid', 'sl-thick', 'eq-off', 'gr-off', 'clk-off', 'dt-off', 'mot-off'].every((c) => cls.indexOf(c) >= 0), cls);
  check('playback options apply live (speed 1.25×, sleep timer armed)', (await page.evaluate(() => document.getElementById('audio').playbackRate)) === 1.25 && (await page.evaluate(() => document.querySelector('#design-body .chip.on[data-group="sleep"]').getAttribute('data-val'))) === '30');
  check('new audio, queue and privacy options are stored (WLAN low, mobile low, crossfade 3 s, EQ bass, normalisation on, autoplay off, private on, TV dim off)', await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('rdm.settings') || '{}');
    return s.qualityWifi === 'low' && s.qualityMobile === 'low' && s.xfade === '3' && s.eqPreset === 'bass' && s.norm === 'on' && s.autoplay === 'off' && s.privacy === 'on' && s.tvDim === 'off' && s.quality === undefined;
  }));
  await sleep(350);
  await page.screenshot({ path: path.join(SCREENS, 'phone-design.png') });
  await page.reload();
  await page.waitForSelector('#scr-home.on .shelf .card', { timeout: 15000 });
  const cls2 = await page.evaluate(() => document.body.className);
  check('design choices survive an app restart (localStorage)', ['bg-rose', 'acc-pink', 'rad-round', 'tf-serif', 'as-l', 'pb-solid', 'gw-strong', 'mot-off'].every((c) => cls2.indexOf(c) >= 0), cls2);
  await page.click('#topbar [data-act="design"]');
  await page.waitForSelector('#sheet-design.on .opt-reset', { timeout: 5000 });
  check('greeting, clock and subtitle stay hidden after restart', (await page.$$eval('#scr-home .hero-hi', (e) => e.length)) === 0 && (await page.$eval('#scr-home .hero-clock', (e) => getComputedStyle(e).display)) === 'none' && (await page.$$eval('#scr-home .hero-date', (e) => e.length)) === 0);
  check('hidden home shelf stays hidden after restart', JSON.stringify(await page.$$eval('#scr-home .shelf-title', (els) => els.map((e) => e.textContent))) === JSON.stringify(['Song-Mixe']), (await page.$$eval('#scr-home .shelf-title', (els) => els.map((e) => e.textContent))).join(' | '));
  check('sleep timer is not restored after a restart', (await page.evaluate(() => document.querySelector('#design-body .chip.on[data-group="sleep"]').getAttribute('data-val'))) === 'off');
  await page.click('#sheet-design [data-act="close-sheet"]');
  await sleep(350);
  await page.screenshot({ path: path.join(SCREENS, 'phone-home-rose.png') });
  await page.click('#topbar [data-act="design"]');
  await page.waitForSelector('#sheet-design.on .opt-reset', { timeout: 5000 });
  await page.click('#design-body .opt-reset');
  const cls3 = await page.evaluate(() => document.body.className);
  check('reset restores all look defaults', ['bg-aurora', 'acc-mint', 'rad-soft', 'gl-medium', 'fs-m', 'cv-l', 'mot-on', 'clk-on', 'tf-sans', 'den-normal', 'as-m', 'cs-soft', 'pb-blur', 'gw-medium', 'sl-medium', 'eq-on', 'dt-on', 'gr-on'].every((c) => cls3.indexOf(c) >= 0) && (await page.$$eval('#design-body .chip.on', (e) => e.length)) === 28, cls3);
  check('reset restores normal playback speed', (await page.evaluate(() => document.getElementById('audio').playbackRate)) === 1);
  check('reset restores the new audio, queue and privacy defaults', await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('rdm.settings') || '{}');
    return s.qualityWifi === 'high' && s.qualityMobile === 'balanced' && s.xfade === 'off' && s.eqPreset === 'off' && s.norm === 'off' && s.autoplay === 'on' && s.privacy === 'off' && s.tvDim === 'on';
  }));

  // private listening: play one home song, then switch privacy on and skip a track
  await page.click('#sheet-design [data-act="close-sheet"]');
  await sleep(200);
  await page.click('#scr-home .shelf-row .card');
  await page.waitForSelector('#player.on', { timeout: 5000 });
  await page.waitForFunction(() => document.getElementById('mini').className.indexOf('playing') >= 0 && document.getElementById('pl-hint').textContent === '', null, { timeout: 15000 });
  const histBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('rdm.history') || '[]').length);
  await page.click('#player [data-act="close-player"]');
  await sleep(200);
  await page.click('#topbar [data-act="design"]');
  await page.waitForSelector('#sheet-design.on .opt-group', { timeout: 5000 });
  await page.click('#design-body .chip[data-group="privacy"][data-val="on"]');
  await page.click('#sheet-design [data-act="close-sheet"]');
  await sleep(200);
  await page.click('#mini .mini-meta');
  await page.waitForSelector('#player.on', { timeout: 5000 });
  const privPrev = await page.textContent('#pl-title');
  await page.click('#player [data-act="next"]');
  await page.waitForFunction((p) => { const t = document.getElementById('pl-title').textContent; return p !== '–' && t !== p && document.getElementById('mini').className.indexOf('playing') >= 0 && document.getElementById('pl-hint').textContent === ''; }, privPrev, { timeout: 15000 });
  await sleep(250);
  const histAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('rdm.history') || '[]').length);
  check('„Privat hören“ leaves the history untouched', histAfter === histBefore && histBefore >= 1, histBefore + ' → ' + histAfter);
  await page.click('#player [data-act="close-player"]');
  await sleep(200);
  await page.click('#topbar [data-act="design"]');
  await page.waitForSelector('#sheet-design.on .opt-group', { timeout: 5000 });
  await page.click('#design-body .chip[data-group="privacy"][data-val="off"]');
  await page.waitForSelector('#design-body [data-act="home-unhide"]', { timeout: 3000 });
  await page.click('#design-body [data-act="home-unhide"]');
  await sleep(200);
  check('hidden home shelves can be shown again from the design sheet', JSON.stringify(await page.$$eval('#scr-home .shelf-title', (els) => els.map((e) => e.textContent))) === JSON.stringify(['Musik für die Weihnachtszeit', 'Song-Mixe']));

  // RoomDeck TV link: phone pushes now-playing state + timed lyrics to /tvnow and runs remote commands from /tvnowcmd
  const tvNowObj = () => { try { return JSON.parse(state.tvNow || '{}'); } catch (e) { return {}; } };
  const waitTv = async (cond, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 8000)) { if (cond(tvNowObj())) return true; await sleep(120); } return false; };
  const readyTv = await waitTv((j) => !!(j.item && j.item.videoId && j.lyricsState === 'ready' && j.lyrics && j.lyrics.lines && j.lyrics.lines.length >= 30 && typeof j.pos === 'number'), 15000);
  const tvA0 = tvNowObj();
  check('phone pushes now-playing state with timed lyrics to /tvnow', readyTv && !!(tvA0.item && tvA0.item.videoId && tvA0.item.title && tvA0.dur > 0 && tvA0.lyricsState === 'ready' && tvA0.lyrics.lines.length >= 30 && tvA0.lyrics.source === 'Quelle: LyricFind' && tvA0.lyrics.lines[1].s === 6330), JSON.stringify({ item: tvA0.item && tvA0.item.title, state: tvA0.lyricsState, lines: tvA0.lyrics && tvA0.lyrics.lines && tvA0.lyrics.lines.length, pos: tvA0.pos, dur: tvA0.dur }));
  check('lyrics are prefetched for the TV through the ANDROID_MUSIC timed endpoint', state.timedLyricsCalls >= 2, 'calls ' + state.timedLyricsCalls);
  await waitTv((j) => j.item && j.playing && typeof j.pos === 'number' && j.pos < 3, 10000);
  const tvA = tvNowObj();
  state.tvCmds.push('toggle');
  const cmdPause = await waitTv((j) => j.playing === false && j.item && j.item.videoId === tvA.item.videoId, 6000);
  check('remote command „toggle“ pauses the phone', cmdPause, JSON.stringify({ was: tvA.playing, now: tvNowObj().playing }));
  state.tvCmds.push('toggle');
  const cmdPlay = await waitTv((j) => j.playing === true && j.item && j.item.videoId === tvA.item.videoId, 6000);
  check('remote command „toggle“ resumes playback', cmdPlay, JSON.stringify({ now: tvNowObj().playing }));
  state.tvCmds.push('next');
  const cmdNext = await waitTv((j) => j.item && j.item.videoId !== tvA.item.videoId && j.playing === true, 6000);
  const tvB = tvNowObj();
  check('remote command „next“ skips to the following track on the phone', cmdNext && (await page.textContent('#mini-title')) === tvB.item.title, (tvA.item && tvA.item.title) + ' → ' + (tvB.item && tvB.item.title));
  state.tvCmds.push('stop');
  const cmdStop = await waitTv((j) => j.active === false && j.playing === false && !j.item && j.pos === 0, 6000);
  const stoppedAudio = await page.evaluate(() => { const a = document.getElementById('audio'); return { paused: a.paused, src: a.getAttribute('src') || '' }; });
  check('remote command „stop“ unloads the track (phone goes idle, TV widgets disappear)', cmdStop && stoppedAudio.paused && !stoppedAudio.src, JSON.stringify([{ active: tvNowObj().active, playing: tvNowObj().playing, pos: tvNowObj().pos, item: tvNowObj().item }, stoppedAudio]));

  // ---------- 1.5.0: TV sync (phone <-> RoomDeck Music TV) ----------
  if (await page.$('#sheet-design.on')) { await page.click('#sheet-design [data-act="close-sheet"]'); await sleep(250); }
  state.tvCtrl.length = 0;
  state.tvState = '';
  state.tvNow = '';
  // play a song from the search results (merged shelf: 32 rows, all songs)
  await page.click('.tab[data-tab="search"]');
  await page.waitForSelector('#search-input', { timeout: 5000 });
  await page.fill('#search-input', 'daft punk');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#search-results .row', { timeout: 10000 });
  const syncSearchRows = await page.$$eval('#search-results .row', (els) => els.length);
  state.tvState = '';
  await page.click('#search-results .row');
  await page.waitForSelector('#player.on', { timeout: 5000 });
  await page.waitForFunction(() => document.getElementById('mini').className.indexOf('playing') >= 0 && document.getElementById('pl-hint').textContent === '', null, { timeout: 15000 });
  const syncTitle = await page.textContent('#pl-title');
  check('TV sync: playback restarted from the search results', syncSearchRows === 32 && syncTitle.length > 2, syncSearchRows + ' / ' + syncTitle);

  // phone -> TV: one tap on "Auf TV" sends autoplay:true, silences the phone and shows TV mode
  state.tvCtrl.length = 0;
  await page.click('#player [data-act="send-tv"]');
  await sleep(450);
  const handoff = JSON.parse(state.tvState || '{}');
  check('„Auf TV“ sends an autoplay hand-off (track, position, queue) to /tvstate', !!handoff.item && !!handoff.item.videoId && handoff.item.title === syncTitle && handoff.autoplay === true && handoff.playing === true && Array.isArray(handoff.queue) && handoff.queue.length > 1 && typeof handoff.pos === 'number' && handoff.pos >= 0, JSON.stringify({ t: handoff.item && handoff.item.title, auto: handoff.autoplay, q: handoff.queue && handoff.queue.length, pos: handoff.pos }));
  check('„Auf TV“ confirms with a toast', (await page.textContent('#toast')).indexOf('Fernseher') >= 0, await page.textContent('#toast'));
  const localAfterSend = await page.evaluate(() => { const a = document.getElementById('audio'); return { paused: a.paused, src: a.getAttribute('src') || '' }; });
  check('„Auf TV“ silences the phone (audio unloaded)', localAfterSend.paused && !localAfterSend.src, JSON.stringify(localAfterSend));
  await sleep(250);
  const pbAfterSend = await page.evaluate(() => ((window.__pb || []).slice(-1)[0]) || null);
  check('„Auf TV“ tells the background service to stop (active:false)', !!pbAfterSend && pbAfterSend.active === false, JSON.stringify(pbAfterSend));
  const miniTv = { title: await page.textContent('#mini-title'), sub: await page.textContent('#mini-sub'), cls: await page.evaluate(() => document.getElementById('mini').className) };
  check('phone shows TV mode in the mini player („Läuft auf dem Fernseher“)', miniTv.title === syncTitle && miniTv.sub.indexOf('Läuft auf dem Fernseher') >= 0 && miniTv.cls.indexOf('tv-mode') >= 0, JSON.stringify(miniTv));
  const plHead1 = await page.textContent('#pl-head');
  const plLabel1 = (await page.textContent('#pl-tv-btn .pl-btnlbl')).trim();
  check('player switches to TV mode (header, „Aufs Handy holen“ button, pending hint)', plHead1 === 'Läuft auf dem Fernseher' && plLabel1 === 'Aufs Handy holen' && (await page.textContent('#pl-hint')).indexOf('Fernseher') >= 0, JSON.stringify([plHead1, plLabel1, await page.textContent('#pl-hint')]));
  const stillAuto = JSON.parse(state.tvState || '{}');
  check('phone in TV mode does not overwrite its autoplay hand-off with a periodic /tvstate post', stillAuto.autoplay === true, String(stillAuto.autoplay));

  // simulated TV playing: the TV app posts /tvlive; the phone mirrors it
  const tvSong1 = handoff.item;
  const tvSong2 = { videoId: 'vid-zwei', title: 'Zweiter TV-Titel', sub: 'Interpret Zwei', thumb: '' };
  const tvLines = [{ t: 'TV-Zeile eins', s: 0, e: 500 }, { t: 'TV-Zeile zwei', s: 500, e: 4000 }, { t: 'TV-Zeile drei', s: 4000, e: 8000 }];
  state.fakeTv = { v: 1, active: true, playing: true, pos: 1.0, dur: 8, rate: 1, item: tvSong1, queue: [tvSong1, tvSong2], index: 0, shuffle: false, repeat: 'off', lyricsState: 'loading', lyrics: null };
  const fakeTvTick = setInterval(() => {
    if (!state.fakeTv) return;
    if (state.fakeTv.playing) state.fakeTv.pos = Math.min(state.fakeTv.dur - 0.1, state.fakeTv.pos + 0.15);
    state.fakeTv.ts = Date.now();
    state.tvLive = JSON.stringify(state.fakeTv);
    state.tvLiveAt = Date.now();
  }, 150);
  const waitLive = async (cond, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 8000)) { let j = {}; try { j = JSON.parse(state.tvLive || '{}'); } catch (e) { j = {}; } if (cond(j)) return true; await sleep(120); } return false; };
  const live1 = await waitLive((j) => j.active === true && j.item && j.item.title === syncTitle && Array.isArray(j.queue) && j.queue.length === 2, 6000);
  check('TV live state is fresh and reaches the phone (/tvlive)', live1 && state.tvLiveGets >= 1, 'gets ' + state.tvLiveGets);
  await page.waitForFunction(() => document.getElementById('mini').className.indexOf('tv-mode') >= 0 && document.getElementById('pl-hint').textContent === 'Läuft auf dem Fernseher', null, { timeout: 6000 });
  check('phone mirrors TV playback: mini bar and player show „Läuft auf dem Fernseher“', (await page.textContent('#pl-head')) === 'Läuft auf dem Fernseher' && (await page.textContent('#mini-title')) === syncTitle, await page.textContent('#pl-hint'));
  const curText = await page.textContent('#pl-cur');
  check('phone player progress follows the TV position', /^\d+:\d\d$/.test(curText) && curText !== '0:00', curText);

  // simulated TV now reports timed lyrics: the phone lyrics sheet shows them and follows the TV position
  state.fakeTv.playing = false; state.fakeTv.pos = 0.05;
  state.fakeTv.lyricsState = 'ready'; state.fakeTv.lyrics = { source: 'Quelle: LyricFind', lines: tvLines };
  await sleep(1400);
  await page.click('#player [data-act="lyrics"]');
  await page.waitForSelector('#sheet-lyrics.on .lyr-line', { timeout: 5000 });
  check('phone lyrics sheet shows the timed lines sent by the TV', (await page.$$eval('#sheet-lyrics .lyr-line', (els) => els.length)) === 3 && (await page.textContent('#sheet-lyrics')).indexOf('TV-Zeile eins') >= 0);
  await page.waitForFunction(() => { const on = document.querySelector('#lyr-list .lyr-line.on'); return !!on && on.textContent.indexOf('TV-Zeile eins') >= 0; }, null, { timeout: 5000 });
  state.fakeTv.pos = 0.9;
  await page.waitForFunction(() => { const on = document.querySelector('#lyr-list .lyr-line.on'); return !!on && on.textContent.indexOf('TV-Zeile zwei') >= 0; }, null, { timeout: 5000 });
  check('phone lyrics highlight follows the TV position (ticker, no local audio)', (await page.textContent('#sheet-lyrics .lyr-src')) === 'Quelle: LyricFind');
  await page.click('#lyr-list .lyr-line[data-lyr="2"]');
  await sleep(200);
  const seekCmd = state.tvCtrl.filter((c) => c.cmd === 'seek');
  check('tapping a lyric line sends a seek command to the TV', seekCmd.length === 1 && Math.abs(seekCmd[0].pos - 4) < 0.01, JSON.stringify(seekCmd));
  await page.click('#sheet-lyrics [data-act="close-sheet"]');
  await sleep(200);

  // RoomDeck TV widgets also mirror the TV: the phone writes the TV state + lyrics to /tvnow
  state.fakeTv.playing = true; state.fakeTv.pos = 1.2;
  await sleep(1400);
  const readyTvFromTv = await waitTv((j) => j.active === true && j.playing === true && j.item && j.item.title === syncTitle && j.lyricsState === 'ready' && j.lyrics && j.lyrics.lines && j.lyrics.lines.length === 3, 6000);
  check('RoomDeck-TV bridge gets the TV state with timed lyrics on /tvnow', readyTvFromTv, JSON.stringify({ item: tvNowObj().item && tvNowObj().item.title, ls: tvNowObj().lyricsState, active: tvNowObj().active }));

  // remote buttons in the phone player send /tvcmd to the TV
  state.tvCtrl.length = 0;
  await page.click('#player [data-act="toggle"]');
  await sleep(150);
  check('phone pause button sends {cmd:"toggle"} to the TV', state.tvCtrl.some((c) => c.cmd === 'toggle') && (await page.textContent('#pl-hint')) === 'Läuft auf dem Fernseher', JSON.stringify(state.tvCtrl));
  state.fakeTv.playing = false;
  await page.click('#player [data-act="prev"]');
  await page.click('#player [data-act="shuffle"]');
  await page.click('#player [data-act="repeat"]');
  await sleep(150);
  check('prev, shuffle and repeat are forwarded to the TV', ['prev', 'shuffle', 'repeat'].every((x) => state.tvCtrl.some((c) => c.cmd === x)), JSON.stringify(state.tvCtrl.map((c) => c.cmd)));
  await page.evaluate(() => { const s = document.getElementById('pl-seek'); s.value = 500; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(150);
  const seek2 = state.tvCtrl.filter((c) => c.cmd === 'seek');
  check('phone seek bar sends a seek command with seconds to the TV', seek2.length === 1 && Math.abs(seek2[0].pos - 4) < 0.25, JSON.stringify(seek2));

  // commands from the RoomDeck-TV widgets are forwarded to the TV while the TV is the active player
  state.tvCmds.push('next');
  const fwdDeadline = Date.now() + 5000;
  while (Date.now() < fwdDeadline && !state.tvCtrl.some((c) => c.cmd === 'next')) await sleep(150);
  check('RoomDeck-TV commands are forwarded to the TV in TV mode (/tvnowcmd -> /tvcmd)', state.tvCtrl.some((c) => c.cmd === 'next'), JSON.stringify(state.tvCtrl.map((c) => c.cmd)));

  // queue sheet in TV mode shows the TV queue; jumping sends qplay
  await page.click('#player [data-act="queue"]');
  await page.waitForSelector('#sheet-queue.on .q-item', { timeout: 5000 });
  check('queue sheet in TV mode lists the TV queue (2 titles) and marks the current one', (await page.$$eval('#sheet-queue .q-item', (els) => els.length)) === 2 && (await page.$$eval('#sheet-queue .q-item.now', (els) => els.length)) === 1);
  state.tvCtrl.length = 0;
  await page.click('#sheet-queue .q-item[data-it="1"]');
  await sleep(300);
  check('picking a TV queue row sends {cmd:"qplay"} and closes the sheet', state.tvCtrl.some((c) => c.cmd === 'qplay' && c.index === 1) && (await page.$('#sheet-queue.on')) === null, JSON.stringify(state.tvCtrl));

  // bring it back to the phone: "Aufs Handy holen" stops the TV and continues locally at the TV position
  state.fakeTv.playing = true; state.fakeTv.pos = 2.0;
  await sleep(1300);
  state.tvCtrl.length = 0;
  await page.click('#player [data-act="send-tv"]');
  await sleep(350);
  check('„Aufs Handy holen“ stops the TV and returns to local playback', state.tvCtrl.some((c) => c.cmd === 'stop') && (await page.textContent('#pl-head')) === 'Läuft gerade' && (await page.textContent('#toast')).indexOf('Läuft jetzt auf dem Handy') >= 0, JSON.stringify({ cmds: state.tvCtrl, head: await page.textContent('#pl-head'), toast: await page.textContent('#toast') }));
  await page.waitForFunction(() => document.getElementById('mini').className.indexOf('playing') >= 0 && document.getElementById('pl-hint').textContent === '', null, { timeout: 15000 });
  const pulled = await page.evaluate(() => { const a = document.getElementById('audio'); return { t: a.currentTime, paused: a.paused, src: a.getAttribute('src') || '' }; });
  check('local playback continues from the TV position through /stream', pulled.t > 0.2 && !pulled.paused && pulled.src.indexOf('/stream?') === 0, JSON.stringify(pulled));
  const labelBack = (await page.textContent('#pl-tv-btn .pl-btnlbl')).trim();
  check('player button is „Auf TV“ again after pulling the session back', labelBack === 'Auf TV', labelBack);
  clearInterval(fakeTvTick);
  state.fakeTv = null;
  state.tvLive = JSON.stringify({ v: 1, active: false, playing: false, pos: 0, dur: 0, rate: 1, item: null, queue: [], index: -1, shuffle: false, repeat: 'off', lyricsState: 'idle', lyrics: null });
  state.tvLiveAt = Date.now();
  await page.click('#player [data-act="close-player"]');
  await sleep(250);
  // reopen the design sheet for the showcase screenshots below
  await page.click('#topbar [data-act="design"]');
  await page.waitForSelector('#sheet-design.on #design-body .chip', { timeout: 5000 });

  // light theme + showcase look for the screenshots
  for (const [g, v] of [['bg', 'pearl'], ['accent', 'blue'], ['typeface', 'rund']]) {
    await page.click('#design-body .chip[data-group="' + g + '"][data-val="' + v + '"]');
  }
  await page.click('#sheet-design [data-act="close-sheet"]');
  await sleep(400);
  await page.screenshot({ path: path.join(SCREENS, 'phone-home-light.png') });
  await page.click('#topbar [data-act="design"]');
  await page.waitForSelector('#sheet-design.on .opt-reset', { timeout: 5000 });
  for (const [g, v] of [['bg', 'rose'], ['accent', 'pink'], ['typeface', 'sans'], ['radius', 'round'], ['glass', 'strong'], ['font', 'l'], ['cover', 'm'], ['motion', 'off'], ['clock', 'off']]) {
    await page.click('#design-body .chip[data-group="' + g + '"][data-val="' + v + '"]');
  }
  await page.click('#sheet-design [data-act="close-sheet"]');
  await sleep(300);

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
  const tvText2 = await page.textContent('#tv-body');
  check('TV sheet explains the certificate dialog (remove and install, Apps2Samsung setting)', tvText2.indexOf('anderes Zertifikat') >= 0 && tvText2.indexOf('Entfernen und installieren') >= 0 && tvText2.indexOf('Immer neues Zertifikat') >= 0 && tvText2.indexOf('gelöscht') >= 0);
  check('TV sheet offers the RoomDeck TV link with its own code field', (await page.$('#rdtv-code')) !== null && tvText2.indexOf('RoomDeck TV (Glas-Startbildschirm)') >= 0 && tvText2.indexOf('oben rechts') >= 0);
  await page.fill('#rdtv-code', 'ab');
  await page.click('[data-act="rdtv-connect"]');
  check('short RoomDeck TV code shows a clear hint', (await page.textContent('#rdtv-status')).indexOf('6-stelligen Code') >= 0);
  await page.fill('#rdtv-code', 'ABC234');
  await page.click('[data-act="rdtv-connect"]');
  await sleep(150);
  check('RoomDeck TV pairing sends the lowercase code to the new bridge', (await page.evaluate(() => window.__lastRoomTvCode)) === 'abc234' && (await page.textContent('#rdtv-status')).indexOf('RoomDeck TV zeigt jetzt') >= 0);
  await sleep(300);
  await page.screenshot({ path: path.join(SCREENS, 'phone-tv.png') });
  await page.click('#sheet-tv [data-act="close-sheet"]');
  check('design sheet called the native theme hook with the chosen background', (await page.evaluate(() => window.__theme)) === 'rose');

  check('no JavaScript errors on the phone flow', errs.length === 0, errs.join(' || '));
  await ctx.close();
}

async function tvFlow(browser, base, ntfyPost) {
  console.log('\n== TV (eigene TV-App, 1920×1080, Fernbedienung) ==');
  // fresh sync state for the TV run
  state.tvNow = ''; state.tvState = ''; state.tvLive = ''; state.tvLiveAt = 0; state.tvCtrl.length = 0; state.tvCmds.length = 0;
  state.timedLyricsCalls = 0; state.lyricsTimedOff = false; state.lyricsNone = false; state.lrclibCalls = 0; state.ntfy = {}; state.searchCalls = []; state.browseCalls = [];
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await stubImages(ctx, base);
  const page = await ctx.newPage();
  const errs = trackErrors(page);
  const focusInfo = () => page.evaluate(() => { const e = document.querySelector('.focused'); return e ? (e.className || '') + '|' + (e.getAttribute('data-it') || '') + '|' + (e.textContent || '').slice(0, 26) : null; });
  const tvLiveObj = () => { try { return JSON.parse(state.tvLive || '{}'); } catch (e) { return {}; } };
  const waitLive = async (cond, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 8000)) { if (cond(tvLiveObj())) return true; await sleep(120); } return false; };
  const waitCtrl = async (cond, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 5000)) { if (cond(state.tvCtrl)) return true; await sleep(120); } return false; };

  await page.goto(base + '/tv/index.html');
  await page.waitForSelector('#pair.on .pair-code', { timeout: 10000 });
  const code = (await page.textContent('.pair-code')).replace(/\s+/g, '');
  check('TV starts with a 6-character pairing code', /^[A-Z2-9]{6}$/.test(code), code);
  check('TV stage is a 1920×1080 canvas scaled to the viewport', (await page.evaluate(() => { const s = document.getElementById('stage'); const r = s.getBoundingClientRect(); return Math.round(r.width) + 'x' + Math.round(r.height); })) === '1920x1080');
  check('pairing screen is in TV mode (its own overlay, no phone tab bar)', (await page.$('#pair.on')) !== null && (await page.$('#btn-tv')) === null);
  await sleep(400);
  await page.screenshot({ path: path.join(SCREENS, 'tv-pair.png') });

  // phone publishes the LAN base address to the ntfy topic of the code
  ntfyPost('rdm-tv-' + code.toLowerCase(), 'RDMUSIC ' + base + ' ' + TOKEN);
  await page.waitForSelector('#scr-home.on .shelf .card', { timeout: 20000 });
  check('TV pairs through ntfy + /ping and shows the home shelves', JSON.stringify(await page.$$eval('#scr-home .shelf-title', (els) => els.map((e) => e.textContent))) === JSON.stringify(['Musik für die Weihnachtszeit', 'Song-Mixe']));
  check('pairing overlay is gone and the account name from the phone is shown', (await page.$('#pair.on')) === null && (await page.textContent('#acct')) === 'Test Konto', await page.textContent('#acct'));
  await page.waitForFunction(() => !document.querySelector('.toast.on'), null, { timeout: 8000 });
  await sleep(250);
  await page.screenshot({ path: path.join(SCREENS, 'tv-home.png') });

  // remote focus navigation
  const f0 = await focusInfo();
  check('first card gets remote focus after loading', !!f0 && f0.indexOf('card') >= 0, String(f0));
  await page.keyboard.press('ArrowRight');
  const f1 = await focusInfo();
  check('ArrowRight moves the focus ring', !!f1 && f1 !== f0, String(f0) + ' → ' + String(f1));
  await page.keyboard.press('ArrowLeft');
  const f2 = await focusInfo();
  check('ArrowLeft moves it back', f2 === f0, String(f2));
  await page.keyboard.press('ArrowDown');
  const f3 = await focusInfo();
  check('ArrowDown jumps to another row', !!f3 && f3 !== f0, String(f3));
  await page.keyboard.press('ArrowUp');
  const f4 = await focusInfo();
  check('ArrowUp returns to the first shelf', f4 === f0, String(f4));

  // Enter on the focused card opens a collection, Back returns
  await page.keyboard.press('Enter');
  await page.waitForSelector('#scr-collection.on .col-actions .pillbtn', { timeout: 10000 });
  await page.waitForFunction(() => { const e = document.querySelector('#scr-collection .col-title'); return !!e && e.textContent === 'Top 100 Live-Performances – USA'; }, null, { timeout: 10000 });
  check('OK opens the focused card as a collection', (await page.textContent('#scr-collection .col-title')) === 'Top 100 Live-Performances – USA');
  check('collection lists 99 tracks on the TV', (await page.$$eval('#scr-collection .rows .row', (els) => els.length)) === 99);
  await sleep(450);
  await page.screenshot({ path: path.join(SCREENS, 'tv-collection.png') });
  await page.keyboard.press('Backspace');
  await page.waitForSelector('#scr-home.on', { timeout: 5000 });
  check('Back returns from the collection to the home screen', (await page.$('#scr-collection.on')) === null);

  // phone is playing (no autoplay flag): the TV shows the "Läuft auf dem Handy" bar with OK: übernehmen
  const bannerItem = { videoId: 'vid-banner', title: 'Banner-Titel', sub: 'Banner-Interpret', thumb: 'https://i.ytimg.com/vi/vid-banner/hq.jpg' };
  state.tvState = JSON.stringify({ ts: 1000, item: bannerItem, index: 0, queue: [bannerItem, { videoId: 'vid-b2', title: 'Banner Zwei', sub: 'Interpret', thumb: 'https://i.ytimg.com/vi/vid-b2/hq.jpg' }], shuffle: false, repeat: 'off', pos: 0, playing: true, autoplay: false });
  await page.waitForSelector('#nowbar .nb-take', { timeout: 6000 });
  const barText = await page.textContent('#nowbar');
  check('TV shows the „Läuft auf dem Handy“ bar with OK: übernehmen from /tvstate', barText.indexOf('Läuft auf dem Handy') >= 0 && barText.indexOf('Banner-Titel') >= 0 && barText.indexOf('OK: übernehmen') >= 0, barText.slice(0, 90));
  await sleep(350);
  await page.screenshot({ path: path.join(SCREENS, 'tv-handoff.png') });
  await page.click('#nowbar [data-act="tv-takeover"]');
  await page.waitForSelector('#player.on', { timeout: 5000 });
  await page.waitForFunction(() => { const a = document.getElementById('audio'); return !!a.src && a.currentTime > 0.25 && !a.paused; }, null, { timeout: 15000 });
  check('OK takes over the phone session (title, playing)', (await page.textContent('#pl-title')) === 'Banner-Titel' && (await page.textContent('#pl-sub')) === 'Banner-Interpret' && (await page.evaluate(() => !document.getElementById('audio').paused)));
  await page.keyboard.press('Backspace');
  await sleep(350);
  check('Back closes the player and returns to the home screen', (await page.$('#player.on')) === null && (await page.$('#scr-home.on')) !== null);

  // phone -> TV one tap: fresh /tvstate with autoplay:true is adopted automatically (no OK on the TV)
  const autoQueue = [
    { kind: 'song', id: 'vid-auto', videoId: 'vid-auto', title: 'Auto Titel', sub: 'Auto Interpret', thumb: 'https://i.ytimg.com/vi/vid-auto/hq.jpg' },
    { kind: 'song', id: 'vid-zwei', videoId: 'vid-zwei', title: 'Zweiter Titel', sub: 'Interpret Zwei', thumb: 'https://i.ytimg.com/vi/vid-zwei/hq.jpg' },
    { kind: 'song', id: 'vid-drei', videoId: 'vid-drei', title: 'Dritter Titel', sub: 'Interpret Drei', thumb: 'https://i.ytimg.com/vi/vid-drei/hq.jpg' }
  ];
  state.tvCtrl.length = 0;
  state.tvState = JSON.stringify({ ts: 2000, item: autoQueue[0], index: 0, queue: autoQueue, shuffle: false, repeat: 'off', pos: 1, playing: true, autoplay: true });
  await page.waitForSelector('#player.on', { timeout: 6000 });
  check('„Auf TV“ from the phone is adopted automatically without pressing OK (player opens)', (await page.textContent('#pl-title')) === 'Auto Titel');
  await page.waitForFunction(() => { const a = document.getElementById('audio'); return !!a.src && !a.paused && a.currentTime >= 1.2; }, null, { timeout: 15000 });
  const adopted = await page.evaluate(() => { const a = document.getElementById('audio'); return { t: a.currentTime, d: a.duration, paused: a.paused, src: a.getAttribute('src') || '' }; });
  check('TV plays the handed-off track from the same position through the phone stream proxy', adopted.t >= 1.2 && adopted.d > 5 && !adopted.paused && adopted.src.indexOf('/stream?') > 0, JSON.stringify(adopted));
  check('TV shows the real track length (0:20) although the media pipeline reports 30 s', (await page.textContent('#pl-dur')) === '0:20' && Math.abs(adopted.d - 30) < 1, (await page.textContent('#pl-dur')) + ' / audio.duration ' + adopted.d);
  const liveAuto = await waitLive((j) => j.active === true && j.item && j.item.title === 'Auto Titel' && j.playing === true && j.pos >= 1 && Array.isArray(j.queue) && j.queue.length === 3, 5000);
  check('TV posts its live state to the phone (/tvlive: title, playing, position, queue)', liveAuto, JSON.stringify({ t: (tvLiveObj().item || {}).title, q: (tvLiveObj().queue || []).length, playing: tvLiveObj().playing }));
  const artInfo = await page.evaluate(() => { const i = document.querySelector('#pl-art-wrap img'); return i ? { src: i.getAttribute('src'), w: Math.round(i.getBoundingClientRect().width) } : null; });
  check('TV player shows the track cover (from the handed-off item)', !!artInfo && artInfo.src.indexOf('vid-auto') >= 0 && artInfo.w > 400, JSON.stringify(artInfo));
  const btnText = await page.textContent('#pl-lyrics-btn');
  check('TV player offers a labelled „Songtext“ button', btnText.indexOf('Songtext') >= 0, btnText);
  await page.waitForFunction(() => !document.querySelector('.toast.on'), null, { timeout: 8000 });
  await sleep(250);
  await page.screenshot({ path: path.join(SCREENS, 'tv-player.png') });

  // full-screen lyrics: timed lines, active line bright/bold and centered, ticker, OK jumps, Back closes
  await page.click('#pl-lyrics-btn');
  await page.waitForSelector('#lyrics.on .lyr-line', { timeout: 10000 });
  await page.waitForFunction(() => !!document.querySelector('#lyr-list .lyr-line.on'), null, { timeout: 5000 });
  await page.evaluate(() => { const a = document.getElementById('audio'); a.pause(); a.currentTime = 6.6; });
  await page.waitForFunction(() => { const on = document.querySelector('#lyr-list .lyr-line.on'); return !!on && on.textContent.indexOf("Don't cry, snowman") >= 0; }, null, { timeout: 5000 });
  await sleep(700);
  const tvLyr = await page.evaluate(() => {
    const on = document.querySelector('#lyr-list .lyr-line.on');
    const off = document.querySelector('#lyr-list .lyr-line:not(.on)');
    const wrap = document.getElementById('lyr-wrap').getBoundingClientRect();
    const r = on.getBoundingClientRect();
    return { size: parseFloat(getComputedStyle(on).fontSize), onW: parseInt(getComputedStyle(on).fontWeight, 10), offW: parseInt(getComputedStyle(off).fontWeight, 10), onOp: parseFloat(getComputedStyle(on).opacity), offOp: parseFloat(getComputedStyle(off).opacity), centerDelta: Math.abs((r.top + r.height / 2) - (wrap.top + wrap.height / 2)), count: document.querySelectorAll('#lyr-list .lyr-line').length, text: document.getElementById('lyrics').textContent, off: document.getElementById('lyr-track').getAttribute('data-off'), active: document.getElementById('lyr-track').getAttribute('data-active') };
  });
  check('TV lyrics view is full-screen with large timed lines (60 px)', tvLyr.size >= 56 && tvLyr.count >= 30 && tvLyr.text.indexOf("Don't cry, snowman") >= 0, 'size ' + tvLyr.size + ' lines ' + tvLyr.count);
  check('active lyric line is bright and bold, neighbours dimmed and centered', tvLyr.onW >= 800 && tvLyr.offW < 800 && tvLyr.onOp > 0.9 && tvLyr.offOp < 0.5 && tvLyr.centerDelta < 70, 'center ' + tvLyr.centerDelta + ' weight ' + tvLyr.onW + '/' + tvLyr.offW + ' opacity ' + tvLyr.onOp + '/' + tvLyr.offOp);
  check('lyrics list scrolls along (data-off/active set by ticker + timeupdate)', parseInt(tvLyr.off, 10) > 0 && parseInt(tvLyr.active, 10) >= 0, 'off ' + tvLyr.off + ' active ' + tvLyr.active);
  await page.screenshot({ path: path.join(SCREENS, 'tv-lyrics.png') });
  await page.click('#lyr-list .lyr-line[data-lyr="1"]');
  await sleep(300);
  const jumped = await page.evaluate(() => ({ t: document.getElementById('audio').currentTime, on: (document.querySelector('#lyr-list .lyr-line.on') || {}).textContent || '' }));
  check('OK on a lyric line jumps the song to its start time', jumped.t >= 6.2 && jumped.t <= 6.6 && jumped.on.indexOf("Don't cry, snowman") >= 0, JSON.stringify(jumped));
  await page.keyboard.press('Backspace');
  await sleep(350);
  check('Back closes the full-screen lyrics and returns to the player', (await page.$('#lyrics.on')) === null && (await page.$('#player.on')) !== null);
  await page.click('#pl-play');
  await page.waitForFunction(() => { const a = document.getElementById('audio'); return !!a.src && !a.paused; }, null, { timeout: 5000 });
  const liveLyr = await waitLive((j) => j.active === true && j.item && j.item.title === 'Auto Titel' && j.playing === true && j.lyricsState === 'ready' && j.lyrics && j.lyrics.lines && j.lyrics.lines.length >= 30, 5000);
  check('TV reports playing again and sends the timed lyrics with its live state (for the phone and RoomDeck TV)', liveLyr, JSON.stringify({ ls: tvLiveObj().lyricsState, playing: tvLiveObj().playing, lines: tvLiveObj().lyrics && tvLiveObj().lyrics.lines && tvLiveObj().lyrics.lines.length }));

  // remote commands from the phone (/tvcmd)
  state.tvCtrl.length = 0;
  state.tvCtrl.push({ cmd: 'toggle' });
  const pausedByRemote = await waitLive((j) => j.playing === false && j.item && j.item.title === 'Auto Titel', 5000);
  check('TV executes {cmd:"toggle"} from /tvcmd (pauses)', pausedByRemote && (await page.evaluate(() => document.getElementById('audio').paused)), JSON.stringify({ playing: tvLiveObj().playing }));
  state.tvCtrl.push({ cmd: 'next' });
  const nextByRemote = await waitLive((j) => j.item && j.item.title === 'Zweiter Titel' && j.playing === true, 8000);
  check('TV executes {cmd:"next"} from /tvcmd and plays the next queue title', nextByRemote && (await page.textContent('#pl-title')) === 'Zweiter Titel', await page.textContent('#pl-title'));
  state.tvCtrl.push({ cmd: 'prev' });
  const prevByRemote = await waitLive((j) => j.item && j.item.title === 'Auto Titel', 8000);
  check('TV executes {cmd:"prev"} from /tvcmd', prevByRemote && (await page.textContent('#pl-title')) === 'Auto Titel', await page.textContent('#pl-title'));
  await page.waitForFunction(() => { const a = document.getElementById('audio'); return !!a.src && !a.paused; }, null, { timeout: 8000 });
  state.tvCtrl.push({ cmd: 'pause' });
  await sleep(1000);
  const pausedByPause = await page.evaluate(() => document.getElementById('audio').paused);
  state.tvCtrl.push({ cmd: 'play' });
  await sleep(1100);
  const playingByPlay = await page.evaluate(() => { const a = document.getElementById('audio'); return !!a.src && !a.paused; });
  check('TV executes {cmd:"pause"} and {cmd:"play"} from /tvcmd', pausedByPause && playingByPlay, JSON.stringify([pausedByPause, playingByPlay]));
  state.tvCtrl.push({ cmd: 'seek', pos: 2.5 });
  await sleep(1100);
  const seekPos = await page.evaluate(() => document.getElementById('audio').currentTime);
  check('TV executes {cmd:"seek"} from /tvcmd', seekPos >= 2.5 && seekPos < 6.5, String(seekPos));

  // queue overlay: jump and remove
  await page.click('#player [data-act="queue"]');
  await page.waitForSelector('#queue.on .qrow', { timeout: 5000 });
  const qInfo = await page.evaluate(() => ({ rows: document.querySelectorAll('#queue .qrow').length, now: document.querySelectorAll('#queue .qrow.now').length }));
  check('queue overlay lists the 3 adopted titles and marks the current one', qInfo.rows === 3 && qInfo.now === 1, JSON.stringify(qInfo));
  await sleep(350);
  await page.screenshot({ path: path.join(SCREENS, 'tv-queue.png') });
  await page.click('#queue [data-act="q-jump"][data-it="2"]');
  const qJump = await waitLive((j) => j.item && j.item.title === 'Dritter Titel', 6000);
  check('OK on a queue row jumps to that title', qJump && (await page.textContent('#pl-title')) === 'Dritter Titel', await page.textContent('#pl-title'));
  await page.click('#queue [data-act="q-remove"][data-it="2"]');
  await sleep(700);
  const qAfter = await page.evaluate(() => document.querySelectorAll('#queue .qrow').length);
  check('remove drops a title from the TV queue', qAfter === 2 && (tvLiveObj().queue || []).length === 2, 'rows ' + qAfter);
  await page.keyboard.press('Backspace');
  await sleep(300);
  check('Back closes the queue and returns to the player', (await page.$('#queue.on')) === null && (await page.$('#player.on')) !== null);
  await page.keyboard.press('Backspace');
  await sleep(350);
  check('Back closes the player on TV', (await page.$('#player.on')) === null && (await page.$('#scr-home.on')) !== null);

  // search with the system keyboard + filters
  await page.click('.tab[data-tab="search"]');
  await page.waitForSelector('#search-input', { timeout: 5000 });
  await page.click('#search-input');
  await page.type('#search-input', 'daft punk');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#search-results .rows .row', { timeout: 10000 });
  check('TV search lists 32 merged results', (await page.$$eval('#search-results .rows .row', (els) => els.length)) === 32);
  check('search offers six filter chips', (await page.$$eval('#search-filters .fchip', (els) => els.map((e) => e.textContent))).join(',') === 'Alle,Titel,Alben,Interpreten,Playlists,Videos');
  check('focus moves to the results after searching', await page.evaluate(() => !!(document.querySelector('#search-results .focused'))));
  await sleep(450);
  await page.screenshot({ path: path.join(SCREENS, 'tv-search.png') });
  await page.click('#search-filters .fchip[data-val="songs"]');
  await page.waitForFunction(() => document.querySelectorAll('#search-results .rows .row').length === 20 && (!document.querySelector('#search-results .card')), null, { timeout: 10000 });
  const lastSearch = state.searchCalls[state.searchCalls.length - 1];
  check('filter „Titel“ asks YouTube Music for songs only', lastSearch.params === 'EgWKAQIIAWoKEAkQBRAKEAMQBA==' && lastSearch.query === 'daft punk', JSON.stringify(lastSearch));
  await page.click('#search-filters .fchip[data-val="all"]');
  await page.waitForFunction(() => document.querySelectorAll('#search-results .rows .row').length === 32 && !!document.querySelector('#search-results .card'), null, { timeout: 10000 });
  check('filter „Alle“ brings back the mixed results', (await page.$$eval('#search-results .rows .row', (els) => els.length)) === 32);

  // explore
  await page.click('.tab[data-tab="explore"]');
  await page.waitForSelector('#scr-explore.on .shelf .card', { timeout: 10000 });
  const exTitles = await page.$$eval('#scr-explore .shelf-title', (els) => els.map((e) => e.textContent));
  check('explore loads the charts shelves', exTitles.length === 5 && exTitles[0] === 'Video-Charts' && exTitles[2] === 'Top-Alben', exTitles.join(' | '));
  await page.click('#scr-explore .segbtn[data-val="newrel"]');
  await page.waitForFunction(() => { const t = document.querySelector('#scr-explore .shelf-title'); return !!t && t.textContent === 'Alben & Singles' && document.querySelectorAll('#scr-explore .card').length === 25; }, null, { timeout: 10000 });
  check('new releases tab shows 24 albums/singles plus the mix card', (await page.$$eval('#scr-explore .card', (els) => els.length)) === 25);
  await page.evaluate(() => { document.getElementById('main').scrollTop = 0; });
  await sleep(450);
  await page.screenshot({ path: path.join(SCREENS, 'tv-explore.png') });

  // library: feeds from the phone account + recently played history
  await page.click('.tab[data-tab="library"]');
  await page.waitForFunction(() => { const t = document.querySelectorAll('#scr-library .shelf-title'); return Array.prototype.some.call(t, (e) => e.textContent === 'Gelikte Titel'); }, null, { timeout: 10000 });
  await page.waitForSelector('#scr-library .rows .row', { timeout: 10000 });
  const libTitles = await page.$$eval('#scr-library .shelf-title', (els) => els.map((e) => e.textContent));
  check('TV shows the phone account\'s library (feeds + history)', ['Gelikte Titel', 'Playlists', 'Alben', 'Interpreten', 'Zuletzt gehört'].every((x) => libTitles.indexOf(x) >= 0), libTitles.join(' | '));
  check('TV history lists the titles played on the TV', (await page.$$eval('#scr-library .rows .row', (els) => els.length)) >= 1);
  await sleep(450);
  await page.screenshot({ path: path.join(SCREENS, 'tv-library.png') });

  // phone playing: the TV reads /tvnow and shows "Läuft auf dem Handy"; OK takes it over at the phone position
  state.tvCtrl.push({ cmd: 'stop' });
  const stopped = await waitLive((j) => j.active === false, 5000);
  check('TV stops on {cmd:"stop"} and posts an inactive live state', stopped && (await page.evaluate(() => { const a = document.getElementById('audio'); return a.paused && !a.getAttribute('src'); })), JSON.stringify({ active: tvLiveObj().active }));
  const phoneItem = { videoId: 'vid-phone', title: 'Handy Titel', sub: 'Handy Interpret', thumb: 'https://i.ytimg.com/vi/vid-phone/hq.jpg' };
  const setPhoneNow = (pos) => { state.tvNow = JSON.stringify({ v: 1, ts: Date.now(), active: true, playing: true, pos: pos, dur: 120, rate: 1, item: phoneItem, lyricsState: 'none', lyrics: null }); };
  setPhoneNow(3);
  await page.waitForSelector('#nowbar .nb-take', { timeout: 6000 });
  const phoneBar = await page.textContent('#nowbar');
  check('TV shows what the phone is playing („Läuft auf dem Handy“ from /tvnow)', phoneBar.indexOf('Läuft auf dem Handy') >= 0 && phoneBar.indexOf('Handy Titel') >= 0, phoneBar.slice(0, 90));
  setPhoneNow(3);
  await page.click('#nowbar [data-act="tv-takeover"]');
  await page.waitForSelector('#player.on', { timeout: 5000 });
  await sleep(400);
  await page.waitForFunction(() => { const a = document.getElementById('audio'); return !!a.src && !a.paused && a.currentTime >= 2.5; }, null, { timeout: 15000 });
  const took = await page.evaluate(() => ({ title: document.getElementById('pl-title').textContent, t: document.getElementById('audio').currentTime }));
  check('OK on the phone bar takes over what the phone plays at its position', took.title === 'Handy Titel' && took.t >= 2.5 && took.t < 15, JSON.stringify(took));
  await sleep(400);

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
