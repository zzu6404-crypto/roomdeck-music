package de.roomdeck.music;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * YouTube Music account for the phone app.
 *
 * The user signs in on accounts.google.com in an in-app login window. Afterwards the
 * music.youtube.com cookies (including HttpOnly ones) are read from the WebView cookie store,
 * stored privately in SharedPreferences and every API call to music.youtube.com is signed with
 * SAPISIDHASH – the same "browser" scheme ytmusicapi uses. The login window's cookies are
 * removed after capture so only one live session exists. Nothing is sent to third parties.
 */
public final class YtAuth {
    public static final String ORIGIN = "https://music.youtube.com";
    public static final String LOGIN_URL = "https://accounts.google.com/ServiceLogin?ltmpl=music&service=youtube&passive=true&continue=https%3A%2F%2Fmusic.youtube.com%2F&hl=de";
    private static final String PREFS = "rdm_account";
    private static final String FALLBACK_VER = "1.20261213.16.00";

    private YtAuth() { }

    public static boolean isAuthHost(String url) {
        return "music.youtube.com".equals(MusicServer.hostOf(url));
    }

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static synchronized String cookie(Context ctx) {
        return prefs(ctx).getString("cookie", "");
    }

    public static synchronized String authUser(Context ctx) {
        return prefs(ctx).getString("auth_user", "0");
    }

    public static synchronized String name(Context ctx) {
        return prefs(ctx).getString("name", "");
    }

    public static synchronized boolean isLoggedIn(Context ctx) {
        String c = cookie(ctx);
        return c != null && c.length() > 0 && sapisid(c) != null;
    }

    public static synchronized void clear(Context ctx) {
        prefs(ctx).edit().clear().apply();
    }

    private static synchronized void save(Context ctx, String cookie, String user, String name) {
        prefs(ctx).edit()
            .putString("cookie", cookie)
            .putString("auth_user", user == null || user.length() == 0 ? "0" : user)
            .putString("name", name == null ? "" : name)
            .apply();
    }

    /** Cookie value for SAPISIDHASH: __Secure-3PAPISID (ytmusicapi), fallback SAPISID (InnerTune). */
    public static String sapisid(String cookie) {
        if (cookie == null) return null;
        String sapisid = null, sec3 = null;
        String[] parts = cookie.split(";");
        for (int i = 0; i < parts.length; i++) {
            String p = parts[i].trim();
            int eq = p.indexOf('=');
            if (eq <= 0) continue;
            String k = p.substring(0, eq).trim();
            String v = p.substring(eq + 1).trim();
            if (v.length() == 0) continue;
            if (k.equals("__Secure-3PAPISID")) sec3 = v;
            else if (k.equals("SAPISID")) sapisid = v;
        }
        return sec3 != null ? sec3 : sapisid;
    }

