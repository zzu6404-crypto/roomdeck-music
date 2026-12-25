/* RoomDeck Music – shared app (Android phone + Samsung TV). ES5 for old Tizen WebKit. */
(function () {
  'use strict';
  var RD = window.RD;
  if (!RD) return;

  var TV = !!window.RD_TV;
  var NTFY = window.RD_NTFY || 'https://ntfy.sh/';
  var HELPER_PKG = 'nl.madebypatrick.apps2samsung';
  var HELPER_APK_URL = 'https://github.com/Apps2Samsung/Apps2Samsung/releases/download/v3.3.3-beta/Apps2Samsung-v3.3.3-beta-android.apk';

  var $ = function (id) { return document.getElementById(id); };
  var body = document.body;

  var ACCENT_HEX = { mint: '#9cffd6', blue: '#8fb8ff', pink: '#ff9ecb', amber: '#ffd58a', violet: '#c7adff', red: '#ff9b8f', cyan: '#8fe8ff', lime: '#c6ff8f', orange: '#ffb27a', white: '#ffffff' };
  var cssVarsOK = null;
  /* Old Tizen TVs (2017, Chromium M47) have no CSS custom properties: the seek bar fill then
     cannot come from var(--p) / var(--accent). paintSeek keeps the modern --p path and paints an
     inline gradient only where CSS variables are missing. */
  function paintSeek(seek, pct) {
    if (!seek) return;
    if (typeof pct !== 'number' || !isFinite(pct)) pct = 0;
    if (pct < 0) pct = 0; else if (pct > 100) pct = 100;
    var v = pct + '%';
    if (seek.style.setProperty) seek.style.setProperty('--p', v); else seek.setAttribute('style', '--p:' + v);
    if (cssVarsOK === null) { try { cssVarsOK = !!(window.CSS && CSS.supports && CSS.supports('--rd', '0')); } catch (e) { cssVarsOK = false; } }
    if (cssVarsOK) return;
    var cls = ' ' + (body.className || '') + ' ';
    var am = / acc-([a-z]+) /.exec(cls);
    var accent = (am && ACCENT_HEX[am[1]]) || ACCENT_HEX.mint;
    var track = / bg-pearl /.test(cls) ? 'rgba(0, 0, 0, .18)' : 'rgba(255, 255, 255, .22)';
    seek.style.background = 'linear-gradient(to right, ' + accent + ' 0%, ' + accent + ' ' + v + ', ' + track + ' ' + v + ', ' + track + ' 100%)';
  }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function closestEl(el, sel) {
    while (el && el !== document) {
      if (el.nodeType === 1 && ((el.matches && el.matches(sel)) || (el.msMatchesSelector && el.msMatchesSelector(sel)) || (el.webkitMatchesSelector && el.webkitMatchesSelector(sel)))) return el;
      el = el.parentNode;
    }
    return null;
  }

  /* ---------- icons (inline SVG, no icon font needed) ---------- */
  var ICONS = {
    play: '<path d="M8 5.2v13.6L19 12z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M8 5v14M16 5v14" stroke-width="3.2"/>',
    prev: '<path d="M19 5.2v13.6L8.5 12z" fill="currentColor" stroke="none"/><path d="M5.5 5v14"/>',
    next: '<path d="M5 5.2v13.6L15.5 12z" fill="currentColor" stroke="none"/><path d="M18.5 5v14"/>',
    shuffle: '<path d="M3 7h3.6l10 10H21M17.5 3.5L21 7l-3.5 3.5M3 17h3.6l2.9-2.9M13.6 9.9L16.6 7H21M17.5 14.5L21 17l-3.5 3.5"/>',
    repeat: '<path d="M4 11V8.5A3.5 3.5 0 017.5 5H20M16.5 1.8L19.8 5l-3.3 3.2M20 13v2.5a3.5 3.5 0 01-3.5 3.5H4M7.5 22.2L4.2 19l3.3-3.2"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    down: '<path d="M5 9l7 7 7-7"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    up: '<path d="M5 15l7-7 7 7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    lyrics: '<path d="M4 6h16M4 10.5h12M4 15h16M4 19.5h8"/>',
    queue: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
    tv: '<rect x="3" y="4.5" width="18" height="12" rx="2.2"/><path d="M8 20.5h8M12 16.5v4"/>',
    search: '<circle cx="11" cy="11" r="6.6"/><path d="M20 20l-3.7-3.7"/>',
    note: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.6" fill="currentColor" stroke="none"/><circle cx="16.5" cy="16" r="2.6" fill="currentColor" stroke="none"/>',
    trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l.9 12.5h9.2L17.5 7M10 11v5M14 11v5"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.4"/><path d="M11 18.5h2"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20c1.3-3.6 4.2-5.4 7.5-5.4s6.2 1.8 7.5 5.4"/>'
  };
  function icon(name) {
    return '<span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg></span>';
  }
  function setIcon(node, name) {
    if (!node) return;
    node.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  }
  function paintIcons(root) {
    var nodes = (root || document).querySelectorAll('.ico[data-icon]');
    for (var i = 0; i < nodes.length; i++) {
      setIcon(nodes[i], nodes[i].getAttribute('data-icon'));
      nodes[i].removeAttribute('data-icon');
    }
  }

  /* ---------- storage ---------- */
  var LS = {
    get: function (k, d) {
      try { var v = localStorage.getItem('rdm.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; }
    },
    set: function (k, v) { try { localStorage.setItem('rdm.' + k, JSON.stringify(v)); } catch (e) { /* full */ } },
    del: function (k) { try { localStorage.removeItem('rdm.' + k); } catch (e) { /* ignore */ } }
  };

  /* ---------- design & playback settings ---------- */
  var DESIGN_DEFAULT = {
    bg: 'aurora', accent: 'mint', glass: 'medium', radius: 'soft',
    typeface: 'sans', font: 'm', density: 'normal', artSize: 'm',
    cover: 'l', coverShape: 'soft', playerBg: 'blur', glow: 'medium', line: 'medium', eq: 'on',
    motion: 'on', clock: 'on', date: 'on', greet: 'on',
    qualityWifi: 'high', qualityMobile: 'balanced', speed: '1', sleep: 'off',
    xfade: 'off', eqPreset: 'off', norm: 'off', autoplay: 'on', privacy: 'off', tvDim: 'on'
  };
  var QUALITY_OPTS = [['low', 'Datensparmodus (64 kbit/s)'], ['balanced', 'Standard (128 kbit/s)'], ['high', 'Hoch (256 kbit/s)']];
  var DESIGN = [
    { section: 'Farben & Hintergrund' },
    { key: 'bg', label: 'Hintergrund', opts: [['aurora', 'Aurora'], ['midnight', 'Mitternacht'], ['rose', 'Rosé'], ['ocean', 'Ozean'], ['ember', 'Glut'], ['graphite', 'Graphit'], ['black', 'OLED-Schwarz'], ['pearl', 'Hell']], swatch: 'bg' },
    { key: 'accent', label: 'Akzentfarbe', opts: [['mint', 'Mint'], ['blue', 'Blau'], ['pink', 'Rosa'], ['amber', 'Bernstein'], ['violet', 'Violett'], ['red', 'Koralle'], ['cyan', 'Cyan'], ['lime', 'Limette'], ['orange', 'Orange'], ['white', 'Weiß']], swatch: 'acc' },
    { key: 'glass', label: 'Glas-Stärke', opts: [['off', 'Aus'], ['light', 'Zart'], ['medium', 'Mittel'], ['strong', 'Kräftig']] },
    { section: 'Schrift & Form' },
    { key: 'typeface', label: 'Schriftart', opts: [['sans', 'Sans'], ['rund', 'Rund'], ['serif', 'Serif'], ['mono', 'Mono']] },
    { key: 'font', label: 'Schriftgröße', opts: [['s', 'Klein'], ['m', 'Normal'], ['l', 'Groß'], ['xl', 'Sehr groß']] },
    { key: 'radius', label: 'Ecken', opts: [['soft', 'Weich'], ['round', 'Rund'], ['pill', 'Sehr rund'], ['sharp', 'Kantig']] },
    { key: 'density', label: 'Abstände', opts: [['compact', 'Kompakt'], ['normal', 'Normal'], ['wide', 'Luftig']] },
    { section: 'Karten & Cover' },
    { key: 'artSize', label: 'Kartengröße', opts: [['s', 'Klein'], ['m', 'Mittel'], ['l', 'Groß']] },
    { key: 'cover', label: 'Cover-Größe im Player', opts: [['m', 'Kompakt'], ['l', 'Groß'], ['xl', 'Sehr groß']] },
    { key: 'coverShape', label: 'Cover-Form', opts: [['soft', 'Abgerundet'], ['round', 'Kreis'], ['square', 'Eckig']] },
    { key: 'glow', label: 'Cover-Schein im Player', opts: [['off', 'Aus'], ['soft', 'Zart'], ['medium', 'Mittel'], ['strong', 'Stark']] },
    { section: 'Player' },
    { key: 'playerBg', label: 'Player-Hintergrund', opts: [['blur', 'Cover verschwommen'], ['grad', 'Farbverlauf'], ['solid', 'Schlicht']] },
    { key: 'line', label: 'Fortschrittsbalken', opts: [['thin', 'Dünn'], ['medium', 'Normal'], ['thick', 'Dick']] },
    { key: 'eq', label: 'Equalizer-Balken im Mini-Player', opts: [['on', 'An'], ['off', 'Aus']] },
    { section: 'Startseite' },
    { key: 'greet', label: 'Begrüßung', opts: [['on', 'An'], ['off', 'Aus']] },
    { key: 'clock', label: 'Uhr', opts: [['on', 'An'], ['off', 'Aus']] },
    { key: 'date', label: 'Untertitel', opts: [['on', 'An'], ['off', 'Aus']] },
    { section: 'Bewegung' },
    { key: 'motion', label: 'Animationen', opts: [['on', 'An'], ['off', 'Aus']] },
    { key: 'tvDim', label: 'TV-Bildschirmschoner (Dimmen nach 45 s)', opts: [['on', 'An'], ['off', 'Aus']] },
    { section: 'Wiedergabe' },
    { key: 'qualityWifi', label: 'Qualität in WLAN & Stand', opts: QUALITY_OPTS },
    { key: 'qualityMobile', label: 'Qualität im Mobilfunk', opts: QUALITY_OPTS },
    { key: 'speed', label: 'Wiedergabegeschwindigkeit', opts: [['0.75', '0,75×'], ['1', 'Normal'], ['1.25', '1,25×'], ['1.5', '1,5×']] },
    { key: 'xfade', label: 'Überblendung (Ausblenden am Titelende, Einblenden am Start)', opts: [['off', 'Aus'], ['3', '3 Sekunden'], ['6', '6 Sekunden'], ['10', '10 Sekunden']] },
    { key: 'autoplay', label: 'Autoplay (Radio am Ende der Warteschlange)', opts: [['on', 'An'], ['off', 'Aus']] },
    { key: 'sleep', label: 'Sleep-Timer (stoppt die Wiedergabe)', opts: [['off', 'Aus'], ['15', '15 Minuten'], ['30', '30 Minuten'], ['60', '60 Minuten']] },
    { section: 'Klang & Equalizer' },
    { key: 'eqPreset', label: 'Equalizer', opts: [['off', 'Aus'], ['bass', 'Bass'], ['vocal', 'Gesang'], ['highs', 'Höhen'], ['room', 'Raum']] },
    { key: 'norm', label: 'Lautstärke-Normalisierung', opts: [['on', 'An'], ['off', 'Aus']] },
    { section: 'Privatsphäre' },
    { key: 'privacy', label: 'Privat hören (nichts im Verlauf speichern)', opts: [['off', 'Aus'], ['on', 'An']] }
  ];
  var settings = {};
  (function loadSettings() {
    var saved = LS.get('settings', null) || {};
    // 1.1.0 had a single quality setting: use it for both networks after the update.
    if (saved.quality && !saved.qualityWifi) { saved.qualityWifi = saved.quality; saved.qualityMobile = saved.quality; }
    delete saved.quality;
    for (var k in DESIGN_DEFAULT) if (Object.prototype.hasOwnProperty.call(DESIGN_DEFAULT, k)) settings[k] = saved[k] || DESIGN_DEFAULT[k];
    settings.sleep = 'off'; // a sleep timer never survives an app restart
  })();
  var DESIGN_PREFIX = { bg: 'bg', accent: 'acc', glass: 'gl', radius: 'rad', typeface: 'tf', font: 'fs', density: 'den', artSize: 'as', cover: 'cv', coverShape: 'cs', playerBg: 'pb', glow: 'gw', line: 'sl', eq: 'eq', motion: 'mot', clock: 'clk', date: 'dt', greet: 'gr' };
  function applySettings() {
    var cls = [];
    for (var k in DESIGN_PREFIX) if (Object.prototype.hasOwnProperty.call(DESIGN_PREFIX, k)) cls.push(DESIGN_PREFIX[k] + '-' + settings[k]);
    body.className = cls.join(' ') + (TV ? ' tv' : '');
    var a = $('audio');
    if (a) { try { a.playbackRate = parseFloat(settings.speed) || 1; } catch (e) { /* ignore */ } }
    applyAudioFx();
    if (TV && settings.tvDim === 'off') { body.className = body.className.replace(/\s*\btv-dim\b/g, ''); }
    if (window.AndroidMusic && typeof window.AndroidMusic.setTheme === 'function') {
      try { window.AndroidMusic.setTheme(settings.bg); } catch (e2) { /* ignore */ }
    }
  }
  function qualityLabel(v) {
    return v === 'low' ? 'Datensparmodus (64 kbit/s)' : (v === 'balanced' ? 'Standard (128 kbit/s)' : 'Hoch (256 kbit/s)');
  }
  var sleepTimer = null, sleepAt = 0;
  function setSleepTimer(val) {
    if (sleepTimer) { clearInterval(sleepTimer); sleepTimer = null; }
    settings.sleep = val || 'off';
    if (settings.sleep === 'off') return;
    var mins = parseInt(settings.sleep, 10) || 0;
    if (!mins) return;
    sleepAt = Date.now() + mins * 60000;
    toast('Sleep-Timer: ' + mins + ' Minuten');
    sleepTimer = setInterval(function () {
      if (Date.now() < sleepAt) return;
      clearInterval(sleepTimer); sleepTimer = null;
      settings.sleep = 'off';
      try { audio.pause(); } catch (e) { /* ignore */ }
      toast('Sleep-Timer beendet – Wiedergabe gestoppt');
      if (state.layer === 'design') renderDesign();
    }, 1000);
  }

  /* ---------- state ---------- */
  var state = {
    tab: 'home', screen: 'home', layer: null, queueFromPlayer: false, playLayer: false,
    base: '', key: '',
    boot: null, bootTs: LS.get('bootTs', 0),
    cache: {},
    home: { loading: false, error: '', data: null },
    explore: { tab: 'charts', loading: false, error: '', data: null },
    search: { q: '', loading: false, error: '', shelves: null, seq: 0, filter: 'all', suggest: [], suggestOpen: false, recent: LS.get('recentSearch', []) || [] },
    homeHidden: LS.get('homeHidden', []) || [],
    net: 'wifi',
    lyrics: { videoId: '', title: '', sub: '', loading: false, error: '', text: '', source: '', lines: [], timed: false, seq: 0, active: -1 },
    lyricsCache: {},
    handoff: { data: null, adoptedTs: 0, timer: null, polling: false },
    tv: { mode: false, live: null, liveAt: 0, pending: false, pendingAt: 0, ignoreUntil: 0, livePolling: false },
    handoffPubAt: 0,
    pendingSeek: null, radioBusy: false, suggestSeq: 0,
    collection: { item: null, loading: false, error: '', data: null, shelves: null, fromTab: 'home' },
    library: { feeds: {}, loading: {} },
    account: { loggedIn: false, name: '', pasteOpen: false },
    queue: [], index: -1, playing: false, resolving: false, shuffle: false, repeat: 'off', err: '', token: 0,
    shuffleHist: [], seeking: false, res: null,
    history: LS.get('history', []) || [],
    searchTimer: null
  };
  state.boot = LS.get('boot', null);
  var F = { el: null };

  function nativeBridge() { return window.AndroidMusic || null; }
  function readInfo() {
    var M = nativeBridge();
    if (!M || typeof M.info !== 'function') return null;
    try { return JSON.parse(M.info()); } catch (e) { return null; }
  }

  /* ---------- toast ---------- */
  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.className = 'toast on';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = 'toast'; }, 3200);
  }

  /* ---------- native bridge callbacks ---------- */
  var cbs = {};
  var cbSeq = 1;
  function callNative(method, args, cb) {
    var M = nativeBridge();
    if (!M || typeof M[method] !== 'function') { if (cb) cb({ ok: false, error: 'Nur in der Handy-App verfügbar' }); return false; }
    var id = cbSeq++;
    cbs[id] = cb || function () {};
    try {
      var callArgs = args.slice();
      callArgs.push(id);
      M[method].apply(M, callArgs);
    } catch (e) {
      delete cbs[id];
      if (cb) cb({ ok: false, error: 'Aufruf fehlgeschlagen' });
      return false;
    }
    return true;
  }
  window.__rdNative = function (id, jsonStr) {
    var f = cbs[id];
    delete cbs[id];
    if (!f) return;
    var res;
    try { res = JSON.parse(jsonStr); } catch (e) { res = { ok: false, error: 'Ungültige Antwort' }; }
    f(res || {});
  };

  /* ---------- network layer (native bridge on phone, /proxy on TV) ---------- */
  function proxyRequest(req, cb) {
    var method = req.method || 'POST';
    var headers = req.headers || {};
    var bodyStr = (req.body === undefined || req.body === null) ? '' : (typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
    var M = nativeBridge();
    if (M && typeof M.http === 'function') {
      callNative('http', [method, req.url, JSON.stringify(headers), bodyStr], function (res) {
        handleProxyResult(res, cb);
      });
      return;
    }
    if (TV && !state.base) { cb({ status: 0, error: 'Nicht mit dem Handy verbunden' }); return; }
    var xhr = new XMLHttpRequest();
    var url = TV ? (state.base + '/proxy?k=' + encodeURIComponent(state.key)) : (window.__RD_PROXY || '/proxy');
    try { xhr.open('POST', url, true); } catch (e) { cb({ status: 0, error: 'Ungültige Adresse' }); return; }
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.timeout = 30000;
    var done = false;
    function finish(res) { if (done) return; done = true; cb(res); }
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status >= 200 && xhr.status < 300) {
        var o;
        try { o = JSON.parse(xhr.responseText); } catch (e) { finish({ status: 0, error: 'Ungültige Antwort vom Handy' }); return; }
        handleProxyResult(o, finish);
      } else {
        finish({ status: xhr.status, error: TV ? ('Kein Kontakt zum Handy (HTTP ' + xhr.status + ')') : ('Proxy-Fehler HTTP ' + xhr.status) });
      }
    };
    xhr.ontimeout = function () { finish({ status: 0, error: 'Zeitüberschreitung – Handy und TV im gleichen WLAN?' }); };
    xhr.onerror = function () { finish({ status: 0, error: TV ? 'Kein Kontakt zum Handy – gleiches WLAN?' : 'Netzwerkfehler' }); };
    try {
      xhr.send(JSON.stringify({ url: req.url, method: method, headers: headers, body: bodyStr }));
    } catch (e2) {
      finish({ status: 0, error: 'Netzwerkfehler' });
    }
  }
  function handleProxyResult(res, cb) {
    if (!res) { cb({ status: 0, error: 'Leere Antwort' }); return; }
    if (res.error && !res.status) { cb({ status: 0, error: res.error }); return; }
    var st = res.status || 0;
    if (st < 200 || st >= 300) {
      var why = res.error || '';
      if (!why) {
        try { var j = JSON.parse(res.body); why = (j.error && (j.error.message || j.error.status)) || ''; } catch (e) { why = ''; }
      }
      cb({ status: st, error: why || ('YouTube antwortet mit Status ' + st) });
      return;
    }
    var text = res.body || '';
    if (typeof text !== 'string') { cb({ status: st, body: text }); return; }
    var trimmed = text.replace(/^\s+/, '');
    if (trimmed.charAt(0) === '<') { cb({ status: st, html: text }); return; }
    try { cb({ status: st, body: JSON.parse(text) }); } catch (e2) { cb({ status: st, error: 'Antwort konnte nicht gelesen werden' }); }
  }

  function ensureBoot(cb) {
    if (state.boot && state.boot.ver && state.bootTs && (Date.now() - state.bootTs) < 6 * 3600 * 1000) { cb(null, state.boot); return; }
    var cached = state.boot || RD.FALLBACK_BOOT;
    proxyRequest({ url: 'https://music.youtube.com/', method: 'GET', headers: { 'User-Agent': RD.WEB_UA, 'Accept': 'text/html' } }, function (res) {
      if (res.html) {
        var b = RD.parseBoot(res.html);
        state.boot = b; state.bootTs = Date.now();
        LS.set('boot', b); LS.set('bootTs', state.bootTs);
        cb(null, b);
        return;
      }
      state.boot = cached;
      cb(null, cached);
    });
  }

  function loadBrowse(browseId, force, cb) {
    if (!force && state.cache[browseId]) { cb(null, state.cache[browseId]); return; }
    ensureBoot(function (e, boot) {
      proxyRequest(RD.browseRequest(boot, browseId), function (res) {
        if (res.error) { cb(res.error, null); return; }
        var json = res.body;
        var isFeed = browseId === RD.HOME_ID || browseId === RD.EXPLORE.charts || browseId === RD.EXPLORE.newrel || browseId === RD.EXPLORE.moods;
        var data = { shelves: RD.parseShelves(json), collection: isFeed ? null : RD.parseCollection(json), ts: Date.now() };
        state.cache[browseId] = data;
        cb(null, data);
      });
    });
  }

  /* ---------- stream URL ---------- */
  function streamUrl(res) {
    var base = TV ? state.base : '';
    return base + '/stream?k=' + encodeURIComponent(state.key || '') + '&u=' + encodeURIComponent(res.url) + '&ua=' + encodeURIComponent(res.ua || '');
  }
  /* Connection type decides which quality setting is used (mobile data vs WLAN). */
  function refreshNet(cb) {
    var M = nativeBridge();
    if (TV || !M || typeof M.netType !== 'function') { state.net = 'wifi'; if (cb) cb(); return; }
    callNative('netType', [], function (res) {
      state.net = (res && res.type === 'mobile') ? 'mobile' : 'wifi';
      if (cb) cb();
    });
  }
  /* Each player client gets its own fresh visitor id first (YouTube binds stream URLs to it),
     then the player call. First client with a playable audio URL wins. */
  function resolveStream(videoId, cb) {
    refreshNet(function () {
      var quality = state.net === 'mobile' ? settings.qualityMobile : settings.qualityWifi;
      var clients = RD.PLAYER_CLIENTS;
      var i = 0;
      var lastErr = '';
      function next() {
        if (i >= clients.length) { cb(lastErr || 'Kein Stream gefunden'); return; }
        var c = clients[i++];
        proxyRequest(RD.visitorRequest(c), function (vres) {
          var vis = (!vres.error && vres.body) ? RD.parseVisitor(vres.body) : '';
          proxyRequest(RD.playerRequest(c, videoId, vis), function (res) {
            if (res.error) { lastErr = res.error; next(); return; }
            var pick = RD.pickAudio(res.body, quality);
            if (pick.error) { lastErr = pick.error; next(); return; }
            cb(null, { url: pick.url, ua: c.ua, mime: pick.mime, bitrate: pick.bitrate, client: c.name });
          });
        });
      }
      next();
    });
  }

  /* ---------- player ---------- */
  var audio = $('audio');

  /* ---------- 1.4.0: background playback + TV push (phone only) ----------
     The WebView keeps playing audio in the background while PlaybackService holds a foreground
     notification, a partial wake lock and a Wi-Fi lock. JS reports the live audio position; the
     service extrapolates it and keeps /tvnow fresh even when WebView timers are throttled. */
  var pbLast = 0;
  function playbackActive() {
    var it = currentItem();
    return !!it && !state.err && (!!state.resolving || !!audio.src);
  }
  function reportPlayback(force) {
    var M = nativeBridge();
    if (TV || !M || typeof M.playback !== 'function') return;
    var now = Date.now();
    if (!force && now - pbLast < 400) return;
    pbLast = now;
    var it = currentItem();
    var act = playbackActive();
    var dur = (isFinite(audio.duration) && audio.duration > 0) ? Math.round(audio.duration * 100) / 100 : 0;
    var msg = {
      active: act, playing: act && !audio.paused && !!audio.src,
      pos: Math.round((audio.currentTime || 0) * 100) / 100, dur: dur,
      rate: parseFloat(settings.speed) || 1,
      title: it ? it.title : '', sub: it ? (it.sub || '') : ''
    };
    try { M.playback(JSON.stringify(msg)); } catch (e) { /* ignore */ }
  }

  /* ---------- audio effects: equalizer + volume normalisation (Web Audio, phone only) ----------
     Created lazily only when an effect is switched on, so plain playback never depends on it. */
  var wa = { ctx: null, low: null, mid: null, high: null, gain: null, ok: false, tried: false };
  var EQ_PRESETS = {
    off: [0, 0, 0],
    bass: [4.5, 0, -1.5],
    vocal: [-1.5, 3.5, 1],
    highs: [0, 0.5, 5.5],
    room: [3, -1.5, 3.5]
  };
  function fxWanted() { return !TV && (settings.eqPreset !== 'off' || settings.norm === 'on'); }
  function initAudioFx() {
    if (!fxWanted() || wa.tried) return wa.ok;
    wa.tried = true;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      wa.ctx = new AC();
      var src = wa.ctx.createMediaElementSource(audio);
      wa.low = wa.ctx.createBiquadFilter(); wa.low.type = 'lowshelf'; wa.low.frequency.value = 120;
      wa.mid = wa.ctx.createBiquadFilter(); wa.mid.type = 'peaking'; wa.mid.frequency.value = 1000; wa.mid.Q.value = 0.9;
      wa.high = wa.ctx.createBiquadFilter(); wa.high.type = 'highshelf'; wa.high.frequency.value = 6000;
      wa.gain = wa.ctx.createGain();
      src.connect(wa.low); wa.low.connect(wa.mid); wa.mid.connect(wa.high); wa.high.connect(wa.gain); wa.gain.connect(wa.ctx.destination);
      wa.ok = true;
    } catch (e) { wa.ok = false; }
    return wa.ok;
  }
  function applyAudioFx() {
    if (!wa.ok) return;
    try {
      var p = EQ_PRESETS[settings.eqPreset] || EQ_PRESETS.off;
      wa.low.gain.value = p[0]; wa.mid.gain.value = p[1]; wa.high.gain.value = p[2];
      wa.gain.gain.value = settings.norm === 'on' ? 0.8 : 1;
    } catch (e) { /* ignore */ }
  }
  function resumeAudioFx() {
    if (wa.ctx && wa.ctx.state === 'suspended') { try { wa.ctx.resume(); } catch (e) { /* ignore */ } }
  }

  /* ---------- crossfade: fade out near the end of a track, fade in at the start ---------- */
  var fadeTimer = null;
  function setVolume(v) { try { audio.volume = Math.max(0, Math.min(1, v)); } catch (e) { /* ignore */ } }
  function clearFade() { if (fadeTimer) { clearTimeout(fadeTimer); fadeTimer = null; } }
  function fadeIn() {
    clearFade();
    var secs = parseInt(settings.xfade, 10) || 0;
    if (secs <= 0) { setVolume(1); return; }
    var dur = Math.min(1200, secs * 250);
    var t0 = Date.now();
    setVolume(0.05);
    function tick() {
      var p = Math.min(1, (Date.now() - t0) / dur);
      setVolume(0.05 + 0.95 * p);
      if (p < 1) fadeTimer = setTimeout(tick, 60);
      else { fadeTimer = null; setVolume(1); }
    }
    fadeTimer = setTimeout(tick, 60);
  }
  function fadeTick() {
    var secs = parseInt(settings.xfade, 10) || 0;
    if (secs <= 0 || state.seeking || state.resolving || state.repeat === 'one') return;
    var dur = audio.duration;
    if (!isFinite(dur) || dur <= 0 || audio.paused) return;
    var rem = dur - audio.currentTime;
    if (rem > 0 && rem <= secs) setVolume(rem / secs);
    else if (!fadeTimer && audio.volume < 1) setVolume(1);
  }

  function currentItem() { return (state.index >= 0 && state.index < state.queue.length) ? state.queue[state.index] : null; }

  function saveHistory(item) {
    if (settings.privacy === 'on') return; // private listening: keep the history untouched
    var h = state.history;
    for (var i = h.length - 1; i >= 0; i--) if (h[i].videoId === item.videoId) h.splice(i, 1);
    h.unshift({ kind: 'song', id: item.videoId, videoId: item.videoId, title: item.title, sub: item.sub, thumb: item.thumb, at: Date.now() });
    if (h.length > 40) h.length = 40;
    state.history = h;
    LS.set('history', h);
  }

  function playFrom(list, idx) {
    var songs = [];
    var i;
    for (i = 0; i < list.length; i++) if (list[i] && list[i].kind === 'song' && list[i].videoId) songs.push(list[i]);
    if (!songs.length) return;
    var target = list[idx];
    var start = 0;
    if (target && target.videoId) {
      for (i = 0; i < songs.length; i++) if (songs[i].videoId === target.videoId) { start = i; break; }
    }
    state.queue = songs; state.index = start; state.shuffleHist = [];
    openLayer('player');
    loadCurrent();
  }

  function jumpTo(i) {
    if (i < 0 || i >= state.queue.length) return;
    state.index = i;
    loadCurrent();
  }

  function loadCurrent() {
    var item = currentItem();
    if (!item) return;
    if (!TV && state.tv.mode) leaveTvForLocal();
    var token = ++state.token;
    state.resolving = true; state.err = ''; state.res = null;
    try { audio.pause(); } catch (e) { /* ignore */ }
    try { audio.removeAttribute('src'); audio.load(); } catch (e2) { /* ignore */ }
    saveHistory(item);
    updatePlayerUI(); updateMini();
    if (state.layer === 'queue') renderQueue();
    if (state.lyrics.videoId !== item.videoId) {
      if (state.layer === 'lyrics') loadLyricsFor(item);
      else { state.lyrics.videoId = ''; state.lyrics.lines = []; state.lyrics.text = ''; state.lyrics.active = -1; }
    }
    if (tvBridgeOn()) tvEnsureLyrics(item);
    pushTvStateSoon();
    reportPlayback(true);
    resolveStream(item.videoId, function (err, res) {
      if (token !== state.token) return;
      state.resolving = false;
      if (err) {
        state.err = 'Nicht abspielbar: ' + err;
        state.playing = false;
        updatePlayerUI(); updateMini();
        reportPlayback(true); pushTvStateSoon();
        return;
      }
      state.res = res;
      audio.src = streamUrl(res);
      try { audio.playbackRate = parseFloat(settings.speed) || 1; } catch (e5) { /* ignore */ }
      try { audio.load(); } catch (e3) { /* ignore */ }
      if (fxWanted()) { initAudioFx(); applyAudioFx(); }
      resumeAudioFx();
      fadeIn();
      var p = null;
      try { p = audio.play(); } catch (e4) { p = null; }
      if (p && typeof p['catch'] === 'function') {
        p['catch'](function (pe) {
          if (token !== state.token) return;
          state.playing = false;
          state.err = 'Ton startet nicht (' + ((pe && pe.name) || 'blockiert') + '). Tippe auf Abspielen.';
          updatePlayerUI(); updateMini();
        });
      }
    });
  }

  function togglePlay() {
    if (!TV && state.tv.mode) { tvSendCmd('toggle'); return; }
    var item = currentItem();
    if (!item) { toast('Noch kein Titel ausgewählt'); return; }
    if (state.resolving) return;
    if (!audio.src || state.err) { loadCurrent(); return; }
    if (audio.paused) {
      state.err = '';
      resumeAudioFx();
      var p = null;
      try { p = audio.play(); } catch (e) { p = null; }
      if (p && typeof p['catch'] === 'function') {
        var token = state.token;
        p['catch'](function (pe) {
          if (token !== state.token) return;
          state.playing = false;
          state.err = 'Ton startet nicht (' + ((pe && pe.name) || 'blockiert') + ').';
          updatePlayerUI(); updateMini();
        });
      }
    } else {
      audio.pause();
    }
  }

  function pickShuffleIndex() {
    var n = state.queue.length;
    if (n <= 1) return state.index;
    var r = state.index;
    var guard = 0;
    while (r === state.index && guard++ < 20) r = Math.floor(Math.random() * n);
    return r;
  }

  function nextTrack(auto) {
    if (!TV && state.tv.mode) { if (!auto) tvSendCmd('next'); return; }
    if (!state.queue.length) return;
    if (auto && state.repeat === 'one') {
      try { audio.currentTime = 0; audio.play(); } catch (e) { /* ignore */ }
      return;
    }
    if (state.shuffle) {
      state.shuffleHist.push(state.index);
      if (state.shuffleHist.length > 100) state.shuffleHist.shift();
      jumpTo(pickShuffleIndex());
      return;
    }
    var i = state.index + 1;
    if (i >= state.queue.length) {
      if (auto && state.repeat !== 'all') {
        if (settings.autoplay !== 'off' && startRadio()) return;
        stopAtEnd();
        return;
      }
      i = 0;
    }
    jumpTo(i);
  }
  function stopAtEnd() {
    state.token++;
    state.playing = false;
    try { audio.pause(); } catch (e2) { /* ignore */ }
    try { audio.removeAttribute('src'); audio.load(); } catch (e3) { /* ignore */ }
    updatePlayerUI(); updateMini();
    pushTvStateSoon();
    reportPlayback(true);
  }
  /* Remote „Stopp“ from RoomDeck TV: stop, unload the track (widgets disappear), keep the queue. */
  function stopPlayback() {
    if (!TV && state.tv.mode) { tvSendCmd('stop'); return; }
    if (!currentItem()) return;
    state.token++;
    state.resolving = false;
    state.playing = false;
    state.err = '';
    try { audio.pause(); } catch (e) { /* ignore */ }
    try { audio.removeAttribute('src'); audio.load(); } catch (e2) { /* ignore */ }
    updatePlayerUI(); updateMini(); updateProgress(); lyricsSync();
    pushTvStateSoon();
    reportPlayback(true);
  }
  /* Autoplay: append YouTube Music's radio mix for the last track of the queue. */
  function startRadio() {
    if (state.radioBusy) return false;
    var last = null;
    for (var i = state.queue.length - 1; i >= 0; i--) if (state.queue[i] && state.queue[i].videoId) { last = state.queue[i]; break; }
    if (!last) return false;
    state.radioBusy = true;
    ensureBoot(function (e, boot) {
      proxyRequest(RD.radioRequest(boot, last.videoId), function (res) {
        var items = res.error ? [] : RD.parseRadio(res.body);
        if (items.length) { finishRadio(items); return; }
        radioFallback(last, finishRadio);
      });
    });
    return true;
  }
  function radioFallback(last, cb) {
    var q = RD.clean(String(last.sub || '').replace(/\s*[•·].*$/, ''));
    if (!q) { cb([]); return; }
    ensureBoot(function (e, boot) {
      proxyRequest(RD.searchRequest(boot, q, 'songs'), function (res) {
        if (res.error) { cb([]); return; }
        var shelves = RD.parseShelves(res.body);
        var out = [];
        for (var s = 0; s < shelves.length; s++) {
          for (var i = 0; i < shelves[s].items.length; i++) {
            var it = shelves[s].items[i];
            if (it.kind === 'song' && it.videoId) out.push(it);
          }
        }
        cb(out);
      });
    });
  }
  function finishRadio(items) {
    state.radioBusy = false;
    var have = {};
    var h;
    for (h = 0; h < state.queue.length; h++) have[state.queue[h].videoId] = true;
    var added = 0;
    for (var i = 0; i < items.length && added < 25; i++) {
      if (have[items[i].videoId]) continue;
      have[items[i].videoId] = true;
      state.queue.push(items[i]);
      added++;
    }
    if (!added) { stopAtEnd(); return; }
    updatePlayerUI();
    if (state.layer === 'queue') renderQueue();
    toast('Radio: ' + added + ' Titel angehängt');
    if (state.shuffle) jumpTo(pickShuffleIndex());
    else jumpTo(state.index + 1);
  }

  function prevTrack() {
    if (!TV && state.tv.mode) { tvSendCmd('prev'); return; }
    if (!state.queue.length) return;
    try { if (audio.currentTime > 4 && !state.resolving) { audio.currentTime = 0; return; } } catch (e) { /* ignore */ }
    if (state.shuffle) {
      if (state.shuffleHist.length) { jumpTo(state.shuffleHist.pop()); return; }
      jumpTo(pickShuffleIndex());
      return;
    }
    var i = state.index - 1;
    if (i < 0) i = state.queue.length - 1;
    jumpTo(i);
  }

  function toggleRepeat() {
    if (!TV && state.tv.mode) {
      tvSendCmd('repeat');
      var nr = state.tv.live ? state.tv.live.repeat : 'off';
      toast(nr === 'off' ? 'Wiederholen: Aus' : (nr === 'all' ? 'Wiederholen: Alle' : 'Wiederholen: Ein Titel'));
      return;
    }
    state.repeat = state.repeat === 'off' ? 'all' : (state.repeat === 'all' ? 'one' : 'off');
    updatePlayerUI();
    toast(state.repeat === 'off' ? 'Wiederholen: Aus' : (state.repeat === 'all' ? 'Wiederholen: Alle' : 'Wiederholen: Ein Titel'));
  }
  function toggleShuffle() {
    if (!TV && state.tv.mode) {
      tvSendCmd('shuffle');
      toast(state.tv.live && state.tv.live.shuffle ? 'Zufallswiedergabe: An' : 'Zufallswiedergabe: Aus');
      return;
    }
    state.shuffle = !state.shuffle;
    state.shuffleHist = [];
    updatePlayerUI();
    toast(state.shuffle ? 'Zufallswiedergabe: An' : 'Zufallswiedergabe: Aus');
  }

  function thumbHtml(item) {
    if (item && item.thumb) return '<img src="' + esc(item.thumb) + '" alt="" loading="lazy">';
    return '<span class="ph">' + icon('note') + '</span>';
  }

  function updateMini() {
    if (!TV && state.tv.mode && state.tv.live) {
      var td = state.tv.live, ti = td.item || {};
      var tmini = $('mini');
      $('mini-title').textContent = ti.title || 'Läuft auf dem Fernseher';
      $('mini-sub').textContent = 'Läuft auf dem Fernseher' + (ti.sub ? ' · ' + ti.sub : '');
      var tma = $('mini-art');
      if (ti.thumb) { if (tma.getAttribute('src') !== ti.thumb) tma.src = ti.thumb; } else tma.removeAttribute('src');
      tmini.className = 'mini tv-mode' + (td.playing ? ' playing' : '');
      setIcon($('mini-play-ico'), td.playing ? 'pause' : 'play');
      document.title = (td.playing ? '▶ ' : '') + (ti.title || 'RoomDeck Music') + ' · Fernseher';
      return;
    }
    var item = currentItem();
    var mini = $('mini');
    if (!item) {
      $('mini-title').textContent = 'Nichts läuft';
      $('mini-sub').textContent = 'Wähle einen Titel aus';
      $('mini-art').removeAttribute('src');
      mini.className = 'mini';
      setIcon($('mini-play-ico'), 'play');
      return;
    }
    $('mini-title').textContent = item.title;
    $('mini-sub').textContent = state.resolving ? 'Wird geladen …' : (state.err ? 'Nicht abspielbar' : (item.sub || ''));
    var ma = $('mini-art');
    if (item.thumb) { if (ma.getAttribute('src') !== item.thumb) ma.src = item.thumb; } else ma.removeAttribute('src');
    mini.className = 'mini' + (state.playing ? ' playing' : '');
    setIcon($('mini-play-ico'), state.playing ? 'pause' : 'play');
  }

  function updatePlayerUI() {
    if (!TV && state.tv.mode && state.tv.live) {
      var td = state.tv.live, tit = td.item || {};
      $('pl-title').textContent = tit.title || '–';
      $('pl-sub').textContent = tit.sub || '';
      var tart = $('pl-art');
      if (tit.thumb) { if (tart.getAttribute('src') !== tit.thumb) tart.src = tit.thumb; } else tart.removeAttribute('src');
      var tbg = $('pl-bg');
      var tartUrl = tit.thumb ? 'url("' + tit.thumb.replace(/"/g, '%22') + '")' : 'none';
      tbg.style.backgroundImage = tartUrl;
      var tglow = $('pl-art-glow'); if (tglow) tglow.style.backgroundImage = tartUrl;
      $('pl-hint').textContent = state.tv.pending ? 'Wird an den Fernseher übergeben …' : 'Läuft auf dem Fernseher';
      var th = $('pl-head'); if (th) th.textContent = 'Läuft auf dem Fernseher';
      setIcon($('pl-play-ico'), td.playing ? 'pause' : 'play');
      $('pl-shuffle').className = 'cbtn small foc' + (td.shuffle ? ' on' : '');
      $('pl-repeat').className = 'cbtn small foc' + (td.repeat && td.repeat !== 'off' ? ' on' : '');
      $('pl-repeat-tag').textContent = td.repeat === 'one' ? '1' : '';
      var tvb = $('pl-tv-btn');
      if (tvb) {
        tvb.setAttribute('aria-label', 'Auf dem Handy fortsetzen');
        var tlb = tvb.querySelector('.pl-btnlbl'); if (tlb) tlb.textContent = 'Aufs Handy holen';
      }
      document.title = (td.playing ? '▶ ' : '') + (tit.title || 'RoomDeck Music') + ' · Fernseher';
      return;
    }
    var item = currentItem();
    var hint = '';
    var head = $('pl-head'); if (head) head.textContent = 'Läuft gerade';
    var tvbtn = $('pl-tv-btn');
    if (tvbtn) {
      tvbtn.setAttribute('aria-label', 'Auf dem Fernseher fortsetzen');
      var vl = tvbtn.querySelector('.pl-btnlbl'); if (vl) vl.textContent = 'Auf TV';
    }
    if (item) {
      $('pl-title').textContent = item.title;
      $('pl-sub').textContent = item.sub || '';
      var art = $('pl-art');
      if (item.thumb) { if (art.getAttribute('src') !== item.thumb) art.src = item.thumb; } else art.removeAttribute('src');
      var bg = $('pl-bg');
      var artUrl = item.thumb ? 'url("' + item.thumb.replace(/"/g, '%22') + '")' : 'none';
      bg.style.backgroundImage = artUrl;
      var pglow = $('pl-art-glow');
      if (pglow) pglow.style.backgroundImage = artUrl;
      if (state.resolving) hint = 'Stream wird geladen …';
      else if (state.err) hint = state.err;
      else if (state.shuffle) hint = '';
    } else {
      $('pl-title').textContent = '–';
      $('pl-sub').textContent = '';
    }
    $('pl-hint').textContent = hint;
    setIcon($('pl-play-ico'), state.playing ? 'pause' : 'play');
    $('pl-shuffle').className = 'cbtn small foc' + (state.shuffle ? ' on' : '');
    $('pl-repeat').className = 'cbtn small foc' + (state.repeat !== 'off' ? ' on' : '');
    $('pl-repeat-tag').textContent = state.repeat === 'one' ? '1' : '';
    document.title = (item ? (state.playing ? '▶ ' : '') + item.title + ' · ' : '') + 'RoomDeck Music';
  }

  function updateProgress() {
    if (!TV && state.tv.mode && state.tv.live) {
      var td = state.tv.live;
      var tdur = Number(td.dur) || 0;
      var tpos = tvLivePos();
      var tseek = $('pl-seek');
      if (state.seeking) return;
      if (tdur > 0) {
        var tp = Math.max(0, Math.min(1, tpos / tdur));
        tseek.value = Math.round(tp * 1000);
        paintSeek(tseek, tp * 100);
        $('pl-cur').textContent = RD.fmtTime(tpos);
        $('pl-dur').textContent = RD.fmtTime(tdur);
      } else {
        tseek.value = 0; paintSeek(tseek, 0);
        $('pl-cur').textContent = RD.fmtTime(tpos);
        $('pl-dur').textContent = '0:00';
      }
      return;
    }
    var dur = audio.duration;
    if (!isFinite(dur) || dur <= 0) { $('pl-dur').textContent = '0:00'; return; }
    if (!state.seeking) {
      var pos = Math.max(0, Math.min(1, audio.currentTime / dur));
      var seek = $('pl-seek');
      seek.value = Math.round(pos * 1000);
      paintSeek(seek, pos * 100);
      $('pl-cur').textContent = RD.fmtTime(audio.currentTime);
      $('pl-dur').textContent = RD.fmtTime(dur);
    }
  }

  /* ---------- rendering helpers ---------- */
  function cardHtml(item, shelfIdx, idx) {
    var kindLabel = item.kind === 'album' ? 'Album' : (item.kind === 'playlist' ? 'Playlist' : (item.kind === 'artist' ? 'Künstler' : (item.kind === 'podcast' ? 'Podcast' : '')));
    return '<button type="button" class="card foc" data-act="item" data-sh="' + shelfIdx + '" data-it="' + idx + '">' +
      '<span class="card-art">' + thumbHtml(item) + (kindLabel ? '<span class="card-kind">' + kindLabel + '</span>' : '') + '</span>' +
      '<span class="card-title">' + esc(item.title) + '</span>' +
      '<span class="card-sub">' + esc(item.sub || '') + '</span></button>';
  }

  function rowHtml(item, shelfIdx, idx, opts) {
    opts = opts || {};
    var num = opts.num ? '<span class="row-num">' + (idx + 1) + '</span>' : '';
    return '<button type="button" class="row foc" data-act="item" data-sh="' + shelfIdx + '" data-it="' + idx + '">' +
      num +
      '<span class="row-art">' + thumbHtml(item) + '</span>' +
      '<span class="row-meta"><span class="row-title">' + esc(item.title) + '</span><span class="row-sub">' + esc(item.sub || '') + '</span></span>' +
      '<span class="row-play">' + icon('play') + '</span></button>';
  }

  function shelvesHtml(shelves, defaultTitle, opts) {
    var html = '';
    for (var s = 0; s < shelves.length; s++) {
      var shelf = shelves[s];
      var title = shelf.title || (shelf.layout === 'rows' && shelf.items.length && shelf.items[0].kind === 'song' ? (defaultTitle || '') : '');
      html += '<div class="shelf">';
      if (title) html += '<div class="shelf-head"><div class="shelf-title">' + esc(title) + '</div>' +
        (opts && opts.hide && shelf.title ? '<button type="button" class="shelf-hide foc" data-act="home-hide" data-title="' + esc(shelf.title) + '">Kein Interesse</button>' : '') + '</div>';
      if (shelf.layout === 'rows') {
        html += '<div class="rows">';
        for (var r = 0; r < shelf.items.length; r++) html += rowHtml(shelf.items[r], s, r, {});
        html += '</div>';
      } else {
        html += '<div class="shelf-row">';
        for (var c = 0; c < shelf.items.length; c++) html += cardHtml(shelf.items[c], s, c);
        html += '</div>';
      }
      html += '</div>';
    }
    return html;
  }

  function skeletonHtml() {
    var html = '';
    for (var s = 0; s < 3; s++) {
      html += '<div class="skel-row">';
      for (var i = 0; i < 4; i++) html += '<div class="skel"><div class="skel-art"></div><div class="skel-line"></div><div class="skel-line s"></div></div>';
      html += '</div>';
    }
    return html;
  }

  function greeting() {
    var h = new Date().getHours();
    if (h < 5) return 'Gute Nacht';
    if (h < 11) return 'Guten Morgen';
    if (h < 14) return 'Hallo';
    if (h < 18) return 'Schönen Nachmittag';
    if (h < 23) return 'Guten Abend';
    return 'Gute Nacht';
  }
  function clockHtml() {
    var d = new Date();
    var hh = d.getHours(), mm = d.getMinutes();
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }
  function heroHtml(title, sub) {
    var hi = title || (settings.greet === 'off' ? '' : greeting() + '.');
    var showSub = sub && settings.date !== 'off';
    return '<div class="hero">' +
      (hi ? '<div class="hero-hi">' + esc(hi) + '</div>' : '') +
      (showSub ? '<div class="hero-date">' + esc(sub) + '</div>' : '') +
      (title ? '' : '<div class="hero-clock">' + clockHtml() + '</div>') +
      '</div>';
  }
  function accountSub() {
    if (state.account.loggedIn) return 'YouTube Music' + (state.account.name ? ' · Angemeldet als ' + state.account.name : ' · Angemeldet');
    return 'YouTube Music · ohne Werbung · Gastmodus';
  }
  function stateHtml(msg, act) {
    return '<div class="state">' + msg + (act ? '<div style="margin-top:16px"><button type="button" class="pillbtn accent foc" data-act="' + act + '">Erneut versuchen</button></div>' : '') + '</div>';
  }

  /* ---------- home ---------- */
  function visibleHomeShelves() {
    var out = [];
    var list = (state.home.data && state.home.data.shelves) || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].title && state.homeHidden.indexOf(list[i].title) >= 0) continue;
      out.push(list[i]);
    }
    return out;
  }
  function renderHome() {
    var el = $('scr-home');
    var h = heroHtml('', accountSub());
    if (state.home.loading && !state.home.data) { el.innerHTML = h + skeletonHtml(); return; }
    if (state.home.error && !state.home.data) { el.innerHTML = h + stateHtml('Startseite konnte nicht geladen werden.<br>' + esc(state.home.error), 'retry-home'); return; }
    if (!state.home.data || !state.home.data.shelves.length) { el.innerHTML = h + stateHtml('<b>Keine Empfehlungen gefunden.</b><br>Nutze die Suche oder „Entdecken“.'); return; }
    var shelves = visibleHomeShelves();
    if (!shelves.length) {
      el.innerHTML = h + '<div class="state"><b>Alle Empfehlungen ausgeblendet.</b><br>Du kannst sie wieder einblenden.<div style="margin-top:16px"><button type="button" class="pillbtn accent foc" data-act="home-unhide">Ausblendungen zurücksetzen</button></div></div>';
      return;
    }
    el.innerHTML = h + shelvesHtml(shelves, '', { hide: true });
  }
  function loadHome(force) {
    state.home.loading = true; state.home.error = '';
    renderHome();
    loadBrowse(RD.HOME_ID, force, function (err, data) {
      state.home.loading = false;
      if (err) state.home.error = err; else state.home.data = { shelves: data.shelves };
      if (state.screen === 'home') { renderHome(); if (TV) tvFocusScreen(); }
    });
  }

  /* ---------- explore ---------- */
  var EXPLORE_TABS = [['charts', 'Charts'], ['newrel', 'Neuerscheinungen'], ['moods', 'Stimmungen & Genres']];
  function renderExplore() {
    var el = $('scr-explore');
    var ex = state.explore;
    var seg = '<div class="seg">';
    for (var i = 0; i < EXPLORE_TABS.length; i++) {
      seg += '<button type="button" class="segbtn foc' + (ex.tab === EXPLORE_TABS[i][0] ? ' on' : '') + '" data-act="explore-tab" data-val="' + EXPLORE_TABS[i][0] + '">' + EXPLORE_TABS[i][1] + '</button>';
    }
    seg += '</div>';
    var head = '<div class="hero hero-small"><div class="hero-hi">Entdecken</div>' + seg + '</div>';
    var bodyHtml = '';
    if (ex.loading) bodyHtml = skeletonHtml();
    else if (ex.error) bodyHtml = stateHtml('Konnte nicht geladen werden.<br>' + esc(ex.error), 'retry-explore');
    else if (ex.data && ex.data.shelves.length) bodyHtml = shelvesHtml(ex.data.shelves, 'Titel');
    else bodyHtml = stateHtml('Hier gibt es gerade nichts anzuzeigen.');
    el.innerHTML = head + bodyHtml;
  }
  function loadExplore(tab, force) {
    state.explore.tab = tab; state.explore.loading = true; state.explore.error = ''; state.explore.data = null;
    renderExplore();
    loadBrowse(RD.EXPLORE[tab], force, function (err, data) {
      if (state.explore.tab !== tab) return;
      state.explore.loading = false;
      if (err) state.explore.error = err; else { state.explore.data = { shelves: data.shelves }; state.explore.loadedFor = tab; }
      if (state.screen === 'explore') { renderExplore(); if (TV) tvFocusScreen(); }
    });
  }

  /* ---------- search: suggestions, filters, recent searches ---------- */
  function saveRecent(q) {
    var r = state.search.recent || [];
    var low = q.toLowerCase();
    for (var i = r.length - 1; i >= 0; i--) if (r[i].toLowerCase() === low) r.splice(i, 1);
    r.unshift(q);
    if (r.length > 8) r.length = 8;
    state.search.recent = r;
    LS.set('recentSearch', r);
  }
  function renderRecent() {
    var el = $('search-recent');
    if (!el) return;
    var r = state.search.recent || [];
    var inp = $('search-input');
    if (!r.length || (inp && String(inp.value).replace(/\s/g, '').length > 0)) { el.innerHTML = ''; return; }
    var html = '<div class="recent-head"><span>Zuletzt gesucht</span><button type="button" class="linkbtn foc" data-act="search-recent-clear">Löschen</button></div><div class="chips">';
    for (var i = 0; i < r.length; i++) html += '<button type="button" class="chip foc" data-act="search-recent" data-q="' + esc(r[i]) + '">' + esc(r[i]) + '</button>';
    el.innerHTML = html + '</div>';
  }
  function renderFilters() {
    var el = $('search-filters');
    if (!el) return;
    if (!state.search.q) { el.style.display = 'none'; el.innerHTML = ''; return; }
    var html = '';
    for (var i = 0; i < RD.SEARCH_FILTERS.length; i++) {
      var f = RD.SEARCH_FILTERS[i];
      html += '<button type="button" class="segbtn foc' + (state.search.filter === f.key ? ' on' : '') + '" data-act="search-filter" data-val="' + f.key + '">' + esc(f.label) + '</button>';
    }
    el.innerHTML = html;
    el.style.display = '';
  }
  function renderSuggest() {
    var el = $('search-suggest');
    if (!el) return;
    var s = state.search;
    if (!s.suggestOpen || !s.suggest || !s.suggest.length) { el.style.display = 'none'; el.innerHTML = ''; return; }
    var html = '';
    for (var i = 0; i < s.suggest.length; i++) {
      html += '<button type="button" class="suggest-item foc" data-act="search-suggest" data-q="' + esc(s.suggest[i]) + '">' + icon('search') + '<span>' + esc(s.suggest[i]) + '</span></button>';
    }
    el.innerHTML = html;
    el.style.display = 'block';
  }
  function loadSuggest(q) {
    var seq = (state.suggestSeq = (state.suggestSeq || 0) + 1);
    ensureBoot(function (e, boot) {
      proxyRequest(RD.suggestRequest(boot, q), function (res) {
        if (seq !== state.suggestSeq) return;
        var inp = $('search-input');
        if (!inp || String(inp.value).replace(/\s+$/, '') !== q) return;
        state.search.suggest = res.error ? [] : RD.parseSuggestions(res.body);
        renderSuggest();
      });
    });
  }
  function doSearch(q) {
    q = String(q || '').replace(/^\s+|\s+$/g, '');
    if (!q) return;
    state.search.q = q; state.search.loading = true; state.search.error = ''; state.search.shelves = null;
    state.search.suggestOpen = false;
    saveRecent(q);
    renderSuggest(); renderRecent(); renderFilters(); renderSearchResults();
    var token = (state.search.seq = (state.search.seq || 0) + 1);
    var filter = state.search.filter;
    ensureBoot(function (e, boot) {
      proxyRequest(RD.searchRequest(boot, q, filter), function (res) {
        if (token !== state.search.seq) return;
        state.search.loading = false;
        if (res.error) state.search.error = res.error;
        else state.search.shelves = RD.parseShelves(res.body);
        renderSearchResults();
        if (TV) { var r = $('search-results'); tvFocusFirst(r); }
      });
    });
  }
  function renderSearchResults() {
    var el = $('search-results');
    if (!el) return;
    var s = state.search;
    if (s.loading) { el.innerHTML = skeletonHtml(); return; }
    if (s.error) { el.innerHTML = stateHtml('Suche fehlgeschlagen.<br>' + esc(s.error), 'retry-search'); return; }
    if (!s.shelves) { el.innerHTML = '<div class="state">Suche nach Titeln, Künstlern, Alben oder Playlists.<br>Die Treffer kommen direkt aus YouTube Music.</div>'; return; }
    if (!s.shelves.length) { el.innerHTML = '<div class="state">Keine Treffer für <b>' + esc(s.q) + '</b>.</div>'; return; }
    el.innerHTML = shelvesHtml(s.shelves, 'Titel');
  }

  /* ---------- library ---------- */
  var LIB_SECTIONS = [['songs', 'Gelikte Titel'], ['playlists', 'Playlists'], ['albums', 'Alben'], ['artists', 'Interpreten']];
  function loadLibFeed(key) {
    if (state.library.feeds[key] || state.library.loading[key]) return;
    state.library.loading[key] = true;
    loadBrowse(RD.LIBRARY[key], false, function (err, data) {
      state.library.loading[key] = false;
      if (!err && data) state.library.feeds[key] = data.shelves || [];
      if (state.screen === 'library') { renderLibrary(); if (TV) tvFocusScreen(); }
    });
  }
  function renderLibrary() {
    var el = $('scr-library');
    var acc = state.account;
    var h = '<div class="hero"><div class="hero-hi">Mediathek</div><div class="hero-date">' +
      (acc.loggedIn ? ('YouTube Music' + (acc.name ? ' · ' + esc(acc.name) : '') + ' · ' + state.history.length + ' zuletzt gehört') : (state.history.length + ' zuletzt gehörte Titel')) + '</div></div>';
    var html = '';
    if (acc.loggedIn) {
      for (var s = 0; s < LIB_SECTIONS.length; s++) {
        var key = LIB_SECTIONS[s][0], label = LIB_SECTIONS[s][1];
        var shelves = state.library.feeds[key];
        if (shelves) {
          for (var k = 0; k < shelves.length; k++) {
            var sh = shelves[k];
            if (!sh.items || !sh.items.length) continue;
            html += shelvesHtml([{ title: k === 0 ? label : (sh.title || label), layout: sh.layout, items: sh.items }], label);
          }
        } else {
          loadLibFeed(key);
          html += '<div class="shelf"><div class="shelf-head"><div class="shelf-title">' + label + '</div></div><div class="state">Wird geladen …</div></div>';
        }
      }
    } else {
      html += '<div class="shelf"><div class="shelf-head"><div class="shelf-title">Deine YouTube-Musik</div></div><div class="lib-cards">' +
        '<button type="button" class="lib-card foc" data-act="account"><span class="lib-ico">' + icon('user') + '</span><span><b>Mit YouTube Music anmelden</b><br><small>Gelikte Titel, eigene Playlists, Alben und Interpreten erscheinen hier.</small></span></button>' +
        '</div></div>';
    }
    html += '<div class="shelf"><div class="shelf-head"><div class="shelf-title">Zuletzt gehört</div></div>';
    if (!state.history.length) {
      html += '<div class="state">Noch nichts gehört. Starte einen Titel – er erscheint hier.</div>';
    } else {
      html += '<div class="rows">';
      for (var i = 0; i < state.history.length; i++) html += rowHtml(state.history[i], 'h', i, {});
      html += '</div>';
    }
    html += '</div>';
    html += '<div class="shelf"><div class="shelf-head"><div class="shelf-title">Anpassen</div></div><div class="lib-cards">' +
      (TV ? '' : '<button type="button" class="lib-card foc" data-act="account"><span class="lib-ico">' + icon('user') + '</span><span><b>Konto</b><br><small>' + (acc.loggedIn ? 'Angemeldet als ' + esc(acc.name || 'YouTube Music') : 'Mit YouTube Music anmelden') + '</small></span></button>') +
      '<button type="button" class="lib-card foc" data-act="design"><span class="lib-ico">' + icon('gear') + '</span><span><b>Design & Einstellungen</b><br><small>Hintergrund, Farben, Schrift, Player, Klang und mehr</small></span></button>' +
      (TV ? '' : '<button type="button" class="lib-card foc" data-act="tv"><span class="lib-ico">' + icon('tv') + '</span><span><b>Fernseher</b><br><small>TV koppeln und TV-App installieren</small></span></button>') +
      '</div></div>';
    el.innerHTML = h + html;
  }

  /* ---------- collection ---------- */
  function kindName(it) {
    if (it.kind === 'album') return 'Album';
    if (it.kind === 'playlist') return 'Playlist';
    if (it.kind === 'artist') return 'Künstler';
    if (it.kind === 'podcast') return 'Podcast';
    return 'Sammlung';
  }
  function renderCollection() {
    var el = $('scr-collection');
    var c = state.collection;
    var it = c.item;
    if (!it) { el.innerHTML = ''; return; }
    var title = (c.data && c.data.title) || it.title;
    var sub = (c.data && c.data.sub) || it.sub || '';
    var sub2 = (c.data && c.data.sub2) || '';
    var thumb = (c.data && c.data.thumb) || it.thumb;
    var html = '<div class="col-head">' +
      '<button type="button" class="col-art foc" data-act="col-back" aria-label="Zurück">' + (thumb ? '<img src="' + esc(thumb) + '" alt="">' : '<span class="ph">' + icon('note') + '</span>') + '</button>' +
      '<div class="col-meta"><div class="col-kind">' + esc(kindName(it)) + '</div><div class="col-title">' + esc(title) + '</div>' +
      '<div class="col-sub">' + esc(sub + (sub && sub2 ? ' · ' : '') + sub2) + '</div></div></div>';
    html += '<div class="col-actions">';
    var canPlay = (c.data && c.data.items && c.data.items.length) || (c.shelves && c.shelves.length);
    html += '<button type="button" class="pillbtn accent foc" data-act="col-play">' + icon('play') + 'Abspielen</button>';
    html += '<button type="button" class="pillbtn foc" data-act="col-shuffle">' + icon('shuffle') + 'Zufall</button>';
    html += '<button type="button" class="pillbtn foc" data-act="col-queue">' + icon('plus') + 'In Warteschlange</button>';
    html += '<button type="button" class="pillbtn dim col-back foc" data-act="col-back">' + icon('back') + 'Zurück</button>';
    html += '</div>';
    if (c.loading) { html += skeletonHtml(); }
    else if (c.error) { html += stateHtml('Sammlung konnte nicht geladen werden.<br>' + esc(c.error), 'retry-collection'); }
    else {
      var tracks = (c.data && c.data.items) || [];
      var shelves = c.shelves || [];
      if (shelves.length) html += shelvesHtml(shelves, 'Titel');
      if (tracks.length) {
        html += '<div class="shelf"><div class="shelf-head"><div class="shelf-title">' + (it.kind === 'artist' ? 'Titel' : 'Titel') + '</div><div class="shelf-more">' + tracks.length + ' Titel</div></div><div class="rows">';
        for (var i = 0; i < tracks.length; i++) html += rowHtml(tracks[i], 'c', i, { num: true });
        html += '</div></div>';
      }
      if (!canPlay) html += stateHtml('Keine abspielbaren Titel gefunden.');
    }
    el.innerHTML = html;
  }
  function openCollection(item) {
    if (!item || !item.browseId) return;
    var from = state.screen;
    state.collection = { item: item, loading: true, error: '', data: null, shelves: null, fromTab: from === 'collection' ? state.collection.fromTab : state.tab };
    state.screen = 'collection';
    showScreens(); scrollTop();
    renderCollection();
    if (TV) tvFocusScreen();
    loadBrowse(item.browseId, false, function (err, data) {
      var c = state.collection;
      if (!c.item || c.item.browseId !== item.browseId) return;
      c.loading = false;
      if (err) c.error = err;
      else {
        if (item.kind === 'artist') {
          c.shelves = data.shelves && data.shelves.length ? data.shelves : null;
          c.data = data.collection;
        } else {
          c.data = data.collection;
        }
      }
      if (state.screen === 'collection') { renderCollection(); if (TV) tvFocusScreen(); }
    });
  }
  function collectionSongs() {
    var c = state.collection;
    var songs = [];
    if (c.data && c.data.items) songs = c.data.items.slice();
    if (!songs.length && c.shelves) {
      for (var s = 0; s < c.shelves.length; s++) {
        var items = c.shelves[s].items;
        for (var i = 0; i < items.length; i++) if (items[i].kind === 'song' && items[i].videoId) songs.push(items[i]);
      }
    }
    return songs;
  }
  function addCollectionToQueue() {
    var songs = collectionSongs();
    if (!songs.length) { toast('Keine Titel gefunden'); return; }
    if (!state.queue.length) { state.queue = songs.slice(); state.index = 0; openLayer('player'); loadCurrent(); return; }
    var have = {};
    var h, i, added = 0;
    for (h = 0; h < state.queue.length; h++) have[state.queue[h].videoId] = true;
    for (i = 0; i < songs.length; i++) {
      if (have[songs[i].videoId]) continue;
      have[songs[i].videoId] = true;
      state.queue.push(songs[i]);
      added++;
    }
    updatePlayerUI();
    toast(added ? added + ' Titel zur Warteschlange hinzugefügt' : 'Alle Titel sind schon in der Warteschlange');
  }

  /* ---------- queue: reorder, play next, recent history ---------- */
  function renderQueue() {
    var el = $('queue-body');
    if (!TV && state.tv.mode && state.tv.live) {
      var td = state.tv.live, tq = td.queue || [];
      $('queue-sub').textContent = tq.length ? (tq.length + ' Titel · ' + (td.shuffle ? 'Zufall an' : 'Reihenfolge')) : '';
      if (!tq.length) { el.innerHTML = '<div class="state">Die Warteschlange ist leer.</div>'; return; }
      var thtml = '';
      for (var tqi = 0; tqi < tq.length; tqi++) {
        var titem = tq[tqi];
        thtml += '<div class="row foc q-item' + (tqi === td.index ? ' now' : '') + '" data-act="q-jump" data-it="' + tqi + '" role="button">' +
          '<span class="row-num">' + (tqi === td.index && td.playing ? icon('play') : (tqi + 1)) + '</span>' +
          '<span class="row-art">' + thumbHtml(titem) + '</span>' +
          '<span class="row-meta"><span class="row-title">' + esc(titem.title) + '</span><span class="row-sub">' + esc(titem.sub || '') + '</span></span>' +
          '<span class="q-acts"><button type="button" class="q-act foc" data-act="q-remove" data-it="' + tqi + '" aria-label="Aus Warteschlange entfernen">' + icon('close') + '</button></span></div>';
      }
      el.innerHTML = thtml;
      return;
    }
    $('queue-sub').textContent = state.queue.length ? (state.queue.length + ' Titel · ' + (state.shuffle ? 'Zufall an' : 'Reihenfolge')) : '';
    if (!state.queue.length) { el.innerHTML = '<div class="state">Die Warteschlange ist leer.</div>'; return; }
    var html = '';
    for (var i = 0; i < state.queue.length; i++) {
      var it = state.queue[i];
      html += '<div class="row foc q-item' + (i === state.index ? ' now' : '') + '" data-act="q-jump" data-it="' + i + '" role="button">' +
        '<span class="row-num">' + (i === state.index && state.playing ? icon('play') : (i + 1)) + '</span>' +
        '<span class="row-art">' + thumbHtml(it) + '</span>' +
        '<span class="row-meta"><span class="row-title">' + esc(it.title) + '</span><span class="row-sub">' + esc(it.sub || '') + '</span></span>' +
        '<span class="q-acts">' +
        (i > 0 ? '<button type="button" class="q-act foc" data-act="q-up" data-it="' + i + '" aria-label="Nach oben">' + icon('up') + '</button>' : '') +
        (i < state.queue.length - 1 ? '<button type="button" class="q-act foc" data-act="q-down" data-it="' + i + '" aria-label="Nach unten">' + icon('down') + '</button>' : '') +
        (i !== state.index && i !== state.index + 1 ? '<button type="button" class="q-act foc" data-act="q-nextmove" data-it="' + i + '" aria-label="Als Nächstes abspielen">' + icon('next') + '</button>' : '') +
        '<button type="button" class="q-act foc" data-act="q-remove" data-it="' + i + '" aria-label="Aus Warteschlange entfernen">' + icon('close') + '</button>' +
        '</span></div>';
    }
    if (state.history.length) {
      html += '<div class="q-sep">Zuletzt gespielt</div>';
      for (var h = 0; h < state.history.length && h < 15; h++) {
        var hi = state.history[h];
        html += '<div class="row foc q-hist-row" data-act="q-history" data-it="' + h + '" role="button">' +
          '<span class="row-num">' + (h + 1) + '</span>' +
          '<span class="row-art">' + thumbHtml(hi) + '</span>' +
          '<span class="row-meta"><span class="row-title">' + esc(hi.title) + '</span><span class="row-sub">' + esc(hi.sub || '') + '</span></span>' +
          '<span class="row-play">' + icon('play') + '</span></div>';
      }
    }
    el.innerHTML = html;
  }
  function queueRemove(i) {
    if (i < 0 || i >= state.queue.length) return;
    state.queue.splice(i, 1);
    if (!state.queue.length) {
      state.index = -1; state.token++;
      try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch (e) { /* ignore */ }
      state.playing = false; state.resolving = false;
      updateMini(); updatePlayerUI(); renderQueue(); closeLayer(); return;
    }
    if (i < state.index) { state.index--; }
    else if (i === state.index) { if (state.index >= state.queue.length) state.index = state.queue.length - 1; loadCurrent(); }
    renderQueue(); updatePlayerUI();
  }
  function tvRefocusQueue(act, idx) {
    if (!TV) return;
    var body = $('queue-body');
    var list = body ? body.querySelectorAll('[data-act="' + act + '"]') : [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].getAttribute('data-it') === String(idx) && isShown(list[i])) { F.el = null; setFocus(list[i]); return; }
    }
    var any = firstFocusable(activeRoot());
    if (any) { F.el = null; setFocus(any); }
  }
  function queueMove(i, dir) {
    var j = i + dir;
    if (i < 0 || j < 0 || i >= state.queue.length || j >= state.queue.length) return;
    var t = state.queue[i];
    state.queue[i] = state.queue[j]; state.queue[j] = t;
    if (state.index === i) state.index = j; else if (state.index === j) state.index = i;
    renderQueue(); updatePlayerUI();
    tvRefocusQueue('q-jump', j);
  }
  function queuePlayNext(i) {
    if (i < 0 || i >= state.queue.length) return;
    if (i === state.index) { toast('Dieser Titel läuft gerade'); return; }
    var it = state.queue.splice(i, 1)[0];
    if (i < state.index) state.index--;
    var target = state.index + 1;
    if (target > state.queue.length) target = state.queue.length;
    state.queue.splice(target, 0, it);
    renderQueue(); updatePlayerUI();
    toast('Als Nächstes: ' + it.title);
    tvRefocusQueue('q-jump', target);
  }

  /* ---------- lyrics: time-synced lines from YouTube Music (ANDROID_MUSIC browse) with plain text fallback ---------- */
  function fetchLyrics(item, cb) {
    ensureBoot(function (e, boot) {
      proxyRequest(RD.lyricsNextRequest(boot, item.videoId), function (res) {
        if (res.error) { cb({ error: res.error }); return; }
        var bid = RD.parseLyricsBrowseId(res.body);
        if (!bid) { cb({ error: 'Für diesen Titel gibt es keinen Songtext.', none: true }); return; }
        proxyRequest(RD.timedLyricsRequest(boot, bid), function (res2) {
          if (!res2.error) {
            var t = RD.parseTimedLyrics(res2.body);
            if (t.lines.length) { cb({ lines: t.lines, source: t.source, text: t.text }); return; }
          }
          proxyRequest(RD.lyricsBrowseRequest(boot, bid), function (res3) {
            if (res3.error) { cb({ error: res3.error }); return; }
            var l = RD.parseLyrics(res3.body);
            if (!l.text) { cb({ error: 'Für diesen Titel gibt es keinen Songtext.', none: true }); return; }
            cb({ lines: [], source: l.source, text: l.text });
          });
        });
      });
    });
  }
  /* Cache per videoId (shared by the lyrics sheet and the RoomDeck-TV push). */
  function cachedLyrics(item, cb) {
    if (!item || !item.videoId) { cb({ error: 'kein Titel', none: true }); return; }
    var hit = state.lyricsCache[item.videoId];
    if (hit) {
      if (hit.pending) { hit.waiters.push(cb); return; }
      cb(hit); return;
    }
    var entry = { pending: true, waiters: [cb] };
    state.lyricsCache[item.videoId] = entry;
    var keys = [];
    for (var k in state.lyricsCache) if (Object.prototype.hasOwnProperty.call(state.lyricsCache, k)) keys.push(k);
    while (keys.length > 12) { var old = keys.shift(); if (!state.lyricsCache[old].pending) delete state.lyricsCache[old]; }
    fetchLyrics(item, function (r) {
      entry.pending = false;
      entry.lines = r.lines || []; entry.text = r.text || ''; entry.source = r.source || '';
      entry.error = r.error || ''; entry.none = !!r.none;
      if (entry.error && !entry.none) { delete state.lyricsCache[item.videoId]; }
      var ws = entry.waiters; entry.waiters = [];
      for (var i = 0; i < ws.length; i++) ws[i](entry);
    });
  }
  function openLyrics() {
    if (!TV && state.tv.mode) {
      if (!state.tv.live || !state.tv.live.item) { toast('Noch kein Titel ausgewählt'); return; }
      setLyricsFromTv(true);
      openLayer('lyrics');
      lyricsSync(true);
      return;
    }
    var item = currentItem();
    if (!item) { toast('Noch kein Titel ausgewählt'); return; }
    openLayer('lyrics');
    if (state.lyrics.videoId === item.videoId && (state.lyrics.lines.length || state.lyrics.text || state.lyrics.loading)) { renderLyrics(); lyricsSync(true); return; }
    loadLyricsFor(item);
  }
  function loadLyricsFor(item) {
    if (!item) return;
    state.lyrics = { videoId: item.videoId, title: item.title, sub: item.sub || '', loading: true, error: '', text: '', source: '', lines: [], timed: false, seq: (state.lyrics.seq || 0) + 1, active: -1 };
    var seq = state.lyrics.seq;
    if (state.layer === 'lyrics') renderLyrics();
    cachedLyrics(item, function (r) {
      if (seq !== state.lyrics.seq) return;
      state.lyrics.loading = false;
      if (r.error && !(r.lines && r.lines.length) && !r.text) {
        state.lyrics.error = r.error;
        if (state.layer === 'lyrics') renderLyrics();
        return;
      }
      state.lyrics.lines = r.lines || []; state.lyrics.timed = !!(r.lines && r.lines.length);
      state.lyrics.text = r.text || ''; state.lyrics.source = r.source || '';
      if (state.layer === 'lyrics') { renderLyrics(); lyricsSync(true); }
    });
  }
  function renderLyrics() {
    var el = $('lyrics-body');
    if (!el) return;
    var l = state.lyrics;
    if (!l.videoId) { el.innerHTML = '<div class="state">Kein Titel ausgewählt.</div>'; return; }
    var html = '<div class="lyr-head"><div class="lyr-title">' + esc(l.title) + '</div><div class="lyr-sub">' + esc(l.sub) + '</div></div>';
    if (l.loading) html += '<div class="state">Songtext wird geladen …</div>';
    else if (l.error) html += '<div class="state">' + esc(l.error) + '</div>';
    else if (l.lines && l.lines.length) {
      html += '<div class="lyr-wrap" id="lyr-wrap"><div class="lyr-track" id="lyr-track"><div class="lyr-list" id="lyr-list">';
      for (var i = 0; i < l.lines.length; i++) {
        var ln = l.lines[i];
        var body = ln.t === '♪'
          ? '<span class="lyr-dots" aria-label="Instrumental"><i></i><i></i><i></i></span>'
          : '<span class="lyr-t">' + esc(ln.t) + '</span>';
        html += '<button type="button" class="lyr-line foc' + (ln.t === '♪' ? ' instr' : '') + '" data-act="lyr-jump" data-lyr="' + i + '" aria-label="' + (ln.t === '♪' ? 'Instrumental' : 'Zeile: ' + esc(ln.t)) + '">' + body + '</button>';
      }
      html += '</div></div></div>';
      html += '<div class="lyr-foot">' + (l.source ? '<span class="lyr-src">' + esc(l.source) + '</span>' : '') + '<span class="lyr-hint">' + (TV ? 'OK auf einer Zeile springt dorthin' : 'Zeile antippen, um dorthin zu springen') + '</span></div>';
      state.lyrics.active = -1;
    } else {
      html += '<div class="lyr-text">' + esc(l.text).replace(/\n/g, '<br>') + '</div>' +
        '<div class="lyr-note">Für diesen Titel liefert YouTube Music keine Zeitmarken – der Text läuft ohne Hervorhebung.</div>' +
        (l.source ? '<div class="lyr-src">' + esc(l.source) + '</div>' : '');
    }
    el.innerHTML = html;
  }
  function activeLyricIndex(ms) {
    var lines = state.lyrics.lines || [];
    var idx = -1;
    for (var i = 0; i < lines.length; i++) { if (lines[i].s <= ms) idx = i; else break; }
    return idx;
  }
  /* Called on every timeupdate: moves the highlight and centers the active line. */
  function lyricsSync(instant) {
    var l = state.lyrics;
    if (state.layer !== 'lyrics' || !l.lines || !l.lines.length) return;
    var lms = (!TV && state.tv.mode) ? Math.round(tvLivePos() * 1000) : Math.round((audio.currentTime || 0) * 1000);
    var idx = activeLyricIndex(lms);
    if (idx === l.active && !instant) return;
    l.active = idx;
    var nodes = document.querySelectorAll('#lyr-list .lyr-line');
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      var cls = 'lyr-line foc' + (n.className.indexOf('instr') >= 0 ? ' instr' : '') + (i === idx ? ' on' : '') + (i < idx ? ' was' : '') + (n.className.indexOf('focused') >= 0 ? ' focused' : '');
      if (n.className !== cls) n.className = cls;
    }
    centerLyrics(!!instant);
  }
  function centerLyrics(instant) {
    var wrap = $('lyr-wrap'), track = $('lyr-track'), list = $('lyr-list');
    if (!wrap || !track || !list) return;
    var lines = list.querySelectorAll('.lyr-line');
    if (!lines.length) return;
    var H = wrap.clientHeight;
    if (!H) return;
    var pad = Math.round(H * 0.42);
    if (list.style.paddingTop !== pad + 'px') { list.style.paddingTop = pad + 'px'; list.style.paddingBottom = pad + 'px'; }
    var off = 0;
    if (state.lyrics.active >= 0 && lines[state.lyrics.active]) {
      var line = lines[state.lyrics.active];
      off = Math.round(line.offsetTop + line.offsetHeight / 2 - H / 2);
      if (off < 0) off = 0;
    }
    if (instant) {
      track.style.webkitTransition = 'none'; track.style.transition = 'none';
      track.style.webkitTransform = 'translateY(' + (-off) + 'px)'; track.style.transform = 'translateY(' + (-off) + 'px)';
      void track.offsetHeight;
      track.style.webkitTransition = ''; track.style.transition = '';
    } else {
      track.style.webkitTransform = 'translateY(' + (-off) + 'px)'; track.style.transform = 'translateY(' + (-off) + 'px)';
    }
    track.setAttribute('data-off', String(off));
  }
  function jumpLyrics(i) {
    var l = state.lyrics;
    if (!l.lines || i < 0 || i >= l.lines.length) return;
    if (!TV && state.tv.mode) {
      var tsec = l.lines[i].s / 1000;
      if (state.tv.live) { state.tv.live.pos = tsec; state.tv.liveAt = Date.now(); }
      sendTvCmd('seek', tsec);
      lyricsSync(true);
      updateProgress();
      return;
    }
    try { audio.currentTime = l.lines[i].s / 1000; } catch (e) { /* ignore */ }
    lyricsSync(true);
    updateProgress();
  }

  /* ---------- RoomDeck TV link: phone pushes now-playing state + timed lyrics to /tvnow;
     RoomDeck TV polls it and posts remote commands (next, prev, toggle, stop) to /tvnowcmd. ---------- */
  var tvBridge = { timer: null, cmdTimer: null, busy: false, cmdBusy: false };
  function tvBridgeOn() { return !TV && !!state.key && !!nativeBridge(); }
  function tvLyricsState(item) {
    if (!item) return { state: 'idle', lyrics: null };
    var c = state.lyricsCache[item.videoId];
    if (!c || c.pending) return { state: 'loading', lyrics: null };
    if (c.lines && c.lines.length) return { state: 'ready', lyrics: { source: c.source || '', lines: c.lines } };
    return { state: 'none', lyrics: null };
  }
  function tvEnsureLyrics(item) {
    if (!item || !item.videoId || state.lyricsCache[item.videoId]) return;
    cachedLyrics(item, function () { pushTvStateSoon(); });
  }
  function tvNowPayload() {
    if (!TV && state.tv.mode && state.tv.live) {
      /* 1.5.0: while the TV plays, RoomDeck TV mirrors the TV (position extrapolated from /tvlive). */
      var td = state.tv.live, tls = tvLyricsStateFromLive(td);
      var tly = tls === 'ready' ? { source: td.lyrics.source || '', lines: td.lyrics.lines } : null;
      return { v: 1, ts: Date.now(), active: true, playing: !!td.playing, pos: Math.round(tvLivePos() * 100) / 100,
        dur: Number(td.dur) || 0, rate: Number(td.rate) || 1, item: td.item, lyricsState: tls, lyrics: tly };
    }
    var item = currentItem();
    if (!item || !playbackActive()) return { v: 1, ts: Date.now(), active: false, playing: false, pos: 0, dur: 0, rate: 1, item: null, lyricsState: 'idle', lyrics: null };
    var dur = (isFinite(audio.duration) && audio.duration > 0) ? Math.round(audio.duration * 100) / 100 : 0;
    var ly = tvLyricsState(item);
    return {
      v: 1, ts: Date.now(), active: true, playing: !audio.paused && !!audio.src,
      pos: Math.round((audio.currentTime || 0) * 100) / 100, dur: dur, rate: parseFloat(settings.speed) || 1,
      item: { videoId: item.videoId, title: item.title, sub: item.sub || '', thumb: item.thumb || '' },
      lyricsState: ly.state, lyrics: ly.lyrics
    };
  }
  function pushTvState() {
    if (!tvBridgeOn() || tvBridge.busy) return;
    tvBridge.busy = true;
    var payload = JSON.stringify(tvNowPayload());
    if (!TV && state.tv.mode) {
      /* In TV mode the phone's PlaybackService is stopped: write /tvnow directly so RoomDeck TV mirrors the TV. */
      var txhr = new XMLHttpRequest();
      var tdone = false;
      function tfin() { if (tdone) return; tdone = true; tvBridge.busy = false; }
      try { txhr.open('POST', '/tvnow?k=' + encodeURIComponent(state.key), true); } catch (eT) { tfin(); return; }
      txhr.setRequestHeader('Content-Type', 'application/json');
      txhr.timeout = 4000;
      txhr.onreadystatechange = function () { if (txhr.readyState === 4) tfin(); };
      txhr.onerror = tfin; txhr.ontimeout = tfin;
      try { txhr.send(payload); } catch (eT2) { tfin(); }
      return;
    }
    var M = nativeBridge();
    if (M && typeof M.tvNow === 'function') {
      /* 1.4.0: hand the snapshot to PlaybackService; it merges the live position and pushes /tvnow. */
      try { M.tvNow(payload); } catch (e0) { /* ignore */ }
      tvBridge.busy = false;
      return;
    }
    var xhr = new XMLHttpRequest();
    var done = false;
    function fin() { if (done) return; done = true; tvBridge.busy = false; }
    try { xhr.open('POST', '/tvnow?k=' + encodeURIComponent(state.key), true); } catch (e) { fin(); return; }
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.timeout = 4000;
    xhr.onreadystatechange = function () { if (xhr.readyState === 4) fin(); };
    xhr.onerror = fin; xhr.ontimeout = fin;
    try { xhr.send(payload); } catch (e2) { fin(); }
  }
  function pushTvStateSoon() { setTimeout(function () { pushTvState(); }, 120); }
  function startTvBridge() {
    if (tvBridge.timer) return;
    tvBridge.timer = setInterval(function () {
      pushTvState();
      /* While the phone plays, keep /tvstate fresh so the TV can show "Läuft auf dem Handy" and take over with the queue. */
      if (!TV && !state.tv.mode && currentItem() && (audio.src || state.resolving) && Date.now() - (state.handoffPubAt || 0) > 2500) publishHandoff();
    }, 700);
    /* Remote commands are polled natively while the phone plays; in TV mode the page polls /tvnowcmd itself. */
    if (!tvBridge.cmdTimer) tvBridge.cmdTimer = setInterval(pollTvCmd, 650);
    pushTvState();
  }
  /* Commands from the notification, the lock screen and RoomDeck TV (via PlaybackService). */
  window.__rdMediaCmd = function (cmd) {
    if (TV) return;
    if (cmd === 'next') nextTrack();
    else if (cmd === 'prev') prevTrack();
    else if (cmd === 'stop') stopPlayback();
    else if (cmd === 'pause') { if (!audio.paused) audio.pause(); }
    else if (cmd === 'play') { if (audio.paused) togglePlay(); }
    else if (cmd === 'toggle') togglePlay();
    pushTvStateSoon();
  };
  function pollTvCmd() {
    if (TV || !tvBridgeOn() || tvBridge.cmdBusy) return;
    var M = nativeBridge();
    /* While the phone plays, PlaybackService polls /tvnowcmd natively (also in the background). In TV mode the page polls. */
    if (!state.tv.mode && M && typeof M.tvNow === 'function') return;
    tvBridge.cmdBusy = true;
    var xhr = new XMLHttpRequest();
    var done = false;
    function fin() { if (done) return; done = true; tvBridge.cmdBusy = false; }
    try { xhr.open('GET', '/tvnowcmd?k=' + encodeURIComponent(state.key) + '&_=' + Date.now(), true); } catch (e) { fin(); return; }
    xhr.timeout = 3000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      fin();
      if (xhr.status !== 200 || !xhr.responseText) return;
      var cmds = [];
      try { var j = JSON.parse(xhr.responseText); cmds = (j && j.cmds) || []; } catch (e2) { return; }
      var ran = false;
      for (var i = 0; i < cmds.length; i++) {
        var c = cmds[i];
        if (state.tv.mode) {
          /* Commands from the RoomDeck-TV widgets steer the TV while the TV is the active player. */
          if (c === 'next' || c === 'prev' || c === 'toggle' || c === 'stop') { tvSendCmd(c); ran = true; }
        } else {
          if (c === 'next') { nextTrack(); ran = true; }
          else if (c === 'prev') { prevTrack(); ran = true; }
          else if (c === 'toggle') { togglePlay(); ran = true; }
          else if (c === 'stop') { stopPlayback(); ran = true; }
        }
      }
      if (ran) pushTvStateSoon();
    };
    xhr.onerror = fin; xhr.ontimeout = fin;
    try { xhr.send(); } catch (e3) { fin(); }
  }

  /* ---------- 1.5.0: two-way TV link (phone <-> RoomDeck Music TV) ----------
     TV -> phone: the TV app posts /tvlive every ~800 ms; the phone polls it every second and mirrors
     TV playback in the mini player and player. Its remote buttons post /tvcmd (prev, toggle, next,
     stop, play, pause, seek, shuffle, repeat, qplay, qremove); the TV polls /tvcmd every ~600 ms.
     Phone -> TV: "Auf TV" posts /tvstate with autoplay:true, silences the phone and the TV starts
     playing at the same position by itself. While the phone plays it publishes /tvstate every
     2.5 s (autoplay:false) so the TV can show "Läuft auf dem Handy" and take over with OK. */
  function tvLiveUsable() { return !TV && state.tv.mode && !!state.tv.live; }
  function tvLivePos() {
    var d = state.tv.live;
    if (!d) return 0;
    var pos = Number(d.pos) || 0;
    if (d.playing) pos += Math.max(0, (Date.now() - state.tv.liveAt) / 1000) * (Number(d.rate) || 1);
    var dur = Number(d.dur) || 0;
    if (dur > 0 && pos > dur) pos = dur;
    return Math.max(0, pos);
  }
  function tvLyricsStateFromLive(d) {
    if (d && d.lyrics && d.lyrics.lines && d.lyrics.lines.length) return 'ready';
    if (d && d.lyricsState === 'loading') return 'loading';
    return 'none';
  }
  function silenceLocalForTv() {
    var had = !!(audio.src || state.resolving || state.playing);
    state.token++;
    state.resolving = false;
    state.err = '';
    state.playing = false;
    state.pendingSeek = null;
    try { audio.pause(); } catch (e) { /* ignore */ }
    try { audio.removeAttribute('src'); audio.load(); } catch (e2) { /* ignore */ }
    if (had) reportPlayback(true);
  }
  function enterTvMode(j) {
    if (!j || !j.item || !j.item.videoId) return;
    silenceLocalForTv();
    state.tv.mode = true;
    state.tv.pending = false;
    state.tv.live = j;
    state.tv.liveAt = Date.now();
    state.tv.ignoreUntil = 0;
    updateMini(); updatePlayerUI(); updateProgress();
    if (state.layer === 'queue') renderQueue();
    if (state.layer === 'lyrics') { setLyricsFromTv(true); lyricsSync(true); }
    pushTvStateSoon();
  }
  function exitTvMode() {
    if (!state.tv.mode) return;
    state.tv.mode = false; state.tv.live = null; state.tv.pending = false;
    if (state.layer === 'lyrics') closeLayer();
    updateMini(); updatePlayerUI(); updateProgress();
    if (state.layer === 'queue') renderQueue();
    pushTvState();
  }
  function leaveTvForLocal() {
    if (TV || !state.tv.mode) return;
    sendTvCmd('stop');
    state.tv.mode = false; state.tv.live = null; state.tv.pending = false;
    state.tv.ignoreUntil = Date.now() + 8000;
    updateMini(); updatePlayerUI();
  }
  function setLyricsFromTv(force) {
    if (TV || !state.tv.live) return false;
    var d = state.tv.live, it = d.item || {};
    var l = { videoId: it.videoId || '', title: it.title || '', sub: it.sub || '', loading: false, error: '', text: '', source: '', lines: [], timed: false, seq: (state.lyrics.seq || 0) + 1, active: -1 };
    if (d.lyrics && d.lyrics.lines && d.lyrics.lines.length) {
      l.lines = d.lyrics.lines; l.timed = true; l.source = d.lyrics.source || '';
      var txt = [];
      for (var i = 0; i < l.lines.length; i++) if (l.lines[i].t !== '♪') txt.push(l.lines[i].t);
      l.text = txt.join('\n');
    } else if (d.lyricsState === 'loading') l.loading = true;
    else l.error = 'Für diesen Titel liefert YouTube Music keinen Songtext.';
    var cur = state.lyrics;
    var same = !force && cur.videoId === l.videoId && cur.loading === l.loading && cur.error === l.error && cur.lines.length === l.lines.length && cur.text === l.text && cur.source === l.source;
    if (same) return false;
    state.lyrics = l;
    if (state.layer === 'lyrics') { renderLyrics(); lyricsSync(true); }
    return true;
  }
  function handleLive(j) {
    if (TV || !j) return;
    var active = !!(j && j.active && j.item && j.item.videoId);
    var fresh = !(typeof j.ageMs === 'number' && j.ageMs > 4500);
    if (active && fresh) {
      if (state.tv.ignoreUntil && Date.now() < state.tv.ignoreUntil) return;
      var age = (Number(j.ageMs) || 0) / 1000;
      var lean = {
        active: true, playing: !!j.playing, rate: Number(j.rate) || 1, dur: Number(j.dur) || 0,
        pos: Math.max(0, (Number(j.pos) || 0) + (j.playing ? age * (Number(j.rate) || 1) : 0)),
        item: j.item, queue: j.queue || [], index: (typeof j.index === 'number') ? j.index : 0,
        shuffle: !!j.shuffle, repeat: j.repeat || 'off', lyricsState: j.lyricsState || 'none', lyrics: j.lyrics || null
      };
      if (!state.tv.mode) { enterTvMode(lean); return; }
      var cur = state.tv.live;
      if (state.tv.pending || !cur || !cur.item || cur.item.videoId !== lean.item.videoId || cur.playing !== lean.playing) {
        state.tv.pending = false;
        state.tv.live = lean; state.tv.liveAt = Date.now();
        updateMini(); updatePlayerUI(); updateProgress();
        if (state.layer === 'queue') renderQueue();
        if (state.layer === 'lyrics') setLyricsFromTv(false);
        return;
      }
      cur.queue = lean.queue; cur.index = lean.index; cur.shuffle = lean.shuffle; cur.repeat = lean.repeat; cur.dur = lean.dur;
      cur.lyricsState = lean.lyricsState; cur.lyrics = lean.lyrics;
      var est = cur.pos + (cur.playing ? ((Date.now() - state.tv.liveAt) / 1000) * (cur.rate || 1) : 0);
      if (!cur.playing || Math.abs(est - lean.pos) > 1.2) { cur.pos = lean.pos; state.tv.liveAt = Date.now(); }
      if (state.layer === 'lyrics') setLyricsFromTv(false);
      updatePlayerUI(); updateMini();
      return;
    }
    if (state.tv.mode) {
      if (!state.tv.pending) { exitTvMode(); return; }
      if (Date.now() - state.tv.pendingAt > 9000) exitTvMode();
    }
  }
  function pollTvLive() {
    if (TV || state.tv.livePolling || !state.key) return;
    state.tv.livePolling = true;
    var xhr = new XMLHttpRequest();
    var done = false;
    function fin() { if (done) return; done = true; state.tv.livePolling = false; }
    function stale() {
      if (!state.tv.mode) return;
      if (!state.tv.pending && Date.now() - state.tv.liveAt > 6000) exitTvMode();
      else if (state.tv.pending && Date.now() - state.tv.pendingAt > 9000) exitTvMode();
    }
    try { xhr.open('GET', '/tvlive?k=' + encodeURIComponent(state.key) + '&_=' + Date.now(), true); } catch (e) { fin(); return; }
    xhr.timeout = 2500;
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      fin();
      if (xhr.status === 200 && xhr.responseText) {
        var j = null; try { j = JSON.parse(xhr.responseText); } catch (e2) { j = null; }
        if (j) handleLive(j);
      } else stale();
    };
    xhr.onerror = function () { fin(); stale(); };
    xhr.ontimeout = function () { fin(); stale(); };
    try { xhr.send(); } catch (e3) { fin(); stale(); }
  }
  function sendTvCmd(cmd, pos, index) {
    if (TV) return;
    var body = { cmd: cmd };
    if (typeof pos === 'number' && isFinite(pos)) body.pos = pos;
    if (typeof index === 'number' && isFinite(index)) body.index = index;
    var xhr = new XMLHttpRequest();
    try { xhr.open('POST', '/tvcmd?k=' + encodeURIComponent(state.key || ''), true); } catch (e) { return; }
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.timeout = 2500;
    try { xhr.send(JSON.stringify(body)); } catch (e2) { /* ignore */ }
  }
  function tvSendCmd(cmd, pos, index) {
    if (TV || !state.tv.mode) return;
    var d = state.tv.live;
    if (cmd === 'stop') {
      sendTvCmd('stop');
      state.tv.mode = false; state.tv.live = null; state.tv.pending = false;
      state.tv.ignoreUntil = Date.now() + 5000;
      if (state.layer === 'lyrics') closeLayer();
      updateMini(); updatePlayerUI(); updateProgress();
      if (state.layer === 'queue') renderQueue();
      pushTvState();
      return;
    }
    sendTvCmd(cmd, pos, index);
    if (!d) return;
    if (cmd === 'toggle') { d.pos = tvLivePos(); state.tv.liveAt = Date.now(); d.playing = !d.playing; }
    else if (cmd === 'play') { if (!d.playing) { d.pos = tvLivePos(); state.tv.liveAt = Date.now(); d.playing = true; } }
    else if (cmd === 'pause') { if (d.playing) { d.pos = tvLivePos(); state.tv.liveAt = Date.now(); d.playing = false; } }
    else if (cmd === 'seek' && typeof pos === 'number') { d.pos = Math.max(0, pos); state.tv.liveAt = Date.now(); }
    else if (cmd === 'shuffle') d.shuffle = !d.shuffle;
    else if (cmd === 'repeat') d.repeat = d.repeat === 'off' ? 'all' : (d.repeat === 'all' ? 'one' : 'off');
    updatePlayerUI(); updateMini();
    pushTvStateSoon();
  }
  function tvQueueRemove(i) {
    var d = state.tv.live;
    if (!d) return;
    var q = d.queue || [];
    if (i < 0 || i >= q.length) return;
    sendTvCmd('qremove', null, i);
    var wasCur = (typeof d.index === 'number' && i === d.index);
    q.splice(i, 1);
    if (typeof d.index === 'number') {
      if (i < d.index) d.index--;
      else if (wasCur) d.index = Math.min(d.index, Math.max(0, q.length - 1));
    }
    if (!q.length) {
      state.tv.mode = false; state.tv.live = null; state.tv.pending = false;
      state.tv.ignoreUntil = Date.now() + 5000;
      if (state.layer === 'lyrics') closeLayer();
      updateMini(); updatePlayerUI(); updateProgress();
      pushTvState();
    } else if (wasCur) { d.pos = 0; state.tv.liveAt = Date.now(); }
    if (state.layer === 'queue') renderQueue();
  }
  function pullFromTv() {
    var d = state.tv.live;
    if (!d || !d.item) return;
    var pos = tvLivePos();
    var src = d.queue || [], q = [], i;
    for (i = 0; i < src.length; i++) { var s = src[i]; if (s && s.kind === 'song' && s.videoId) q.push({ kind: 'song', id: s.videoId, videoId: s.videoId, title: s.title || '', sub: s.sub || '', thumb: s.thumb || '' }); }
    if (!q.length) q = [{ kind: 'song', id: d.item.videoId, videoId: d.item.videoId, title: d.item.title || '', sub: d.item.sub || '', thumb: d.item.thumb || '' }];
    var idx = 0;
    for (i = 0; i < q.length; i++) if (q[i].videoId === d.item.videoId) { idx = i; break; }
    sendTvCmd('stop');
    state.tv.mode = false; state.tv.live = null; state.tv.pending = false;
    state.tv.ignoreUntil = Date.now() + 8000;
    state.queue = q; state.index = idx; state.shuffle = !!d.shuffle; state.repeat = d.repeat || 'off'; state.shuffleHist = [];
    state.pendingSeek = Math.max(0, pos);
    state.stopped = false;
    openLayer('player');
    loadCurrent();
    toast('Läuft jetzt auf dem Handy');
  }
  function publishHandoff() {
    if (TV || !state.key || state.tv.mode) return;
    var item = currentItem();
    if (!item || !(audio.src || state.resolving)) return;
    var payload = {
      ts: Date.now(),
      item: { videoId: item.videoId, title: item.title, sub: item.sub || '', thumb: item.thumb || '' },
      index: state.index, queue: state.queue, shuffle: !!state.shuffle, repeat: state.repeat,
      pos: Math.round((audio.currentTime || 0) * 100) / 100,
      playing: !audio.paused && !!audio.src,
      autoplay: false
    };
    state.handoffPubAt = Date.now();
    var xhr = new XMLHttpRequest();
    try { xhr.open('POST', '/tvstate?k=' + encodeURIComponent(state.key), true); } catch (e) { return; }
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.timeout = 4000;
    try { xhr.send(JSON.stringify(payload)); } catch (e2) { /* ignore */ }
  }
  function enterTvPending(p) {
    silenceLocalForTv();
    state.tv.mode = true; state.tv.pending = true; state.tv.pendingAt = Date.now();
    var dur = (isFinite(audio.duration) && audio.duration > 0) ? audio.duration : 0;
    state.tv.live = { active: true, playing: true, pos: p.pos, dur: dur, rate: parseFloat(settings.speed) || 1,
      item: p.item, queue: p.queue || [], index: p.index, shuffle: !!p.shuffle, repeat: p.repeat || 'off', lyricsState: 'loading', lyrics: null };
    state.tv.liveAt = Date.now();
    state.tv.ignoreUntil = 0;
    updateMini(); updatePlayerUI(); updateProgress();
    if (state.layer === 'queue') renderQueue();
    if (state.layer === 'lyrics') { setLyricsFromTv(true); lyricsSync(true); }
    pushTvState();
  }
  function startTvLive() {
    if (TV) return;
    setInterval(pollTvLive, 1000);
    pollTvLive();
    setInterval(function () {
      if (!state.tv.mode) return;
      updateMini(); updatePlayerUI(); updateProgress();
      if (state.layer === 'lyrics') lyricsSync(false);
    }, 500);
  }

  /* ---------- hand-off phone → TV: the phone stores the current state on its server,
     the TV polls it and offers „OK: übernehmen“ (track, position, queue, shuffle, repeat). ---------- */
  function sendToTv() {
    if (TV) return;
    if (state.tv.mode) { pullFromTv(); return; }
    var item = currentItem();
    if (!item) { toast('Noch kein Titel ausgewählt'); return; }
    var info = readInfo();
    if (!info) { toast('Nur in der Handy-App verfügbar'); return; }
    var payload = {
      ts: Date.now(),
      item: { videoId: item.videoId, title: item.title, sub: item.sub || '', thumb: item.thumb || '' },
      index: state.index, queue: state.queue, shuffle: !!state.shuffle, repeat: state.repeat,
      pos: Math.round((audio.currentTime || 0) * 100) / 100, playing: true, autoplay: true
    };
    var xhr = new XMLHttpRequest();
    try { xhr.open('POST', '/tvstate?k=' + encodeURIComponent(state.key || info.key || ''), true); } catch (e) { toast('Senden fehlgeschlagen'); return; }
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.timeout = 8000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status === 200) {
        state.handoffPubAt = Date.now();
        enterTvPending(payload);
        toast('Läuft jetzt auf dem Fernseher');
      } else toast('Fernseher nicht erreichbar');
    };
    xhr.onerror = function () { toast('Fernseher nicht erreichbar'); };
    xhr.ontimeout = function () { toast('Fernseher nicht erreichbar'); };
    try { xhr.send(JSON.stringify(payload)); } catch (e2) { toast('Senden fehlgeschlagen'); }
  }
  function startTvHandoff() {
    if (!TV || state.handoff.timer) return;
    state.handoff.timer = setInterval(pollTvHandoff, 2500);
    pollTvHandoff();
  }
  function pollTvHandoff() {
    if (!TV || !state.base || pair.active || state.handoff.polling) return;
    state.handoff.polling = true;
    var xhr = new XMLHttpRequest();
    function done() { state.handoff.polling = false; }
    try { xhr.open('GET', state.base + '/tvstate?k=' + encodeURIComponent(state.key), true); } catch (e) { done(); return; }
    xhr.timeout = 5000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status === 200 && xhr.responseText) {
        try {
          var j = JSON.parse(xhr.responseText);
          if (j && j.item && j.item.videoId) {
            var prev = state.handoff.data && state.handoff.data.ts;
            state.handoff.data = j;
            if (prev !== j.ts) renderHandoff();
          }
        } catch (e2) { /* ignore */ }
      }
      done();
    };
    xhr.onerror = function () { done(); };
    xhr.ontimeout = function () { done(); };
    try { xhr.send(); } catch (e3) { done(); }
  }
  function handoffVisible() {
    var d = state.handoff.data;
    if (!d || !d.item || !d.item.videoId) return false;
    if (!(d.ts > state.handoff.adoptedTs)) return false;
    if (Date.now() - d.ts > 10 * 60 * 1000) return false;
    return true;
  }
  function renderHandoff() {
    var el = $('tv-handoff');
    if (!el) return;
    if (!handoffVisible()) { el.style.display = 'none'; el.innerHTML = ''; return; }
    var d = state.handoff.data;
    el.innerHTML = '<button type="button" class="handoff-btn foc" data-act="tv-adopt"><span class="handoff-ico">' + icon('tv') + '</span>' +
      '<span class="handoff-meta"><span class="handoff-k">Läuft auf dem Handy</span><span class="handoff-t">' + esc(d.item.title) + ' · ' + RD.fmtTime(d.pos || 0) + '</span></span>' +
      '<span class="handoff-go">OK: übernehmen</span></button>';
    el.style.display = 'block';
  }
  function adoptHandoff() {
    var d = state.handoff.data;
    if (!d || !d.item || !d.item.videoId) return;
    var q = [], i;
    var src = d.queue || [];
    for (i = 0; i < src.length; i++) {
      var s = src[i];
      if (s && s.kind === 'song' && s.videoId) q.push({ kind: 'song', id: s.videoId, videoId: s.videoId, title: s.title || '', sub: s.sub || '', thumb: s.thumb || '' });
    }
    if (!q.length) q = [{ kind: 'song', id: d.item.videoId, videoId: d.item.videoId, title: d.item.title || '', sub: d.item.sub || '', thumb: d.item.thumb || '' }];
    var idx = 0;
    for (i = 0; i < q.length; i++) if (q[i].videoId === d.item.videoId) { idx = i; break; }
    state.queue = q; state.index = idx;
    state.shuffle = !!d.shuffle; state.repeat = d.repeat || 'off'; state.shuffleHist = [];
    state.handoff.adoptedTs = d.ts || 0;
    state.pendingSeek = Math.max(0, Number(d.pos) || 0);
    renderHandoff();
    openLayer('player');
    loadCurrent();
  }

  /* ---------- TV screensaver: dim + slow pixel shift after 45 s without input ---------- */
  var dimTimer = null;
  function wakeTv() {
    if (!TV) return;
    body.className = body.className.replace(/\s*\btv-dim\b/g, '');
    if (dimTimer) clearTimeout(dimTimer);
    if (settings.tvDim === 'off') return;
    dimTimer = setTimeout(function () {
      if (TV && settings.tvDim !== 'off') body.className += ' tv-dim';
    }, 45000);
  }

  /* ---------- design sheet ---------- */
  function renderDesign() {
    var el = $('design-body');
    var html = '<div class="opt-preview"><div class="opt-preview-art"></div><div class="opt-preview-meta"><div class="opt-preview-title">So sieht dein Design aus</div><div class="opt-preview-sub">' + esc(settings.bg) + ' · ' + esc(settings.accent) + ' · Glas ' + esc(settings.glass) + ' · ' + esc(settings.typeface) + '</div></div></div>';
    for (var g = 0; g < DESIGN.length; g++) {
      var grp = DESIGN[g];
      if (grp.section) { html += '<div class="opt-section">' + esc(grp.section) + '</div>'; continue; }
      html += '<div class="opt-group" data-group="' + grp.key + '"><div class="opt-label">' + esc(grp.label) + '</div><div class="chips">';
      for (var o = 0; o < grp.opts.length; o++) {
        var val = grp.opts[o][0], lab = grp.opts[o][1];
        var sw = grp.swatch ? '<span class="swatch sw-' + grp.swatch + '-' + val + '"></span>' : '';
        html += '<button type="button" class="chip foc' + (String(settings[grp.key]) === val ? ' on' : '') + '" data-act="set-opt" data-group="' + grp.key + '" data-val="' + val + '">' + sw + esc(lab) + '</button>';
      }
      html += '</div></div>';
    }
    html += '<button type="button" class="pillbtn dim opt-reset foc" data-act="reset-opts">Alles zurücksetzen</button>';
    if (state.homeHidden.length) html += '<button type="button" class="pillbtn dim opt-reset foc" data-act="home-unhide">Ausgeblendete Empfehlungen wieder zeigen (' + state.homeHidden.length + ')</button>';
    el.innerHTML = html;
  }

  /* ---------- account (YouTube Music login; handled by the phone app) ---------- */
  function refreshAccount(cb) {
    if (TV) { if (cb) cb(); return; }
    var M = nativeBridge();
    if (!M || typeof M.loginStatus !== 'function') { if (cb) cb(); return; }
    callNative('loginStatus', [], function (res) {
      if (res && res.ok) { state.account.loggedIn = !!res.loggedIn; state.account.name = res.name || ''; }
      if (cb) cb();
    });
  }
  function afterAccountChange() {
    state.cache = {};
    state.home.data = null; state.home.error = ''; state.home.loading = false;
    state.library = { feeds: {}, loading: {} };
    if (state.screen === 'home') loadHome();
    else if (state.screen === 'library') { renderLibrary(); if (TV) tvFocusScreen(); }
  }
  function accountStatus(msg, err) {
    var el = $('acct-status-main') || $('acct-status');
    if (!el) return;
    el.textContent = msg;
    el.className = 'tv-status' + (err ? ' err' : '');
  }
  function renderAccount() {
    var el = $('account-body');
    if (!el) return;
    var acc = state.account;
    var html = '';
    if (TV) {
      html += '<div class="tv-card"><h3>' + (acc.loggedIn ? 'Angemeldet als ' + esc(acc.name || 'YouTube Music') : 'Anmeldung im Handy') + '</h3>' +
        '<p>Der Fernseher nutzt die Anmeldung der Handy-App. Öffne auf dem Handy <b>RoomDeck Music</b>, tippe auf <b>Konto</b> und melde dich mit deinem YouTube-Music-Konto an. Danach erscheinen hier deine gelikten Titel und Playlists.</p>' +
        '<p>Musik und Mediathek laufen dabei über das Handy im gleichen WLAN.</p></div>';
      el.innerHTML = html;
      return;
    }
    var M = nativeBridge();
    if (!M || typeof M.loginStart !== 'function') {
      html += '<div class="tv-card"><h3>Nur in der Handy-App</h3><p>Die Anmeldung bei YouTube Music funktioniert nur in der installierten RoomDeck-Music-App auf dem Android-Handy.</p></div>';
      el.innerHTML = html;
      return;
    }
    if (acc.loggedIn) {
      html += '<div class="acct-card on"><div class="acct-badge">Angemeldet</div><div class="acct-name">' + esc(acc.name || 'YouTube Music') + '</div>' +
        '<p>Deine gelikten Titel, Playlists, Alben und Interpreten erscheinen in der Mediathek. Startseite und Suche nutzen deinen YouTube-Music-Verlauf – ohne Werbung.</p>' +
        '<div class="tv-col"><button type="button" class="pillbtn foc" data-act="account-logout">Abmelden</button></div>' +
        '<p class="acct-note">Bleibt die Mediathek leer oder kommt ein Fehler, melde dich ab und neu an – Google erneuert Anmelde-Cookies regelmäßig.</p></div>';
    } else {
      html += '<div class="tv-card"><h3>Mit YouTube Music anmelden</h3>' +
        '<p>Melde dich mit deinem Google-Konto an, das du für YouTube Music nutzt. RoomDeck Music zeigt danach deine <b>gelikten Titel, Playlists, Alben und Interpreten</b> und schlägt dir Musik passend zu deinem Geschmack vor.</p>' +
        '<div class="tv-step"><span class="tv-num">1</span><span class="tv-steptext">Unten auf <b>Mit YouTube Music anmelden</b> tippen. Es öffnet sich die Google-Anmeldeseite.</span></div>' +
        '<div class="tv-step"><span class="tv-num">2</span><span class="tv-steptext">Mit deinem Google-Konto anmelden und alle Schritte bestätigen, bis wieder <b>music.youtube.com</b> erscheint.</span></div>' +
        '<div class="tv-step"><span class="tv-num">3</span><span class="tv-steptext">Das Fenster schließt sich automatisch. Zurück in der App bist du angemeldet.</span></div>' +
        '<div class="tv-col"><button type="button" class="btn-accent foc acct-main" data-act="account-login">' + icon('user') + 'Mit YouTube Music anmelden</button>' +
        '<button type="button" class="btn-ghost foc" data-act="account-paste-toggle">Cookie einfügen (falls Login blockiert)</button></div>' +
        '<div class="acct-paste" id="acct-paste"' + (acc.pasteOpen ? '' : ' style="display:none"') + '>' +
        '<p>Am PC bei music.youtube.com anmelden, dort mit <b>F12 → Netzwerk</b> eine Anfrage an <span class="mono">youtubei</span> öffnen, in den Kopfzeilen den Wert von <b>cookie</b> kopieren (enthält <span class="mono">SAPISID</span> oder <span class="mono">__Secure-3PAPISID</span>) und hier einfügen.</p>' +
        '<textarea id="acct-cookie" class="inp acct-ta foc" rows="3" placeholder="SAPISID=…; __Secure-3PAPISID=…; …" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea>' +
        '<div class="tv-col"><button type="button" class="btn-accent foc" data-act="account-paste-save">Cookie speichern</button></div>' +
        '<div class="tv-status" id="acct-status"></div></div>' +
        '<div class="tv-status" id="acct-status-main"></div></div>';
      html += '<div class="acct-note"><b>Hinweis:</b> Die Anmeldung läuft in einem Fenster der App. Deine Zugangsdaten bleiben auf dem Handy gespeichert und werden nur für YouTube Music genutzt. Die Anmeldung ist für ein normales Google-Konto gedacht (keine Kinderkonten mit Elternaufsicht).</div>';
    }
    el.innerHTML = html;
  }
  function accountLoginStart() {
    accountStatus('Anmeldefenster wird geöffnet …', false);
    callNative('loginStart', [], function (res) {
      if (res && res.ok && res.loggedIn) {
        state.account.loggedIn = true; state.account.name = res.name || '';
        afterAccountChange(); renderAccount();
        toast('Angemeldet als ' + (res.name || 'YouTube Music'));
      } else if (res && res.cancelled) {
        accountStatus('Anmeldung abgebrochen.', true);
      } else {
        accountStatus('Anmeldung hat nicht geklappt: ' + ((res && res.error) || 'unbekannter Fehler') + '. Versuche es noch einmal oder nutze „Cookie einfügen“.', true);
      }
    });
  }
  function accountLogout() {
    callNative('loginLogout', [], function () {
      state.account.loggedIn = false; state.account.name = '';
      afterAccountChange(); renderAccount();
      toast('Abgemeldet');
    });
  }
  function accountPasteSave() {
    var ta = $('acct-cookie');
    var text = ta ? String(ta.value || '').replace(/^\s+|\s+$/g, '') : '';
    var st = $('acct-status');
    if (!text) { if (st) { st.className = 'tv-status err'; st.textContent = 'Bitte den Cookie-Wert einfügen.'; } return; }
    if (st) { st.className = 'tv-status'; st.textContent = 'Cookie wird geprüft …'; }
    callNative('loginPaste', [text], function (res) {
      if (res && res.ok && res.loggedIn) {
        state.account.loggedIn = true; state.account.name = res.name || '';
        afterAccountChange(); renderAccount();
        toast('Angemeldet als ' + (res.name || 'YouTube Music'));
      } else if (st) {
        st.className = 'tv-status err';
        st.textContent = 'Cookie nicht akzeptiert: ' + ((res && res.error) || 'unbekannter Fehler');
      }
    });
  }

  /* ---------- TV sheet (phone only) ---------- */
  function renderTvSheet() {
    var el = $('tv-body');
    var info = readInfo();
    var html = '';
    if (!info) {
      html += '<div class="tv-card"><h3>Nur in der Handy-App</h3><p>TV koppeln und TV-App installieren funktioniert in der installierten RoomDeck-Music-App auf dem Android-Handy. Dort ist der lokale Server eingebaut.</p></div>';
      el.innerHTML = html;
      return;
    }
    var base = 'http://' + info.ip + ':' + info.port;
    var wgt = base + '/tv.wgt';
    html += '<div class="tv-card"><h3>1 · Fernseher koppeln</h3>' +
      '<p>Öffne auf dem Samsung-TV <b>RoomDeck Music TV</b>. Der Fernseher zeigt einen 6-stelligen Code. Gib ihn hier ein:</p>' +
      '<div class="tv-code"><input id="tv-code" class="inp foc" maxlength="6" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="ABC123"><button type="button" class="btn-accent foc" data-act="tv-connect">Verbinden</button></div>' +
      '<div class="tv-status" id="tv-status"></div>' +
      '<p class="mono">Handy-Adresse: ' + esc(base) + '</p></div>';
    html += '<div class="tv-card"><h3>2 · TV-App auf den Samsung-TV bringen</h3>' +
      '<div class="tv-step"><span class="tv-num">1</span><span class="tv-steptext">Am TV den <b>Entwicklermodus</b> einschalten: <b>Apps</b> öffnen, auf der Fernbedienung <b>1 · 2 · 3 · 4 · 5</b> drücken (bei älteren Modellen: Apps → Zahnrad → Entwicklermodus), Entwicklermodus auf <b>Ein</b> stellen und den TV neu starten.</span></div>' +
      '<div class="tv-step"><span class="tv-num">2</span><span class="tv-steptext"><b>Apps2Samsung</b> auf dem Handy öffnen – am besten <b>3.3.3-beta</b> (ältere Versionen wie 3.3.1 scheitern beim Installieren). Noch nicht installiert? Dann lade den Helfer herunter und installiere ihn.</span></div>' +
      (info.helperOutdated ? '<div class="tv-status err">Auf dem Handy ist Apps2Samsung ' + esc(info.helperVersion || '') + ' installiert. Bitte 3.3.3-beta laden (Knopf unten) und die alte Version ersetzen.</div>' : '') +
      '<div class="tv-col">' +
      '<button type="button" class="pillbtn accent foc" data-act="tv-open-helper">' + icon('phone') + (info.helper ? (info.helperOutdated ? 'Apps2Samsung aktualisieren' : 'Apps2Samsung öffnen') : 'Apps2Samsung herunterladen') + '</button>' +
      '<button type="button" class="pillbtn foc" data-act="tv-send">' + icon('tv') + 'TV-App an Apps2Samsung senden</button>' +
      '<button type="button" class="btn-ghost foc" data-act="tv-copy">' + icon('copy') + 'Adresse kopieren</button>' +
      '</div>' +
      '<div class="tv-status" id="tv-install-status"></div>' +
      '<p class="mono">' + esc(wgt) + '</p>' +
      '<p>In Apps2Samsung auf <b>URL</b> tippen, die Adresse einfügen (falls nötig) und <b>Installieren</b> wählen. Der TV muss im gleichen WLAN wie das Handy sein. Zum Installieren der TV-App bleibt die App kurz geöffnet; beim Musik hören darfst du sie verlassen oder den Bildschirm ausschalten.</p>' +
      '<p><b>Wichtig gegen Fehler 118:</b> Die TV-App heißt jetzt <span class="mono">roomdeckmt</span> (App-ID <span class="mono">roomdeckmt.home</span>, genau 10 Zeichen – Tizen-TV-Paket-IDs brauchen 10). In Apps2Samsung auf dem App-Blatt <b>„Unter neuer Paket-ID installieren“ ausschalten</b> und unter <b>Einstellungen → Installieren → Signierung</b> <b>„Tizen certificate“ (Tizen-Zertifikat)</b> wählen – dein 2017er-TV lehnt neu ausgestellte Samsung-Zertifikate ab. Im Protokoll muss <span class="mono">app_id[roomdeckmt.home]</span> stehen.</p></div>';
    html += '<div class="tv-card"><h3>3 · RoomDeck TV (Glas-Startbildschirm)</h3>' +
      '<p>Mit <b>RoomDeck TV</b> werden Musik-Player und synchroner Songtext zu Widgets auf dem Startbildschirm. Öffne RoomDeck TV auf dem Fernseher – der 6-stellige Code steht oben rechts. Gib ihn hier ein:</p>' +
      '<div class="tv-code"><input id="rdtv-code" class="inp foc" maxlength="6" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="ABC123"><button type="button" class="btn-accent foc" data-act="rdtv-connect">Verbinden</button></div>' +
      '<div class="tv-status" id="rdtv-status"></div>' +
      '<p>Die Widgets (Player mit Weiter/Stopp, Songtext mit leuchtender Zeile) richtest du im RoomDeck Studio unter <b>TV-App</b> ein und sendest sie an den TV. Lass RoomDeck Music auf dem Handy geöffnet, damit Spielstand und Songtext synchron ankommen.</p></div>';
    html += '<div class="tv-card"><h3>4 · Wenn der TV „anderes Zertifikat“ meldet</h3>' +
      '<p>Meldet der Fernseher beim Aktualisieren <b>„Die installierte Kopie wurde mit einem anderen Zertifikat signiert“</b> (Dialog „RoomDeck-Music-TV ersetzen?“), ist das kein Fehler der App: Apps2Samsung signiert die TV-App für jeden Fernseher neu. Tippe im Dialog auf <b>Entfernen und installieren</b>.</p>' +
      '<div class="tv-step"><span class="tv-num">1</span><span class="tv-steptext">Im Dialog <b>Entfernen und installieren</b> wählen. Die alte Kopie und ihre Daten auf dem TV werden dabei gelöscht.</span></div>' +
      '<div class="tv-step"><span class="tv-num">2</span><span class="tv-steptext">Die TV-App installiert sich neu und zeigt wieder einen <b>6-stelligen Code</b>. Kopple den Fernseher oben unter <b>1 · Fernseher koppeln</b> erneut.</span></div>' +
      '<div class="tv-step"><span class="tv-num">3</span><span class="tv-steptext">In Apps2Samsung unter <b>Einstellungen → Installieren</b> die Option <b>„Immer neues Zertifikat“</b> ausschalten. Dann behält derselbe TV sein Zertifikat und spätere Updates laufen ohne Nachfrage durch.</span></div>' +
      '<div class="tv-step"><span class="tv-num">4</span><span class="tv-steptext">Bleibt es bei <b>install failed[118]</b>: Apps2Samsung auf <b>3.3.3-beta</b> aktualisieren, „Unter neuer Paket-ID installieren“ ausschalten und unter <b>Einstellungen → Installieren → Signierung</b> <b>„Tizen certificate“</b> wählen. Im Protokoll muss <span class="mono">app_id[roomdeckmt.home]</span> stehen; steht dort eine Zufalls-ID wie <span class="mono">ZO5f…</span> oder die alte <span class="mono">roomdeckmusictv3</span>, ist noch die alte TV-App aktiv. Erst wenn <span class="mono">installing[…]</span> erscheint, hilft bei 118 nur noch Platz am TV (ca. 250 MB) oder die alte Kopie löschen.</span></div></div>';
    el.innerHTML = html;
  }
  function connectRoomTvFromInput() {
    var inp = $('rdtv-code');
    if (!inp) return;
    var code = String(inp.value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    inp.value = code.toUpperCase();
    var st = $('rdtv-status');
    function say(msg, err) { if (st) { st.textContent = msg; st.className = 'tv-status' + (err ? ' err' : ''); } }
    if (code.length !== 6) { say('Bitte den 6-stelligen Code oben rechts in RoomDeck TV eingeben.', true); return; }
    say('Verbinde mit RoomDeck TV …', false);
    if (!nativeBridge()) { say('Verbunden! RoomDeck TV zeigt jetzt Player und Songtext. (Testmodus)', false); return; }
    callNative('connectRoomTv', [code], function (res) {
      if (res && res.ok) say('Verbunden! RoomDeck TV zeigt jetzt Player und Songtext. Code: ' + code.toUpperCase(), false);
      else say('Hat nicht geklappt: ' + ((res && res.error) || 'Keine Verbindung') + '. Ist RoomDeck TV geöffnet und im gleichen WLAN?', true);
    });
  }
  function tvStatus(msg, err) {
    var el = $('tv-status');
    if (!el) return;
    el.textContent = msg;
    el.className = 'tv-status' + (err ? ' err' : '');
  }
  function connectFromInput() {
    var inp = $('tv-code');
    if (!inp) return;
    var code = String(inp.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    inp.value = code;
    if (code.length !== 6) { tvStatus('Bitte den 6-stelligen Code vom Fernseher eingeben.', true); return; }
    tvStatus('Verbinde mit dem Fernseher …', false);
    if (!nativeBridge()) {
      tvStatus('Verbunden! Der Fernseher lädt jetzt die App. (Testmodus)', false);
      return;
    }
    callNative('connectTv', [code], function (res) {
      if (res && res.ok) {
        tvStatus('Verbunden! Der Fernseher zeigt jetzt die Musik. Code: ' + code, false);
      } else {
        tvStatus('Hat nicht geklappt: ' + ((res && res.error) || 'Keine Verbindung') + '. Prüfe das WLAN und versuche es noch einmal.', true);
      }
    });
  }

  /* ---------- tv pairing overlay ---------- */
  var pair = { code: '', since: 0, timer: null, polling: false, active: false };
  function newPairCode() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var out = '';
    for (var i = 0; i < 6; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
    return out;
  }
  function startPairing() {
    pair.code = newPairCode();
    pair.since = Math.floor(Date.now() / 1000) - 2;
    pair.active = true;
    $('pair').className = 'overlay on';
    renderPair();
    schedulePairPoll(400);
  }
  function stopPairing() {
    pair.active = false;
    if (pair.timer) { clearTimeout(pair.timer); pair.timer = null; }
    $('pair').className = 'overlay';
  }
  function renderPair() {
    var el = $('pair');
    var code = pair.code;
    var spaced = code.split('').join('</span><span>');
    el.innerHTML = '<div class="pair-wrap">' +
      '<div class="pair-badge">RoomDeck Music TV</div>' +
      '<div class="pair-h">Mit dem Handy verbinden</div>' +
      '<div class="pair-code"><span>' + spaced + '</span></div>' +
      '<div class="pair-wait"><span class="spinner"></span>Warte auf das Handy …</div>' +
      '<div class="pair-p">Öffne auf dem Handy <b>RoomDeck Music</b>, tippe oben auf <b>TV</b> und gib diesen Code ein. Das Handy schickt die Verbindung dann automatisch an diesen Fernseher.</div>' +
      '<div class="pair-help"><b>Tipp:</b> Handy und Fernseher müssen im gleichen WLAN sein. Der Fernseher braucht nur einmal gekoppelt zu werden – danach merkt er sich das Handy. Klappt etwas nicht, starte die App auf dem Fernseher neu, dann erscheint ein neuer Code.</div>' +
      '</div>';
  }
  function schedulePairPoll(ms) {
    if (!pair.active) return;
    if (pair.timer) clearTimeout(pair.timer);
    pair.timer = setTimeout(pairPoll, ms);
  }
  function pairPoll() {
    if (!pair.active || pair.polling) return;
    pair.polling = true;
    var topic = 'rdm-tv-' + pair.code.toLowerCase();
    var url = NTFY + topic + '/json?poll=1&since=' + pair.since;
    var xhr = new XMLHttpRequest();
    var finished = false;
    function done(nextMs) {
      if (finished) return;
      finished = true;
      pair.polling = false;
      if (pair.active) schedulePairPoll(nextMs || 2500);
    }
    xhr.open('GET', url, true);
    xhr.timeout = 12000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status === 200 && xhr.responseText) {
        var lines = xhr.responseText.split('\n');
        for (var i = 0; i < lines.length; i++) {
          var line = lines[i].replace(/^\s+|\s+$/g, '');
          if (!line) continue;
          try {
            var o = JSON.parse(line);
            if (o && o.event === 'message' && typeof o.message === 'string' && o.message.indexOf('RDMUSIC ') === 0) {
              if (handlePairMessage(o.message)) { done(999999); return; }
            }
          } catch (e) { /* ignore malformed line */ }
        }
      }
      done(2500);
    };
    xhr.ontimeout = function () { done(3000); };
    xhr.onerror = function () { done(4000); };
    try { xhr.send(); } catch (e2) { done(4000); }
  }
  function handlePairMessage(msg) {
    var parts = msg.split(' ');
    if (parts.length < 3) return false;
    var base = parts[1], key = parts[2];
    if (!/^http:\/\/[0-9A-Za-z.\-]+:\d{2,5}$/.test(base)) return false;
    if (!/^[A-Za-z0-9_\-]{8,80}$/.test(key)) return false;
    pingPhone(base, key, function (ok) {
      if (!ok) return;
      LS.set('pair', { base: base, key: key });
      stopPairing();
      state.base = base; state.key = key;
      startApp();
      toast('Mit dem Handy verbunden');
    });
    return true;
  }
  function pingPhone(base, key, cb) {
    var xhr = new XMLHttpRequest();
    var once = false;
    function fin(ok) { if (once) return; once = true; cb(ok); }
    try { xhr.open('GET', base + '/ping?k=' + encodeURIComponent(key), true); } catch (e) { fin(false); return; }
    xhr.timeout = 6000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status === 200 && xhr.responseText) {
        try {
          var j = JSON.parse(xhr.responseText);
          if (j && j.app === 'RoomDeck Music') {
            state.account.loggedIn = !!j.loggedIn;
            state.account.name = j.name || '';
            fin(true);
          } else fin(false);
        } catch (e2) { fin(false); }
      } else fin(false);
    };
    xhr.ontimeout = function () { fin(false); };
    xhr.onerror = function () { fin(false); };
    try { xhr.send(); } catch (e3) { fin(false); }
  }
  function checkPaired() {
    pingPhone(state.base, state.key, function (ok) {
      if (ok) { startApp(); return; }
      // Phone unreachable: show status + retry / new pairing
      var el = $('pair');
      el.className = 'overlay on';
      el.innerHTML = '<div class="pair-wrap">' +
        '<div class="pair-badge">RoomDeck Music TV</div>' +
        '<div class="pair-h">Handy nicht erreichbar</div>' +
        '<div class="pair-p">Der Fernseher kennt dein Handy (' + esc(state.base.replace(/^http:\/\//, '')) + '), bekommt aber keine Verbindung. Ist das Handy im gleichen WLAN und die RoomDeck-Music-App geöffnet?</div>' +
        '<div style="margin-top:26px"><button type="button" class="pillbtn accent foc" data-act="pair-retry" id="pair-retry-btn">Erneut versuchen</button> ' +
        '<button type="button" class="pillbtn foc" data-act="pair-new">Neuen Code zeigen</button></div></div>';
      if (TV) { var b = $('pair-retry-btn'); if (b) { F.el = null; setFocus(b); } }
    });
  }

  /* ---------- navigation & layers ---------- */
  function scrollTop() { $('main').scrollTop = 0; }
  function showScreens() {
    var ids = ['home', 'explore', 'search', 'library', 'collection'];
    for (var i = 0; i < ids.length; i++) {
      var el = $('scr-' + ids[i]);
      el.className = 'screen' + (ids[i] === state.screen ? ' on' : '');
    }
    var tabs = document.querySelectorAll('.tab');
    for (var t = 0; t < tabs.length; t++) tabs[t].className = 'tab foc' + (tabs[t].getAttribute('data-tab') === state.tab ? ' on' : '');
  }
  function selectTab(tab) {
    state.tab = tab; state.screen = tab;
    showScreens(); scrollTop();
    if (tab === 'home') {
      if (!state.home.data && !state.home.loading) loadHome(); else { renderHome(); if (TV) tvFocusScreen(); }
    } else if (tab === 'explore') {
      if (state.explore.loading) { renderExplore(); }
      else if (!state.explore.data || state.explore.tab !== state.explore.loadedFor) loadExplore(state.explore.tab);
      else { renderExplore(); if (TV) tvFocusScreen(); }
    } else if (tab === 'search') {
      renderSearchResults();
      if (TV) {
        var inp = $('search-input');
        if (inp && !inp.value) setFocus(inp); else tvFocusScreen();
      }
    } else if (tab === 'library') {
      renderLibrary();
      if (TV) tvFocusScreen();
    }
  }
  function openLayer(name) {
    if (name === 'tv' && TV) return;
    if (name === 'player') state.playLayer = true;
    if (name === 'queue') {
      state.queueFromPlayer = (state.layer === 'player' || state.playLayer);
    }
    state.layer = name;
    $('player').className = 'overlay' + ((name === 'player' || (state.playLayer && name === 'queue')) ? ' on' : '');
    $('sheet-queue').className = 'sheet' + (name === 'queue' ? ' on' : '');
    $('sheet-design').className = 'sheet' + (name === 'design' ? ' on' : '');
    $('sheet-account').className = 'sheet' + (name === 'account' ? ' on' : '');
    $('sheet-lyrics').className = 'sheet' + (name === 'lyrics' ? ' on' : '');
    $('sheet-tv').className = 'sheet' + (name === 'tv' ? ' on' : '');
    if (name === 'player') updatePlayerUI();
    if (name === 'design') renderDesign();
    if (name === 'account') renderAccount();
    if (name === 'tv') renderTvSheet();
    if (name === 'queue') renderQueue();
    if (name === 'lyrics') renderLyrics();
    if (TV) {
      F.el = null;
      var root = activeRoot();
      if (root) setFocus(firstFocusable(root));
    }
  }
  function closeLayer() {
    var name = state.layer;
    if (name === 'queue' && state.queueFromPlayer) {
      state.layer = 'player';
      $('sheet-queue').className = 'sheet';
      if (TV) { F.el = null; setFocus(firstFocusable($('player'))); }
      return;
    }
    if (name === 'player') state.playLayer = false;
    state.layer = null;
    $('player').className = 'overlay';
    $('sheet-queue').className = 'sheet';
    $('sheet-design').className = 'sheet';
    $('sheet-account').className = 'sheet';
    $('sheet-lyrics').className = 'sheet';
    $('sheet-tv').className = 'sheet';
    // A sheet opened from the player (song lyrics) returns to the player.
    if (state.playLayer) {
      state.layer = 'player';
      $('player').className = 'overlay on';
      updatePlayerUI();
      if (TV) { F.el = null; var fp = firstFocusable($('player')); if (fp) setFocus(fp); }
      return;
    }
    if (TV) { F.el = null; var fb = firstFocusable(activeRoot()); if (fb) setFocus(fb); }
  }
  function closeTop() {
    if (state.layer) { closeLayer(); return true; }
    return false;
  }
  function goBack() {
    if (state.layer) {
      if (state.layer === 'queue' && state.queueFromPlayer) {
        state.layer = 'player';
        $('sheet-queue').className = 'sheet';
        if (TV) { F.el = null; setFocus(firstFocusable($('player'))); }
        return;
      }
      closeLayer();
      return;
    }
    if (state.screen === 'collection') { backFromCollection(); return; }
    if (state.tab !== 'home') { selectTab('home'); return; }
  }
  function backFromCollection() {
    state.screen = state.tab;
    showScreens(); scrollTop();
    if (state.screen === 'library') renderLibrary();
    if (state.screen === 'explore') renderExplore();
    if (state.screen === 'search') renderSearchResults();
    if (state.screen === 'home') renderHome();
    if (TV) tvFocusScreen();
  }
  window.__rdBack = function () {
    if (state.layer) { goBack(); return true; }
    if (state.screen === 'collection') { backFromCollection(); return true; }
    if (state.tab !== 'home') { selectTab('home'); return true; }
    return false;
  };
  /* roomdeckmusic://tv?code=ABC123 – opened from a QR code or link on the phone */
  window.__rdPairCode = function (code) {
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (TV || code.length !== 6) return;
    openLayer('tv');
    var inp = $('tv-code');
    if (inp) { inp.value = code; connectFromInput(); }
  };

  /* ---------- TV focus engine ---------- */
  function isShown(el) {
    if (!el || !el.getBoundingClientRect) return false;
    var r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2;
  }
  function activeRoot() {
    var ids = ['sheet-design', 'sheet-account', 'sheet-lyrics', 'sheet-queue', 'sheet-tv'];
    for (var i = 0; i < ids.length; i++) if ($(ids[i]).className.indexOf('on') >= 0) return $(ids[i]);
    if ($('pair').className.indexOf('on') >= 0) return $('pair');
    if ($('player').className.indexOf('on') >= 0) return $('player');
    return $('app');
  }
  function firstFocusable(root) {
    if (!root) return null;
    var n = root.querySelectorAll('.foc');
    for (var i = 0; i < n.length; i++) if (isShown(n[i])) return n[i];
    return null;
  }
  function focusables() {
    var root = activeRoot();
    if (!root) return [];
    var n = root.querySelectorAll('.foc');
    var out = [];
    for (var i = 0; i < n.length; i++) if (isShown(n[i])) out.push(n[i]);
    return out;
  }
  function setFocus(el) {
    if (F.el === el) return;
    if (F.el) F.el.className = F.el.className.replace(/\s*\bfocused\b/g, '');
    F.el = el || null;
    if (!F.el) return;
    if (F.el.className.indexOf('focused') < 0) F.el.className = F.el.className + ' focused';
    try { F.el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    catch (e) { try { F.el.scrollIntoView(false); } catch (e2) { /* ignore */ } }
  }
  function overlap1(a1, a2, b1, b2) {
    var lo = Math.max(a1, b1), hi = Math.min(a2, b2);
    return hi > lo ? hi - lo : 0;
  }
  function moveFocus(dir) {
    var list = focusables();
    if (!list.length) { F.el = null; return; }
    var curEl = F.el && list.indexOf(F.el) >= 0 ? F.el : null;
    if (!curEl) { setFocus(list[0]); return; }
    var cur = curEl.getBoundingClientRect();
    var cx = cur.left + cur.width / 2, cy = cur.top + cur.height / 2;
    var best = null, bestScore = 1e18;
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c === curEl) continue;
      var r = c.getBoundingClientRect();
      var dx = (r.left + r.width / 2) - cx;
      var dy = (r.top + r.height / 2) - cy;
      var primary, secondary, ov;
      if (dir === 'left') { if (dx > -10) continue; primary = -dx; secondary = Math.abs(dy); ov = overlap1(cur.top, cur.bottom, r.top, r.bottom); }
      else if (dir === 'right') { if (dx < 10) continue; primary = dx; secondary = Math.abs(dy); ov = overlap1(cur.top, cur.bottom, r.top, r.bottom); }
      else if (dir === 'up') { if (dy > -10) continue; primary = -dy; secondary = Math.abs(dx); ov = overlap1(cur.left, cur.right, r.left, r.right); }
      else { if (dy < 10) continue; primary = dy; secondary = Math.abs(dx); ov = overlap1(cur.left, cur.right, r.left, r.right); }
      var score = primary + secondary * 2.6 - ov * 1.8;
      if (score < bestScore) { bestScore = score; best = c; }
    }
    if (best) setFocus(best);
  }
  function tvActivate() {
    var el = F.el;
    if (!el) { var f = firstFocusable(activeRoot()); if (f) setFocus(f); return; }
    if (el.tagName === 'INPUT') { try { el.focus(); } catch (e) { /* ignore */ } return; }
    try { el.click(); } catch (e2) { /* ignore */ }
  }
  function tvFocusFirst(root) {
    if (!root) return;
    var n = root.querySelectorAll('.foc');
    for (var i = 0; i < n.length; i++) if (isShown(n[i])) { setFocus(n[i]); return; }
  }
  function tvFocusScreen() {
    if (!TV || state.layer) return;
    var root = $('scr-' + state.screen);
    if (!root) return;
    // Prefer content (cards / rows) over header controls
    var content = root.querySelector('.shelf-row .card, .rows .row, .col-actions .pillbtn, .segbtn, .lib-card')
    if (content && isShown(content)) { setFocus(content); return; }
    tvFocusFirst(root);
  }
  function fitStage() {
    var w = window.innerWidth || 1920, h = window.innerHeight || 1080;
    var s = Math.min(w / 1920, h / 1080);
    var st = $('stage');
    st.style.transform = 'scale(' + s + ')';
    st.style.left = Math.max(0, Math.round((w - 1920 * s) / 2)) + 'px';
    st.style.top = Math.max(0, Math.round((h - 1080 * s) / 2)) + 'px';
  }

  /* ---------- click handling ---------- */
  function shelvesForScreen() {
    if (state.screen === 'home') return state.home.data ? visibleHomeShelves() : null;
    if (state.screen === 'explore') return state.explore.data ? state.explore.data.shelves : null;
    if (state.screen === 'search') return state.search.shelves;
    if (state.screen === 'collection') return state.collection.shelves;
    if (state.screen === 'library') return [state.history];
    return null;
  }
  function onItemAct(el) {
    var sh = el.getAttribute('data-sh');
    var it = parseInt(el.getAttribute('data-it'), 10);
    var item = null, list = null, idx = it;
    if (sh === 'c') {
      var tracks = (state.collection.data && state.collection.data.items) || [];
      item = tracks[it]; list = tracks;
    } else if (sh === 'h') {
      item = state.history[it]; list = state.history;
    } else {
      var shelves = shelvesForScreen();
      if (!shelves || !shelves[sh]) return;
      list = shelves[sh].items; item = list[it];
    }
    if (!item) return;
    if (item.kind === 'song' && item.videoId) playFrom(list, idx);
    else if (item.browseId) openCollection(item);
  }

  function onClick(ev) {
    var t = ev.target;
    if (TV) wakeTv();
    if (state.search.suggestOpen && !closestEl(t, '#search-suggest') && !closestEl(t, '#search-input')) {
      state.search.suggestOpen = false;
      renderSuggest();
    }
    var actEl = closestEl(t, '[data-act]');
    if (!actEl) {
      var tabEl = closestEl(t, '[data-tab]');
      if (tabEl) selectTab(tabEl.getAttribute('data-tab'));
      return;
    }
    var act = actEl.getAttribute('data-act');
    if (act === 'item') { onItemAct(actEl); return; }
    if (act === 'card') { onItemAct(actEl); return; }
    if (act === 'open-player') { openLayer('player'); return; }
    if (act === 'close-player') { closeLayer(); return; }
    if (act === 'toggle') { togglePlay(); return; }
    if (act === 'next') { nextTrack(); return; }
    if (act === 'prev') { prevTrack(); return; }
    if (act === 'shuffle') { toggleShuffle(); return; }
    if (act === 'repeat') { toggleRepeat(); return; }
    if (act === 'queue') { openLayer('queue'); return; }
    if (act === 'close-sheet') { closeLayer(); return; }
    if (act === 'design') { openLayer('design'); return; }
    if (act === 'account') { openLayer('account'); return; }
    if (act === 'account-login') { accountLoginStart(); return; }
    if (act === 'account-logout') { accountLogout(); return; }
    if (act === 'account-paste-toggle') {
      state.account.pasteOpen = !state.account.pasteOpen;
      renderAccount();
      if (state.account.pasteOpen) { var pacta = $('acct-cookie'); if (pacta) { try { pacta.focus(); } catch (eF) { /* ignore */ } } }
      return;
    }
    if (act === 'account-paste-save') { accountPasteSave(); return; }
    if (act === 'tv') { openLayer('tv'); return; }
    if (act === 'retry-home') { loadHome(true); return; }
    if (act === 'retry-explore') { loadExplore(state.explore.tab, true); return; }
    if (act === 'retry-search') { doSearch(state.search.q); return; }
    if (act === 'retry-collection') { if (state.collection.item) openCollectionReload(); return; }
    if (act === 'explore-tab') { loadExplore(actEl.getAttribute('data-val')); return; }
    if (act === 'col-back') { backFromCollection(); return; }
    if (act === 'col-play') { var s1 = collectionSongs(); if (s1.length) playFrom(s1, 0); else toast('Keine Titel gefunden'); return; }
    if (act === 'col-shuffle') {
      var s2 = collectionSongs(); if (!s2.length) { toast('Keine Titel gefunden'); return; }
      state.shuffle = true;
      var start = Math.floor(Math.random() * s2.length);
      playFrom(s2, start);
      updatePlayerUI();
      return;
    }
    if (act === 'set-opt') {
      var grp = actEl.getAttribute('data-group'), val = actEl.getAttribute('data-val');
      settings[grp] = val; LS.set('settings', settings);
      if (grp === 'sleep') setSleepTimer(val);
      applySettings(); renderDesign();
      if (grp === 'qualityWifi') toast('WLAN & Stand: ' + qualityLabel(val));
      if (grp === 'qualityMobile') toast('Mobilfunk: ' + qualityLabel(val));
      if (grp === 'speed') toast('Geschwindigkeit: ' + (val === '1' ? 'Normal' : val.replace('.', ',') + '×'));
      if (grp === 'xfade') toast('Überblendung: ' + (val === 'off' ? 'Aus' : val + ' Sekunden'));
      if (grp === 'autoplay') toast('Autoplay: ' + (val === 'on' ? 'An' : 'Aus'));
      if (grp === 'privacy') toast(val === 'on' ? 'Privat hören: An – der Verlauf wird nicht gespeichert' : 'Privat hören: Aus');
      if (grp === 'norm') toast('Lautstärke-Normalisierung: ' + (val === 'on' ? 'An' : 'Aus'));
      if (grp === 'eqPreset') toast('Equalizer: ' + (val === 'off' ? 'Aus' : (val === 'bass' ? 'Bass' : (val === 'vocal' ? 'Gesang' : (val === 'highs' ? 'Höhen' : 'Raum')))));
      if ((grp === 'eqPreset' || grp === 'norm') && fxWanted()) {
        if (!initAudioFx()) toast('Equalizer wird von diesem Gerät nicht unterstützt – Wiedergabe bleibt unverändert');
        else { applyAudioFx(); resumeAudioFx(); }
      }
      if (grp === 'tvDim' && TV) wakeTv();
      if (TV) {
        var chips = $('design-body').querySelectorAll('.chip');
        for (var i = 0; i < chips.length; i++) if (chips[i].getAttribute('data-group') === grp && chips[i].getAttribute('data-val') === val) { F.el = null; setFocus(chips[i]); break; }
      }
      return;
    }
    if (act === 'reset-opts') {
      for (var k in DESIGN_DEFAULT) if (Object.prototype.hasOwnProperty.call(DESIGN_DEFAULT, k)) settings[k] = DESIGN_DEFAULT[k];
      setSleepTimer('off');
      LS.set('settings', settings);
      setVolume(1); clearFade();
      applySettings(); renderDesign();
      if (TV) { wakeTv(); F.el = null; var ch = $('design-body').querySelector('.chip'); if (ch) setFocus(ch); }
      toast('Design zurückgesetzt');
      return;
    }
    if (act === 'q-jump') {
      var qji = parseInt(actEl.getAttribute('data-it'), 10);
      if (!TV && state.tv.mode) { sendTvCmd('qplay', null, qji); closeLayer(); return; }
      jumpTo(qji); return;
    }
    if (act === 'q-remove') {
      ev.stopPropagation();
      var qri = parseInt(actEl.getAttribute('data-it'), 10);
      if (!TV && state.tv.mode) { tvQueueRemove(qri); return; }
      queueRemove(qri); return;
    }
    if (act === 'q-up') { ev.stopPropagation(); queueMove(parseInt(actEl.getAttribute('data-it'), 10), -1); return; }
    if (act === 'q-down') { ev.stopPropagation(); queueMove(parseInt(actEl.getAttribute('data-it'), 10), 1); return; }
    if (act === 'q-nextmove') { ev.stopPropagation(); queuePlayNext(parseInt(actEl.getAttribute('data-it'), 10)); return; }
    if (act === 'q-history') { playFrom(state.history, parseInt(actEl.getAttribute('data-it'), 10)); return; }
    if (act === 'col-queue') { addCollectionToQueue(); return; }
    if (act === 'lyrics') { openLyrics(); return; }
    if (act === 'send-tv') { sendToTv(); return; }
    if (act === 'tv-adopt') { adoptHandoff(); return; }
    if (act === 'home-hide') {
      var hTitle = actEl.getAttribute('data-title') || '';
      if (hTitle && state.homeHidden.indexOf(hTitle) < 0) { state.homeHidden.push(hTitle); LS.set('homeHidden', state.homeHidden); }
      renderHome(); toast('Ausgeblendet: ' + hTitle);
      if (TV) tvFocusScreen();
      return;
    }
    if (act === 'home-unhide') {
      state.homeHidden = []; LS.set('homeHidden', state.homeHidden);
      renderHome(); if (state.layer === 'design') renderDesign();
      toast('Empfehlungen wieder eingeblendet');
      return;
    }
    if (act === 'search-suggest' || act === 'search-recent') {
      var sq = actEl.getAttribute('data-q') || '';
      var sinp = $('search-input');
      if (sinp) sinp.value = sq;
      doSearch(sq);
      return;
    }
    if (act === 'search-recent-clear') { state.search.recent = []; LS.set('recentSearch', []); renderRecent(); return; }
    if (act === 'search-filter') {
      state.search.filter = actEl.getAttribute('data-val') || 'all';
      renderFilters();
      if (state.search.q) doSearch(state.search.q);
      return;
    }
    if (act === 'search-go') { var si = $('search-input'); doSearch(si ? si.value : ''); if (TV && si) si.blur(); return; }
    if (act === 'tv-connect') { connectFromInput(); return; }
    if (act === 'rdtv-connect') { connectRoomTvFromInput(); return; }
    if (act === 'lyr-jump') { jumpLyrics(parseInt(actEl.getAttribute('data-lyr'), 10)); return; }
    if (act === 'tv-open-helper') { tvHelper(); return; }
    if (act === 'tv-send') { tvSend(); return; }
    if (act === 'tv-copy') { tvCopy(); return; }
    if (act === 'pair-retry') { checkPaired(); return; }
    if (act === 'pair-new') { state.base = ''; state.key = ''; LS.del('pair'); startPairing(); return; }
  }
  function openCollectionReload() {
    var it = state.collection.item;
    if (!it) return;
    state.collection.loading = true; state.collection.error = ''; state.collection.data = null; state.collection.shelves = null;
    delete state.cache[it.browseId];
    renderCollection();
    loadBrowse(it.browseId, true, function (err, data) {
      var c = state.collection;
      if (!c.item || c.item.browseId !== it.browseId) return;
      c.loading = false;
      if (err) c.error = err;
      else { c.data = data.collection; if (it.kind === 'artist') c.shelves = data.shelves && data.shelves.length ? data.shelves : null; }
      if (state.screen === 'collection') { renderCollection(); if (TV) tvFocusScreen(); }
    });
  }

  function tvHelper() {
    var info = readInfo();
    if (!info) { toast('Nur in der Handy-App verfügbar'); return; }
    var el = $('tv-install-status');
    if (info.helper) {
      callNative('openHelper', [], function (res) {
        if (res && res.ok) { if (el) { el.className = 'tv-status'; el.textContent = 'Apps2Samsung wurde geöffnet. Tippe dort auf „URL“ und füge die Adresse unten ein.'; } }
        else if (el) { el.className = 'tv-status err'; el.textContent = (res && res.error) || 'Apps2Samsung konnte nicht geöffnet werden.'; }
      });
    } else {
      callNative('downloadHelper', [], function (res) {
        if (el) {
          el.className = 'tv-status' + (res && res.ok ? '' : ' err');
          el.textContent = (res && res.ok) ? 'Der Download von Apps2Samsung wurde im Browser geöffnet. Installiere die App, erlaube unbekannte Quellen und komm dann hierher zurück.' : ((res && res.error) || 'Download konnte nicht geöffnet werden.');
        }
      });
    }
  }
  function tvSend() {
    var info = readInfo();
    if (!info) { toast('Nur in der Handy-App verfügbar'); return; }
    var el = $('tv-install-status');
    callNative('openTvSource', [], function (res) {
      if (res && res.ok) {
        if (el) { el.className = 'tv-status'; el.textContent = 'Apps2Samsung wurde mit der TV-App geöffnet. Tippe dort auf „Installieren“, wähle deinen Samsung-TV und lasse „Unter neuer Paket-ID installieren“ aus.'; }
      } else {
        if (el) { el.className = 'tv-status err'; el.textContent = (res && res.error) || 'Apps2Samsung ist noch nicht installiert. Lade es zuerst herunter (Schritt 2).'; }
      }
    });
  }
  function tvCopy() {
    var info = readInfo();
    if (!info) return;
    var url = 'http://' + info.ip + ':' + info.port + '/tv.wgt';
    var done = function (ok) {
      var el = $('tv-install-status');
      if (el) { el.className = 'tv-status' + (ok ? '' : ' err'); el.textContent = ok ? 'Adresse kopiert: ' + url : 'Kopieren nicht möglich – Adresse steht unten zum Abtippen.'; }
    };
    if (nativeBridge() && typeof window.AndroidMusic.copy === 'function') {
      try { done(!!window.AndroidMusic.copy(url)); } catch (e) { done(false); }
    } else { done(false); }
  }

  /* ---------- events ---------- */
  function onKey(ev) {
    var k = ev.keyCode || ev.which;
    var ae = document.activeElement;
    var inInput = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA');
    if (TV) {
      wakeTv();
      if (inInput) {
        if (k === 13) {
          ev.preventDefault();
          if (ae.id === 'tv-code') { connectFromInput(); ae.blur(); }
          else if (ae.id === 'search-input') { doSearch(ae.value); ae.blur(); }
        } else if (k === 10009 || k === 27) { ae.blur(); ev.preventDefault(); if (F.el && F.el.tagName === 'INPUT') { /* keep focus ring */ } }
        return;
      }
      if (k === 37 || k === 38 || k === 39 || k === 40) {
        ev.preventDefault();
        if (!F.el) { var f = firstFocusable(activeRoot()); if (f) setFocus(f); }
        else moveFocus(k === 37 ? 'left' : (k === 39 ? 'right' : (k === 38 ? 'up' : 'down')));
        return;
      }
      if (k === 13) { ev.preventDefault(); tvActivate(); return; }
      if (k === 10009 || k === 27 || k === 8) { ev.preventDefault(); goBack(); return; }
      if (k === 415 || k === 19 || k === 10252) { ev.preventDefault(); if (state.queue.length) togglePlay(); return; }
      return;
    }
    if (inInput) {
      if (k === 13) {
        if (ae.id === 'search-input') { doSearch(ae.value); ae.blur(); }
        else if (ae.id === 'tv-code') { connectFromInput(); }
        else if (ae.id === 'rdtv-code') { connectRoomTvFromInput(); }
      }
      return;
    }
    if (k === 32) { ev.preventDefault(); if (state.queue.length || state.resolving) togglePlay(); }
    else if (k === 27) { goBack(); }
  }

  function bind() {
    document.addEventListener('click', onClick, false);
    document.addEventListener('keydown', onKey, false);

    $('search-input').addEventListener('input', function () {
      var v = this.value;
      if (state.searchTimer) clearTimeout(state.searchTimer);
      var trimmed = String(v).replace(/^\s+|\s+$/g, '');
      if (!trimmed) {
        state.search.q = ''; state.search.shelves = null; state.search.error = ''; state.search.loading = false;
        state.search.suggest = []; state.search.suggestOpen = false;
        state.search.seq = (state.search.seq || 0) + 1; state.suggestSeq = (state.suggestSeq || 0) + 1;
        renderSuggest(); renderRecent(); renderFilters(); renderSearchResults();
        return;
      }
      renderRecent();
      if (trimmed.length < 2) { state.search.suggest = []; state.search.suggestOpen = false; renderSuggest(); return; }
      state.search.suggestOpen = true;
      state.searchTimer = setTimeout(function () { loadSuggest(trimmed); }, 180);
    }, false);

    var seek = $('pl-seek');
    seek.addEventListener('input', function () {
      state.seeking = true;
      var p = Number(seek.value) / 1000;
      if (!TV && state.tv.mode && state.tv.live) {
        var tdur = Number(state.tv.live.dur) || 0;
        if (tdur > 0) $('pl-cur').textContent = RD.fmtTime(p * tdur);
        paintSeek(seek, p * 100);
        return;
      }
      if (isFinite(audio.duration) && audio.duration > 0) {
        $('pl-cur').textContent = RD.fmtTime(p * audio.duration);
      }
      paintSeek(seek, p * 100);
    }, false);
    seek.addEventListener('change', function () {
      state.seeking = false;
      var p = Number(seek.value) / 1000;
      if (!TV && state.tv.mode && state.tv.live) {
        var tdur = Number(state.tv.live.dur) || 0;
        if (tdur > 0) {
          var tsec = p * tdur;
          state.tv.live.pos = tsec; state.tv.liveAt = Date.now();
          sendTvCmd('seek', tsec);
          updateProgress(); lyricsSync();
        }
        return;
      }
      if (isFinite(audio.duration) && audio.duration > 0) {
        try { audio.currentTime = p * audio.duration; } catch (e) { /* ignore */ }
        updateProgress(); lyricsSync();
      }
    }, false);

    audio.addEventListener('playing', function () {
      state.playing = true; state.err = '';
      resumeAudioFx();
      updatePlayerUI(); updateMini(); if (state.layer === 'queue') renderQueue();
      pushTvStateSoon(); reportPlayback(true);
    }, false);
    audio.addEventListener('pause', function () {
      if (state.playing) { state.playing = false; updatePlayerUI(); updateMini(); if (state.layer === 'queue') renderQueue(); pushTvStateSoon(); }
      reportPlayback(true);
    }, false);
    audio.addEventListener('ended', function () { reportPlayback(true); nextTrack(true); }, false);
    audio.addEventListener('timeupdate', function () { updateProgress(); fadeTick(); lyricsSync(); reportPlayback(false); if (Math.floor((audio.currentTime || 0) * 2) !== state.tvSec) { state.tvSec = Math.floor((audio.currentTime || 0) * 2); pushTvStateSoon(); } }, false);
    audio.addEventListener('seeked', function () { reportPlayback(true); pushTvStateSoon(); }, false);
    audio.addEventListener('ratechange', function () { reportPlayback(true); pushTvStateSoon(); }, false);
    audio.addEventListener('loadedmetadata', function () {
      if (state.pendingSeek !== null && state.pendingSeek !== undefined && isFinite(audio.duration) && audio.duration > 0) {
        try { audio.currentTime = Math.min(state.pendingSeek, Math.max(0, audio.duration - 1)); } catch (e) { /* ignore */ }
        state.pendingSeek = null;
      }
      updateProgress();
      reportPlayback(true); pushTvStateSoon();
    }, false);
    audio.addEventListener('durationchange', function () { updateProgress(); reportPlayback(true); }, false);
    audio.addEventListener('waiting', function () { $('pl-hint').textContent = 'Puffert …'; }, false);
    audio.addEventListener('error', function () {
      if (!audio.getAttribute('src')) return;
      state.playing = false;
      state.err = 'Stream konnte nicht geladen werden. Bitte erneut versuchen oder Titel überspringen.';
      updatePlayerUI(); updateMini();
      reportPlayback(true); pushTvStateSoon();
    }, false);
  }

  function buildStatic() {
    $('brand-logo').innerHTML = icon('note');
    $('scr-search').innerHTML = '<div class="hero hero-small"><div class="hero-hi">Suche</div></div>' +
      '<div class="searchbox"><input id="search-input" class="inp foc" type="search" autocomplete="off" spellcheck="false" placeholder="Titel, Künstler, Album …" enterkeyhint="search"><button type="button" class="btn-accent foc" data-act="search-go">Suchen</button></div>' +
      '<div id="search-suggest" class="suggest" style="display:none"></div>' +
      '<div id="search-recent" class="recent"></div>' +
      '<div id="search-filters" class="seg seg-wrap" style="display:none"></div>' +
      '<div id="search-results"></div>';
    renderRecent(); renderFilters(); renderSearchResults();
    // mini player touch targets
    var mm = document.querySelectorAll('.mini-art, .mini-meta');
    for (var i = 0; i < mm.length; i++) mm[i].className += ' foc';
  }

  function startApp() {
    state.layer = null; state.playLayer = false;
    $('pair').className = 'overlay';
    selectTab('home');
    if (TV) { startTvHandoff(); wakeTv(); }
  }

  function init() {
    if (TV) {
      body.className = body.className + ' tv';
      fitStage();
      window.addEventListener('resize', fitStage, false);
      $('btn-tv').style.display = 'none';
    }
    applySettings();
    buildStatic();
    paintIcons();
    bind();
    updateMini();
    if (TV) {
      var pr = LS.get('pair', null);
      if (pr && pr.base && pr.key) { state.base = pr.base; state.key = pr.key; checkPaired(); }
      else startPairing();
    } else {
      var info = readInfo();
      if (info && info.version) state.key = info.key;
      refreshNet();
      refreshAccount(function () { startApp(); });
      if (info && info.key) startTvBridge();
      if (info && info.key) startTvLive();
      setInterval(function () { if (state.layer === 'lyrics') lyricsSync(); }, 200);
      window.addEventListener('resize', function () { if (state.layer === 'lyrics') centerLyrics(true); }, false);
    }
    setInterval(function () { if (!TV) return; var ht = $('scr-home'); if (ht && state.screen === 'home') { var c = ht.querySelector('.hero-clock'); if (c) c.textContent = clockHtml(); } }, 20000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, false);
  else init();
})();
