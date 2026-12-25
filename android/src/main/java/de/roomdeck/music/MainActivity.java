package de.roomdeck.music;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Message;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Iterator;
import java.util.Locale;

/**
 * RoomDeck Music (phone). Hosts the shared web UI in a WebView, served from the built-in
 * local HTTP server so audio streaming and the YouTube Music proxy are same-origin.
 */
public class MainActivity extends Activity {
    private static final String VERSION = "1.4.1";
    private static final String HELPER_PACKAGE = "nl.madebypatrick.apps2samsung";
    /* 3.3.3-beta fixes the wrong signature when installing under a new package id (install failed[118]). */
    private static final String HELPER_URL = "https://github.com/Apps2Samsung/Apps2Samsung/releases/download/v3.3.3-beta/Apps2Samsung-v3.3.3-beta-android.apk";

    private static MainActivity activeInstance;
    private static final String NTFY = "https://ntfy.sh/";

    private WebView webView;
    private FrameLayout rootLayout;
    private WebView loginView;
    private boolean loginVisible;
    private int loginCbId = -1;
    private MusicServer server;
    private String pendingPairCode;
    private boolean pageReady;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        activeInstance = this;
        try {
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 77);
            }
        } catch (Exception e) { /* notification permission is optional */ }
        handleIntent(getIntent());

        server = new MusicServer(this, getAssets());
        try {
            server.start();
        } catch (IOException e) {
            TextView tv = new TextView(this);
            tv.setText("Der lokale Musik-Server konnte nicht starten (" + e.getMessage() + ").\nBitte die App schließen und neu öffnen.");
            tv.setTextColor(Color.WHITE);
            tv.setGravity(Gravity.CENTER);
            tv.setPadding(48, 48, 48, 48);
            setContentView(tv);
            return;
        }

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#05070F"));
        rootLayout = new FrameLayout(this);
        rootLayout.setBackgroundColor(Color.parseColor("#05070F"));
        rootLayout.addView(webView, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        // Android 15+ draws apps edge-to-edge: keep the whole UI above the system bars (status, navigation, keyboard).
        if (Build.VERSION.SDK_INT >= 35) {
            final FrameLayout padded = rootLayout;
            rootLayout.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override
                public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                    Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                    padded.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                    return WindowInsets.CONSUMED;
                }
            });
        }
        setContentView(rootLayout);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        String ua = s.getUserAgentString();
        if (ua != null) s.setUserAgentString(ua.replace("; wv", ""));

        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl() != null ? request.getUrl().toString() : "";
                if (url.startsWith("http://127.0.0.1:" + server.getPort() + "/")) return false;
                openExternal(url);
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                pageReady = true;
                deliverPairCode();
            }
        });
        webView.addJavascriptInterface(new Bridge(), "AndroidMusic");
        webView.loadUrl("http://127.0.0.1:" + server.getPort() + "/app/index.html");
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
        deliverPairCode();
    }

    @Override
    protected void onDestroy() {
        if (activeInstance == this) activeInstance = null;
        PlaybackService.stop(this);
        if (server != null) server.stop();
        if (webView != null) {
            try {
                webView.removeJavascriptInterface("AndroidMusic");
                webView.destroy();
            } catch (Exception e) { /* ignore */ }
        }
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (loginVisible) {
            cancelLogin();
            return;
        }
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        webView.evaluateJavascript("(function(){try{return !!(window.__rdBack && window.__rdBack());}catch(e){return false;}})()", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String value) {
                if ("true".equals(value)) return;
                if (PlaybackService.isActive()) {
                    /* Music keeps playing: go to the background like a real music app instead of closing. */
                    moveTaskToBack(true);
                } else {
                    finish();
                }
            }
        });
    }

    /** Commands from the notification, the lock screen and RoomDeck TV; runs window.__rdMediaCmd in the page. */
    public static void dispatchMediaCmd(final String cmd) {
        if (cmd == null) return;
        if (!(cmd.equals("prev") || cmd.equals("toggle") || cmd.equals("next") || cmd.equals("stop") || cmd.equals("pause") || cmd.equals("play"))) return;
        final MainActivity a = activeInstance;
        if (a == null || a.webView == null) return;
        a.runOnUiThread(new Runnable() {
            @Override public void run() {
                try {
                    a.webView.evaluateJavascript("window.__rdMediaCmd&&window.__rdMediaCmd('" + cmd + "')", null);
                } catch (Exception e) { /* ignore */ }
            }
        });
    }

    private void handleIntent(Intent intent) {
        if (intent == null || intent.getData() == null) return;
        Uri data = intent.getData();
        if ("roomdeckmusic".equals(data.getScheme())) {
            String code = data.getQueryParameter("code");
            if (code != null && code.matches("[A-Za-z0-9]{6}")) pendingPairCode = code.toUpperCase(Locale.US);
        }
    }

    private void deliverPairCode() {
        if (!pageReady || pendingPairCode == null || webView == null) return;
        String code = pendingPairCode;
        pendingPairCode = null;
        webView.evaluateJavascript("window.__rdPairCode && window.__rdPairCode(" + JSONObject.quote(code) + ")", null);
    }

    private boolean openExternal(String url) {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean isHelperInstalled() {
        try {
            return getPackageManager().getLaunchIntentForPackage(HELPER_PACKAGE) != null;
        } catch (Exception e) {
            return false;
        }
    }

    private String helperVersion() {
        try {
            return getPackageManager().getPackageInfo(HELPER_PACKAGE, 0).versionName;
        } catch (Exception e) {
            return "";
        }
    }

    /** Apps2Samsung older than 3.3.3: re-signing a renamed package broke in 3.3.1 (fixed in 3.3.3-beta). */
    private boolean isHelperOutdated() {
        String v = helperVersion();
        if (v == null || v.length() == 0) return false;
        try {
            String[] p = v.split("[^0-9]+");
            int major = p.length > 0 && p[0].length() > 0 ? Integer.parseInt(p[0]) : 0;
            int minor = p.length > 1 && p[1].length() > 0 ? Integer.parseInt(p[1]) : 0;
            int patch = p.length > 2 && p[2].length() > 0 ? Integer.parseInt(p[2]) : 0;
            return major < 3 || (major == 3 && (minor < 3 || (minor == 3 && patch < 3)));
        } catch (Exception e) {
            return false;
        }
    }

    /* ---------- YouTube Music login window ---------- */

    private static boolean isLoginHost(String url) {
        String h = MusicServer.hostOf(url);
        return h.equals("accounts.google.com") || h.equals("accounts.youtube.com")
            || h.equals("music.youtube.com") || h.equals("m.youtube.com")
            || h.equals("youtube.com") || h.endsWith(".google.com") || h.endsWith(".youtube.com")
            || h.endsWith(".gstatic.com") || h.endsWith(".googleusercontent.com");
    }

    /* Opens accounts.google.com in a separate WebView above the app. Google blocks embedded
       WebViews that announce themselves with "; wv", so the UA token is removed (same trick as
       other open-source YouTube Music clients). Back cancels the login. */
    private void openLoginView(final int cbId) {
        if (loginVisible) {
            JSONObject busy = new JSONObject();
            try { busy.put("ok", false); busy.put("error", "Anmeldefenster ist bereits offen"); } catch (Exception ignored) { /* ignore */ }
            deliver(cbId, busy);
            return;
        }
        loginCbId = cbId;
        loginVisible = true;
        final WebView lv = new WebView(this);
        lv.setBackgroundColor(Color.WHITE);
        WebSettings s = lv.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setSupportMultipleWindows(true);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        try {
            CookieManager cm = CookieManager.getInstance();
            cm.setAcceptCookie(true);
            cm.setAcceptThirdPartyCookies(lv, true);
        } catch (Exception e) { /* older WebView */ }
        String ua = s.getUserAgentString();
        if (ua != null) {
            ua = ua.replace("; wv", "");
            ua = ua.replaceAll("Version/4\\.0\\s*", "");
            s.setUserAgentString(ua);
        }
        lv.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
                // Google opens account / consent windows via window.open: load them in the same login view.
                final WebView probe = new WebView(MainActivity.this);
                probe.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                        if (req != null && req.getUrl() != null) {
                            String u = req.getUrl().toString();
                            if (loginVisible && loginView != null && (u.startsWith("https://") || u.startsWith("http://")) && !MusicServer.hostOf(u).equals("play.google.com")) {
                                loginView.loadUrl(u);
                            }
                        }
                        return true;
                    }
                    @Override
                    public void onPageStarted(WebView v, String url, Bitmap favicon) {
                        if (loginVisible && loginView != null && url != null && (url.startsWith("https://") || url.startsWith("http://"))) {
                            loginView.loadUrl(url);
                        }
                    }
                });
                try {
                    WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
                    transport.setWebView(probe);
                    resultMsg.sendToTarget();
                } catch (Exception e) { /* ignore */ }
                return true;
            }
        });
        lv.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request != null && request.getUrl() != null ? request.getUrl().toString() : "";
                String h = MusicServer.hostOf(url);
                if (h.equals("play.google.com")) {
                    // Some accounts get redirected to the Play Store in WebViews: back to the login page.
                    view.loadUrl(YtAuth.LOGIN_URL);
                    return true;
                }
                if ((url.startsWith("https://") || url.startsWith("http://")) && isLoginHost(url)) return false;
                openExternal(url);
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (!loginVisible) return;
                if (!"music.youtube.com".equals(MusicServer.hostOf(url))) return;
                String ck = null;
                try { ck = CookieManager.getInstance().getCookie("https://music.youtube.com"); } catch (Exception e) { /* ignore */ }
                if (ck != null && YtAuth.sapisid(ck) != null) finishLogin(ck);
            }
        });
        loginView = lv;
        rootLayout.addView(lv, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        lv.loadUrl(YtAuth.LOGIN_URL);
    }

    private void finishLogin(final String cookie) {
        final int cb = loginCbId;
        removeLoginView();
        // One live session only: drop the login window's cookies after capture.
        try {
            CookieManager cm = CookieManager.getInstance();
            cm.removeAllCookies(null);
            cm.flush();
        } catch (Exception e) { /* ignore */ }
        new Thread(new Runnable() {
            @Override public void run() {
                JSONObject res = YtAuth.validateAndSave(MainActivity.this, cookie);
                if (cb >= 0) deliver(cb, res);
            }
        }, "rdm-login-validate").start();
    }

    private void cancelLogin() {
        final int cb = loginCbId;
        removeLoginView();
        try {
            CookieManager.getInstance().removeAllCookies(null);
            CookieManager.getInstance().flush();
        } catch (Exception e) { /* ignore */ }
        if (cb >= 0) {
            JSONObject res = new JSONObject();
            try { res.put("ok", false); res.put("cancelled", true); } catch (Exception ignored) { /* ignore */ }
            deliver(cb, res);
        }
    }

    private void removeLoginView() {
        loginVisible = false;
        loginCbId = -1;
        if (loginView != null) {
            final WebView lv = loginView;
            loginView = null;
            try {
                rootLayout.removeView(lv);
                lv.stopLoading();
                lv.removeAllViews();
                lv.destroy();
            } catch (Exception e) { /* ignore */ }
        }
    }

    private static String readAll(InputStream in, int max) throws IOException {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n, total = 0;
        try {
            while ((n = in.read(buf)) != -1) {
                if (total + n > max) { bos.write(buf, 0, max - total); break; }
                bos.write(buf, 0, n);
                total += n;
            }
        } finally {
            try { in.close(); } catch (IOException e) { /* ignore */ }
        }
        return new String(bos.toByteArray(), "UTF-8");
    }

    private void deliver(final int cbId, final JSONObject res) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                if (webView == null) return;
                try {
                    webView.evaluateJavascript("window.__rdNative && window.__rdNative(" + cbId + "," + JSONObject.quote(res.toString()) + ")", null);
                } catch (Exception e) { /* ignore */ }
            }
        });
    }

    private class Bridge {
        @JavascriptInterface
        public String info() {
            JSONObject o = new JSONObject();
            try {
                o.put("ip", MusicServer.lanIp());
                o.put("port", server.getPort());
                o.put("key", server.getKey());
                o.put("version", VERSION);
                o.put("helper", isHelperInstalled());
                o.put("helperVersion", helperVersion());
                o.put("helperOutdated", isHelperOutdated());
            } catch (Exception e) { /* ignore */ }
            return o.toString();
        }

        @JavascriptInterface
        public void http(final String method, final String url, final String headersJson, final String body, final int cbId) {
            new Thread(new Runnable() {
                @Override public void run() {
                    JSONObject res = new JSONObject();
                    try {
                        if (!MusicServer.isAllowedApiUrl(url)) throw new IOException("Adresse nicht erlaubt");
                        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                        c.setInstanceFollowRedirects(true);
                        c.setConnectTimeout(15000);
                        c.setReadTimeout(25000);
                        boolean isPost = "POST".equalsIgnoreCase(method);
                        c.setRequestMethod(isPost ? "POST" : "GET");
                        c.setRequestProperty("User-Agent", MusicServer.WEB_UA);
                        c.setRequestProperty("Accept-Language", "de-DE,de;q=0.9,en;q=0.7");
                        if (headersJson != null && headersJson.length() > 0) {
                            JSONObject h = new JSONObject(headersJson);
                            Iterator<String> it = h.keys();
                            while (it.hasNext()) {
                                String k = it.next();
                                String v = h.optString(k, "");
                                if (k.length() == 0 || v.length() == 0) continue;
                                try { c.setRequestProperty(k, v); } catch (Exception e) { /* header not allowed */ }
                            }
                        }
                        // Signed in? Sign music.youtube.com requests with the stored cookies.
                        YtAuth.apply(MainActivity.this, url, c);
                        if (isPost && body != null && body.length() > 0) {
                            byte[] out = body.getBytes("UTF-8");
                            c.setDoOutput(true);
                            c.setFixedLengthStreamingMode(out.length);
                            OutputStream os = c.getOutputStream();
                            os.write(out);
                            os.close();
                        }
                        int status = c.getResponseCode();
                        InputStream is = status >= 400 ? c.getErrorStream() : c.getInputStream();
                        String text = is == null ? "" : readAll(is, 12 * 1024 * 1024);
                        res.put("status", status);
                        res.put("body", text);
                        c.disconnect();
                    } catch (Exception e) {
                        try {
                            res.put("status", 0);
                            res.put("error", e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName());
                        } catch (Exception ignored) { /* ignore */ }
                    }
                    deliver(cbId, res);
                }
            }, "rdm-http-bridge").start();
        }

        @JavascriptInterface
        public void connectTv(final String code, final int cbId) {
            final String clean = code == null ? "" : code.trim().toUpperCase(Locale.US);
            if (!clean.matches("[A-Z0-9]{6}")) {
                JSONObject res = new JSONObject();
                try { res.put("ok", false); res.put("error", "Ungültiger Code"); } catch (Exception ignored) { /* ignore */ }
                deliver(cbId, res);
                return;
            }
            pairViaNtfy("rdm-tv-" + clean.toLowerCase(Locale.US), cbId, "rdm-connect-tv");
        }

        /* RoomDeck TV (glass start screen): the TV code is shown top right, topic rdtv-<code>. */
        @JavascriptInterface
        public void connectRoomTv(final String code, final int cbId) {
            final String clean = code == null ? "" : code.trim().toLowerCase(Locale.US);
            if (!clean.matches("[a-z0-9]{6}")) {
                JSONObject res = new JSONObject();
                try { res.put("ok", false); res.put("error", "Ungültiger Code"); } catch (Exception ignored) { /* ignore */ }
                deliver(cbId, res);
                return;
            }
            pairViaNtfy("rdtv-" + clean, cbId, "rdm-connect-room-tv");
        }

        /* Sends "RDMUSIC <http://phone-ip:port> <key>" to the ntfy topic the TV polls. */
        private void pairViaNtfy(final String topic, final int cbId, String threadName) {
            new Thread(new Runnable() {
                @Override public void run() {
                    JSONObject res = new JSONObject();
                    HttpURLConnection c = null;
                    try {
                        String base = "http://" + MusicServer.lanIp() + ":" + server.getPort();
                        c = (HttpURLConnection) new URL(NTFY + topic).openConnection();
                        c.setConnectTimeout(12000);
                        c.setReadTimeout(15000);
                        c.setRequestMethod("POST");
                        c.setDoOutput(true);
                        c.setRequestProperty("Content-Type", "text/plain; charset=utf-8");
                        c.setRequestProperty("User-Agent", "RoomDeckMusic/" + VERSION);
                        byte[] out = ("RDMUSIC " + base + " " + server.getKey()).getBytes("UTF-8");
                        OutputStream os = c.getOutputStream();
                        os.write(out);
                        os.close();
                        int status = c.getResponseCode();
                        if (status >= 200 && status < 300) {
                            res.put("ok", true);
                        } else {
                            res.put("ok", false);
                            res.put("error", "Server antwortet mit HTTP " + status);
                        }
                    } catch (Exception e) {
                        try {
                            res.put("ok", false);
                            res.put("error", "Keine Internetverbindung zum Kopplungsserver");
                        } catch (Exception ignored) { /* ignore */ }
                    } finally {
                        if (c != null) c.disconnect();
                    }
                    deliver(cbId, res);
                }
            }, threadName).start();
        }

        /* 1.4.0: JS reports the live audio state; PlaybackService keeps playing in the background. */
        @JavascriptInterface
        public void playback(final String json) {
            PlaybackService.pushPlayback(MainActivity.this, json);
        }

        /* 1.4.0: static now-playing snapshot (item + lyrics) for the RoomDeck TV link. */
        @JavascriptInterface
        public void tvNow(final String json) {
            if (json == null) return;
            if (PlaybackService.isActive()) {
                PlaybackService.pushTv(json);
            } else {
                MusicServer srv = MusicServer.getShared();
                if (srv != null) srv.setTvNow(json);
            }
        }

        @JavascriptInterface
        public void openHelper(final int cbId) {
            JSONObject res = new JSONObject();
            try {
                Intent launch = getPackageManager().getLaunchIntentForPackage(HELPER_PACKAGE);
                if (launch == null) {
                    res.put("ok", false);
                    res.put("error", "Apps2Samsung ist nicht installiert.");
                } else {
                    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(launch);
                    res.put("ok", true);
                }
            } catch (Exception e) {
                try { res.put("ok", false); res.put("error", "Apps2Samsung konnte nicht geöffnet werden."); } catch (Exception ignored) { /* ignore */ }
            }
            deliver(cbId, res);
        }

        @JavascriptInterface
        public void downloadHelper(final int cbId) {
            JSONObject res = new JSONObject();
            try {
                boolean ok = openExternal(HELPER_URL);
                res.put("ok", ok);
                if (!ok) res.put("error", "Kein Browser gefunden.");
            } catch (Exception e) {
                try { res.put("ok", false); } catch (Exception ignored) { /* ignore */ }
            }
            deliver(cbId, res);
        }

        @JavascriptInterface
        public void openTvSource(final int cbId) {
            JSONObject res = new JSONObject();
            try {
                String wgt = "http://" + MusicServer.lanIp() + ":" + server.getPort() + "/tv.wgt";
                String target = "apps2samsung://source?url=" + Uri.encode(wgt);
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(target));
                intent.addCategory(Intent.CATEGORY_BROWSABLE);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
                res.put("ok", true);
            } catch (Exception e) {
                try {
                    res.put("ok", false);
                    res.put("error", "Apps2Samsung ist nicht installiert. Lade es zuerst herunter.");
                } catch (Exception ignored) { /* ignore */ }
            }
            deliver(cbId, res);
        }

        /* "wifi" or "mobile": decides which quality setting the app uses (WLAN vs mobile data). */
        @JavascriptInterface
        public void netType(final int cbId) {
            JSONObject res = new JSONObject();
            String type = "wifi";
            try {
                ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
                NetworkInfo ni = cm == null ? null : cm.getActiveNetworkInfo();
                if (ni != null && ni.isConnected() && ni.getType() == ConnectivityManager.TYPE_MOBILE) type = "mobile";
            } catch (Exception e) { /* default: wifi */ }
            try { res.put("ok", true); res.put("type", type); } catch (Exception ignored) { /* ignore */ }
            deliver(cbId, res);
        }

        @JavascriptInterface
        public void loginStatus(final int cbId) {
            JSONObject res = new JSONObject();
            try {
                res.put("ok", true);
                res.put("loggedIn", YtAuth.isLoggedIn(MainActivity.this));
                res.put("name", YtAuth.isLoggedIn(MainActivity.this) ? YtAuth.name(MainActivity.this) : "");
            } catch (Exception e) {
                try { res.put("ok", false); } catch (Exception ignored) { /* ignore */ }
            }
            deliver(cbId, res);
        }

        @JavascriptInterface
        public void loginStart(final int cbId) {
            runOnUiThread(new Runnable() {
                @Override public void run() { openLoginView(cbId); }
            });
        }

        @JavascriptInterface
        public void loginPaste(final String text, final int cbId) {
            new Thread(new Runnable() {
                @Override public void run() {
                    JSONObject res = YtAuth.validateAndSave(MainActivity.this, text);
                    deliver(cbId, res);
                }
            }, "rdm-login-paste").start();
        }

        @JavascriptInterface
        public void loginLogout(final int cbId) {
            YtAuth.clear(MainActivity.this);
            try {
                CookieManager cm = CookieManager.getInstance();
                cm.removeAllCookies(null);
                cm.flush();
            } catch (Exception e) { /* ignore */ }
            JSONObject res = new JSONObject();
            try { res.put("ok", true); } catch (Exception ignored) { /* ignore */ }
            deliver(cbId, res);
        }

        @JavascriptInterface
        public boolean copy(final String text) {
            try {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm == null) return false;
                cm.setPrimaryClip(ClipData.newPlainText("RoomDeck Music", text == null ? "" : text));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void setTheme(final String theme) {
            final int[] c = new int[2];
            if ("black".equals(theme)) { c[0] = Color.parseColor("#000000"); c[1] = Color.parseColor("#000000"); }
            else if ("pearl".equals(theme)) { c[0] = Color.parseColor("#efeae2"); c[1] = Color.parseColor("#efeae2"); }
            else if ("midnight".equals(theme)) { c[0] = Color.parseColor("#050814"); c[1] = Color.parseColor("#0a1430"); }
            else if ("rose".equals(theme)) { c[0] = Color.parseColor("#140818"); c[1] = Color.parseColor("#2a1028"); }
            else if ("ocean".equals(theme)) { c[0] = Color.parseColor("#04131e"); c[1] = Color.parseColor("#072a38"); }
            else if ("ember".equals(theme)) { c[0] = Color.parseColor("#160806"); c[1] = Color.parseColor("#2c120c"); }
            else if ("graphite".equals(theme)) { c[0] = Color.parseColor("#0a0b0f"); c[1] = Color.parseColor("#17191f"); }
            else { c[0] = Color.parseColor("#070912"); c[1] = Color.parseColor("#121a3a"); }
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        getWindow().setStatusBarColor(c[0]);
                        getWindow().setNavigationBarColor(c[1]);
                    } catch (Exception e) { /* ignore */ }
                }
            });
        }
    }
}
