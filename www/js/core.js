/* RoomDeck Music – shared core: YouTube Music requests, parsing, stream picking.
   ES5 on purpose: runs in Android WebView, Tizen WebKit and Node (tests). */
(function (root) {
  'use strict';
  var RD = {};

  RD.WEB_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
  RD.CLIENT_NAME_ID = 67;
  RD.FALLBACK_BOOT = { ver: '1.20261213.16.00', vis: '', key: 'AIzaSyC9XL3ZjWddXya6X74dJoCTL-WEYFDNX30' };
  RD.HOME_ID = 'FEmusic_home';
  RD.EXPLORE = {
    charts: 'FEmusic_charts',
    newrel: 'FEmusic_new_releases',
    moods: 'FEmusic_moods_and_genres'
  };
  /* Personal library feeds (need the phone to be signed in to YouTube Music). */
  RD.LIBRARY = {
    songs: 'FEmusic_liked_videos',
    playlists: 'FEmusic_liked_playlists',
    albums: 'FEmusic_liked_albums',
    artists: 'FEmusic_library_corpus_track_artists'
  };

  /* Player clients tried in this order. They deliver plain audio URLs (no signature cipher)
     when asked on www.youtube.com with a fresh visitorData for the same client.
     VISIONOS 1.04 / 1.02 and IOS_PRODUCER 0.147.945 are the clients that still work without
     a PO token (checked December 2026); ANDROID_VR stays as a last resort. */
  RD.PLAYER_CLIENTS = [
    {
      name: 'VISIONOS', ver: '1.04', id: 101,
      ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
      ctx: { deviceMake: 'Apple', deviceModel: 'RealityDevice17,1', osName: 'visionOS', osVersion: '26.5.23O471' }
    },
    {
      name: 'VISIONOS', ver: '1.02', id: 101,
      ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
      ctx: { deviceMake: 'Apple', deviceModel: 'RealityDevice17,1', osName: 'visionOS', osVersion: '26.5.23O471' }
    },
    {
      name: 'IOS_PRODUCER', ver: '0.147.945', id: 92,
      ua: 'com.google.ios.youtubeproducer/0.147.945 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)',
      ctx: { deviceMake: 'Apple', deviceModel: 'iPhone16,2', osName: 'iPhone', osVersion: '18.3.2.22D82' }
    },
    {
      name: 'ANDROID_VR', ver: '1.65.10', id: 28,
      ua: 'com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
      ctx: { deviceMake: 'Oculus', deviceModel: 'Quest 3', androidSdkVersion: 32, osName: 'Android', osVersion: '12L' }
    }
  ];

  function isArray(v) {
    return Object.prototype.toString.call(v) === '[object Array]';
  }

  /* ---------- small helpers ---------- */

  RD.text = function (o) {
    if (o === null || o === undefined) return '';
    if (typeof o === 'string') return o;
    if (typeof o === 'number') return String(o);
    if (isArray(o)) {
      var parts = [];
      for (var i = 0; i < o.length; i++) parts.push(RD.text(o[i]));
      return parts.join('');
    }
    if (typeof o === 'object') {
      if (typeof o.simpleText === 'string') return o.simpleText;
      if (o.runs) return RD.text(o.runs);
      if (o.content !== undefined) return RD.text(o.content);
      if (o.text !== undefined) return RD.text(o.text);
    }
    return '';
  };

  /* Make cover URLs crisp on big TV screens where the API offers tiny sizes. */
  RD.upgradeArt = function (url) {
    if (!url) return '';
    if (url.indexOf('googleusercontent.com/') >= 0 || url.indexOf('ggpht.com/') >= 0) {
      return url.replace(/=[^=]*$/, '=w544-h544-l90-rj');
    }
    return url;
  };

  RD.clean = function (s) {
    return String(s === null || s === undefined ? '' : s).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
  };

  function pickThumb(o) {
    if (!o || typeof o !== 'object') return '';
    var arr = null;
    if (o.musicThumbnailRenderer && o.musicThumbnailRenderer.thumbnail) arr = o.musicThumbnailRenderer.thumbnail.thumbnails;
    else if (o.thumbnailRenderer) return pickThumb(o.thumbnailRenderer);
    else if (o.thumbnail && o.thumbnail.thumbnails) arr = o.thumbnail.thumbnails;
    else if (o.thumbnails) arr = o.thumbnails;
    if (!arr || !arr.length) return '';
    var url = arr[arr.length - 1].url || '';
    return RD.upgradeArt(url);
  }
  RD.thumb = pickThumb;

  function pageTypeOf(nav) {
    try {
      return nav.browseEndpoint.browseEndpointContextSupportedConfigs.browseEndpointContextMusicConfig.pageType || '';
    } catch (e) {
      return '';
    }
  }

  function kindFromPageType(pt) {
    pt = pt || '';
    if (pt.indexOf('ALBUM') >= 0) return 'album';
    if (pt.indexOf('PLAYLIST') >= 0) return 'playlist';
    if (pt.indexOf('ARTIST') >= 0 || pt.indexOf('USER_CHANNEL') >= 0) return 'artist';
    if (pt.indexOf('PODCAST') >= 0) return 'podcast';
    if (pt.indexOf('SONG') >= 0) return 'song';
    return '';
  }

  function kindFromBrowseId(browseId) {
    if (!browseId) return '';
    if (browseId.indexOf('MPRE') === 0) return 'album';
    if (browseId.indexOf('VL') === 0 || browseId.indexOf('MPLA') === 0) return 'playlist';
    if (browseId.indexOf('UC') === 0) return 'artist';
    if (browseId.indexOf('MPSP') === 0) return 'podcast';
    return '';
  }

  /* "One More Time (Radio Edit) - Daft Punk abspielen" → "Daft Punk" */
  function artistFromLabel(r) {
    try {
      var pb = r.overlay.musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer;
      var label = (pb.accessibilityPlayData && pb.accessibilityPlayData.accessibilityData && pb.accessibilityData && pb.accessibilityData.label) ||
        (pb.accessibilityPlayData && pb.accessibilityPlayData.accessibilityData && pb.accessibilityPlayData.accessibilityData.label) || '';
      if (!label && pb.accessibility && pb.accessibility.accessibilityData) label = pb.accessibility.accessibilityData.label;
      var m = /^(.+) - (.+) (abspielen|play)$/.exec(label);
      if (m) return m[2];
    } catch (e) { /* ignore */ }
    return '';
  }

  /* ---------- boot (client version + visitor data from music.youtube.com) ---------- */

  RD.parseBoot = function (html) {
    var out = { ver: RD.FALLBACK_BOOT.ver, vis: RD.FALLBACK_BOOT.vis, key: RD.FALLBACK_BOOT.key };
    var h = String(html || '');
    var m = /"INNERTUBE_CLIENT_VERSION":"([^"]+)"/.exec(h);
    if (m) out.ver = m[1];
    m = /"VISITOR_DATA":"([^"]+)"/.exec(h);
    if (m) out.vis = m[1];
    m = /"INNERTUBE_API_KEY":"([^"]+)"/.exec(h);
    if (m) out.key = m[1];
    return out;
  };

  /* ---------- request builders ---------- */

  RD.musicContext = function (boot) {
    var c = { clientName: 'WEB_REMIX', clientVersion: boot.ver, hl: 'de', gl: 'DE' };
    if (boot.vis) c.visitorData = boot.vis;
    return { client: c };
  };

  RD.musicHeaders = function (boot) {
    var h = {
      'Content-Type': 'application/json',
      'User-Agent': RD.WEB_UA,
      'Origin': 'https://music.youtube.com',
      'Referer': 'https://music.youtube.com/',
      'X-YouTube-Client-Name': String(RD.CLIENT_NAME_ID),
      'X-YouTube-Client-Version': boot.ver
    };
    if (boot.vis) h['X-Goog-Visitor-Id'] = boot.vis;
    return h;
  };

  RD.browseRequest = function (boot, browseId, params) {
    var body = { context: RD.musicContext(boot), browseId: browseId };
    if (params) body.params = params;
    return {
      url: 'https://music.youtube.com/youtubei/v1/browse?prettyPrint=false',
      headers: RD.musicHeaders(boot),
      body: body
    };
  };

  /* Search filters (params checked live against music.youtube.com, Dec 2026). */
  RD.SEARCH_FILTERS = [
    { key: 'all', label: 'Alle', params: 'EgWKAQIIAWoMEAMQBBAJEAoQBRAV' },
    { key: 'songs', label: 'Titel', params: 'EgWKAQIIAWoKEAkQBRAKEAMQBA==' },
    { key: 'albums', label: 'Alben', params: 'EgWKAQIYAWoKEAkQChAFEAMQBA==' },
    { key: 'artists', label: 'Interpreten', params: 'EgWKAQIgAWoKEAkQChAFEAMQBA==' },
    { key: 'playlists', label: 'Playlists', params: 'EgWKAQIoAWoKEAkQChAFEAMQBA==' },
    { key: 'videos', label: 'Videos', params: 'EgWKAQIQAQ==' }
  ];
  RD.searchRequest = function (boot, query, filter) {
    var params = RD.SEARCH_FILTERS[0].params;
    for (var i = 0; i < RD.SEARCH_FILTERS.length; i++) {
      if (RD.SEARCH_FILTERS[i].key === filter) { params = RD.SEARCH_FILTERS[i].params; break; }
    }
    return {
      url: 'https://music.youtube.com/youtubei/v1/search?prettyPrint=false',
      headers: RD.musicHeaders(boot),
      body: { context: RD.musicContext(boot), query: query, params: params }
    };
  };

  /* Autocomplete while typing (music/get_search_suggestions). */
  RD.suggestRequest = function (boot, input) {
    return {
      url: 'https://music.youtube.com/youtubei/v1/music/get_search_suggestions?prettyPrint=false',
      headers: RD.musicHeaders(boot),
      body: { context: RD.musicContext(boot), input: input }
    };
  };

  RD.parseSuggestions = function (json) {
    var out = [];
    var seen = {};
    function add(s) {
      s = RD.clean(s);
      if (!s || seen[s.toLowerCase()]) return;
      seen[s.toLowerCase()] = true;
      out.push(s);
    }
    function visit(o) {
      if (!o || typeof o !== 'object' || out.length >= 8) return;
      if (isArray(o)) { for (var i = 0; i < o.length; i++) visit(o[i]); return; }
      if (o.searchSuggestionsSectionRenderer) {
        var c = o.searchSuggestionsSectionRenderer.contents || [];
        for (var k = 0; k < c.length; k++) {
          var item = c[k];
          for (var rk in item) {
            if (!Object.prototype.hasOwnProperty.call(item, rk)) continue;
            var r = item[rk];
            if (r && r.suggestion) add(RD.text(r.suggestion.runs || r.suggestion));
          }
        }
        return;
      }
      for (var key in o) {
        if (Object.prototype.hasOwnProperty.call(o, key)) visit(o[key]);
      }
    }
    visit(json);
    return out.slice(0, 8);
  };

  /* Radio / autoplay: YouTube Music mixes for one track (playlist id RDAMVM<videoId>). */
  RD.radioRequest = function (boot, videoId) {
    return {
      url: 'https://music.youtube.com/youtubei/v1/next?prettyPrint=false',
      headers: RD.musicHeaders(boot),
      body: { context: RD.musicContext(boot), videoId: videoId, playlistId: 'RDAMVM' + videoId }
    };
  };

  RD.parseRadio = function (json) {
    var out = [];
    var panel = findFirst(json, 'playlistPanelRenderer');
    var list = (panel && panel.contents) || [];
    var seen = {};
    for (var i = 0; i < list.length; i++) {
      var r = list[i] && list[i].playlistPanelVideoRenderer;
      if (!r) continue;
      var vid = r.videoId || '';
      var title = RD.clean(RD.text(r.title));
      if (!vid || !title || seen[vid]) continue;
      seen[vid] = true;
      out.push({
        kind: 'song',
        id: vid,
        videoId: vid,
        title: title,
        sub: RD.clean(RD.text(r.longBylineText || r.shortBylineText)),
        thumb: pickThumb(r.thumbnail)
      });
    }
    return out;
  };

  /* Lyrics: the next response points at a "MPLYt…" browse id that holds the text. */
  RD.lyricsNextRequest = function (boot, videoId) {
    return {
      url: 'https://music.youtube.com/youtubei/v1/next?prettyPrint=false',
      headers: RD.musicHeaders(boot),
      body: { context: RD.musicContext(boot), videoId: videoId }
    };
  };

  RD.parseLyricsBrowseId = function (json) {
    var found = '';
    function visit(o) {
      if (found || !o || typeof o !== 'object') return;
      if (isArray(o)) { for (var i = 0; i < o.length; i++) visit(o[i]); return; }
      if (typeof o.browseId === 'string' && o.browseId.indexOf('MPLYt') === 0) { found = o.browseId; return; }
      for (var k in o) {
        if (Object.prototype.hasOwnProperty.call(o, k)) visit(o[k]);
        if (found) return;
      }
    }
    visit(json);
    return found;
  };

  RD.lyricsBrowseRequest = function (boot, browseId) {
    return RD.browseRequest(boot, browseId);
  };

  /* Returns { text, source } – plain lyrics only, YouTube Music sends no time stamps here. */
  RD.parseLyrics = function (json) {
    var shelf = findFirst(json, 'musicDescriptionShelfRenderer');
    if (!shelf) return { text: '', source: '' };
    var text = RD.text(shelf.description);
    text = String(text).replace(/\r\n?/g, '\n');
    if (!text.replace(/\s+/g, '').length) text = '';
    return { text: text.replace(/^\n+|\n+$/g, ''), source: RD.clean(RD.text(shelf.footer)) };
  };

  /* Timed lyrics: the Android Music client answers the same MPLYt browse id with time stamps
     (timedLyricsModel.lyricsData.timedLyricsData[]: lyricLine + cueRange.start/endTimeMilliseconds,
     checked live Dec 2026). No key or login needed; hl/gl give German source labels. */
  RD.TIMED_UA = 'com.google.android.apps.youtube.music/7.21.50 (Linux; U; Android 14; en_US) gzip';
  RD.timedLyricsRequest = function (boot, browseId) {
    return {
      url: 'https://music.youtube.com/youtubei/v1/browse?prettyPrint=false',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': RD.TIMED_UA,
        'Origin': 'https://music.youtube.com',
        'Referer': 'https://music.youtube.com/'
      },
      body: {
        context: { client: { clientName: 'ANDROID_MUSIC', clientVersion: '7.21.50', androidSdkVersion: 34, osName: 'Android', osVersion: '14', hl: 'de', gl: 'DE' } },
        browseId: browseId
      }
    };
  };

  RD.isInstrumentalLine = function (s) { return /^[♪♫♩🎵🎶\s]+$/.test(String(s || '')); };

  /* Returns { lines: [{ t, s, e }], source, text } – times in ms, sorted by start; consecutive
     instrumental lines (♪) are merged into one. Empty lines are dropped. */
  RD.parseTimedLyrics = function (json) {
    var data = null;
    (function visit(o) {
      if (data || !o || typeof o !== 'object') return;
      if (isArray(o)) { for (var i = 0; i < o.length; i++) visit(o[i]); return; }
      if (o.timedLyricsModel && o.timedLyricsModel.lyricsData) { data = o.timedLyricsModel.lyricsData; return; }
      for (var k in o) {
        if (Object.prototype.hasOwnProperty.call(o, k)) visit(o[k]);
        if (data) return;
      }
    })(json);
    if (!data || !isArray(data.timedLyricsData)) return { lines: [], source: '', text: '' };
    var raw = data.timedLyricsData, lines = [];
    for (var i = 0; i < raw.length; i++) {
      var r = raw[i] || {};
      var t = RD.clean(RD.text(r.lyricLine));
      if (!t) continue;
      var cue = r.cueRange || {};
      var s = parseInt(cue.startTimeMilliseconds, 10); if (!isFinite(s) || s < 0) s = 0;
      var e = parseInt(cue.endTimeMilliseconds, 10); if (!isFinite(e) || e < s) e = s;
      var instr = RD.isInstrumentalLine(t);
      if (instr) t = '♪';
      var last = lines.length ? lines[lines.length - 1] : null;
      if (instr && last && last.t === '♪') { if (e > last.e) last.e = e; continue; }
      lines.push({ t: t, s: s, e: e });
    }
    for (var a = 0; a < lines.length; a++) lines[a].i = a;
    lines.sort(function (x, y) { return x.s - y.s || x.i - y.i; });
    var text = [], plain = [];
    for (var j = 0; j < lines.length; j++) {
      delete lines[j].i;
      if (lines[j].t !== '♪') plain.push(lines[j].t);
    }
    return { lines: lines, source: RD.clean(RD.text(data.sourceMessage)), text: plain.join('\n') };
  };

  /* Client context for the Apple / VR player clients. */
  RD.playerClient = function (client, visitorData) {
    var c = {
      clientName: client.name,
      clientVersion: client.ver,
      hl: 'de',
      gl: 'DE',
      userAgent: client.ua
    };
    for (var k in client.ctx) {
      if (Object.prototype.hasOwnProperty.call(client.ctx, k)) c[k] = client.ctx[k];
    }
    if (visitorData) c.visitorData = visitorData;
    return c;
  };

  RD.playerHeaders = function (client, visitorData) {
    var h = {
      'Content-Type': 'application/json',
      'User-Agent': client.ua,
      'Origin': 'https://www.youtube.com',
      'X-YouTube-Client-Name': String(client.id),
      'X-YouTube-Client-Version': client.ver,
      'X-Goog-Api-Format-Version': '2'
    };
    if (visitorData) h['X-Goog-Visitor-Id'] = visitorData;
    return h;
  };

  /* Fresh visitor id for one player client. YouTube binds stream URLs to it. */
  RD.visitorRequest = function (client) {
    return {
      url: 'https://www.youtube.com/youtubei/v1/visitor_id?prettyPrint=false',
      headers: RD.playerHeaders(client, null),
      body: { context: { client: RD.playerClient(client, null) } }
    };
  };

  RD.parseVisitor = function (json) {
    try {
      var v = json.responseContext.visitorData;
      return typeof v === 'string' ? v : '';
    } catch (e) { return ''; }
  };

  RD.playerRequest = function (client, videoId, visitorData) {
    return {
      url: 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
      headers: RD.playerHeaders(client, visitorData || null),
      body: {
        context: { client: RD.playerClient(client, visitorData || null), user: { lockedSafetyMode: false } },
        videoId: videoId,
        contentCheckOk: true,
        racyCheckOk: true
      }
    };
  };

  /* ---------- item parsers ---------- */

  function itemFromResponsive(r) {
    if (!r) return null;
    var cols = [];
    var fc = r.flexColumns || [];
    for (var i = 0; i < fc.length; i++) {
      var col = fc[i].musicResponsiveListItemFlexColumnRenderer;
      cols.push(RD.clean(RD.text(col && col.text)));
    }
    var title = cols[0] || '';
    var sub = cols[1] || '';
    var nav = r.navigationEndpoint || {};
    var browseId = (nav.browseEndpoint && nav.browseEndpoint.browseId) || '';
    var pt = pageTypeOf(nav);
    var pid = (r.playlistItemData && r.playlistItemData.videoId) || '';
    var ov = null;
    try {
      ov = r.overlay.musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer.playNavigationEndpoint;
    } catch (e) { ov = null; }
    var we = (ov && (ov.watchEndpoint || ov.watchPlaylistEndpoint)) || {};
    var vid = pid || we.videoId || (nav.watchEndpoint && nav.watchEndpoint.videoId) || '';
    var playlistId = we.playlistId || '';
    var kind = 'song';
    if (!vid) {
      kind = kindFromPageType(pt) || kindFromBrowseId(browseId) || (playlistId ? 'playlist' : '');
    }
    if (!kind) return null;
    if (kind === 'song' && !vid) return null;
    if (kind !== 'song' && !browseId && !playlistId) return null;

    sub = sub.replace(/\s*•\s*$/, '');
    if (kind === 'song' && /^(Titel|Song|Video|Lied)\b/.test(sub)) {
      var artist = artistFromLabel(r);
      if (artist && sub.indexOf(artist) < 0) sub = sub.replace(/^(Titel|Song|Video|Lied)/, artist);
    }
    var item = {
      kind: kind,
      id: (kind === 'song' ? vid : (browseId || playlistId)),
      title: title,
      sub: sub,
      thumb: pickThumb(r.thumbnail)
    };
    if (kind === 'song') item.videoId = vid; else item.browseId = browseId || playlistId;
    if (playlistId) item.playlistId = playlistId;
    return item;
  }

  function itemFromTwoRow(r) {
    if (!r) return null;
    var title = RD.clean(RD.text(r.title));
    var sub = RD.clean(RD.text(r.subtitle));
    var nav = r.navigationEndpoint || {};
    var browseId = (nav.browseEndpoint && nav.browseEndpoint.browseId) ||
      (nav.watchPlaylistEndpoint && nav.watchPlaylistEndpoint.playlistId) || '';
    var pt = pageTypeOf(nav);
    var kind = kindFromPageType(pt) || kindFromBrowseId(browseId) || (browseId ? 'playlist' : '');
    if (!title || !kind || !browseId) return null;
    return {
      kind: kind,
      id: browseId,
      browseId: browseId,
      title: title,
      sub: sub,
      thumb: pickThumb(r.thumbnailRenderer || r.thumbnail)
    };
  }

  function itemFromCardShelf(c) {
    if (!c) return null;
    var title = RD.clean(RD.text(c.title));
    var sub = RD.clean(RD.text(c.subtitle));
    var nav = c.onTap || c.navigationEndpoint || {};
    var videoId = (nav.watchEndpoint && nav.watchEndpoint.videoId) || '';
    var browseId = (nav.browseEndpoint && nav.browseEndpoint.browseId) || '';
    var pt = pageTypeOf(nav);
    var buttons = c.buttons || [];
    for (var i = 0; i < buttons.length && !videoId; i++) {
      var b = buttons[i].buttonRenderer;
      var wn = b && b.navigationEndpoint && b.navigationEndpoint.watchEndpoint;
      if (wn && wn.videoId) videoId = wn.videoId;
    }
    var kind = videoId ? 'song' : (kindFromPageType(pt) || kindFromBrowseId(browseId));
    if (!title || !kind) return null;
    var item = { kind: kind, id: videoId || browseId, title: title, sub: sub, thumb: pickThumb(c.thumbnail) };
    if (kind === 'song') item.videoId = videoId; else item.browseId = browseId;
    return item;
  }

  RD.itemFromResponsive = itemFromResponsive;
  RD.itemFromTwoRow = itemFromTwoRow;

  function itemsFrom(contents) {
    var out = [];
    var list = contents || [];
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (!c || typeof c !== 'object') continue;
      var it = null;
      if (c.musicTwoRowItemRenderer) it = itemFromTwoRow(c.musicTwoRowItemRenderer);
      else if (c.musicResponsiveListItemRenderer) it = itemFromResponsive(c.musicResponsiveListItemRenderer);
      if (it) out.push(it);
    }
    return out;
  }

  function shelfTitle(h) {
    if (!h) return '';
    return RD.clean(RD.text(h.musicCarouselShelfBasicHeaderRenderer && h.musicCarouselShelfBasicHeaderRenderer.title) ||
      RD.text(h.musicHeaderRenderer && h.musicHeaderRenderer.title) ||
      RD.text(h.gridHeaderRenderer && h.gridHeaderRenderer.title) ||
      RD.text(h.title));
  }

  function hasNonSong(items) {
    for (var i = 0; i < items.length; i++) if (items[i].kind !== 'song') return true;
    return false;
  }

  /* Walk any browse/search response and return shelves:
     [{ title, layout: 'cards'|'rows', items: [...] }] */
  RD.parseShelves = function (json) {
    var shelves = [];

    function add(title, items, forcedLayout, loose) {
      if (!items.length) return;
      var layout = forcedLayout || (hasNonSong(items) ? 'cards' : 'rows');
      shelves.push({ title: title || '', layout: layout, items: items, loose: !!loose });
    }

    function visit(o) {
      if (!o || typeof o !== 'object') return;
      if (isArray(o)) {
        for (var i = 0; i < o.length; i++) visit(o[i]);
        return;
      }
      if (o.musicCarouselShelfRenderer) {
        var s = o.musicCarouselShelfRenderer;
        add(shelfTitle(s.header), itemsFrom(s.contents), 'cards');
        return;
      }
      if (o.gridRenderer) {
        var g = o.gridRenderer;
        var gi = [];
        var gitems = g.items || [];
        for (var a = 0; a < gitems.length; a++) {
          if (gitems[a] && gitems[a].musicTwoRowItemRenderer) {
            var gi1 = itemFromTwoRow(gitems[a].musicTwoRowItemRenderer);
            if (gi1) gi.push(gi1);
          }
        }
        add(shelfTitle(g.header), gi, 'cards');
        return;
      }
      if (o.musicShelfRenderer) {
        var ms = o.musicShelfRenderer;
        var mi = itemsFrom(ms.contents);
        if (mi.length) {
          var t = shelfTitle(ms.header);
          if (!t && ms.header && ms.header.musicHeaderRenderer) t = RD.clean(RD.text(ms.header.musicHeaderRenderer.title));
          add(t, mi, 'rows');
        }
        return;
      }
      if (o.musicCardShelfRenderer) {
        var cs = o.musicCardShelfRenderer;
        var top = itemFromCardShelf(cs);
        if (top) add('Top-Treffer', [top], 'cards');
        var sub = itemsFrom(cs.contents);
        if (sub.length) add('', sub, 'rows', true);
        return;
      }
      if (o.itemSectionRenderer) {
        // Search results arrive as one section per row (songs, videos, …).
        var isec = o.itemSectionRenderer;
        var direct = itemsFrom(isec.contents);
        if (direct.length) add(shelfTitle(isec.header), direct, 'rows', true);
        else visit(isec.contents);
        return;
      }
      for (var k in o) {
        if (Object.prototype.hasOwnProperty.call(o, k)) visit(o[k]);
      }
    }

    visit(json);
    // Merge consecutive unnamed row blocks (search: card rows + single-row sections) into one list.
    var out = [];
    for (var i = 0; i < shelves.length; i++) {
      var s = shelves[i];
      var last = out.length ? out[out.length - 1] : null;
      if (s.loose && !s.title && s.layout === 'rows' && last && last.loose && !last.title && last.layout === 'rows') {
        last.items = last.items.concat(s.items);
      } else {
        out.push(s);
      }
    }
    return out;
  };

  /* Browse response of a playlist / album / artist → { title, sub, thumb, items: [songs] } */
  RD.parseCollection = function (json) {
    var header = findFirst(json, 'musicResponsiveHeaderRenderer') || findFirst(json, 'musicDetailHeaderRenderer');
    var title = header ? RD.clean(RD.text(header.title)) : '';
    var sub = header ? RD.clean(RD.text(header.subtitle)) : '';
    var sub2 = header ? RD.clean(RD.text(header.secondSubtitle)) : '';
    var thumb = header ? pickThumb(header.thumbnail) : '';
    if (!title) {
      var two = findFirst(json, 'musicTwoColumnBrowseResultsRenderer');
      title = RD.clean(RD.text(two && two.secondaryContents));
    }
    var items = [];
    var seen = {};
    var rows = [];
    findAll(json, 'musicResponsiveListItemRenderer', rows);
    for (var i = 0; i < rows.length; i++) {
      var it = itemFromResponsive(rows[i]);
      if (!it || it.kind !== 'song' || !it.videoId || seen[it.videoId]) continue;
      seen[it.videoId] = true;
      items.push(it);
    }
    return { title: title || 'Sammlung', sub: sub, sub2: sub2, thumb: thumb, items: items };
  };

  function findFirst(o, key) {
    if (!o || typeof o !== 'object') return null;
    if (!isArray(o) && o[key]) return o[key];
    for (var k in o) {
      if (!Object.prototype.hasOwnProperty.call(o, k)) continue;
      var r = findFirst(o[k], key);
      if (r) return r;
    }
    return null;
  }

  function findAll(o, key, out) {
    if (!o || typeof o !== 'object') return;
    if (isArray(o)) {
      for (var i = 0; i < o.length; i++) findAll(o[i], key, out);
      return;
    }
    if (o[key]) out.push(o[key]);
    for (var k in o) {
      if (Object.prototype.hasOwnProperty.call(o, k)) findAll(o[k], key, out);
    }
  }

  /* ---------- stream picking ---------- */

  /* Returns { url, mime, bitrate, itag } or { error, status }. Prefers AAC (mp4) audio for wide
     browser/TV support. quality: 'high' (default, best AAC), 'balanced' (~128 kbit/s) or 'low' (~64 kbit/s). */
  RD.pickAudio = function (json, quality) {
    if (!json) return { error: 'Leere Antwort von YouTube' };
    var ps = json.playabilityStatus || {};
    if (ps.status && ps.status !== 'OK') {
      return { error: ps.reason || ('Status ' + ps.status), status: ps.status };
    }
    var q = quality === 'low' || quality === 'balanced' ? quality : 'high';
    var sd = json.streamingData || {};
    var formats = (sd.adaptiveFormats || []).concat(sd.formats || []);
    var best = null;
    var bestScore = -1e15;
    for (var i = 0; i < formats.length; i++) {
      var f = formats[i];
      var mime = String(f.mimeType || '').split(';')[0];
      if (mime.indexOf('audio/') !== 0 || !f.url) continue;
      var bitrate = Number(f.bitrate) || 0;
      var score = 0;
      if (mime === 'audio/mp4') score += 1e9;
      else if (mime === 'audio/webm') score += 1e6;
      else score += 1e5;
      if (q === 'low') score += (600000 - Math.min(600000, bitrate)) / 1000;
      else if (q === 'balanced') score += (400000 - Math.min(400000, Math.abs(bitrate - 128000))) / 1000;
      else score += Math.min(600000, bitrate) / 1000;
      if (f.audioTrack && f.audioTrack.audioIsDefault) score += 5;
      if (score > bestScore) {
        bestScore = score;
        best = f;
      }
    }
    if (!best) {
      if (json.streamingData && json.streamingData.adaptiveFormats && json.streamingData.adaptiveFormats.length) {
        return { error: 'YouTube liefert keine direkte Audio-URL' };
      }
      return { error: 'Kein Audio-Stream verfügbar' + (ps.reason ? ': ' + ps.reason : '') };
    }
    return {
      url: best.url,
      mime: String(best.mimeType || '').split(';')[0],
      bitrate: best.bitrate || 0,
      itag: best.itag || 0
    };
  };

  /* Format seconds → "3:07" / "1:02:03" */
  RD.fmtTime = function (sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    var out = (m < 10 && h > 0 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    return h > 0 ? h + ':' + out : out;
  };

  RD.hostOf = function (url) {
    var m = /^https?:\/\/([^\/:?#]+)/i.exec(String(url || ''));
    return m ? m[1].toLowerCase() : '';
  };

  /* Hosts the phone proxy may call. */
  RD.isAllowedApiUrl = function (url) {
    if (!/^https:\/\//i.test(String(url || ''))) return false;
    var h = RD.hostOf(url);
    return h === 'music.youtube.com' || h === 'www.youtube.com' || h === 'youtubei.googleapis.com';
  };
  RD.isAllowedMediaUrl = function (url) {
    var h = RD.hostOf(url);
    return /^https:\/\//i.test(url) && /\.googlevideo\.com$/.test(h);
  };

  root.RD = RD;
  if (typeof module !== 'undefined' && module.exports) module.exports = RD;
})(typeof window !== 'undefined' ? window : this);
