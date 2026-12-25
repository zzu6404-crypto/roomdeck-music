/* RoomDeck Music TV 1.5.2 – eigene Fernseher-Oberflaeche (1920x1080, Fernbedienung).
   ES5 und statisches CSS (kein fetch/Promise, keine CSS-Variablen) fuer Tizen 2.4 WebKit
   und Tizen 3.0 / Chromium M47. Nutzt www/js/core.js (RD.*) und den lokalen Server der
   RoomDeck-Music-Handy-App:
     /proxy?k=  YouTube-Music-API        /stream?k=&u=&ua=  Audio (Range)
     /ping?k=   Kopplung + Kontostatus   /tvnow?k=         Handy spielt gerade
     /tvstate?k= Uebergabe Handy -> TV   /tvcmd?k=         Fernbedienung Handy -> TV
     /tvlive?k=  TV-Stand -> Handy       /tvnowcmd?k=      RoomDeck-TV-Befehle (nicht hier)
   1.5.2: clock from tizen.time (TV local time) + self-restarting timer with kicks on resume,
   focus and key press (a clock that stalled after standby/TV off-on keeps running). */
(function () {
  'use strict';
  var RD = window.RD;
  if (!RD) return;
  var NTFY = window.RD_NTFY || 'https://ntfy.sh/';
  var $ = function (id) { return document.getElementById(id); };
  var stageScale = 1;

  /* ---------- icons ---------- */
  var ICONS = {
    play: '<path d="M8 5.2v13.6L19 12z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M8 5v14M16 5v14" stroke-width="3.2"/>',
    prev: '<path d="M19 5.2v13.6L8.5 12z" fill="currentColor" stroke="none"/><path d="M5.5 5v14"/>',
    next: '<path d="M5 5.2v13.6L15.5 12z" fill="currentColor" stroke="none"/><path d="M18.5 5v14"/>',
    shuffle: '<path d="M3 7h3.6l10 10H21M17.5 3.5L21 7l-3.5 3.5M3 17h3.6l2.9-2.9M13.6 9.9L16.6 7H21M17.5 14.5L21 17l-3.5 3.5"/>',
    repeat: '<path d="M4 11V8.5A3.5 3.5 0 017.5 5H20M16.5 1.8L19.8 5l-3.3 3.2M20 13v2.5a3.5 3.5 0 01-3.5 3.5H4M7.5 22.2L4.2 19l3.3-3.2"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    lyrics: '<path d="M4 6h16M4 10.5h12M4 15h16M4 19.5h8"/>',
    queue: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    search: '<circle cx="11" cy="11" r="6.6"/><path d="M20 20l-3.7-3.7"/>',
    note: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.6" fill="currentColor" stroke="none"/><circle cx="16.5" cy="16" r="2.6" fill="currentColor" stroke="none"/>',
    tv: '<rect x="3" y="4.5" width="18" height="12" rx="2.2"/><path d="M8 20.5h8M12 16.5v4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20c1.3-3.6 4.2-5.4 7.5-5.4s6.2 1.8 7.5 5.4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>'
  };
  function icon(name) {
    return '<span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg></span>';
  }
  function setIcon(node, name) {
    if (!node) return;
    node.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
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
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function trimStr(s) { return String(s === null || s === undefined ? '' : s).replace(/^\s+|\s+$/g, ''); }

  /* ---------- storage ---------- */
  var LS = {
    get: function (k, d) {
      try { var v = localStorage.getItem('rdm.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; }
    },
    set: function (k, v) { try { localStorage.setItem('rdm.' + k, JSON.stringify(v)); } catch (e) { /* full */ } },
    del: function (k) { try { localStorage.removeItem('rdm.' + k); } catch (e) { /* ignore */ } }
  };

  /* ---------- state ---------- */
  var state = {
    started: false,
    tab: 'home', screen: 'home',
    base: '', key: '',
    boot: null, bootTs: LS.get('bootTs', 0),
    cache: {}, flats: {},
    home: { loading: false, error: '', shelves: null },
    explore: { tab: 'charts', loading: false, error: '', shelves: null, loadedFor: '' },
    search: { q: '', filter: 'all', loading: false, error: '', shelves: null, seq: 0 },
    library: { feeds: {}, loading: {} },
    collection: { item: null, loading: false, error: '', data: null, shelves: null },
    account: { loggedIn: false, name: '' },
    history: LS.get('history', []) || [],
    queue: [], index: -1, shuffle: false, repeat: 'off', shuffleHist: [],
    playing: false, resolving: false, err: '', res: null, token: 0, stopped: true, pendingSeek: null, pendingAuto: false, streamDur: 0,
    layer: null,
    lyrics: { videoId: '', title: '', sub: '', loading: false, error: '', text: '', source: '', lines: [], timed: false, seq: 0, active: -1 },
    lyricsCache: {}
  };
  var sync = {
    started: false,
    tvstateBusy: false, handoffBaseSet: false, handoffBaseTs: null, adoptedTs: null, handoffTs: null, handoff: null, handoffAt: 0,
    tvnowBusy: false, phone: null, phoneAt: 0,
    cmdBusy: false,
    liveBusy: false, liveWasActive: false, lastLiveAt: 0,
    pollTvStateAt: 0, pollTvCmdAt: 0, uiAt: 0
  };
  var pair = { active: false, code: '', since: 0, timer: null, polling: false };
  var F = { el: null };
  var overlayStack = [];
  var barSig = '';
  var toastTimer = null;
  var audio = $('audio');

  /* ---------- stage scaling ---------- */
  function fitStage() {
    var w = window.innerWidth || 1920, h = window.innerHeight || 1080;
    var s = Math.min(w / 1920, h / 1080);
    if (!(s > 0)) s = 1;
    stageScale = s;
    var st = $('stage');
    st.style.webkitTransform = 'scale(' + s + ')';
    st.style.transform = 'scale(' + s + ')';
    st.style.left = Math.max(0, Math.round((w - 1920 * s) / 2)) + 'px';
    st.style.top = Math.max(0, Math.round((h - 1080 * s) / 2)) + 'px';
  }

  /* ---------- toast ---------- */
  function toast(msg) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast on';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = 'toast'; }, 3200);
  }

  /* ---------- network ---------- */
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
  function proxyRequest(req, cb) {
    if (!state.base) { cb({ status: 0, error: 'Nicht mit dem Handy verbunden' }); return; }
    var method = req.method || 'POST';
    var headers = req.headers || {};
    var bodyStr = (req.body === undefined || req.body === null) ? '' : (typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
    var xhr = new XMLHttpRequest();
    var url = state.base + '/proxy?k=' + encodeURIComponent(state.key);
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
        finish({ status: xhr.status, error: 'Kein Kontakt zum Handy (HTTP ' + xhr.status + ')' });
      }
    };
    xhr.ontimeout = function () { finish({ status: 0, error: 'Zeitüberschreitung – Handy und TV im gleichen WLAN?' }); };
    xhr.onerror = function () { finish({ status: 0, error: 'Kein Kontakt zum Handy – gleiches WLAN?' }); };
    try {
      xhr.send(JSON.stringify({ url: req.url, method: method, headers: headers, body: bodyStr }));
    } catch (e2) { finish({ status: 0, error: 'Netzwerkfehler' }); }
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
  function streamUrl(res) {
    return state.base + '/stream?k=' + encodeURIComponent(state.key || '') + '&u=' + encodeURIComponent(res.url) + '&ua=' + encodeURIComponent(res.ua || '');
  }
  /* Each player client gets its own fresh visitor id first; first playable audio URL wins. */
  function resolveStream(videoId, cb) {
    var quality = 'high';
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
          cb(null, { url: pick.url, ua: c.ua, mime: pick.mime, bitrate: pick.bitrate, client: c.name, durMs: pick.durationMs || 0 });
        });
      });
    }
    next();
  }
  /* Small JSON helper for the local phone server (sync endpoints). */
  function serverJson(method, path, body, timeout, cb) {
    if (!state.base) { cb(0, null); return; }
    var xhr = new XMLHttpRequest();
    var done = false;
    function fin(status, json) { if (done) return; done = true; cb(status, json); }
    try { xhr.open(method, state.base + path + (path.indexOf('?') >= 0 ? '&' : '?') + 'k=' + encodeURIComponent(state.key) + '&_=' + Date.now(), true); } catch (e) { fin(0, null); return; }
    if (body !== null && body !== undefined) xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.timeout = timeout || 3000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status === 200 && xhr.responseText) {
        var j = null;
        try { j = JSON.parse(xhr.responseText); } catch (e2) { j = null; }
        fin(xhr.status, j || {});
      } else fin(xhr.status || 0, null);
    };
    xhr.onerror = function () { fin(0, null); };
    xhr.ontimeout = function () { fin(0, null); };
    try { xhr.send(body !== null && body !== undefined ? JSON.stringify(body) : null); } catch (e3) { fin(0, null); }
  }
  function pingPhone(base, key, cb) {
    if (!base || !key) { cb(false, null); return; }
    var xhr = new XMLHttpRequest();
    var once = false;
    function fin(ok, j) { if (once) return; once = true; cb(ok, j || null); }
    try { xhr.open('GET', base + '/ping?k=' + encodeURIComponent(key), true); } catch (e) { fin(false, null); return; }
    xhr.timeout = 6000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status === 200 && xhr.responseText) {
        try {
          var j = JSON.parse(xhr.responseText);
          if (j && j.app === 'RoomDeck Music') fin(true, j);
          else fin(false, null);
        } catch (e2) { fin(false, null); }
      } else fin(false, null);
    };
    xhr.ontimeout = function () { fin(false, null); };
    xhr.onerror = function () { fin(false, null); };
    try { xhr.send(); } catch (e3) { fin(false, null); }
  }

  /* ---------- pairing ---------- */
  function applyAccount(j) {
    if (j) {
      state.account.loggedIn = !!j.loggedIn;
      state.account.name = j.name || '';
    }
    var el = $('acct');
    if (el) el.textContent = state.account.loggedIn ? (state.account.name || 'Angemeldet') : 'Gastmodus';
  }
  function showPair(html) {
    var el = $('pair');
    el.className = 'overlay pair on';
    el.innerHTML = html;
    F.el = null;
  }
  function newPairCode() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var out = '';
    for (var i = 0; i < 6; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
    return out;
  }
  function renderPairCode() {
    var spans = pair.code.split('').join('</span><span>');
    showPair('<div class="pair-wrap">' +
      '<div class="pair-badge">RoomDeck Music TV</div>' +
      '<div class="pair-h">Mit dem Handy verbinden</div>' +
      '<div class="pair-code"><span>' + spans + '</span></div>' +
      '<div class="pair-wait"><span class="spinner"></span>Warte auf das Handy …</div>' +
      '<div class="pair-p">Öffne auf dem Handy <b>RoomDeck Music</b>, tippe oben auf <b>TV</b> und gib diesen Code ein. Das Handy schickt die Verbindung dann automatisch an diesen Fernseher.</div>' +
      '<div class="pair-help"><b>Tipp:</b> Handy und Fernseher müssen im gleichen WLAN sein. Der Fernseher braucht nur einmal gekoppelt zu werden – danach merkt er sich das Handy. Klappt etwas nicht, starte die App auf dem Fernseher neu, dann erscheint ein neuer Code.</div>' +
      '</div>');
  }
  function startPairing() {
    pair.code = newPairCode();
    pair.since = Math.floor(Date.now() / 1000) - 2;
    pair.active = true;
    pair.polling = false;
    renderPairCode();
    schedulePairPoll(400);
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
          var line = trimStr(lines[i]);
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
    pingPhone(base, key, function (ok, info) {
      if (!ok) return;
      if (!pair.active) return;
      pair.active = false;
      if (pair.timer) { clearTimeout(pair.timer); pair.timer = null; }
      LS.set('pair', { base: base, key: key });
      state.base = base; state.key = key;
      applyAccount(info);
      startApp();
      toast('Mit dem Handy verbunden');
    });
    return true;
  }
  function showReconnect() {
    showPair('<div class="pair-wrap">' +
      '<div class="pair-badge">RoomDeck Music TV</div>' +
      '<div class="pair-h">Handy nicht erreichbar</div>' +
      '<div class="pair-p">Der Fernseher kennt dein Handy (' + esc(state.base.replace(/^http:\/\//, '')) + '), bekommt aber keine Verbindung. Ist das Handy im gleichen WLAN und die RoomDeck-Music-App geöffnet?</div>' +
      '<div class="pair-actions"><button type="button" class="btn foc" data-act="pair-retry" id="pair-retry-btn">Erneut versuchen</button>' +
      '<button type="button" class="pillbtn foc" data-act="pair-new">Neuen Code zeigen</button></div></div>');
    var f = firstFocusable($('pair'));
    if (f) setFocus(f);
  }
  function checkPaired() {
    showPair('<div class="pair-wrap"><div class="pair-badge">RoomDeck Music TV</div><div class="pair-h">Verbinde mit dem Handy …</div><div class="pair-wait"><span class="spinner"></span>Einen Moment</div></div>');
    pingPhone(state.base, state.key, function (ok, info) {
      if (ok) { applyAccount(info); startApp(); return; }
      showReconnect();
    });
  }
  function startApp() {
    pair.active = false;
    if (pair.timer) { clearTimeout(pair.timer); pair.timer = null; }
    $('pair').className = 'overlay pair';
    $('pair').innerHTML = '';
    F.el = null;
    state.started = true;
    startSync();
    selectTab('home');
  }

  /* ---------- rendering helpers ---------- */
  function kindLabel(it) {
    if (it.kind === 'album') return 'Album';
    if (it.kind === 'playlist') return 'Playlist';
    if (it.kind === 'artist') return 'Künstler';
    if (it.kind === 'podcast') return 'Podcast';
    return '';
  }
  function thumbHtml(item) {
    if (item && item.thumb) return '<img src="' + esc(item.thumb) + '" alt="">';
    return '<span class="ph">' + icon('note') + '</span>';
  }
  function cardHtml(item, si, ii) {
    var kl = kindLabel(item);
    return '<button type="button" class="card foc" data-act="item" data-sh="' + si + '" data-it="' + ii + '">' +
      '<span class="card-art">' + thumbHtml(item) + (kl ? '<span class="card-kind">' + kl + '</span>' : '') + '</span>' +
      '<span class="card-title">' + esc(item.title) + '</span>' +
      '<span class="card-sub">' + esc(item.sub || '') + '</span></button>';
  }
  function rowHtml(item, si, ii, opts) {
    opts = opts || {};
    var num = opts.num ? '<span class="row-num">' + (ii + 1) + '</span>' : '';
    return '<button type="button" class="row foc" data-act="item" data-sh="' + si + '" data-it="' + ii + '">' +
      num +
      '<span class="row-art">' + thumbHtml(item) + '</span>' +
      '<span class="row-meta"><span class="row-title">' + esc(item.title) + '</span><span class="row-sub">' + esc(item.sub || '') + '</span></span>' +
      '<span class="row-play">' + icon('play') + '</span></button>';
  }
  function shelfHtml(shelf, si) {
    var items = shelf.items || [];
    if (!items.length) return '';
    var html = '<div class="shelf">';
    if (shelf.title) html += '<div class="shelf-head"><div class="shelf-title">' + esc(shelf.title) + '</div>' + (shelf.more ? '<div class="shelf-more">' + esc(shelf.more) + '</div>' : '') + '</div>';
    if (shelf.layout === 'rows') {
      html += '<div class="rows">';
      for (var r = 0; r < items.length; r++) html += rowHtml(items[r], si, r, {});
      html += '</div>';
    } else {
      html += '<div class="shelf-row">';
      for (var c = 0; c < items.length; c++) html += cardHtml(items[c], si, c);
      html += '</div>';
    }
    return html + '</div>';
  }
  /* Renders shelves and stores the flat list (for data-sh indexes) under key. */
  function shelvesHtml(shelves, defaultTitle, key) {
    var html = '', flat = [];
    for (var s = 0; s < shelves.length; s++) {
      var sh = shelves[s];
      if (!sh || !sh.items || !sh.items.length) continue;
      var title = sh.title || ((sh.layout === 'rows' && sh.items[0].kind === 'song') ? (defaultTitle || '') : '');
      flat.push({ title: title, layout: sh.layout, items: sh.items });
      html += shelfHtml(flat[flat.length - 1], flat.length - 1);
    }
    if (key) state.flats[key] = flat;
    return html;
  }
  function loadingHtml(text) { return '<div class="state"><span class="spinner"></span>' + esc(text || 'Wird geladen …') + '</div>'; }
  function stateHtml(msg, act) {
    return '<div class="state">' + msg + (act ? '<div style="margin-top:26px"><button type="button" class="btn foc" data-act="' + act + '">Erneut versuchen</button></div>' : '') + '</div>';
  }
  /* 1.5.2: On Tizen TVs new Date() can show another time than the TV (timezone) and can stall
     after standby/resume. tizen.time is the TV's own local time (Tizen TV Time API, built in). */
  function nowCal() {
    try {
      if (window.tizen && tizen.time && typeof tizen.time.getCurrentDateTime === 'function') {
        var tz = tizen.time.getCurrentDateTime();
        if (tz && typeof tz.getHours === 'function' && typeof tz.getMinutes === 'function') return tz;
      }
    } catch (e) { /* fall back to Date */ }
    return new Date();
  }
  function greeting() {
    var h = nowCal().getHours();
    if (h < 5) return 'Gute Nacht.';
    if (h < 11) return 'Guten Morgen.';
    if (h < 14) return 'Hallo.';
    if (h < 18) return 'Schönen Nachmittag.';
    if (h < 23) return 'Guten Abend.';
    return 'Gute Nacht.';
  }
  function clockStr() { var d = nowCal(); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function accountSub() {
    if (state.account.loggedIn) return 'YouTube Music' + (state.account.name ? ' · Angemeldet als ' + state.account.name : ' · Angemeldet');
    return 'YouTube Music · Gastmodus';
  }

  /* ---------- screens ---------- */
  function showScreens() {
    var ids = ['home', 'explore', 'search', 'library', 'collection'];
    for (var i = 0; i < ids.length; i++) $('scr-' + ids[i]).className = 'screen' + (ids[i] === state.screen ? ' on' : '');
    var tabs = document.querySelectorAll('.tab');
    for (var t = 0; t < tabs.length; t++) tabs[t].className = 'tab foc' + (tabs[t].getAttribute('data-tab') === state.tab ? ' on' : '');
  }
  function scrollTop() { $('main').scrollTop = 0; }
  function selectTab(tab) {
    state.tab = tab; state.screen = tab;
    showScreens(); scrollTop();
    if (tab === 'home') {
      if (!state.home.shelves && !state.home.loading) loadHome(); else { renderHome(); tvFocusScreen(); }
    } else if (tab === 'explore') {
      if (state.explore.loading) { renderExplore(); }
      else if (!state.explore.shelves || state.explore.loadedFor !== state.explore.tab) loadExplore(state.explore.tab);
      else { renderExplore(); tvFocusScreen(); }
    } else if (tab === 'search') {
      renderFilters(); renderSearchResults();
      var inp = $('search-input');
      if (inp && !inp.value) { F.el = null; setFocus(inp); } else tvFocusScreen();
    } else if (tab === 'library') {
      renderLibrary();
      if (F.el && document.body.contains(F.el) && isShown(F.el)) { /* keep */ } else tvFocusScreen();
      pingPhone(state.base, state.key, function (ok, info) { if (ok) { applyAccount(info); if (state.screen === 'library') renderLibrary(); } });
    }
  }
  function tvFocusEl(el) { if (el && isShown(el)) setFocus(el); else tvFocusScreen(); }
  function tvFocusScreen() {
    if (state.layer) return;
    var root = $('scr-' + state.screen);
    if (!root) return;
    var c = root.querySelector('.card.foc, .row.foc, .col-actions .pillbtn.accent, .segbtn.on, .btn.foc');
    if (c && isShown(c)) { setFocus(c); return; }
    var f = firstFocusable(root);
    if (f) setFocus(f);
  }

  /* ---------- home ---------- */
  function renderHome() {
    var el = $('scr-home');
    var h = '<div class="hero"><div><div class="hero-hi">' + esc(greeting()) + '</div><div class="hero-sub">' + esc(accountSub()) + '</div></div>' +
      '<div class="hero-clock" id="homeClock">' + clockStr() + '</div></div>';
    if (state.home.loading && !state.home.shelves) { el.innerHTML = h + loadingHtml('Empfehlungen werden geladen …'); return; }
    if (state.home.error && !state.home.shelves) { el.innerHTML = h + stateHtml('Startseite konnte nicht geladen werden.<br>' + esc(state.home.error), 'retry-home'); return; }
    if (!state.home.shelves || !state.home.shelves.length) { el.innerHTML = h + stateHtml('<b>Keine Empfehlungen gefunden.</b><br>Nutze die Suche oder „Entdecken“.'); return; }
    el.innerHTML = h + shelvesHtml(state.home.shelves, '', 'home');
  }
  function loadHome(force) {
    state.home.loading = true; state.home.error = '';
    renderHome();
    loadBrowse(RD.HOME_ID, force, function (err, data) {
      state.home.loading = false;
      if (err) state.home.error = err; else state.home.shelves = data.shelves;
      if (state.screen === 'home') { renderHome(); tvFocusScreen(); }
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
    var head = '<div class="hero-small"><div class="hero-hi">Entdecken</div>' + seg + '</div>';
    var body = '';
    if (ex.loading) body = loadingHtml('Wird geladen …');
    else if (ex.error) body = stateHtml('Konnte nicht geladen werden.<br>' + esc(ex.error), 'retry-explore');
    else if (ex.shelves && ex.shelves.length) body = shelvesHtml(ex.shelves, 'Titel', 'explore');
    else body = stateHtml('Hier gibt es gerade nichts anzuzeigen.');
    el.innerHTML = head + body;
  }
  function loadExplore(tab, force) {
    state.explore.tab = tab; state.explore.loading = true; state.explore.error = ''; state.explore.shelves = null;
    renderExplore();
    if (state.screen === 'explore') {
      var seg = $('scr-explore').querySelector('.segbtn[data-val="' + tab + '"]');
      if (seg) { F.el = null; setFocus(seg); }
    }
    loadBrowse(RD.EXPLORE[tab], force, function (err, data) {
      if (state.explore.tab !== tab) return;
      state.explore.loading = false;
      if (err) state.explore.error = err; else { state.explore.shelves = data.shelves; state.explore.loadedFor = tab; }
      if (state.screen === 'explore') { renderExplore(); tvFocusScreen(); }
    });
  }

  /* ---------- search ---------- */
  function buildSearchStatic() {
    $('scr-search').innerHTML = '<div class="search-head"><div class="search-box">' +
      '<input id="search-input" class="inp foc" type="search" autocomplete="off" spellcheck="false" placeholder="Titel, Künstler, Album …">' +
      '<button type="button" class="btn foc" data-act="search-go">' + icon('search') + 'Suchen</button>' +
      '</div><div id="search-filters" class="filters"></div></div><div id="search-results"></div>';
  }
  function renderFilters() {
    var el = $('search-filters');
    if (!el) return;
    if (!state.search.q) { el.innerHTML = ''; return; }
    var html = '';
    for (var i = 0; i < RD.SEARCH_FILTERS.length; i++) {
      var f = RD.SEARCH_FILTERS[i];
      html += '<button type="button" class="fchip foc' + (state.search.filter === f.key ? ' on' : '') + '" data-act="search-filter" data-val="' + f.key + '">' + esc(f.label) + '</button>';
    }
    el.innerHTML = html;
  }
  function renderSearchResults() {
    var el = $('search-results');
    if (!el) return;
    var s = state.search;
    if (s.loading) { el.innerHTML = loadingHtml('Suche läuft …'); return; }
    if (s.error) { el.innerHTML = stateHtml('Suche fehlgeschlagen.<br>' + esc(s.error), 'retry-search'); return; }
    if (!s.shelves) { el.innerHTML = '<div class="state">Suche nach Titeln, Künstlern, Alben oder Playlists.<br>Die Treffer kommen direkt aus YouTube Music.</div>'; return; }
    if (!s.shelves.length) { el.innerHTML = '<div class="state">Keine Treffer für <b>' + esc(s.q) + '</b>.</div>'; return; }
    el.innerHTML = shelvesHtml(s.shelves, 'Titel', 'search');
  }
  function doSearch(q) {
    q = trimStr(q);
    var inp = $('search-input');
    if (!q) { if (inp) { F.el = null; setFocus(inp); } return; }
    state.search.q = q; state.search.loading = true; state.search.error = ''; state.search.shelves = null;
    renderFilters(); renderSearchResults();
    var token = (state.search.seq = (state.search.seq || 0) + 1);
    var filter = state.search.filter;
    ensureBoot(function (e, boot) {
      proxyRequest(RD.searchRequest(boot, q, filter), function (res) {
        if (token !== state.search.seq) return;
        state.search.loading = false;
        if (res.error) state.search.error = res.error; else state.search.shelves = RD.parseShelves(res.body);
        renderSearchResults();
        if (state.screen === 'search') {
          var first = $('search-results').querySelector('.row.foc, .card.foc');
          if (first && isShown(first)) { F.el = null; setFocus(first); }
          else if (inp) { F.el = null; setFocus(inp); }
        }
      });
    });
  }

  /* ---------- library ---------- */
  var LIB_SECTIONS = [['songs', 'Gelikte Titel'], ['playlists', 'Playlists'], ['albums', 'Alben'], ['artists', 'Interpreten']];
  function loadLibFeed(key) {
    if (state.library.feeds[key] || state.library.loading[key]) return;
    state.library.loading[key] = true;
    loadBrowse(RD.LIBRARY[key], false, function (err, data) {
      state.library.loading[key] = false;
      if (!err && data) state.library.feeds[key] = data.shelves || [];
      if (state.screen === 'library') {
        var hadFocusInside = F.el && $('scr-library').contains(F.el);
        renderLibrary();
        if (hadFocusInside && !(F.el && document.body.contains(F.el))) {
          var fr = $('scr-library').querySelector('.row.foc, .card.foc, .btn.foc');
          if (fr) { F.el = null; setFocus(fr); }
        }
      }
    });
  }
  function renderLibrary() {
    var el = $('scr-library');
    var acc = state.account;
    var html = '<div class="hero"><div><div class="hero-hi">Mediathek</div><div class="hero-sub">' +
      (acc.loggedIn ? ('YouTube Music' + (acc.name ? ' · ' + esc(acc.name) : '') + ' · ' + state.history.length + ' zuletzt gehört') : (state.history.length + ' zuletzt gehörte Titel')) + '</div></div></div>';
    var flat = [];
    if (acc.loggedIn) {
      for (var s = 0; s < LIB_SECTIONS.length; s++) {
        var key = LIB_SECTIONS[s][0], label = LIB_SECTIONS[s][1];
        var shelves = state.library.feeds[key];
        if (shelves) {
          for (var k = 0; k < shelves.length; k++) {
            var sh = shelves[k];
            if (!sh.items || !sh.items.length) continue;
            flat.push({ title: k === 0 ? label : (sh.title || ''), layout: sh.layout, items: sh.items });
            html += shelfHtml(flat[flat.length - 1], flat.length - 1);
          }
        } else {
          loadLibFeed(key);
          html += '<div class="shelf"><div class="shelf-head"><div class="shelf-title">' + label + '</div></div>' + loadingHtml('Wird geladen …') + '</div>';
        }
      }
    } else {
      html += '<div class="shelf"><div class="shelf-head"><div class="shelf-title">Deine YouTube-Musik</div></div>' +
        '<div class="state">Melde dich in der <b>RoomDeck-Music-App auf dem Handy</b> mit deinem YouTube-Music-Konto an.<br>Der Fernseher übernimmt Kontoname und Mediathek automatisch.</div></div>';
    }
    state.flats.library = flat;
    html += '<div class="shelf"><div class="shelf-head"><div class="shelf-title">Zuletzt gehört</div></div>';
    if (!state.history.length) html += '<div class="state">Noch nichts gehört. Starte einen Titel – er erscheint hier.</div>';
    else {
      html += '<div class="rows">';
      for (var i = 0; i < state.history.length; i++) html += rowHtml(state.history[i], 'h', i, {});
      html += '</div>';
    }
    html += '</div>';
    el.innerHTML = html;
    if (state.screen === 'library' && !state.layer && F.el && !document.body.contains(F.el)) {
      F.el = null;
      var fr = el.querySelector('.row.foc, .card.foc, .btn.foc');
      if (fr) setFocus(fr);
    }
  }

  /* ---------- collection ---------- */
  function collectionSongs() {
    var c = state.collection;
    var songs = [];
    if (c.data && c.data.items) songs = c.data.items.slice();
    if (!songs.length && c.shelves) {
      for (var s = 0; s < c.shelves.length; s++) {
        var items = c.shelves[s].items || [];
        for (var i = 0; i < items.length; i++) if (items[i].kind === 'song' && items[i].videoId) songs.push(items[i]);
      }
    }
    return songs;
  }
  function renderCollection() {
    var el = $('scr-collection');
    var c = state.collection;
    var it = c.item;
    if (!it) { el.innerHTML = ''; return; }
    var title = (c.data && c.data.title) || it.title || '';
    var sub = (c.data && c.data.sub) || it.sub || '';
    var sub2 = (c.data && c.data.sub2) || '';
    var thumb = (c.data && c.data.thumb) || it.thumb || '';
    var html = '<div class="col-head">' +
      '<button type="button" class="col-art foc" data-act="col-back" aria-label="Zurück">' + (thumb ? '<img src="' + esc(thumb) + '" alt="">' : '<span class="ph">' + icon('note') + '</span>') + '</button>' +
      '<div class="col-meta"><div class="col-kind">' + esc(kindName(it)) + '</div><div class="col-title">' + esc(title) + '</div>' +
      '<div class="col-sub">' + esc(sub + (sub && sub2 ? ' · ' : '') + sub2) + '</div></div></div>';
    html += '<div class="col-actions">' +
      '<button type="button" class="pillbtn accent foc" data-act="col-play">' + icon('play') + 'Abspielen</button>' +
      '<button type="button" class="pillbtn foc" data-act="col-shuffle">' + icon('shuffle') + 'Zufall</button>' +
      '<button type="button" class="pillbtn foc" data-act="col-queue">' + icon('plus') + 'In Warteschlange</button>' +
      '<button type="button" class="pillbtn foc" data-act="col-back">' + icon('back') + 'Zurück</button></div>';
    if (c.loading) html += loadingHtml('Sammlung wird geladen …');
    else if (c.error) html += stateHtml('Sammlung konnte nicht geladen werden.<br>' + esc(c.error), 'retry-collection');
    else {
      var tracks = (c.data && c.data.items) || [];
      var shelves = c.shelves || [];
      if (shelves.length) html += shelvesHtml(shelves, 'Titel', 'collection');
      if (tracks.length) {
        html += '<div class="shelf"><div class="shelf-head"><div class="shelf-title">Titel</div><div class="shelf-more">' + tracks.length + ' Titel</div></div><div class="rows">';
        for (var i = 0; i < tracks.length; i++) html += rowHtml(tracks[i], 'c', i, { num: true });
        html += '</div></div>';
      }
      if (!tracks.length && !shelves.length) html += stateHtml('Keine abspielbaren Titel gefunden.');
    }
    el.innerHTML = html;
  }
  function kindName(it) {
    if (it.kind === 'album') return 'Album';
    if (it.kind === 'playlist') return 'Playlist';
    if (it.kind === 'artist') return 'Künstler';
    if (it.kind === 'podcast') return 'Podcast';
    return 'Sammlung';
  }
  function openCollection(item) {
    if (!item || !item.browseId) return;
    state.collection = { item: item, loading: true, error: '', data: null, shelves: null };
    state.screen = 'collection';
    showScreens(); scrollTop();
    renderCollection();
    var cp = $('scr-collection').querySelector('[data-act="col-play"]');
    if (cp) { F.el = null; setFocus(cp); } else tvFocusScreen();
    loadBrowse(item.browseId, false, function (err, data) {
      var c = state.collection;
      if (!c.item || c.item.browseId !== item.browseId) return;
      c.loading = false;
      if (err) c.error = err;
      else if (item.kind === 'artist') { c.shelves = data.shelves && data.shelves.length ? data.shelves : null; c.data = data.collection; }
      else c.data = data.collection;
      if (state.screen === 'collection') { renderCollection(); restoreCollectionFocus(); }
    });
  }
  function restoreCollectionFocus() {
    if (state.layer) return;
    var root = $('scr-collection');
    if (F.el && document.body.contains(F.el) && isShown(F.el)) { ensureVisible(F.el); return; }
    var keep = root.querySelector('[data-act="col-play"]');
    if (keep) { F.el = null; setFocus(keep); }
  }
  function backFromCollection() {
    state.screen = state.tab;
    showScreens(); scrollTop();
    if (state.tab === 'home') { renderHome(); }
    else if (state.tab === 'explore') renderExplore();
    else if (state.tab === 'search') renderSearchResults();
    else if (state.tab === 'library') renderLibrary();
    tvFocusScreen();
  }
  function addCollectionToQueue() {
    var songs = collectionSongs();
    if (!songs.length) { toast('Keine Titel gefunden'); return; }
    if (!state.queue.length || state.stopped) {
      state.queue = songs.slice(); state.index = 0; state.shuffleHist = []; state.stopped = false;
      openOverlay('player');
      loadCurrent();
      return;
    }
    var have = {}, h, i, added = 0;
    for (h = 0; h < state.queue.length; h++) have[state.queue[h].videoId] = true;
    for (i = 0; i < songs.length; i++) {
      if (have[songs[i].videoId]) continue;
      have[songs[i].videoId] = true;
      state.queue.push(songs[i]);
      added++;
    }
    pushLive(true);
    toast(added ? added + ' Titel zur Warteschlange hinzugefügt' : 'Alle Titel sind schon in der Warteschlange');
  }

  /* ---------- focus engine ---------- */
  function isShown(el) {
    if (!el || !el.getBoundingClientRect) return false;
    var r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2;
  }
  function focusStillValid() {
    if (!F.el) return false;
    if (!document.body.contains(F.el)) return false;
    var root = activeRoot();
    if (root && !root.contains(F.el)) return false;
    return isShown(F.el);
  }
  function activeRoot() {
    if ($('pair').className.indexOf('on') >= 0) return $('pair');
    if ($('blocked').className.indexOf('on') >= 0) return $('blocked');
    if (state.layer === 'lyrics') return $('lyrics');
    if (state.layer === 'queue') return $('queue');
    if (state.layer === 'player') return $('player');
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
  /* Scrolls every scrollable ancestor so the focused element sits inside with a margin. */
  function ensureVisible(el) {
    var node = el.parentNode;
    while (node && node !== document.body && node.nodeType === 1) {
      var cs = window.getComputedStyle ? window.getComputedStyle(node) : null;
      var ox = cs ? cs.overflowX : '', oy = cs ? cs.overflowY : '';
      var canX = (ox === 'auto' || ox === 'scroll') && node.scrollWidth > node.clientWidth + 1;
      var canY = (oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight + 1;
      if (canX || canY) {
        var er = el.getBoundingClientRect(), ar = node.getBoundingClientRect();
        var s = stageScale || 1;
        if (canX) {
          var padX = 96 * s;
          if (er.left < ar.left + padX) node.scrollLeft = Math.max(0, node.scrollLeft - (ar.left + padX - er.left) / s);
          else if (er.right > ar.right - padX) node.scrollLeft += (er.right - ar.right + padX) / s;
        }
        if (canY) {
          var padY = 64 * s;
          if (er.top < ar.top + padY) node.scrollTop = Math.max(0, node.scrollTop - (ar.top + padY - er.top) / s);
          else if (er.bottom > ar.bottom - padY) node.scrollTop += (er.bottom - ar.bottom + padY) / s;
        }
      }
      node = node.parentNode;
    }
  }
  function setFocus(el) {
    if (!el || !isShown(el)) return;
    if (F.el === el) { ensureVisible(el); return; }
    if (F.el) F.el.className = F.el.className.replace(/\s*\bfocused\b/g, '');
    F.el = el;
    if (el.className.indexOf('focused') < 0) el.className = el.className + ' focused';
    ensureVisible(el);
  }
  function overlap1(a1, a2, b1, b2) {
    var lo = Math.max(a1, b1), hi = Math.min(a2, b2);
    return hi > lo ? hi - lo : 0;
  }
  function moveFocus(dir) {
    if (!focusStillValid()) { var f = firstFocusable(activeRoot()); if (f) setFocus(f); return; }
    var list = focusables();
    if (!list.length) { F.el = null; return; }
    var curEl = F.el, cur = curEl.getBoundingClientRect();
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
    if (!el || !focusStillValid()) { var f = firstFocusable(activeRoot()); if (f) setFocus(f); return; }
    if (el.tagName === 'INPUT') { try { el.focus(); } catch (e) { /* ignore */ } return; }
    try { el.click(); } catch (e2) { /* ignore */ }
  }

  /* ---------- overlays ---------- */
  function closeAllOverlays() {
    overlayStack = [];
    state.layer = null;
    $('player').className = 'overlay';
    $('lyrics').className = 'overlay';
    $('queue').className = 'overlay';
    F.el = null;
  }
  function openOverlay(name, trigger) {
    if (name === 'player' || !state.layer) overlayStack = [];
    overlayStack.push({ name: name, trigger: (trigger !== undefined ? trigger : F.el) });
    state.layer = name;
    $('player').className = 'overlay' + (name === 'player' ? ' on' : '');
    $('lyrics').className = 'overlay' + (name === 'lyrics' ? ' on' : '');
    $('queue').className = 'overlay' + (name === 'queue' ? ' on' : '');
    F.el = null;
    if (name === 'player') {
      updatePlayerUI(); updatePlayerProgress();
      var p = $('pl-play');
      setFocus(p || firstFocusable($('player')));
    }
    if (name === 'queue') renderQueueView();
    renderNowBar();
  }
  function closeOverlay() {
    var top = overlayStack.pop();
    if (!top) return;
    $('player').className = 'overlay';
    $('lyrics').className = 'overlay';
    $('queue').className = 'overlay';
    var prev = overlayStack.length ? overlayStack[overlayStack.length - 1] : null;
    state.layer = prev ? prev.name : null;
    if (prev) $(prev.name).className = 'overlay on';
    F.el = null;
    var target = top.trigger;
    if (target && document.body.contains(target) && isShown(target) && activeRoot().contains(target)) setFocus(target);
    else if (activeRoot() === $('app')) tvFocusScreen();
    else { var fb = firstFocusable(activeRoot()); if (fb) setFocus(fb); }
    if (state.layer === 'player') { updatePlayerUI(); updatePlayerProgress(); }
    renderNowBar();
  }
  function goBack() {
    if ($('blocked').className.indexOf('on') >= 0) { hideBlocked(); return true; }
    if (state.layer) { closeOverlay(); return true; }
    if (state.screen === 'collection') { backFromCollection(); return true; }
    if (state.tab !== 'home') { selectTab('home'); return true; }
    return false;
  }

  /* ---------- audio player ---------- */
  function currentItem() { return (state.index >= 0 && state.index < state.queue.length) ? state.queue[state.index] : null; }
  /* Tizen's media pipeline sometimes reports a wrong audio.duration (e.g. 10 s) while the stream
     plays on. The player response (videoDetails.lengthSeconds) is authoritative; use it then. */
  function mediaDuration() {
    var d = (isFinite(audio.duration) && audio.duration > 0) ? audio.duration : 0;
    var k = Number(state.streamDur) || 0;
    if (k > 0 && (!d || Math.abs(d - k) > 3)) return k;
    return d || k;
  }
  function isLocalActive() {
    return !!currentItem() && !state.stopped && !state.err && (!!state.resolving || !!audio.src);
  }
  function saveHistory(item) {
    var h = state.history;
    for (var i = h.length - 1; i >= 0; i--) if (h[i].videoId === item.videoId) h.splice(i, 1);
    h.unshift({ kind: 'song', id: item.videoId, videoId: item.videoId, title: item.title, sub: item.sub || '', thumb: item.thumb || '', at: Date.now() });
    if (h.length > 40) h.length = 40;
    state.history = h;
    LS.set('history', h);
  }
  function pickShuffleIndex() {
    var n = state.queue.length;
    if (n <= 1) return state.index;
    var r = state.index, guard = 0;
    while (r === state.index && guard++ < 20) r = Math.floor(Math.random() * n);
    return r;
  }
  function playFrom(list, idx) {
    var songs = [], i;
    for (i = 0; i < list.length; i++) if (list[i] && list[i].kind === 'song' && list[i].videoId) songs.push(list[i]);
    if (!songs.length) return;
    var target = list[idx], start = 0;
    if (target && target.videoId) for (i = 0; i < songs.length; i++) if (songs[i].videoId === target.videoId) { start = i; break; }
    state.queue = songs; state.index = start; state.shuffleHist = []; state.stopped = false;
    openOverlay('player');
    loadCurrent();
  }
  function jumpTo(i) {
    if (i < 0 || i >= state.queue.length) return;
    state.index = i;
    loadCurrent();
  }
  function resetLyricsFor(item) {
    state.lyrics = { videoId: item ? item.videoId : '', title: item ? item.title : '', sub: item ? (item.sub || '') : '', loading: true, error: '', text: '', source: '', lines: [], timed: false, seq: (state.lyrics.seq || 0) + 1, active: -1, manualFocus: false };
  }
  function loadCurrent(autoStart) {
    var item = currentItem();
    if (!item) return;
    var token = ++state.token;
    state.resolving = true; state.err = ''; state.res = null; state.playing = false; state.stopped = false;
    state.pendingAuto = !!autoStart;
    state.streamDur = RD.itemDurationSec(item);
    try { audio.pause(); } catch (e) { /* ignore */ }
    try { audio.removeAttribute('src'); audio.load(); } catch (e2) { /* ignore */ }
    saveHistory(item);
    resetLyricsFor(item);
    ensureLyrics(item);
    if (state.layer === 'lyrics') { loadLyricsIntoState(item); renderLyricsView(); }
    updatePlayerUI(); updatePlayerProgress(); renderNowBar(); pushLive(true);
    resolveStream(item.videoId, function (err, res) {
      if (token !== state.token) return;
      state.resolving = false;
      if (err) {
        state.err = 'Nicht abspielbar: ' + err;
        state.playing = false;
        updatePlayerUI(); renderNowBar(); pushLive(true);
        toast('Nicht abspielbar: ' + err);
        return;
      }
      state.res = res;
      if (res.durMs > 0) state.streamDur = res.durMs / 1000;
      audio.src = streamUrl(res);
      try { audio.playbackRate = 1; } catch (e5) { /* ignore */ }
      try { audio.load(); } catch (e3) { /* ignore */ }
      updatePlayerUI(); renderNowBar();
      var p = null;
      try { p = audio.play(); } catch (e4) { p = null; }
      if (p && typeof p['catch'] === 'function') {
        p['catch'](function () {
          if (token !== state.token) return;
          state.playing = false;
          updatePlayerUI(); renderNowBar();
          if (state.pendingAuto) showBlocked('Ton startet noch nicht', 'Der Fernseher hat die Wiedergabe ohne Tastendruck nicht gestartet. Drücke OK, um den Ton zu starten.', 'Ton starten');
          else toast('Ton startet nicht – OK auf „Ton starten“ drücken');
        });
      }
      pushLive(true);
    });
  }
  function togglePlay() {
    var item = currentItem();
    if (!item) { toast('Noch kein Titel ausgewählt'); return; }
    if (state.resolving) return;
    if (state.stopped || !audio.src || state.err) { state.stopped = false; loadCurrent(); return; }
    if (audio.paused) {
      state.err = '';
      var p = null;
      try { p = audio.play(); } catch (e) { p = null; }
      if (p && typeof p['catch'] === 'function') {
        p['catch'](function () {
          state.playing = false; updatePlayerUI(); renderNowBar();
          showBlocked('Ton startet noch nicht', 'Der Fernseher hat die Wiedergabe nicht gestartet. Drücke OK, um den Ton zu starten.', 'Ton starten');
        });
      }
    } else {
      audio.pause();
    }
  }
  function nextTrack(auto) {
    if (!state.queue.length) return;
    if (auto && state.repeat === 'one') { try { audio.currentTime = 0; audio.play(); } catch (e) { /* ignore */ } return; }
    if (state.shuffle) {
      state.shuffleHist.push(state.index);
      if (state.shuffleHist.length > 100) state.shuffleHist.shift();
      jumpTo(pickShuffleIndex());
      return;
    }
    var i = state.index + 1;
    if (i >= state.queue.length) {
      if (auto && state.repeat !== 'all') { stopPlayback(); return; }
      i = 0;
    }
    jumpTo(i);
  }
  function prevTrack() {
    if (!state.queue.length) return;
    try { if (audio.currentTime > 4 && !state.resolving) { audio.currentTime = 0; pushLive(true); return; } } catch (e) { /* ignore */ }
    if (state.shuffle) {
      if (state.shuffleHist.length) { jumpTo(state.shuffleHist.pop()); return; }
      jumpTo(pickShuffleIndex());
      return;
    }
    var i = state.index - 1;
    if (i < 0) i = state.queue.length - 1;
    jumpTo(i);
  }
  function stopPlayback() {
    if (!currentItem() && !audio.src) return;
    state.token++;
    state.resolving = false; state.playing = false; state.err = ''; state.stopped = true; state.pendingSeek = null; state.streamDur = 0;
    try { audio.pause(); } catch (e) { /* ignore */ }
    try { audio.removeAttribute('src'); audio.load(); } catch (e2) { /* ignore */ }
    updatePlayerUI(); updatePlayerProgress(); renderNowBar();
    if (state.layer === 'queue') renderQueueView();
    if (state.layer === 'lyrics') closeOverlay();
    pushLive(true);
  }
  function toggleShuffle() {
    state.shuffle = !state.shuffle; state.shuffleHist = [];
    updatePlayerUI(); pushLive(true);
    toast(state.shuffle ? 'Zufallswiedergabe: An' : 'Zufallswiedergabe: Aus');
  }
  function toggleRepeat() {
    state.repeat = state.repeat === 'off' ? 'all' : (state.repeat === 'all' ? 'one' : 'off');
    updatePlayerUI(); pushLive(true);
    toast(state.repeat === 'off' ? 'Wiederholen: Aus' : (state.repeat === 'all' ? 'Wiederholen: Alle' : 'Wiederholen: Ein Titel'));
  }
  function seekBy(delta) {
    if (!audio.src || state.resolving) return;
    var dur = mediaDuration();
    if (dur <= 0) return;
    var t = Math.max(0, Math.min(dur - 1, (audio.currentTime || 0) + delta));
    try { audio.currentTime = t; } catch (e) { /* ignore */ }
    updatePlayerProgress(); lyricsSync(false); pushLive(true);
  }
  function bindAudio() {
    audio.addEventListener('playing', function () {
      state.playing = true; state.err = '';
      hideBlocked();
      updatePlayerUI(); renderNowBar();
      if (state.layer === 'queue') renderQueueView();
      pushLive(true);
    }, false);
    audio.addEventListener('pause', function () {
      if (state.playing) {
        state.playing = false;
        updatePlayerUI(); renderNowBar();
        pushLive(true);
      }
    }, false);
    audio.addEventListener('ended', function () { nextTrack(true); }, false);
    audio.addEventListener('timeupdate', function () {
      updatePlayerProgress();
      if (state.layer === 'lyrics') lyricsSync(false);
      pushLive(false);
    }, false);
    audio.addEventListener('seeked', function () { updatePlayerProgress(); if (state.layer === 'lyrics') lyricsSync(true); pushLive(true); }, false);
    audio.addEventListener('loadedmetadata', function () {
      if (state.pendingSeek !== null && state.pendingSeek !== undefined) {
        var md = mediaDuration();
        if (md > 0) {
          try { audio.currentTime = Math.min(state.pendingSeek, Math.max(0, md - 1)); } catch (e) { /* ignore */ }
          state.pendingSeek = null;
        }
      }
      state.pendingAuto = false;
      updatePlayerProgress();
      if (state.layer === 'lyrics') lyricsSync(true);
      pushLive(true);
    }, false);
    audio.addEventListener('error', function () {
      if (!audio.getAttribute('src')) return;
      state.playing = false;
      state.err = 'Stream konnte nicht geladen werden. Bitte erneut versuchen oder Titel überspringen.';
      updatePlayerUI(); renderNowBar(); pushLive(true);
      toast('Stream konnte nicht geladen werden');
    }, false);
  }

  /* ---------- lyrics ---------- */
  function fetchLyrics(item, cb) {
    ensureBoot(function (e, boot) {
      RD.fetchLyrics(boot, item, proxyRequest, { durationSec: state.streamDur || RD.itemDurationSec(item) }, cb);
    });
  }
  function ensureLyrics(item) {
    if (!item || !item.videoId) return;
    var hit = state.lyricsCache[item.videoId];
    if (hit) {
      if (!hit.pending) onLyricsReady(item);
      return;
    }
    var entry = { pending: true };
    state.lyricsCache[item.videoId] = entry;
    var keys = [];
    for (var k in state.lyricsCache) if (Object.prototype.hasOwnProperty.call(state.lyricsCache, k)) keys.push(k);
    while (keys.length > 12) { var old = keys.shift(); if (!state.lyricsCache[old].pending && old !== item.videoId) delete state.lyricsCache[old]; }
    fetchLyrics(item, function (r) {
      entry.pending = false;
      entry.lines = r.lines || []; entry.text = r.text || ''; entry.source = r.source || '';
      entry.error = r.error || ''; entry.none = !!r.none;
      if (entry.error && !entry.none) delete state.lyricsCache[item.videoId];
      onLyricsReady(item);
    });
  }
  function onLyricsReady(item) {
    var cur = currentItem();
    if (!cur || cur.videoId !== item.videoId) return;
    if (state.layer === 'lyrics') {
      loadLyricsIntoState(cur);
      renderLyricsView();
      lyricsSync(true);
    }
    pushLive(true);
  }
  function loadLyricsIntoState(item) {
    var l = { videoId: item ? item.videoId : '', title: item ? item.title : '', sub: item ? (item.sub || '') : '', loading: false, error: '', text: '', source: '', lines: [], timed: false, seq: (state.lyrics.seq || 0) + 1, active: -1, manualFocus: !!state.lyrics.manualFocus };
    if (item) {
      var c = state.lyricsCache[item.videoId];
      if (!c || c.pending) l.loading = true;
      else if (c.lines && c.lines.length) { l.lines = c.lines; l.timed = true; l.text = c.text || ''; l.source = c.source || ''; }
      else if (c.text) { l.text = c.text; l.source = c.source || ''; }
      else l.error = c.error || 'Für diesen Titel gibt es keinen Songtext.';
    }
    state.lyrics = l;
  }
  function openLyrics() {
    var item = currentItem();
    if (!item || state.stopped) { toast('Noch kein Titel ausgewählt'); return; }
    state.lyrics.manualFocus = false;
    openOverlay('lyrics');
    loadLyricsIntoState(item);
    renderLyricsView();
    lyricsSync(true);
    ensureLyrics(item);
  }
  function renderLyricsView() {
    var el = $('lyrics');
    var l = state.lyrics;
    var hadBack = F.el && F.el.id === 'lyr-back';
    var html = '<div class="lyr-top">' +
      '<button type="button" class="chipbtn lyr-headbtn foc" id="lyr-back" data-act="close-lyrics">' + icon('back') + 'Zurück</button>' +
      '<div class="lyr-meta"><div class="lyr-title">' + esc(l.title || 'Songtext') + '</div>' + (l.sub ? '<div class="lyr-sub">' + esc(l.sub) + '</div>' : '') + '</div>' +
      '<div class="lyr-spacer"></div></div>';
    var body = '<div class="lyr-body">';
    if (l.loading) {
      body += '<div class="lyr-state"><div class="lyr-big">Songtext wird geladen …</div><span class="spinner"></span>Einen Moment</div>';
      body += '</div><div class="lyr-foot"><span class="lyr-src">' + esc(l.source || '') + '</span><span>Zurück schließt den Songtext</span></div>';
      el.innerHTML = html + body;
      F.el = null;
      setFocus($('lyr-back'));
      return;
    }
    if (l.error) {
      body += '<div class="lyr-state"><div class="lyr-big">Kein Songtext</div>' + esc(l.error) + '<div class="lyr-note">Nicht jeder Titel hat bei YouTube Music einen Liedtext.</div></div>';
      body += '</div><div class="lyr-foot"><span class="lyr-src">' + esc(l.source || '') + '</span><span>Zurück schließt den Songtext</span></div>';
      el.innerHTML = html + body;
      F.el = null;
      setFocus($('lyr-back'));
      return;
    }
    if (l.lines && l.lines.length) {
      body += '<div class="lyr-wrap" id="lyr-wrap"><div class="lyr-track" id="lyr-track"><div class="lyr-list" id="lyr-list">';
      for (var i = 0; i < l.lines.length; i++) {
        var ln = l.lines[i];
        var inner = ln.t === '♪' ? '<span class="lyr-dots" aria-label="Instrumental"><i></i><i></i><i></i></span>' : '<span class="lyr-t">' + esc(ln.t) + '</span>';
        body += '<button type="button" class="lyr-line foc' + (ln.t === '♪' ? ' instr' : '') + '" data-act="lyr-line" data-lyr="' + i + '" aria-label="' + (ln.t === '♪' ? 'Instrumental' : 'Zeile: ' + esc(ln.t)) + '">' + inner + '</button>';
      }
      body += '</div></div></div>';
      body += '</div><div class="lyr-foot"><span class="lyr-src">' + esc(l.source || '') + '</span><span>OK auf einer Zeile springt dorthin · Zurück schließt</span></div>';
      state.lyrics.active = -1;
      el.innerHTML = html + body;
      if (state.layer === 'lyrics') {
        F.el = null;
        if (hadBack && state.lyrics.manualFocus) { setFocus($('lyr-back')); return; }
        lyricsSync(true);
        var on = document.querySelector('#lyr-list .lyr-line.on') || document.querySelector('#lyr-list .lyr-line');
        if (on && !state.lyrics.manualFocus) setFocus(on);
        else if ($('lyr-back')) setFocus($('lyr-back'));
      }
      return;
    }
    body += '<div class="lyr-plain">' + esc(l.text).replace(/\n/g, '<br>') + '<div class="lyr-note">Für diesen Titel liefert YouTube Music keine Zeitmarken – der Text läuft ohne Hervorhebung.</div></div>';
    body += '</div><div class="lyr-foot"><span class="lyr-src">' + esc(l.source || '') + '</span><span>Zurück schließt den Songtext</span></div>';
    el.innerHTML = html + body;
    F.el = null;
    setFocus($('lyr-back'));
  }
  function activeLyricIndex(ms) {
    var lines = state.lyrics.lines || [];
    var idx = -1;
    for (var i = 0; i < lines.length; i++) { if (lines[i].s <= ms) idx = i; else break; }
    return idx;
  }
  /* Called from timeupdate, the 200 ms ticker and after seek/track change. */
  function lyricsSync(instant) {
    var l = state.lyrics;
    if (state.layer !== 'lyrics' || !l.lines || !l.lines.length) return;
    var idx = activeLyricIndex(Math.round((audio.currentTime || 0) * 1000));
    var changed = idx !== l.active;
    if (!changed && !instant) return;
    l.active = idx;
    var nodes = document.querySelectorAll('#lyr-list .lyr-line');
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      var focused = n.className.indexOf('focused') >= 0;
      var cls = 'lyr-line foc' + (n.className.indexOf('instr') >= 0 ? ' instr' : '') + (i === idx ? ' on' : '') + (i < idx ? ' was' : '') + (focused ? ' focused' : '');
      if (n.className !== cls) n.className = cls;
    }
    centerLyrics(!!instant);
    if (!l.manualFocus && idx >= 0 && nodes[idx] && state.layer === 'lyrics') {
      var curF = F.el;
      if (curF !== nodes[idx] && (!curF || curF.className.indexOf('lyr-line') >= 0 || curF.id === 'lyr-back')) setFocus(nodes[idx]);
    }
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
      var lr = list.getBoundingClientRect(), r = line.getBoundingClientRect();
      var s = stageScale || 1;
      var center = ((r.top + r.height / 2) - lr.top) / s;
      off = Math.round(center - H / 2);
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
    track.setAttribute('data-active', String(state.lyrics.active));
  }
  function jumpLyric(i) {
    var l = state.lyrics;
    if (!l.lines || i < 0 || i >= l.lines.length) return;
    if (!audio.src || mediaDuration() <= 0) { toast('Titel lädt noch'); return; }
    try { audio.currentTime = l.lines[i].s / 1000; } catch (e) { /* ignore */ }
    lyricsSync(true);
    updatePlayerProgress();
    pushLive(true);
  }
  function lyricsForLive(item) {
    var c = item ? state.lyricsCache[item.videoId] : null;
    if (!c || c.pending) return { state: 'loading', lyrics: null };
    if (c.lines && c.lines.length) return { state: 'ready', lyrics: { source: c.source || '', lines: c.lines } };
    return { state: 'none', lyrics: null };
  }

  /* ---------- player DOM ---------- */
  function buildPlayer() {
    $('player').innerHTML = '<div class="pl-bg" id="pl-bg"></div><div class="pl-shade"></div>' +
      '<div class="pl-wrap">' +
      '<div class="pl-top">' +
      '<button type="button" class="chipbtn foc" data-act="close-player">' + icon('back') + 'Zurück</button>' +
      '<div class="pl-kicker">Läuft gerade</div>' +
      '<div class="pl-actions">' +
      '<button type="button" class="chipbtn foc" id="pl-lyrics-btn" data-act="lyrics">' + icon('lyrics') + 'Songtext</button>' +
      '<button type="button" class="chipbtn foc" data-act="queue">' + icon('queue') + 'Warteschlange</button>' +
      '</div></div>' +
      '<div class="pl-body">' +
      '<div class="pl-art" id="pl-art-wrap"><span class="ph">' + icon('note') + '</span></div>' +
      '<div class="pl-info">' +
      '<div class="pl-title" id="pl-title">–</div>' +
      '<div class="pl-sub" id="pl-sub"></div>' +
      '<div class="pl-hint" id="pl-hint"></div>' +
      '<div class="pl-progress foc" id="pl-progress" data-seek="1">' +
      '<div class="pl-bar"><div class="pl-fill" id="pl-fill"></div><div class="pl-knob" id="pl-knob"></div></div>' +
      '<div class="pl-times"><span id="pl-cur">0:00</span><span id="pl-dur">0:00</span></div>' +
      '<div class="pl-seekhint">◀ ▶ 10 Sekunden springen</div>' +
      '</div>' +
      '<div class="pl-controls">' +
      '<button type="button" class="cbtn foc" id="pl-shuffle" data-act="shuffle" aria-label="Zufallswiedergabe">' + icon('shuffle') + '</button>' +
      '<button type="button" class="cbtn foc" data-act="prev" aria-label="Zurück">' + icon('prev') + '</button>' +
      '<button type="button" class="cbtn main foc" id="pl-play" data-act="toggle" aria-label="Abspielen oder Pause"><span class="ico" id="pl-play-ico"></span></button>' +
      '<button type="button" class="cbtn foc" data-act="next" aria-label="Weiter">' + icon('next') + '</button>' +
      '<button type="button" class="cbtn foc" id="pl-repeat" data-act="repeat" aria-label="Wiederholen">' + icon('repeat') + '<span class="tag" id="pl-repeat-tag"></span></button>' +
      '</div></div></div></div>';
  }
  function updatePlayerUI() {
    var item = currentItem();
    var hint = '';
    if (item) {
      $('pl-title').textContent = item.title || '–';
      $('pl-sub').textContent = item.sub || '';
      var wrap = $('pl-art-wrap');
      var want = '';
      if (wrap) {
        if (item.thumb) {
          var art = $('pl-art');
          if (!art) { wrap.innerHTML = '<img id="pl-art" alt="">'; art = $('pl-art'); }
          if (art.getAttribute('src') !== item.thumb) art.src = item.thumb;
          want = 'url("' + item.thumb.replace(/"/g, '%22') + '")';
        } else if (!wrap.querySelector('.ph')) {
          wrap.innerHTML = '<span class="ph">' + icon('note') + '</span>';
        }
      }
      $('pl-bg').style.backgroundImage = want || 'none';
      if (state.resolving) hint = 'Stream wird geladen …';
      else if (state.err) hint = state.err;
      else if (state.stopped) hint = 'Gestoppt';
      else if (!audio.paused) hint = '';
      else hint = 'Pausiert';
    } else {
      $('pl-title').textContent = '–';
      $('pl-sub').textContent = '';
      var wrap2 = $('pl-art-wrap');
      if (wrap2 && !wrap2.querySelector('.ph')) wrap2.innerHTML = '<span class="ph">' + icon('note') + '</span>';
      $('pl-bg').style.backgroundImage = 'none';
    }
    $('pl-hint').textContent = hint;
    $('pl-hint').style.color = state.err ? '#ffb27a' : '#9cff8f';
    setIcon($('pl-play-ico'), state.playing ? 'pause' : 'play');
    $('pl-shuffle').className = 'cbtn foc' + (state.shuffle ? ' on' : '');
    $('pl-repeat').className = 'cbtn foc' + (state.repeat !== 'off' ? ' on' : '');
    $('pl-repeat-tag').textContent = state.repeat === 'one' ? '1' : (state.repeat === 'all' ? '∞' : '');
    document.title = (item ? (state.playing ? '▶ ' : '') + item.title + ' · ' : '') + 'RoomDeck Music TV';
  }
  function updatePlayerProgress() {
    var item = currentItem();
    var fill = $('pl-fill'), knob = $('pl-knob');
    if (!fill || !item || state.stopped) {
      if (fill) fill.style.width = '0%';
      if (knob) knob.style.left = '0%';
      if ($('pl-cur')) $('pl-cur').textContent = '0:00';
      if ($('pl-dur')) $('pl-dur').textContent = '0:00';
      return;
    }
    var dur = mediaDuration();
    var pos = audio.currentTime || 0;
    var p = dur > 0 ? Math.max(0, Math.min(1, pos / dur)) : 0;
    fill.style.width = (p * 100).toFixed(2) + '%';
    knob.style.left = (p * 100).toFixed(2) + '%';
    $('pl-cur').textContent = RD.fmtTime(pos);
    $('pl-dur').textContent = dur > 0 ? RD.fmtTime(dur) : '0:00';
  }
  function showBlocked(title, text, label) {
    $('blocked').innerHTML = '<div class="blocked-wrap"><div class="blocked-h">' + esc(title) + '</div><div class="blocked-p">' + esc(text) + '</div>' +
      '<button type="button" class="btn foc" data-act="blocked-play">' + icon('play') + esc(label) + '</button></div>';
    $('blocked').className = 'overlay on';
    F.el = null;
    setFocus($('blocked').querySelector('.btn'));
  }
  function hideBlocked() {
    if ($('blocked').className.indexOf('on') < 0) return;
    $('blocked').className = 'overlay';
    F.el = null;
    if (state.layer === 'player' && $('pl-play')) setFocus($('pl-play'));
    else { var f = firstFocusable(activeRoot()); if (f) setFocus(f); }
  }

  /* ---------- now-playing bar ---------- */
  function phoneNowActive() {
    return !!(sync.phone && sync.phone.data && sync.phone.data.active && sync.phone.data.item && sync.phone.data.item.videoId && Date.now() - sync.phoneAt < 6500);
  }
  function phonePos() {
    if (!sync.phone || !sync.phone.data) return 0;
    var d = sync.phone.data;
    var pos = Number(d.pos) || 0;
    if (d.playing) pos += Math.max(0, (Date.now() - sync.phoneAt) / 1000) * (Number(d.rate) || 1);
    var dur = Number(d.dur) || 0;
    if (dur > 0 && pos > dur) pos = dur;
    return Math.max(0, pos);
  }
  function phoneInfo() {
    var live = phoneNowActive() ? sync.phone.data : null;
    var ho = (sync.handoff && sync.handoff.item && sync.handoff.item.videoId && Date.now() - sync.handoffAt < 12000) ? sync.handoff : null;
    if (!live && !ho) return null;
    var item = (live && live.item) || ho.item;
    return { item: item, live: !!live, playing: live ? !!live.playing : false, pos: live ? phonePos() : (Number(ho.pos) || 0), dur: live ? (Number(live.dur) || 0) : 0 };
  }
  function updateNowBarDynamic() {
    var el = $('nowbar');
    if (!el || el.style.display === 'none') return;
    if (barSig.indexOf('local|') === 0) {
      var it = currentItem();
      if (!it) return;
      var pos = audio.currentTime || 0, dur = mediaDuration();
      var pe = $('nb-pos'); if (pe) pe.textContent = RD.fmtTime(pos) + (dur > 0 ? ' / ' + RD.fmtTime(dur) : '');
      var pi = $('nb-play-ico'); if (pi) setIcon(pi, state.playing ? 'pause' : 'play');
    } else if (barSig.indexOf('phone|') === 0) {
      var inf = phoneInfo();
      if (!inf) return;
      var pe2 = $('nb-pos');
      if (pe2) pe2.textContent = RD.fmtTime(inf.pos) + (inf.dur > 0 ? ' / ' + RD.fmtTime(inf.dur) : '');
    }
  }
  function renderNowBar() {
    var el = $('nowbar');
    if (!el) return;
    var mode = isLocalActive() ? 'local' : (phoneInfo() ? 'phone' : 'none');
    if (mode === 'none') {
      if (barSig !== 'none') {
        if (F.el && el.contains(F.el)) F.el = null;
        el.style.display = 'none'; el.innerHTML = ''; barSig = 'none';
      }
      return;
    }
    var html = '', sig = '', focusAct = '';
    if (mode === 'local') {
      var it = currentItem();
      sig = 'local|' + (it ? it.videoId : '');
      html = '<button type="button" class="nb-main foc" data-act="open-player">' +
        '<span class="nb-cover">' + thumbHtml(it) + '</span>' +
        '<span class="nb-meta"><span class="nb-kicker">Läuft gerade</span>' +
        '<span class="nb-title">' + esc(it ? it.title : '') + '</span>' +
        '<span class="nb-sub">' + esc(it ? (it.sub || '') : '') + '<span class="nb-pos" id="nb-pos"></span></span></span></button>' +
        '<button type="button" class="nb-btn accent foc" data-act="toggle" aria-label="Abspielen oder Pause"><span class="ico" id="nb-play-ico"></span></button>' +
        '<button type="button" class="nb-btn foc" data-act="next" aria-label="Weiter">' + icon('next') + '</button>';
    } else {
      var inf = phoneInfo();
      sig = 'phone|' + inf.item.videoId;
      html = '<div class="nb-main"><span class="nb-cover">' + thumbHtml(inf.item) + '</span>' +
        '<span class="nb-meta"><span class="nb-kicker">Läuft auf dem Handy</span>' +
        '<span class="nb-title">' + esc(inf.item.title || '') + '</span>' +
        '<span class="nb-sub">' + esc(inf.item.sub || '') + '<span class="nb-pos" id="nb-pos"></span></span></span></div>' +
        '<button type="button" class="nb-take foc" data-act="tv-takeover">OK: übernehmen</button>';
    }
    if (sig !== barSig) {
      var hadFocus = F.el && el.contains(F.el);
      focusAct = hadFocus ? (F.el.getAttribute('data-act') || '') : '';
      el.className = 'nowbar ' + mode;
      el.innerHTML = html;
      el.style.display = 'flex';
      barSig = sig;
      if (hadFocus) {
        var want = focusAct || (mode === 'local' ? 'toggle' : 'tv-takeover');
        var nf = el.querySelector('[data-act="' + want + '"]') || el.querySelector('.foc');
        if (nf) { F.el = null; setFocus(nf); }
      }
    }
    updateNowBarDynamic();
  }

  /* ---------- queue overlay ---------- */
  function renderQueueView() {
    var el = $('queue');
    var html = '<div class="q-head"><button type="button" class="chipbtn foc" data-act="close-queue">' + icon('back') + 'Zurück</button>' +
      '<div class="q-title">Warteschlange<span class="q-count">' + (state.queue.length ? state.queue.length + ' Titel' + (state.shuffle ? ' · Zufall an' : '') : '') + '</span></div></div><div id="queue-body">';
    if (!state.queue.length) html += '<div class="state">Die Warteschlange ist leer.</div>';
    else {
      for (var i = 0; i < state.queue.length; i++) {
        var it = state.queue[i];
        html += '<div class="qrow' + (i === state.index ? ' now' : '') + '">' +
          '<button type="button" class="qjump foc" data-act="q-jump" data-it="' + i + '">' +
          '<span class="qnum">' + (i === state.index && state.playing ? icon('play') : (i + 1)) + '</span>' +
          '<span class="q-art">' + thumbHtml(it) + '</span>' +
          '<span class="qmeta"><span class="qtitle">' + esc(it.title) + '</span><span class="qsub">' + esc(it.sub || '') + '</span></span></button>' +
          '<button type="button" class="qdel foc" data-act="q-remove" data-it="' + i + '" aria-label="Aus Warteschlange entfernen">' + icon('close') + '</button></div>';
      }
    }
    html += '</div>';
    var prevAct = F.el && F.el.getAttribute ? F.el.getAttribute('data-act') : '';
    var prevIt = F.el && F.el.getAttribute ? F.el.getAttribute('data-it') : '';
    el.innerHTML = html;
    if (state.layer === 'queue') {
      F.el = null;
      var target = null;
      if (prevAct === 'q-jump' || prevAct === 'q-remove') target = el.querySelector('[data-act="' + prevAct + '"][data-it="' + prevIt + '"]');
      if (!target) target = el.querySelector('.qrow.now .qjump') || el.querySelector('.qjump.foc') || firstFocusable(el);
      if (target) setFocus(target);
    }
  }
  function queueRemove(i) {
    if (i < 0 || i >= state.queue.length) return;
    var wasCurrent = (i === state.index);
    state.queue.splice(i, 1);
    if (!state.queue.length) {
      state.index = -1;
      stopPlayback();
      if (state.layer !== 'queue') openOverlay('queue');
      renderQueueView();
      return;
    }
    if (i < state.index) state.index--;
    else if (wasCurrent) {
      if (state.index >= state.queue.length) state.index = state.queue.length - 1;
      loadCurrent();
    }
    renderQueueView(); updatePlayerUI(); pushLive(true); renderNowBar();
  }

  /* ---------- TV <-> phone sync ---------- */
  function lyricsForHandoff() { return lyricsForLive(currentItem()); }
  function slimQueue(q) {
    var out = [];
    for (var i = 0; i < q.length && i < 400; i++) {
      var s = q[i];
      if (!s || !s.videoId) continue;
      out.push({ kind: 'song', id: s.videoId, videoId: s.videoId, title: s.title || '', sub: s.sub || '', thumb: s.thumb || '' });
    }
    return out;
  }
  function livePayload() {
    var item = currentItem();
    if (!item || state.stopped || state.err || !(state.resolving || audio.src)) {
      return { v: 1, ts: Date.now(), active: false, playing: false, pos: 0, dur: 0, rate: 1, item: null, queue: [], index: -1, shuffle: false, repeat: 'off', lyricsState: 'idle', lyrics: null };
    }
    var ly = lyricsForHandoff();
    var dur = Math.round(mediaDuration() * 100) / 100;
    return {
      v: 1, ts: Date.now(), active: true, playing: !!(state.playing && !audio.paused && !!audio.src),
      pos: Math.round((audio.currentTime || 0) * 100) / 100, dur: dur, rate: 1,
      item: { videoId: item.videoId, title: item.title || '', sub: item.sub || '', thumb: item.thumb || '' },
      queue: slimQueue(state.queue), index: state.index, shuffle: !!state.shuffle, repeat: state.repeat,
      lyricsState: ly.state, lyrics: ly.lyrics
    };
  }
  function pushLive(force) {
    if (!state.base || !state.key) return;
    var now = Date.now();
    if (!force && now - sync.lastLiveAt < 650) return;
    if (sync.liveBusy && !force) return;
    var payload = livePayload();
    if (!payload.active && !sync.liveWasActive) return;
    var s = JSON.stringify(payload);
    if (s.length > 230000 && payload.lyrics) { payload.lyrics = null; payload.lyricsState = 'none'; s = JSON.stringify(payload); }
    sync.lastLiveAt = now;
    sync.liveWasActive = payload.active;
    sync.liveBusy = true;
    var xhr = new XMLHttpRequest();
    var done = false;
    function fin() { if (done) return; done = true; sync.liveBusy = false; }
    try { xhr.open('POST', state.base + '/tvlive?k=' + encodeURIComponent(state.key), true); } catch (e) { fin(); return; }
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.timeout = 3000;
    xhr.onreadystatechange = function () { if (xhr.readyState === 4) fin(); };
    xhr.onerror = fin; xhr.ontimeout = fin;
    try { xhr.send(s); } catch (e2) { fin(); }
  }
  function adoptHandoff(j, auto) {
    if (!j || !j.item || !j.item.videoId) return;
    var src = j.queue || [], q = [], i;
    for (i = 0; i < src.length; i++) {
      var s = src[i];
      if (s && s.kind === 'song' && s.videoId) q.push({ kind: 'song', id: s.videoId, videoId: s.videoId, title: s.title || '', sub: s.sub || '', thumb: s.thumb || '' });
    }
    if (!q.length) q = [{ kind: 'song', id: j.item.videoId, videoId: j.item.videoId, title: j.item.title || '', sub: j.item.sub || '', thumb: j.item.thumb || '' }];
    var idx = 0;
    for (i = 0; i < q.length; i++) if (q[i].videoId === j.item.videoId) { idx = i; break; }
    state.queue = q; state.index = idx;
    state.shuffle = !!j.shuffle; state.repeat = j.repeat || 'off'; state.shuffleHist = [];
    state.stopped = false;
    state.pendingSeek = Math.max(0, Number(j.pos) || 0);
    closeAllOverlays();
    openOverlay('player', null);
    loadCurrent(true);
    toast(auto ? 'Vom Handy übernommen – läuft auf dem Fernseher' : 'Vom Handy übernommen');
  }
  function takeoverPhone() {
    var pi = phoneInfo();
    if (!pi) return;
    var ho = (sync.handoff && sync.handoff.item && sync.handoff.item.videoId === pi.item.videoId) ? sync.handoff : null;
    var live = (phoneNowActive() && sync.phone.data.item.videoId === pi.item.videoId) ? sync.phone.data : null;
    var payload = {
      item: pi.item,
      queue: (ho && ho.queue && ho.queue.length) ? ho.queue : ((live && live.queue) || null),
      shuffle: ho ? !!ho.shuffle : false,
      repeat: ho ? (ho.repeat || 'off') : 'off',
      pos: live ? phonePos() : (Number(ho && ho.pos) || 0)
    };
    sync.handoff = null; sync.handoffAt = 0;
    renderNowBar();
    adoptHandoff(payload, false);
  }
  function handleTvState(j) {
    if (!j || !j.item || !j.item.videoId) {
      /* Nothing stored yet (or the phone cleared it): any new autoplay handoff is fresh. */
      if (!sync.handoffBaseSet) { sync.handoffBaseSet = true; sync.handoffBaseTs = null; }
      if (sync.handoff) { sync.handoff = null; sync.handoffAt = 0; renderNowBar(); }
      return;
    }
    /* First non-empty state after TV start is the baseline: handoffs from before are not
auto-adopted (they still show the OK banner). */
    if (!sync.handoffBaseSet) { sync.handoffBaseSet = true; sync.handoffBaseTs = j.ts; }
    if (j.autoplay && j.ts !== sync.handoffBaseTs && j.ts !== sync.adoptedTs) {
      sync.adoptedTs = j.ts; sync.handoffTs = j.ts; sync.handoff = null; sync.handoffAt = 0;
      adoptHandoff(j, true);
      return;
    }
    if (j.ts === sync.handoffTs || j.ts === sync.adoptedTs) return;
    sync.handoffTs = j.ts; sync.handoff = j; sync.handoffAt = Date.now();
    renderNowBar();
  }
  function pollTvState() {
    if (!state.base || !state.key || sync.tvstateBusy) return;
    sync.tvstateBusy = true;
    serverJson('GET', '/tvstate', null, 3000, function (status, j) {
      sync.tvstateBusy = false;
      if (status === 200 && j) handleTvState(j);
    });
  }
  function handleTvNow(j) {
    if (j && j.active && j.item && j.item.videoId) {
      var old = sync.phone && sync.phone.data;
      var changed = !old || old.item.videoId !== j.item.videoId || old.playing !== j.playing;
      sync.phone = { data: j }; sync.phoneAt = Date.now();
      if (changed) renderNowBar();
    } else if (sync.phone) {
      sync.phone = null; renderNowBar();
    }
  }
  function pollTvNow() {
    if (!state.base || !state.key || sync.tvnowBusy) return;
    sync.tvnowBusy = true;
    serverJson('GET', '/tvnow', null, 3000, function (status, j) {
      sync.tvnowBusy = false;
      if (status === 200 && j) handleTvNow(j);
    });
  }
  function runRemoteCmd(cmd, pos) {
    if (cmd === 'next') nextTrack();
    else if (cmd === 'prev') prevTrack();
    else if (cmd === 'toggle') togglePlay();
    else if (cmd === 'stop') stopPlayback();
    else if (cmd === 'play') { if (currentItem() && (audio.src || state.stopped)) togglePlay(); }
    else if (cmd === 'pause') { if (currentItem() && audio.src && !audio.paused) audio.pause(); }
    else if (cmd === 'seek' && pos !== null && isFinite(pos)) {
      if (audio.src) { try { audio.currentTime = Math.max(0, pos); } catch (e) { /* ignore */ } lyricsSync(true); updatePlayerProgress(); pushLive(true); }
    }
    else if (cmd === 'shuffle') toggleShuffle();
    else if (cmd === 'repeat') toggleRepeat();
  }
  function pollTvCmd() {
    if (!state.base || !state.key || sync.cmdBusy) return;
    sync.cmdBusy = true;
    serverJson('GET', '/tvcmd', null, 2500, function (status, j) {
      sync.cmdBusy = false;
      if (status !== 200 || !j) return;
      var cmds = (j && j.cmds) || [];
      for (var i = 0; i < cmds.length; i++) {
        var c = cmds[i];
        if (!c) continue;
        if (typeof c === 'string') runRemoteCmd(c, null);
        else runRemoteCmd(c.cmd || '', (typeof c.pos === 'number') ? c.pos : null);
      }
    });
  }
  function startSync() {
    if (sync.started) return;
    sync.started = true;
    setInterval(pollTvState, 1000);
    setInterval(pollTvNow, 1000);
    setInterval(pollTvCmd, 600);
    pollTvState(); pollTvNow(); pollTvCmd();
  }
  function paintClock() {
    var t = clockStr();
    var c = $('clock'); if (c && c.textContent !== t) c.textContent = t;
    var hc = $('homeClock'); if (hc && hc.textContent !== t) hc.textContent = t;
  }
  function tickUi() {
    sync.uiAt = Date.now();
    paintClock();
    if (sync.phone && Date.now() - sync.phoneAt > 6500) { sync.phone = null; renderNowBar(); }
    if (sync.handoff && Date.now() - sync.handoffAt > 12000) { sync.handoff = null; sync.handoffAt = 0; renderNowBar(); }
    if (state.layer === 'lyrics') lyricsSync(false);
    if (state.layer === 'player') updatePlayerProgress();
    updateNowBarDynamic();
  }
  /* 1.5.2: fresh setTimeout per tick instead of a long-lived interval; resume, focus, any remote
     key and a watchdog restart the chain, and one bad frame never stops it. */
  var uiTimer = null;
  function uiSoon(ms) {
    if (uiTimer) { clearTimeout(uiTimer); uiTimer = null; }
    uiTimer = setTimeout(uiLoop, ms);
  }
  function uiLoop() {
    uiTimer = null;
    try { tickUi(); } catch (e) { /* keep ticking */ }
    uiTimer = setTimeout(uiLoop, 250);
  }
  function uiKick() {
    paintClock();
    sync.uiAt = Date.now();
    uiSoon(250);
  }
  function uiWatch() {
    if (Date.now() - (sync.uiAt || 0) > 3000) uiKick();
  }

  /* ---------- events ---------- */
  function shelvesForScreen() {
    if (state.screen === 'home') return state.flats.home || null;
    if (state.screen === 'explore') return state.flats.explore || null;
    if (state.screen === 'search') return state.flats.search || null;
    if (state.screen === 'collection') return state.flats.collection || null;
    if (state.screen === 'library') return state.flats.library || null;
    return null;
  }
  function onItemAct(el) {
    var sh = el.getAttribute('data-sh');
    var it = parseInt(el.getAttribute('data-it'), 10);
    var item = null, list = null;
    if (sh === 'c') { list = (state.collection.data && state.collection.data.items) || []; item = list[it]; }
    else if (sh === 'h') { list = state.history; item = list[it]; }
    else {
      var shelves = shelvesForScreen();
      if (!shelves || !shelves[sh]) return;
      list = shelves[sh].items; item = list[it];
    }
    if (!item) return;
    if (item.kind === 'song' && item.videoId) playFrom(list, it);
    else if (item.browseId) openCollection(item);
  }
  function onClick(ev) {
    var t = ev.target;
    var focEl = closestEl(t, '.foc');
    if (focEl && F.el !== focEl) {
      if (F.el) F.el.className = F.el.className.replace(/\s*\bfocused\b/g, '');
      F.el = focEl;
      if (focEl.className.indexOf('focused') < 0) focEl.className += ' focused';
    }
    var tabEl = closestEl(t, '[data-tab]');
    if (tabEl) { selectTab(tabEl.getAttribute('data-tab')); return; }
    var el = closestEl(t, '[data-act]');
    if (!el) return;
    var act = el.getAttribute('data-act');
    if (act === 'item') { onItemAct(el); return; }
    if (act === 'open-player') { openOverlay('player'); return; }
    if (act === 'close-player') { closeOverlay(); return; }
    if (act === 'lyrics') { openLyrics(); return; }
    if (act === 'close-lyrics') { closeOverlay(); return; }
    if (act === 'queue') { openOverlay('queue'); return; }
    if (act === 'close-queue') { closeOverlay(); return; }
    if (act === 'toggle') { togglePlay(); return; }
    if (act === 'next') { nextTrack(); return; }
    if (act === 'prev') { prevTrack(); return; }
    if (act === 'shuffle') { toggleShuffle(); return; }
    if (act === 'repeat') { toggleRepeat(); return; }
    if (act === 'lyr-line') { jumpLyric(parseInt(el.getAttribute('data-lyr'), 10)); return; }
    if (act === 'q-jump') { jumpTo(parseInt(el.getAttribute('data-it'), 10)); if (state.layer === 'queue') { renderQueueView(); } return; }
    if (act === 'q-remove') { ev.stopPropagation(); queueRemove(parseInt(el.getAttribute('data-it'), 10)); return; }
    if (act === 'explore-tab') { loadExplore(el.getAttribute('data-val')); return; }
    if (act === 'search-go') { var si = $('search-input'); if (si) { var v = si.value; si.blur(); doSearch(v); } return; }
    if (act === 'search-filter') { state.search.filter = el.getAttribute('data-val') || 'all'; renderFilters(); if (state.search.q) doSearch(state.search.q); else tvFocusEl(el); return; }
    if (act === 'retry-home') { loadHome(true); return; }
    if (act === 'retry-explore') { loadExplore(state.explore.tab, true); return; }
    if (act === 'retry-search') { doSearch(state.search.q); return; }
    if (act === 'retry-collection') { var ci = state.collection.item; if (ci) { delete state.cache[ci.browseId]; openCollection(ci); } return; }
    if (act === 'col-back') { backFromCollection(); return; }
    if (act === 'col-play') { var s1 = collectionSongs(); if (s1.length) playFrom(s1, 0); else toast('Keine Titel gefunden'); return; }
    if (act === 'col-shuffle') {
      var s2 = collectionSongs();
      if (!s2.length) { toast('Keine Titel gefunden'); return; }
      state.shuffle = true;
      state.shuffleHist = [];
      playFrom(s2, Math.floor(Math.random() * s2.length));
      updatePlayerUI();
      return;
    }
    if (act === 'col-queue') { addCollectionToQueue(); return; }
    if (act === 'pair-retry') { checkPaired(); return; }
    if (act === 'pair-new') { state.base = ''; state.key = ''; LS.del('pair'); startPairing(); return; }
    if (act === 'tv-takeover') { takeoverPhone(); return; }
    if (act === 'blocked-play') {
      hideBlocked();
      var p = null;
      try { p = audio.play(); } catch (e) { p = null; }
      if (p && typeof p['catch'] === 'function') p['catch'](function () { toast('Ton startet weiterhin nicht'); });
      return;
    }
  }
  function onKey(ev) {
    var k = ev.keyCode || ev.which;
    var ae = document.activeElement;
    var inInput = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA');
    if (inInput) {
      if (k === 13) {
        ev.preventDefault();
        if (ae.id === 'search-input') { var v = ae.value; ae.blur(); doSearch(v); }
      } else if (k === 10009 || k === 27 || k === 461) {
        ev.preventDefault(); ae.blur();
      }
      return;
    }
    if (k === 37 || k === 38 || k === 39 || k === 40) {
      ev.preventDefault();
      if (F.el && F.el.getAttribute && F.el.getAttribute('data-seek') && (k === 37 || k === 39)) { seekBy(k === 37 ? -10 : 10); return; }
      if (!focusStillValid()) { var f = firstFocusable(activeRoot()); if (f) setFocus(f); return; }
      if (state.layer === 'lyrics') state.lyrics.manualFocus = true;
      moveFocus(k === 37 ? 'left' : (k === 39 ? 'right' : (k === 38 ? 'up' : 'down')));
      return;
    }
    if (k === 13) { ev.preventDefault(); tvActivate(); return; }
    if (k === 10009 || k === 27 || k === 8 || k === 461) { ev.preventDefault(); goBack(); return; }
    if (k === 415 || k === 19 || k === 10252 || k === 179) {
      ev.preventDefault();
      if (currentItem() && (audio.src || state.resolving || state.stopped)) togglePlay();
      return;
    }
  }
  function bind() {
    document.addEventListener('click', onClick, false);
    document.addEventListener('keydown', onKey, false);
    bindAudio();
    window.addEventListener('resize', function () {
      fitStage();
      if (state.layer === 'lyrics') centerLyrics(true);
      renderNowBar();
    }, false);
  }

  /* ---------- init ---------- */
  function init() {
    fitStage();
    $('brandLogo').innerHTML = icon('note');
    buildPlayer();
    buildSearchStatic();
    showPair('<div class="pair-wrap"><div class="pair-badge">RoomDeck Music TV</div><div class="pair-h">Verbinde …</div><div class="pair-wait"><span class="spinner"></span>Einen Moment</div></div>');
    bind();
    tickUi();
    uiSoon(250);
    window.addEventListener('focus', uiKick, false);
    window.addEventListener('pageshow', uiKick, false);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) uiKick(); }, false);
    document.addEventListener('webkitvisibilitychange', function () { if (!document.hidden) uiKick(); }, false);
    document.addEventListener('keydown', uiKick, true);
    setInterval(uiWatch, 3000);
    try {
      if (window.tizen && tizen.time) {
        if (typeof tizen.time.setDateTimeChangeListener === 'function') tizen.time.setDateTimeChangeListener(function () { uiKick(); });
        if (typeof tizen.time.setTimezoneChangeListener === 'function') tizen.time.setTimezoneChangeListener(function () { uiKick(); });
      }
    } catch (e) { /* Time API not available */ }
    setInterval(function () { pushLive(false); }, 800);
    var pr = LS.get('pair', null);
    if (pr && pr.base && pr.key) {
      state.base = pr.base; state.key = pr.key;
      checkPaired();
    } else {
      startPairing();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, false);
  else init();
})();
