#!/usr/bin/env node
/* Parser tests against real YouTube Music responses (fixtures/) plus synthetic unit checks.
   Run: node tests/test-core.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const RD = require('../www/js/core.js');

// Plain .json when present, otherwise the compressed .json.gz committed to the repository.
const fx = (name) => {
  const p = path.join(__dirname, '..', 'fixtures', name);
  if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
  return JSON.parse(zlib.gunzipSync(fs.readFileSync(p + '.gz')).toString('utf8'));
};
let passed = 0;
function ok(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { console.error('FAIL  ' + name + '\n      ' + (e && e.message)); process.exitCode = 1; }
}

console.log('boot');
ok('parseBoot reads client version and visitor data from homepage HTML', () => {
  const html = '<script>ytcfg.set({"INNERTUBE_CLIENT_VERSION":"1.20261213.16.00","VISITOR_DATA":"CgtVc2VyVmlzaXRvcg%3D%3D"});</script>';
  const b = RD.parseBoot(html);
  assert.strictEqual(b.ver, '1.20261213.16.00');
  assert.strictEqual(b.vis, 'CgtVc2VyVmlzaXRvcg%3D%3D');
  assert.ok(b.key.length > 10);
  const d = RD.parseBoot('');
  assert.strictEqual(d.ver, RD.FALLBACK_BOOT.ver);
});
ok('browseRequest carries the headers YouTube Music requires', () => {
  const boot = fx('boot.json');
  const req = RD.browseRequest(boot, RD.HOME_ID);
  assert.strictEqual(req.headers['X-YouTube-Client-Name'], '67');
  assert.strictEqual(req.headers['X-YouTube-Client-Version'], boot.ver);
  assert.strictEqual(req.headers['X-Goog-Visitor-Id'], boot.vis);
  assert.ok(req.headers.Origin === 'https://music.youtube.com');
  assert.ok(req.headers.Referer === 'https://music.youtube.com/');
  assert.strictEqual(req.body.context.client.clientName, 'WEB_REMIX');
  assert.strictEqual(req.body.browseId, 'FEmusic_home');
});
ok('player clients start with VISIONOS and IOS_PRODUCER (plain audio URLs, Dec 2026)', () => {
  const names = RD.PLAYER_CLIENTS.map((c) => c.name + ' ' + c.ver);
  assert.strictEqual(names[0], 'VISIONOS 1.04');
  assert.ok(names.indexOf('VISIONOS 1.02') > 0);
  assert.ok(names.indexOf('IOS_PRODUCER 0.147.945') > 0);
  const vr = RD.PLAYER_CLIENTS.filter((c) => c.name === 'VISIONOS')[0];
  const ip = RD.PLAYER_CLIENTS.filter((c) => c.name === 'IOS_PRODUCER')[0];
  assert.strictEqual(vr.id, 101);
  assert.strictEqual(ip.id, 92);
  assert.ok(/ios\.youtubeproducer/.test(ip.ua));
});
ok('visitorRequest asks www.youtube.com for a visitor id with the client context', () => {
  const c = RD.PLAYER_CLIENTS[0];
  const req = RD.visitorRequest(c);
  assert.strictEqual(req.url, 'https://www.youtube.com/youtubei/v1/visitor_id?prettyPrint=false');
  assert.strictEqual(req.headers['X-YouTube-Client-Name'], '101');
  assert.strictEqual(req.headers['X-YouTube-Client-Version'], '1.04');
  assert.strictEqual(req.headers['X-Goog-Api-Format-Version'], '2');
  assert.strictEqual(req.headers.Origin, 'https://www.youtube.com');
  assert.strictEqual(req.headers['User-Agent'], c.ua);
  assert.strictEqual(req.body.context.client.clientName, 'VISIONOS');
  assert.strictEqual(req.body.context.client.visitorData, undefined);
});
ok('parseVisitor reads responseContext.visitorData', () => {
  assert.strictEqual(RD.parseVisitor({ responseContext: { visitorData: 'CgtVIS' } }), 'CgtVIS');
  assert.strictEqual(RD.parseVisitor({}), '');
  assert.strictEqual(RD.parseVisitor(null), '');
});
ok('playerRequest sends visitorData in body and header (needed for playable URLs)', () => {
  const c = RD.PLAYER_CLIENTS[0];
  const req = RD.playerRequest(c, 'dQw4w9WgXcQ', 'CgtVIS123');
  assert.strictEqual(req.url, 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false');
  assert.strictEqual(req.body.videoId, 'dQw4w9WgXcQ');
  assert.strictEqual(req.body.context.client.clientName, 'VISIONOS');
  assert.strictEqual(req.body.context.client.clientVersion, '1.04');
  assert.strictEqual(req.body.context.client.visitorData, 'CgtVIS123');
  assert.deepStrictEqual(req.body.context.user, { lockedSafetyMode: false });
  assert.strictEqual(req.headers['X-Goog-Visitor-Id'], 'CgtVIS123');
  assert.strictEqual(req.headers['User-Agent'], c.ua);
  assert.strictEqual(req.headers['X-Goog-Api-Format-Version'], '2');
  assert.ok(req.body.contentCheckOk === true);
  assert.ok(RD.PLAYER_CLIENTS.length >= 3);
});
ok('library feed ids match YouTube Music browse ids', () => {
  assert.deepStrictEqual(RD.LIBRARY, {
    songs: 'FEmusic_liked_videos',
    playlists: 'FEmusic_liked_playlists',
    albums: 'FEmusic_liked_albums',
    artists: 'FEmusic_library_corpus_track_artists'
  });
});

console.log('home');
const home = RD.parseShelves(fx('home.json'));
ok('home has 2 shelves with titles', () => {
  assert.strictEqual(home.length, 2);
  assert.strictEqual(home[0].title, 'Musik für die Weihnachtszeit');
  assert.strictEqual(home[1].title, 'Song-Mixe');
});
ok('home shelf 1 holds 10 playlists with browse ids', () => {
  const s = home[0];
  assert.strictEqual(s.layout, 'cards');
  assert.strictEqual(s.items.length, 10);
  assert.strictEqual(s.items[0].kind, 'playlist');
  assert.strictEqual(s.items[0].title, 'Christmas Hits');
  assert.ok(s.items[0].browseId.indexOf('VL') === 0);
  assert.ok(s.items[0].thumb.indexOf('=w544-h544-l90-rj') > 0, 'cover URL upgraded for TV');
});
ok('home shelf 2 holds 20 songs with video ids', () => {
  const s = home[1];
  assert.strictEqual(s.items.length, 20);
  const first = s.items[0];
  assert.strictEqual(first.kind, 'song');
  assert.strictEqual(first.title, 'All I Want for Christmas Is You');
  assert.ok(first.sub.indexOf('Mariah Carey') === 0);
  assert.strictEqual(first.videoId, 'fRyhqobl0sk');
});

console.log('charts');
const charts = RD.parseShelves(fx('charts.json'));
ok('charts has 5 shelves', () => {
  assert.deepStrictEqual(charts.map((s) => s.title), ['Video-Charts', 'Genres', 'Top-Alben', 'Top-Künstler', 'Beliebte Podcasts der Woche']);
  assert.deepStrictEqual(charts.map((s) => s.items.length), [4, 8, 50, 40, 50]);
});
ok('cards are typed (playlist / album / artist / podcast)', () => {
  assert.strictEqual(charts[0].items[0].kind, 'playlist');
  assert.strictEqual(charts[0].items[0].browseId, 'VLPL4fGSI1pDJn4yCNzulPkUbxgr4pl0gmI-');
  const alb = charts[2].items[0];
  assert.strictEqual(alb.kind, 'album');
  assert.strictEqual(alb.title, 'NITROUS');
  assert.ok(alb.sub.indexOf('Don Toliver') === 0);
  assert.ok(alb.browseId.indexOf('MPRE') === 0);
  assert.strictEqual(charts[3].items[0].kind, 'artist');
  assert.strictEqual(charts[4].items[0].kind, 'podcast');
});

console.log('new releases');
const newrel = RD.parseShelves(fx('newrel.json'));
ok('new releases has a mix card and 24 albums/singles', () => {
  assert.strictEqual(newrel.length, 2);
  assert.strictEqual(newrel[0].items.length, 1);
  assert.strictEqual(newrel[1].title, 'Alben & Singles');
  assert.strictEqual(newrel[1].items.length, 24);
  assert.strictEqual(newrel[1].items[0].kind, 'album');
});

console.log('search');
const search = RD.parseShelves(fx('search.json'));
ok('search returns top result plus one merged song list (32 rows)', () => {
  assert.strictEqual(search.length, 2);
  assert.strictEqual(search[0].title, 'Top-Treffer');
  assert.strictEqual(search[0].items[0].title, 'Daft Punk');
  assert.strictEqual(search[0].items[0].kind, 'artist');
  assert.strictEqual(search[1].layout, 'rows');
  assert.strictEqual(search[1].items.length, 32);
});
ok('search songs carry videoId and a clean subtitle', () => {
  const songs = search[1].items.filter((s) => s.kind === 'song');
  assert.strictEqual(search[1].items[0].kind, 'song');
  assert.strictEqual(songs[0].kind, 'song');
  assert.strictEqual(songs[0].videoId, 'wU26xVT_vBU');
  assert.strictEqual(songs[0].title, 'One More Time (Radio Edit)');
  assert.ok(/Daft Punk/.test(songs[0].sub), 'artist filled in: ' + songs[0].sub);
  assert.strictEqual(songs[0].sub.split('Daft Punk').length - 1, 1, 'artist not duplicated: ' + songs[0].sub);
  assert.strictEqual(songs[1].title, 'The Game of Love');
  assert.ok(songs[1].videoId && songs[1].videoId.length === 11);
  assert.ok(songs.some((s) => s.title === 'One More Time' && s.videoId === 'FGBhQbmPwH8'), 'video row is included too');
  assert.strictEqual(songs.length, 14, '14 playable songs in the mixed search result');
  assert.ok(songs.every((s) => s.kind === 'song' && s.videoId && s.title));
});
ok('search also lists albums, playlists, artists and podcasts the user can open', () => {
  const rows = search[1].items;
  assert.strictEqual(rows.length, 32);
  assert.ok(rows.every((s) => s.title && s.thumb && (s.kind === 'song' ? s.videoId : s.browseId)));
  const alb = rows.filter((s) => s.kind === 'album').map((s) => s.title);
  assert.ok(alb.indexOf('Random Access Memories') >= 0);
  assert.ok(alb.indexOf('Discovery') >= 0);
  assert.ok(rows.filter((s) => s.kind === 'playlist').length >= 5);
  assert.ok(rows.filter((s) => s.kind === 'artist').length >= 4);
  assert.ok(rows.filter((s) => s.kind === 'podcast').length >= 3);
});

console.log('collection (playlist browse)');
const col = RD.parseCollection(fx('playlist.json'));
ok('playlist header and tracks are parsed', () => {
  assert.strictEqual(col.title, 'Top 100 Live-Performances – USA');
  assert.strictEqual(col.sub, 'Charts • 2026');
  assert.ok(col.sub2.indexOf('99 Songs') === 0);
  assert.ok(col.thumb.indexOf('googleusercontent.com') > 0);
  assert.strictEqual(col.items.length, 99);
  assert.strictEqual(col.items[0].videoId, 's6jkfduyaDo');
  assert.strictEqual(col.items[0].title, 'I Won’t Be a Bitch to My Mom This Christmas ft. Slayyyter - SNL');
  assert.ok(col.items.every((s) => s.kind === 'song' && s.videoId));
  assert.strictEqual(new Set(col.items.map((s) => s.videoId)).size, 99, 'no duplicate tracks');
});

console.log('audio stream picker');
function fmt(mime, bitrate, itag, extra) {
  return Object.assign({ mimeType: mime + '; codecs="x"', bitrate, itag, url: 'https://rr1---sn-abc.googlevideo.com/videoplayback?id=' + itag, audioTrack: { audioIsDefault: true } }, extra || {});
}
ok('prefers AAC (audio/mp4) with the highest bitrate and ignores video tracks', () => {
  const json = {
    playabilityStatus: { status: 'OK' },
    streamingData: {
      adaptiveFormats: [
        fmt('video/mp4', 2500000, 137),
        fmt('audio/webm', 160000, 251),
        fmt('audio/mp4', 129000, 140),
        fmt('audio/mp4', 257000, 141),
        fmt('audio/webm', 50000, 249)
      ]
    }
  };
  const p = RD.pickAudio(json);
  assert.strictEqual(p.itag, 141);
  assert.strictEqual(p.mime, 'audio/mp4');
  assert.ok(p.url.indexOf('googlevideo.com') > 0);
  assert.ok(!p.error);
});
ok('falls back to webm/opus when only that exists', () => {
  const p = RD.pickAudio({ playabilityStatus: { status: 'OK' }, streamingData: { adaptiveFormats: [fmt('audio/webm', 160000, 251), fmt('audio/webm', 48000, 249)] } });
  assert.strictEqual(p.itag, 251);
});
ok('quality setting picks high / balanced / low AAC bitrates', () => {
  const json = { playabilityStatus: { status: 'OK' }, streamingData: { adaptiveFormats: [fmt('audio/mp4', 48000, 139), fmt('audio/mp4', 130000, 140), fmt('audio/mp4', 256000, 141), fmt('audio/webm', 160000, 251)] } };
  assert.strictEqual(RD.pickAudio(json, 'high').itag, 141);
  assert.strictEqual(RD.pickAudio(json, 'balanced').itag, 140);
  assert.strictEqual(RD.pickAudio(json, 'low').itag, 139);
  assert.strictEqual(RD.pickAudio(json, 'low').mime, 'audio/mp4');
  assert.strictEqual(RD.pickAudio(json).itag, 141, 'default stays high');
});
ok('audio formats without a direct url (only signatureCipher) are reported', () => {
  const p = RD.pickAudio({ playabilityStatus: { status: 'OK' }, streamingData: { adaptiveFormats: [{ mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 130000, itag: 140, signatureCipher: 's=abc' }] } });
  assert.ok(/keine direkte Audio-URL/.test(p.error), p.error);
  assert.ok(!p.url);
});
ok('reports LOGIN_REQUIRED with the reason text', () => {
  const p = RD.pickAudio({ playabilityStatus: { status: 'LOGIN_REQUIRED', reason: 'Melde dich an, damit wir sehen, dass du kein Bot bist' } });
  assert.strictEqual(p.status, 'LOGIN_REQUIRED');
  assert.ok(/Bot/.test(p.error));
  assert.ok(!p.url);
});
ok('reports missing audio formats', () => {
  const p = RD.pickAudio({ playabilityStatus: { status: 'OK' }, streamingData: { adaptiveFormats: [fmt('video/mp4', 900000, 136)] } });
  assert.ok(p.error);
});

console.log('search suggestions');
const suggestions = RD.parseSuggestions(fx('suggestions.json'));
ok('parseSuggestions returns type-ahead terms from YouTube Music', () => {
  assert.ok(suggestions.length >= 4, JSON.stringify(suggestions));
  assert.ok(suggestions.indexOf('snowman') >= 0, JSON.stringify(suggestions));
  assert.ok(suggestions.indexOf('snowman sia') >= 0, JSON.stringify(suggestions));
  assert.ok(suggestions.every((s) => s === RD.clean(s) && s.length > 0));
  assert.ok(suggestions.length <= 8);
});
ok('parseSuggestions copes with other shapes and empty input', () => {
  assert.deepStrictEqual(RD.parseSuggestions({}), []);
  assert.deepStrictEqual(RD.parseSuggestions(null), []);
  const j = { contents: [{ searchSuggestionsSectionRenderer: { contents: [
    { musicSuggestionRenderer: { suggestion: { runs: [{ text: 'alpha' }] } } },
    { musicSuggestionRenderer: { suggestion: { runs: [{ text: 'alpha' }] } } },
    { musicSuggestionRenderer: { suggestion: { runs: [{ text: 'beta' }, { text: ' gamma' }] } } }
  ] } }] };
  assert.deepStrictEqual(RD.parseSuggestions(j), ['alpha', 'beta gamma']);
});
ok('suggestRequest targets the YouTube Music suggestion endpoint', () => {
  const req = RD.suggestRequest(fx('boot.json'), 'snow');
  assert.ok(/music\/get_search_suggestions/.test(req.url));
  assert.strictEqual(req.body.input, 'snow');
  assert.strictEqual(req.body.context.client.clientName, 'WEB_REMIX');
  assert.strictEqual(req.headers['X-YouTube-Client-Name'], '67');
});

console.log('search filters');
ok('searchRequest uses the filter params (all / songs / albums / artists / playlists / videos)', () => {
  const boot = fx('boot.json');
  assert.deepStrictEqual(RD.SEARCH_FILTERS.map((f) => f.key), ['all', 'songs', 'albums', 'artists', 'playlists', 'videos']);
  assert.deepStrictEqual(RD.SEARCH_FILTERS.map((f) => f.label), ['Alle', 'Titel', 'Alben', 'Interpreten', 'Playlists', 'Videos']);
  assert.strictEqual(RD.searchRequest(boot, 'x').body.params, RD.SEARCH_FILTERS[0].params);
  assert.strictEqual(RD.searchRequest(boot, 'x', 'unknown').body.params, RD.SEARCH_FILTERS[0].params);
  assert.strictEqual(RD.searchRequest(boot, 'x', 'songs').body.params, 'EgWKAQIIAWoKEAkQBRAKEAMQBA==');
  assert.strictEqual(RD.searchRequest(boot, 'x', 'videos').body.params, 'EgWKAQIQAQ==');
  assert.strictEqual(RD.searchRequest(boot, 'daft punk', 'albums').body.query, 'daft punk');
});
ok('songs filter response only yields playable song rows', () => {
  const items = RD.parseShelves(fx('search-songs.json')).reduce((a, s) => a.concat(s.items), []);
  assert.ok(items.length >= 10, 'rows: ' + items.length);
  assert.ok(items.every((i) => i.kind === 'song' && i.videoId && i.title));
  assert.strictEqual(items[0].title, 'One More Time (Radio Edit)');
});
ok('videos filter response yields rows with video ids', () => {
  const items = RD.parseShelves(fx('search-videos.json')).reduce((a, s) => a.concat(s.items), []);
  assert.ok(items.length >= 10, 'rows: ' + items.length);
  assert.ok(items.every((i) => i.kind === 'song' && i.videoId && i.title));
  assert.ok(items.some((i) => i.title === 'One More Time'), items.map((i) => i.title).slice(0, 5).join(' | '));
});

console.log('radio (autoplay)');
ok('radioRequest asks next for the RDAMVM mix of a track', () => {
  const req = RD.radioRequest(fx('boot.json'), 'ZSRzCbpIxZo');
  assert.ok(/music\.youtube\.com\/youtubei\/v1\/next/.test(req.url));
  assert.strictEqual(req.body.videoId, 'ZSRzCbpIxZo');
  assert.strictEqual(req.body.playlistId, 'RDAMVMZSRzCbpIxZo');
  assert.strictEqual(req.body.context.client.clientName, 'WEB_REMIX');
});
const radio = RD.parseRadio(fx('radio.json'));
ok('parseRadio reads the 50-track radio mix with titles, artists and covers', () => {
  assert.strictEqual(radio.length, 50);
  assert.strictEqual(radio[0].videoId, 'ZSRzCbpIxZo');
  assert.strictEqual(radio[0].title, 'Snowman');
  assert.ok(/Sia/.test(radio[0].sub), radio[0].sub);
  assert.strictEqual(radio[1].title, 'Candy Cane Lane');
  assert.strictEqual(radio[2].videoId, '09UOuVuFs08');
  assert.strictEqual(radio[2].title, "Rockin' Around the Christmas Tree");
  const jingle = radio.filter((s) => s.videoId === '-nFyOtMKsmw')[0];
  assert.ok(jingle && jingle.title === 'Jingle Bell Rock' && /Rachel Platten/.test(jingle.sub), jingle ? jingle.sub : 'missing');
  assert.ok(radio.every((s) => s.kind === 'song' && s.videoId && s.title && s.thumb));
  assert.strictEqual(new Set(radio.map((s) => s.videoId)).size, 50, 'no duplicates');
});
ok('parseRadio returns [] for unrelated json', () => {
  assert.deepStrictEqual(RD.parseRadio({ contents: {} }), []);
  assert.deepStrictEqual(RD.parseRadio(null), []);
});

console.log('lyrics');
ok('parseLyricsBrowseId finds the MPLYt browse id in the next response', () => {
  assert.strictEqual(RD.parseLyricsBrowseId(fx('next.json')), 'MPLYt_trb2SFvN6s5-3');
  assert.strictEqual(RD.parseLyricsBrowseId({}), '');
  assert.strictEqual(RD.parseLyricsBrowseId(null), '');
});
ok('parseLyrics reads the lyric text as plain lines plus the source', () => {
  const l = RD.parseLyrics(fx('lyrics.json'));
  assert.ok(l.text.indexOf("Don't cry, snowman, not in front of me") === 0, l.text.slice(0, 60));
  assert.ok(l.text.indexOf('\n') > 0 && l.text.indexOf('\r') < 0, 'normalised line breaks');
  assert.ok(l.text.indexOf("I'm Mrs. Snow") > 0);
  assert.strictEqual(l.source, 'Quelle: LyricFind');
  assert.ok(l.text.length > 500);
});
ok('parseLyrics on an empty response gives empty text', () => {
  assert.deepStrictEqual(RD.parseLyrics({ contents: {} }), { text: '', source: '' });
  assert.deepStrictEqual(RD.parseLyrics(null), { text: '', source: '' });
});
ok('lyricsNextRequest and lyricsBrowseRequest stay on music.youtube.com', () => {
  const boot = fx('boot.json');
  const n = RD.lyricsNextRequest(boot, 'ZSRzCbpIxZo');
  assert.ok(/music\.youtube\.com\/youtubei\/v1\/next/.test(n.url));
  assert.strictEqual(n.body.videoId, 'ZSRzCbpIxZo');
  assert.strictEqual(n.body.playlistId, undefined);
  const b = RD.lyricsBrowseRequest(boot, 'MPLYt_trb2SFvN6s5-3');
  assert.strictEqual(b.body.browseId, 'MPLYt_trb2SFvN6s5-3');
});

console.log('timed lyrics');
ok('timedLyricsRequest asks the ANDROID_MUSIC client for the MPLYt browse id', () => {
  const req = RD.timedLyricsRequest(fx('boot.json'), 'MPLYt_trb2SFvN6s5-3');
  assert.ok(/music\.youtube\.com\/youtubei\/v1\/browse/.test(req.url));
  assert.strictEqual(req.body.browseId, 'MPLYt_trb2SFvN6s5-3');
  const c = req.body.context.client;
  assert.strictEqual(c.clientName, 'ANDROID_MUSIC');
  assert.strictEqual(c.clientVersion, '7.21.50');
  assert.strictEqual(c.androidSdkVersion, 34);
  assert.strictEqual(c.hl, 'de');
  assert.strictEqual(req.headers['Content-Type'], 'application/json');
  assert.ok(/com\.google\.android\.apps\.youtube\.music\/7\.21\.50/.test(req.headers['User-Agent']), req.headers['User-Agent']);
});
const timed = RD.parseTimedLyrics(fx('lyrics-timed.json'));
ok('parseTimedLyrics reads the timed lines with start/end times and source', () => {
  assert.ok(timed.lines.length >= 30, 'lines: ' + timed.lines.length);
  assert.deepStrictEqual(timed.lines[0], { t: '♪', s: 0, e: 6330 });
  assert.strictEqual(timed.lines[1].t, "Don't cry, snowman, not in front of me");
  assert.strictEqual(timed.lines[1].s, 6330);
  assert.strictEqual(timed.lines[1].e, 10640);
  assert.strictEqual(timed.source, 'Quelle: LyricFind');
  assert.ok(timed.lines.every((l) => typeof l.s === 'number' && typeof l.e === 'number' && l.e >= l.s && l.t.length > 0));
  for (let i = 1; i < timed.lines.length; i++) assert.ok(timed.lines[i].s >= timed.lines[i - 1].s, 'sorted at ' + i);
  assert.ok(timed.text.indexOf("Don't cry, snowman") === 0 && timed.text.indexOf('♪') < 0);
});
ok('parseTimedLyrics merges consecutive instrumental lines and tolerates junk', () => {
  const j = { contents: [{ elementRenderer: { newElement: { type: { componentType: { model: { timedLyricsModel: { lyricsData: { sourceMessage: 'Quelle: Test', timedLyricsData: [
    { lyricLine: '♪', cueRange: { startTimeMilliseconds: '500', endTimeMilliseconds: '2000' } },
    { lyricLine: '♪', cueRange: { startTimeMilliseconds: '2000', endTimeMilliseconds: '4500' } },
    { lyricLine: '', cueRange: { startTimeMilliseconds: '4500', endTimeMilliseconds: '4600' } },
    { lyricLine: 'Hallo Welt', cueRange: { startTimeMilliseconds: '4600', endTimeMilliseconds: '9000' } },
    { lyricLine: '   ', cueRange: { startTimeMilliseconds: '9000' } },
    { lyricLine: 'Zweite Zeile', cueRange: {} }
  ] } } } } } } } }] };
  const r = RD.parseTimedLyrics(j);
  assert.deepStrictEqual(r.lines, [
    { t: 'Zweite Zeile', s: 0, e: 0 },
    { t: '♪', s: 500, e: 4500 },
    { t: 'Hallo Welt', s: 4600, e: 9000 }
  ]);
  assert.strictEqual(r.source, 'Quelle: Test');
  assert.strictEqual(r.text, 'Zweite Zeile\nHallo Welt');
});
ok('parseTimedLyrics on plain or empty responses gives no lines', () => {
  assert.deepStrictEqual(RD.parseTimedLyrics(fx('lyrics.json')), { lines: [], source: '', text: '' });
  assert.deepStrictEqual(RD.parseTimedLyrics({}), { lines: [], source: '', text: '' });
  assert.deepStrictEqual(RD.parseTimedLyrics(null), { lines: [], source: '', text: '' });
});
ok('timedLyricsRequest sends the field mask and several app clients are available', () => {
  const boot = fx('boot.json');
  const req = RD.timedLyricsRequest(boot, 'MPLYt_test');
  assert.strictEqual(req.headers['X-Goog-FieldMask'], RD.TIMED_MASK);
  assert.ok(req.headers['X-Goog-FieldMask'].indexOf('timedLyricsModel.lyricsData') > 0);
  assert.strictEqual(req.body.context.client.clientName, 'ANDROID_MUSIC');
  assert.strictEqual(req.body.context.client.clientVersion, '7.21.50');
  assert.strictEqual(req.body.browseId, 'MPLYt_test');
  assert.ok(RD.LYRICS_CLIENTS.length >= 3);
  const ios = RD.timedLyricsRequest(boot, 'MPLYt_test', RD.LYRICS_CLIENTS[2]);
  assert.strictEqual(ios.body.context.client.clientName, 'IOS_MUSIC');
  assert.strictEqual(ios.headers['X-Goog-FieldMask'], RD.TIMED_MASK);
  assert.strictEqual(ios.body.context.client.androidSdkVersion, undefined);
});
ok('parseBoot also reads EOM_VISITOR_DATA when VISITOR_DATA is missing', () => {
  const b = RD.parseBoot('<script>{"INNERTUBE_CLIENT_VERSION":"1.20261213.16.00","EOM_VISITOR_DATA":"CgsEOM123"}</script>');
  assert.strictEqual(b.vis, 'CgsEOM123');
});

console.log('LRCLIB + shared lyrics pipeline');
ok('parseLrc reads timestamps, multiple stamps per line, metadata and instrumental lines', () => {
  const r = RD.parseLrc('[ar:Adele]\n[00:06.21] Hello, it\'s me\n[00:11.9] Line two\n[00:20.00][01:20.00] Chorus\n[00:25.00] ♪\n[00:30.00] ♪\n');
  assert.strictEqual(r.lines.length, 5);
  assert.deepStrictEqual(r.lines[0], { t: "Hello, it's me", s: 6210, e: 11900 });
  assert.strictEqual(r.lines[1].s, 11900);
  assert.strictEqual(r.lines[2].t, 'Chorus');
  assert.deepStrictEqual(r.lines[3], { t: '♪', s: 25000, e: 80000 });
  assert.strictEqual(r.lines[4].s, 80000);
  assert.strictEqual(r.lines[4].e, 86000);
  assert.strictEqual(r.text, "Hello, it's me\nLine two\nChorus\nChorus");
  assert.deepStrictEqual(RD.parseLrc(''), { lines: [], text: '' });
});
ok('parseLrclibResult picks the best title/artist/duration hit and prefers timed lines', () => {
  const list = [
    { trackName: 'Goodbye', artistName: 'Cover Band', duration: 210, plainLyrics: 'falsch' },
    { trackName: 'Hello', artistName: 'Adele', albumName: '25', duration: 295.4, syncedLyrics: '[00:05.00] Hello\n[00:10.00] From the other side', plainLyrics: 'Hello plain' },
    { trackName: 'Hello', artistName: 'Adele', albumName: '25', duration: 296, plainLyrics: 'Hello plain' }
  ];
  const r = RD.parseLrclibResult(list, { title: 'Hello', artist: 'Adele', durationSec: 296 });
  assert.strictEqual(r.lines.length, 2);
  assert.strictEqual(r.lines[1].t, 'From the other side');
  assert.strictEqual(r.source, 'Quelle: LRCLIB');
  assert.strictEqual(r.text, 'Hello\nFrom the other side');
  const none = RD.parseLrclibResult(list, { title: 'Other Song', artist: 'Nobody', durationSec: 100 });
  assert.deepStrictEqual(none.lines, []);
  assert.strictEqual(none.text, '');
});
ok('item helpers read artist, album and duration from the sub line', () => {
  const it = { title: 'Hello', sub: 'Adele • 25 • 4:56' };
  assert.strictEqual(RD.itemArtist(it), 'Adele');
  assert.strictEqual(RD.itemAlbum(it), '25');
  assert.strictEqual(RD.itemDurationSec(it), 296);
  assert.strictEqual(RD.itemArtist({ sub: 'Titel • Sia • 3:12' }), 'Sia');
  assert.strictEqual(RD.itemAlbum({ sub: 'Titel • Sia • 3:12' }), '');
  assert.strictEqual(RD.itemDurationSec({ sub: 'Sia • Everyday Is Christmas • 1:02:03' }), 3723);
});
ok('fetchLyrics: timed YouTube lines win and LRCLIB is not asked', () => {
  const reqs = []; let result = null;
  const request = (req, cb) => {
    reqs.push(req);
    if (req.url.indexOf('/youtubei/v1/next') >= 0) return cb({ status: 200, body: fx('next.json') });
    if (req.url.indexOf('music.youtube.com/youtubei/v1/browse') >= 0) return cb({ status: 200, body: fx('lyrics-timed.json') });
    return cb({ status: 404, error: 'unerwartet' });
  };
  RD.fetchLyrics(fx('boot.json'), { videoId: 'vid-x', title: 'Snowman', sub: 'Sia • Everyday Is Christmas • 2:46' }, request, { durationSec: 166 }, (r) => { result = r; });
  assert.ok(result && result.lines.length >= 30 && result.source === 'Quelle: LyricFind');
  assert.strictEqual(reqs[1].headers['X-Goog-FieldMask'], RD.TIMED_MASK);
  assert.ok(!reqs.some((r) => r.url.indexOf('lrclib') >= 0));
});
ok('fetchLyrics: retired timed clients (HTTP 400) fall back to YouTube plain text', () => {
  const reqs = []; let result = null;
  const request = (req, cb) => {
    reqs.push(req);
    if (req.url.indexOf('/youtubei/v1/next') >= 0) return cb({ status: 200, body: fx('next.json') });
    if (req.headers && req.headers['X-Goog-FieldMask']) return cb({ status: 400, error: 'HTTP 400' });
    if (req.url.indexOf('music.youtube.com/youtubei/v1/browse') >= 0) return cb({ status: 200, body: fx('lyrics.json') });
    return cb({ status: 404, error: 'unerwartet' });
  };
  RD.fetchLyrics(fx('boot.json'), { videoId: 'vid-x', title: 'Snowman', sub: 'Sia • 2:46' }, request, {}, (r) => { result = r; });
  assert.strictEqual(result.lines.length, 0);
  assert.ok(result.text.indexOf("Don't cry, snowman") >= 0);
  assert.strictEqual(result.source, 'Quelle: LyricFind');
  assert.strictEqual(reqs.filter((r) => r.headers && r.headers['X-Goog-FieldMask']).length, RD.LYRICS_CLIENTS.length);
});
ok('fetchLyrics: no YouTube lyrics → LRCLIB /api/get (small answer) supplies timed lines', () => {
  const reqs = []; let result = null;
  const lr = { id: 1, trackName: 'Snowman', artistName: 'Sia', albumName: 'Everyday Is Christmas', duration: 166, syncedLyrics: '[00:01.00] Schneemann Zeile\n[00:03.50] Zweite Zeile', plainLyrics: 'Schneemann Zeile\nZweite Zeile' };
  const request = (req, cb) => {
    reqs.push(req);
    if (req.url.indexOf('/youtubei/v1/next') >= 0) return cb({ status: 200, body: {} });
    if (req.url.indexOf('lrclib.net/api/get') >= 0) return cb({ status: 200, body: lr });
    return cb({ status: 500, error: 'unerwartet' });
  };
  RD.fetchLyrics(fx('boot.json'), { videoId: 'vid-x', title: 'Snowman', sub: 'Sia • Everyday Is Christmas • 2:46' }, request, {}, (r) => { result = r; });
  assert.strictEqual(result.lines.length, 2);
  assert.strictEqual(result.lines[0].t, 'Schneemann Zeile');
  assert.strictEqual(result.lines[0].s, 1000);
  assert.strictEqual(result.lines[0].e, 3500);
  assert.strictEqual(result.source, 'Quelle: LRCLIB');
  assert.ok(reqs[1].url.indexOf('lrclib.net/api/get') >= 0 && reqs[1].url.indexOf('track_name=Snowman') >= 0 && reqs[1].url.indexOf('duration=166') >= 0);
});
ok('fetchLyrics: LRCLIB /get 404 falls back to /search', () => {
  const reqs = []; let result = null;
  const lr = { trackName: 'Snowman', artistName: 'Sia', duration: 166, plainLyrics: 'Nur Text\nZweite Zeile', syncedLyrics: null };
  const request = (req, cb) => {
    reqs.push(req);
    if (req.url.indexOf('/youtubei/v1/next') >= 0) return cb({ status: 200, body: {} });
    if (req.url.indexOf('lrclib.net/api/get') >= 0) return cb({ status: 404, error: 'Not Found' });
    if (req.url.indexOf('lrclib.net/api/search') >= 0) return cb({ status: 200, body: [lr] });
    return cb({ status: 500, error: 'unerwartet' });
  };
  RD.fetchLyrics(fx('boot.json'), { videoId: 'vid-x', title: 'Snowman', sub: 'Sia • Everyday Is Christmas • 2:46' }, request, {}, (r) => { result = r; });
  assert.strictEqual(result.lines.length, 0);
  assert.strictEqual(result.text, 'Nur Text\nZweite Zeile');
  assert.ok(reqs.some((r) => r.url.indexOf('lrclib.net/api/search') >= 0));
});
ok('fetchLyrics: when YouTube and LRCLIB are unreachable the error stays retryable (no none flag)', () => {
  let result = null;
  const request = (req, cb) => {
    if (req.url.indexOf('/youtubei/v1/next') >= 0) return cb({ status: 0, error: 'Zeitüberschreitung' });
    return cb({ status: 0, error: 'offline' });
  };
  RD.fetchLyrics(fx('boot.json'), { videoId: 'vid-x', title: 'Snowman', sub: 'Sia • 2:46' }, request, {}, (r) => { result = r; });
  assert.ok(result && result.error && !result.none);
});
ok('fetchLyrics: definitive no-lyrics answer from YouTube and LRCLIB sets none', () => {
  let result = null;
  const request = (req, cb) => {
    if (req.url.indexOf('/youtubei/v1/next') >= 0) return cb({ status: 200, body: {} });
    if (req.url.indexOf('lrclib.net/api/get') >= 0) return cb({ status: 404, error: 'Not Found' });
    if (req.url.indexOf('lrclib.net/api/search') >= 0) return cb({ status: 200, body: [] });
    return cb({ status: 500, error: 'unerwartet' });
  };
  RD.fetchLyrics(fx('boot.json'), { videoId: 'vid-x', title: 'Nur Instrumental', sub: 'Jemand • 1:30' }, request, {}, (r) => { result = r; });
  assert.strictEqual(result.none, true);
  assert.ok(result.error.indexOf('keinen Songtext') >= 0);
});

console.log('helpers');
ok('pickAudio also returns the real track length from the player response', () => {
  const j = {
    playabilityStatus: { status: 'OK' }, videoDetails: { lengthSeconds: '295' },
    streamingData: { adaptiveFormats: [
      { mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 130000, itag: 140, url: 'https://rr1---sn-x.googlevideo.com/videoplayback?id=a', approxDurationMs: '295100' }
    ] }
  };
  const p = RD.pickAudio(j, 'high');
  assert.strictEqual(p.url.indexOf('googlevideo.com') > 0, true);
  assert.strictEqual(p.durationMs, 295000);
  delete j.videoDetails;
  assert.strictEqual(RD.pickAudio(j, 'high').durationMs, 295100);
  assert.strictEqual(RD.isAllowedApiUrl('https://lrclib.net/api/search?q=test'), true);
});
ok('allowlists', () => {
  assert.ok(RD.isAllowedApiUrl('https://music.youtube.com/youtubei/v1/browse?prettyPrint=false'));
  assert.ok(RD.isAllowedApiUrl('https://www.youtube.com/youtubei/v1/player'));
  assert.ok(!RD.isAllowedApiUrl('https://evil.example/youtubei/v1/browse'));
  assert.ok(!RD.isAllowedApiUrl('http://music.youtube.com/youtubei/v1/browse'));
  assert.ok(RD.isAllowedMediaUrl('https://rr3---sn-x.googlevideo.com/videoplayback?x=1'));
  assert.ok(!RD.isAllowedMediaUrl('https://googlevideo.com.evil.example/x'));
  assert.ok(!RD.isAllowedMediaUrl('http://rr3---sn-x.googlevideo.com/videoplayback'));
});
ok('fmtTime', () => {
  assert.strictEqual(RD.fmtTime(0), '0:00');
  assert.strictEqual(RD.fmtTime(187), '3:07');
  assert.strictEqual(RD.fmtTime(3723), '1:02:03');
  assert.strictEqual(RD.fmtTime(-5), '0:00');
});
ok('upgradeArt only rewrites Google image sizes', () => {
  assert.strictEqual(RD.upgradeArt('https://yt3.googleusercontent.com/abc=s192'), 'https://yt3.googleusercontent.com/abc=w544-h544-l90-rj');
  assert.strictEqual(RD.upgradeArt('https://i.ytimg.com/vi/x/hqdefault.jpg'), 'https://i.ytimg.com/vi/x/hqdefault.jpg');
});

console.log('\n' + passed + ' checks passed' + (process.exitCode ? ' (with failures)' : ''));