    public static String sha1Hex(String text) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            byte[] d = md.digest(text.getBytes("UTF-8"));
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < d.length; i++) sb.append(String.format(Locale.US, "%02x", d[i] & 0xff));
            return sb.toString();
        } catch (Exception e) {
            return "";
        }
    }

    public static String sapisidHash(String sapisid, long unixSeconds, String origin) {
        String ts = String.valueOf(unixSeconds);
        return "SAPISIDHASH " + ts + "_" + sha1Hex(ts + " " + sapisid + " " + origin);
    }

    /** Adds the auth headers to a music.youtube.com request. No-op for other hosts and guests. */
    public static void apply(Context ctx, String url, HttpURLConnection c) {
        if (!isAuthHost(url)) return;
        String ck = cookie(ctx);
        if (ck == null || ck.length() == 0) return;
        String sap = sapisid(ck);
        if (sap == null) return;
        long ts = System.currentTimeMillis() / 1000;
        try {
            c.setRequestProperty("Cookie", ck);
            c.setRequestProperty("Authorization", sapisidHash(sap, ts, ORIGIN));
            c.setRequestProperty("X-Goog-AuthUser", authUser(ctx));
            c.setRequestProperty("X-Origin", ORIGIN);
            c.setRequestProperty("Origin", ORIGIN);
            c.setRequestProperty("Referer", ORIGIN + "/");
        } catch (Exception e) { /* header not allowed: ignore */ }
    }

    /** Normalizes pasted login data: raw Cookie header, "Cookie: …" or a JSON object with cookie. */
    public static String normalizeCookie(String text) {
        if (text == null) return "";
        String t = text.trim();
        if (t.startsWith("{")) {
            try {
                JSONObject o = new JSONObject(t);
                String c = o.optString("Cookie", "");
                if (c.length() == 0) c = o.optString("cookie", "");
                JSONObject h = o.optJSONObject("headers");
                if (c.length() == 0 && h != null) c = h.optString("Cookie", h.optString("cookie", ""));
                if (c.length() > 0) t = c;
            } catch (Exception e) { /* not a JSON export: use as is */ }
        }
        t = t.replaceAll("(?i)^cookie\\s*:\\s*", "");
        t = t.replaceAll("[\\r\\n\\t]+", " ").replaceAll("\\s*;\\s*", "; ").replaceAll(" +", " ").trim();
        if (t.endsWith(";")) t = t.substring(0, t.length() - 1);
        return t;
    }

    private static String readAll(InputStream in, int max) throws Exception {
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
            try { in.close(); } catch (Exception e) { /* ignore */ }
        }
        return new String(bos.toByteArray(), "UTF-8");
    }

    /** Client version and visitor data of the current music.youtube.com web frontend. */
    private static String[] fetchBoot() {
        String ver = FALLBACK_VER, vis = "";
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(ORIGIN + "/").openConnection();
            c.setInstanceFollowRedirects(true);
            c.setConnectTimeout(12000);
            c.setReadTimeout(12000);
            c.setRequestProperty("User-Agent", MusicServer.WEB_UA);
            c.setRequestProperty("Accept-Language", "de-DE,de;q=0.9,en;q=0.7");
            if (c.getResponseCode() == 200) {
                String html = readAll(c.getInputStream(), 2 * 1024 * 1024);
                Matcher m = Pattern.compile("\"INNERTUBE_CLIENT_VERSION\":\"([^\"]+)\"").matcher(html);
                if (m.find()) ver = m.group(1);
                m = Pattern.compile("\"VISITOR_DATA\":\"([^\"]+)\"").matcher(html);
                if (m.find()) vis = m.group(1);
            }
        } catch (Exception e) { /* use fallbacks */ } finally {
            if (c != null) c.disconnect();
        }
        return new String[]{ver, vis};
    }

    private static String[] accountMenu(String cookie, String ver, String vis) {
        HttpURLConnection c = null;
        try {
            String sap = sapisid(cookie);
            if (sap == null) return new String[]{"0", "no SAPISID"};
            c = (HttpURLConnection) new URL(ORIGIN + "/youtubei/v1/account/account_menu?prettyPrint=false").openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(20000);
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            c.setRequestProperty("User-Agent", MusicServer.WEB_UA);
            c.setRequestProperty("Origin", ORIGIN);
            c.setRequestProperty("Referer", ORIGIN + "/");
            c.setRequestProperty("X-YouTube-Client-Name", "67");
            c.setRequestProperty("X-YouTube-Client-Version", ver);
            c.setRequestProperty("X-Goog-Api-Format-Version", "1");
            if (vis.length() > 0) c.setRequestProperty("X-Goog-Visitor-Id", vis);
            long ts = System.currentTimeMillis() / 1000;
            c.setRequestProperty("Cookie", cookie);
            c.setRequestProperty("Authorization", sapisidHash(sap, ts, ORIGIN));
            c.setRequestProperty("X-Goog-AuthUser", "0");
            c.setRequestProperty("X-Origin", ORIGIN);
            JSONObject client = new JSONObject();
            client.put("clientName", "WEB_REMIX");
            client.put("clientVersion", ver);
            client.put("hl", "de");
            client.put("gl", "DE");
            if (vis.length() > 0) client.put("visitorData", vis);
            JSONObject body = new JSONObject();
            body.put("context", new JSONObject().put("client", client));
            byte[] out = body.toString().getBytes("UTF-8");
            c.setFixedLengthStreamingMode(out.length);
            OutputStream os = c.getOutputStream();
            os.write(out);
            os.close();
            int status = c.getResponseCode();
            InputStream is = status >= 400 ? c.getErrorStream() : c.getInputStream();
            String text = is == null ? "" : readAll(is, 4 * 1024 * 1024);
            return new String[]{String.valueOf(status), text};
        } catch (Exception e) {
            return new String[]{"0", e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()};
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private static String unescape(String s) {
        try { return new JSONObject("{\"v\":\"" + s + "\"}").getString("v"); } catch (Exception e) { return s; }
    }

    /** Finds the account name in an account_menu response; "" when not signed in. */
    public static String accountName(String text) {
        if (text == null) return "";
        Matcher m = Pattern.compile("\"accountName\"\\s*:\\s*\\{\\s*\"runs\"\\s*:\\s*\\[\\s*\\{\\s*\"text\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"").matcher(text);
        if (m.find()) return unescape(m.group(1));
        m = Pattern.compile("\"accountName\"\\s*:\\s*\\{\\s*\"simpleText\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"").matcher(text);
        if (m.find()) return unescape(m.group(1));
        return "";
    }

    /** Checks the cookie against YouTube Music (account_menu) and stores it when it belongs to a signed-in account. */
    public static JSONObject validateAndSave(Context ctx, String rawCookie) {
        JSONObject res = new JSONObject();
        try {
            String ck = normalizeCookie(rawCookie);
            if (ck.length() == 0) {
                res.put("ok", false);
                res.put("error", "Kein Cookie gefunden");
                return res;
            }
            if (sapisid(ck) == null) {
                res.put("ok", false);
                res.put("error", "Im Cookie fehlen SAPISID bzw. __Secure-3PAPISID");
                return res;
            }
            String[] boot = fetchBoot();
            String[] r = accountMenu(ck, boot[0], boot[1]);
            int status = 0;
            try { status = Integer.parseInt(r[0]); } catch (Exception e) { /* stays 0 */ }
            if (status != 200) {
                res.put("ok", false);
                res.put("error", status == 0 ? ("Keine Verbindung zu YouTube Music (" + r[1] + ")") : ("YouTube Music antwortet mit HTTP " + status));
                return res;
            }
            String nm = accountName(r[1]);
            if (nm.length() == 0) {
                res.put("ok", false);
                res.put("error", "YouTube hat die Anmeldung nicht akzeptiert – der Cookie ist abgelaufen oder ungültig");
                return res;
            }
            save(ctx, ck, "0", nm);
            res.put("ok", true);
            res.put("loggedIn", true);
            res.put("name", nm);
        } catch (Exception e) {
            try {
                res.put("ok", false);
                res.put("error", "Prüfung fehlgeschlagen");
            } catch (Exception ignored) { /* ignore */ }
        }
        return res;
    }
}
