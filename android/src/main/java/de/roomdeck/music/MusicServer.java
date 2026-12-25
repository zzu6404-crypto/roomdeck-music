package de.roomdeck.music;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.AssetManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URL;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Local HTTP server on the phone.
 *  - /app/...            the app UI itself (loopback only; WebView loads http://127.0.0.1:PORT/app/index.html)
 *  - /ping?k=KEY         pairing check used by the TV
 *  - /tvstate?k=KEY      hand-off state: the phone POSTs its player state, the music TV app polls it
 *  - /tvnow?k=KEY        now-playing state for RoomDeck TV: the phone POSTs state + timed lyrics, RoomDeck TV polls it
 *  - /tvnowcmd?k=KEY     remote commands from RoomDeck TV: TV POSTs {cmd}, the phone polls and runs them
 *  - /proxy?k=KEY        YouTube Music API proxy (allowlisted hosts only), JSON in / JSON out, CORS *
 *  - /stream?k=&u=&ua=   audio stream proxy with Range pass-through, CORS *
 *  - /tv.wgt             the Tizen TV widget for Apps2Samsung
 */
public class MusicServer {
    public static final String WEB_UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
    public static final String APP_NAME = "RoomDeck Music";
    private static final int MAX_FETCH = 12 * 1024 * 1024;

    private final Context ctx;
    private final AssetManager assets;
    private final String key;
    private final ExecutorService pool = Executors.newCachedThreadPool();
    private ServerSocket serverSocket;
    private int port;
    private volatile boolean running;
    private volatile String tvState = "";
    private volatile String tvNow = "";
    private volatile String tvLive = "";
    private volatile long tvLiveAt = 0L;
    private final ArrayList<String> tvCmds = new ArrayList<String>();
    private final ArrayList<String> tvCtrlCmds = new ArrayList<String>();
    private File wgtFile;
    private static volatile MusicServer shared;

    /** The running server (same process as PlaybackService) or null. */
    public static MusicServer getShared() { return shared; }

    /** 1.4.0: PlaybackService writes the fresh now-playing JSON here (replaces the old JS POST loop). */
    public void setTvNow(String json) { if (json != null) tvNow = json; }
    public String getTvNow() { return tvNow; }

    /** Next remote command from RoomDeck TV, or null. */
    public String takeTvCmd() {
        synchronized (tvCmds) {
            return tvCmds.isEmpty() ? null : tvCmds.remove(0);
        }
    }

    public MusicServer(Context ctx, AssetManager assets) {
        this.ctx = ctx.getApplicationContext();
        this.assets = assets;
        // Stable key across app restarts (saved on first start); TVs pair once with this key.
        SharedPreferences sp = this.ctx.getSharedPreferences("roomdeck_music", Context.MODE_PRIVATE);
        String saved = sp.getString("server_key", "");
        if (saved == null || !saved.matches("[A-Za-z0-9]{24}")) {
            saved = randomKey(24);
            sp.edit().putString("server_key", saved).apply();
        }
        this.key = saved;
    }

    private static String randomKey(int len) {
        String chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
        SecureRandom r = new SecureRandom();
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < len; i++) sb.append(chars.charAt(r.nextInt(chars.length())));
        return sb.toString();
    }

    public String getKey() { return key; }
    public int getPort() { return port; }

    public void start() throws IOException {
        copyWgt();
        ServerSocket ss = new ServerSocket();
        ss.setReuseAddress(true);
        boolean bound = false;
        for (int p = 8787; p < 8807 && !bound; p++) {
            try {
                ss.bind(new InetSocketAddress(p));
                port = p;
                bound = true;
            } catch (IOException e) {
                // try the next port
            }
        }
        if (!bound) {
            ss.bind(new InetSocketAddress(0));
            port = ss.getLocalPort();
        }
        serverSocket = ss;
        running = true;
        shared = this;
        Thread t = new Thread(new Runnable() {
            @Override public void run() { acceptLoop(); }
        }, "rdm-music-http");
        t.setDaemon(true);
        t.start();
    }

    public void stop() {
        running = false;
        if (shared == this) shared = null;
        try { if (serverSocket != null) serverSocket.close(); } catch (IOException e) { /* ignore */ }
    }

    private void copyWgt() {
        try {
            wgtFile = new File(ctx.getCacheDir(), "RoomDeck-Music-TV.wgt");
            InputStream in = assets.open("tv/RoomDeck-Music-TV.wgt");
            File tmp = new File(wgtFile.getAbsolutePath() + ".tmp");
            OutputStream os = new FileOutputStream(tmp);
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) != -1) os.write(buf, 0, n);
            os.close();
            in.close();
            if (wgtFile.exists()) wgtFile.delete();
            tmp.renameTo(wgtFile);
        } catch (Exception e) {
            wgtFile = null;
        }
    }

    /* ---------- allowlists ---------- */
    public static String hostOf(String url) {
        if (url == null) return "";
        int i = url.indexOf("://");
        if (i < 0) return "";
        String rest = url.substring(i + 3);
        int end = rest.length();
        for (int k = 0; k < rest.length(); k++) {
            char c = rest.charAt(k);
            if (c == '/' || c == ':' || c == '?' || c == '#') { end = k; break; }
        }
        return rest.substring(0, end).toLowerCase(Locale.US);
    }

    public static boolean isAllowedApiUrl(String url) {
        if (url == null || !url.toLowerCase(Locale.US).startsWith("https://")) return false;
        String h = hostOf(url);
        return h.equals("music.youtube.com") || h.equals("www.youtube.com") || h.equals("youtubei.googleapis.com") || h.equals("lrclib.net") || h.equals("www.lrclib.net");
    }

    public static boolean isAllowedMediaUrl(String url) {
        if (url == null || !url.toLowerCase(Locale.US).startsWith("https://")) return false;
        String h = hostOf(url);
        return h.endsWith(".googlevideo.com") && h.length() > ".googlevideo.com".length();
    }

    public static String lanIp() {
        String fallback = null;
        try {
            Enumeration<NetworkInterface> nis = NetworkInterface.getNetworkInterfaces();
            while (nis != null && nis.hasMoreElements()) {
                NetworkInterface ni = nis.nextElement();
                if (!ni.isUp() || ni.isLoopback()) continue;
                Enumeration<InetAddress> addrs = ni.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress a = addrs.nextElement();
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) {
                        String ip = a.getHostAddress();
                        if (ni.getName() != null && ni.getName().startsWith("wlan")) return ip;
                        if (fallback == null) fallback = ip;
                    }
                }
            }
        } catch (Exception e) { /* ignore */ }
        return fallback != null ? fallback : "127.0.0.1";
    }

    /* ---------- HTTP loop ---------- */
    private void acceptLoop() {
        while (running) {
            try {
                final Socket s = serverSocket.accept();
                pool.execute(new Runnable() {
                    @Override public void run() {
                        try { handle(s); } catch (Exception e) { /* connection dropped */ }
                        finally { try { s.close(); } catch (IOException e) { /* ignore */ } }
                    }
                });
            } catch (IOException e) {
                if (!running) break;
            }
        }
    }

    private static String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        int c;
        boolean any = false;
        while ((c = in.read()) != -1) {
            any = true;
            if (c == '\n') break;
            if (c != '\r') bos.write(c);
            if (bos.size() > 16384) break;
        }
        if (!any) return null;
        return new String(bos.toByteArray(), "UTF-8");
    }

    private static byte[] readN(InputStream in, int len) throws IOException {
        byte[] out = new byte[len];
        int off = 0;
        while (off < len) {
            int n = in.read(out, off, len - off);
            if (n < 0) break;
            off += n;
        }
        if (off == len) return out;
        byte[] cut = new byte[off];
        System.arraycopy(out, 0, cut, 0, off);
        return cut;
    }

    private static Map<String, String> parseQuery(String q) {
        Map<String, String> out = new HashMap<String, String>();
        if (q == null || q.length() == 0) return out;
        String[] pairs = q.split("&");
        for (String p : pairs) {
            int i = p.indexOf('=');
            try {
                if (i < 0) out.put(URLDecoder.decode(p, "UTF-8"), "");
                else out.put(URLDecoder.decode(p.substring(0, i), "UTF-8"), URLDecoder.decode(p.substring(i + 1), "UTF-8"));
            } catch (Exception e) { /* skip malformed */ }
        }
        return out;
    }

    private static void send(OutputStream out, int code, String reason, String contentType, byte[] body, Map<String, String> extra) throws IOException {
        StringBuilder sb = new StringBuilder();
        sb.append("HTTP/1.1 ").append(code).append(" ").append(reason).append("\r\n");
        if (contentType != null) sb.append("Content-Type: ").append(contentType).append("\r\n");
        sb.append("Content-Length: ").append(body.length).append("\r\n");
        sb.append("Access-Control-Allow-Origin: *\r\n");
        if (extra != null) {
            for (Map.Entry<String, String> e : extra.entrySet()) sb.append(e.getKey()).append(": ").append(e.getValue()).append("\r\n");
        }
        sb.append("Connection: close\r\n\r\n");
        out.write(sb.toString().getBytes("UTF-8"));
        if (body.length > 0) out.write(body);
        out.flush();
    }

    private static void sendText(OutputStream out, int code, String reason, String text) throws IOException {
        send(out, code, reason, "text/plain; charset=utf-8", text.getBytes("UTF-8"), null);
    }

    private static void sendJson(OutputStream out, int code, String json) throws IOException {
        sendJson(out, code, json, false);
    }

    private static void sendJson(OutputStream out, int code, String json, boolean noStore) throws IOException {
        Map<String, String> extra = null;
        if (noStore) { extra = new HashMap<String, String>(); extra.put("Cache-Control", "no-store"); }
        send(out, code, code == 200 ? "OK" : "Error", "application/json; charset=utf-8", json.getBytes("UTF-8"), extra);
    }

    private static String readAll(InputStream in, int max, boolean close) throws IOException {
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
            if (close) { try { in.close(); } catch (IOException e) { /* ignore */ } }
        }
        return new String(bos.toByteArray(), "UTF-8");
    }

    private void handle(Socket sock) throws Exception {
        sock.setSoTimeout(25000);
        InputStream in = new BufferedInputStream(sock.getInputStream());
        OutputStream out = sock.getOutputStream();
        String reqLine = readLine(in);
        if (reqLine == null) return;
        String[] parts = reqLine.split(" ");
        if (parts.length < 2) { sendText(out, 400, "Bad Request", "bad request"); return; }
        String method = parts[0].toUpperCase(Locale.US);
        String target = parts[1];
        HashMap<String, String> headers = new HashMap<String, String>();
        String line;
        while ((line = readLine(in)) != null && line.length() > 0) {
            int i = line.indexOf(':');
            if (i > 0) headers.put(line.substring(0, i).trim().toLowerCase(Locale.US), line.substring(i + 1).trim());
        }
        String path = target;
        String query = "";
        int qi = target.indexOf('?');
        if (qi >= 0) { path = target.substring(0, qi); query = target.substring(qi + 1); }
        Map<String, String> params = parseQuery(query);

        byte[] bodyBytes = new byte[0];
        String cl = headers.get("content-length");
        if (cl != null) {
            try {
                int len = Integer.parseInt(cl);
                if (len > 0) {
                    if (len > 2 * 1024 * 1024) { sendText(out, 413, "Payload Too Large", "too large"); return; }
                    bodyBytes = readN(in, len);
                }
            } catch (NumberFormatException e) { /* ignore */ }
        }

        if (method.equals("OPTIONS")) {
            Map<String, String> extra = new HashMap<String, String>();
            extra.put("Access-Control-Allow-Methods", "GET, POST, HEAD, OPTIONS");
            extra.put("Access-Control-Allow-Headers", "Content-Type, Range");
            extra.put("Access-Control-Max-Age", "600");
            send(out, 204, "No Content", null, new byte[0], extra);
            return;
        }

        String keyParam = params.get("k");
        boolean keyOk = keyParam != null && keyParam.equals(key);

        if (path.equals("/ping")) {
            if (!keyOk) { sendJson(out, 403, "{\"error\":\"key\"}"); return; }
            JSONObject o = new JSONObject();
            o.put("app", APP_NAME);
            o.put("version", "1.5.0");
            o.put("ok", true);
            o.put("loggedIn", YtAuth.isLoggedIn(ctx));
            o.put("name", YtAuth.isLoggedIn(ctx) ? YtAuth.name(ctx) : "");
            sendJson(out, 200, o.toString());
            return;
        }

        if (path.equals("/tvstate")) {
            if (!keyOk) { sendJson(out, 403, "{\"error\":\"key\"}"); return; }
            if (method.equals("POST")) {
                String body = new String(bodyBytes, "UTF-8");
                if (body.length() == 0 || body.length() > 262144) { sendJson(out, 400, "{\"error\":\"bad state\"}"); return; }
                tvState = body;
                sendJson(out, 200, "{\"ok\":true}");
                return;
            }
            if (!method.equals("GET")) { sendJson(out, 405, "{\"error\":\"GET or POST\"}"); return; }
            sendJson(out, 200, tvState.length() > 0 ? tvState : "{}");
            return;
        }

        if (path.equals("/tvlive")) {
            /* 1.5.0: state of the RoomDeck Music TV app (TV -> phone). GET adds ageMs so the phone can detect a TV that went away. */
            if (!keyOk) { sendJson(out, 403, "{\"error\":\"key\"}"); return; }
            if (method.equals("POST")) {
                String body = new String(bodyBytes, "UTF-8");
                if (body.length() == 0 || body.length() > 262144) { sendJson(out, 400, "{\"error\":\"bad state\"}"); return; }
                tvLive = body;
                tvLiveAt = System.currentTimeMillis();
                sendJson(out, 200, "{\"ok\":true}");
                return;
            }
            if (!method.equals("GET")) { sendJson(out, 405, "{\"error\":\"GET or POST\"}"); return; }
            String live = tvLive;
            if (live.length() == 0) { sendJson(out, 200, "{}"); return; }
            try {
                JSONObject lo = new JSONObject(live);
                lo.put("ageMs", Math.max(0L, System.currentTimeMillis() - tvLiveAt));
                sendJson(out, 200, lo.toString(), true);
            } catch (Exception e) {
                sendJson(out, 200, live, true);
            }
            return;
        }

        if (path.equals("/tvcmd")) {
            /* 1.5.0: remote commands from the phone to the RoomDeck Music TV app. GET returns {"cmds":[{cmd,pos?,index?}]} and clears the queue. */
            if (!keyOk) { sendJson(out, 403, "{\"error\":\"key\"}"); return; }
            if (method.equals("POST")) {
                String body = new String(bodyBytes, "UTF-8");
                String cmd = "";
                int index = -1;
                try {
                    JSONObject req = new JSONObject(body);
                    cmd = req.optString("cmd", "");
                    index = req.optInt("index", -1);
                } catch (Exception e) { cmd = ""; }
                boolean ok = cmd.equals("prev") || cmd.equals("toggle") || cmd.equals("next") || cmd.equals("stop")
                        || cmd.equals("play") || cmd.equals("pause") || cmd.equals("seek") || cmd.equals("shuffle")
                        || cmd.equals("repeat") || cmd.equals("qplay") || cmd.equals("qremove");
                if (!ok) { sendJson(out, 400, "{\"error\":\"bad cmd\"}"); return; }
                if ((cmd.equals("qplay") || cmd.equals("qremove")) && (index < 0 || index > 5000)) {
                    sendJson(out, 400, "{\"error\":\"bad index\"}"); return;
                }
                synchronized (tvCtrlCmds) {
                    if (tvCtrlCmds.size() < 40) tvCtrlCmds.add(body);
                }
                sendJson(out, 200, "{\"ok\":true}");
                return;
            }
            if (!method.equals("GET")) { sendJson(out, 405, "{\"error\":\"GET or POST\"}"); return; }
            JSONArray carr = new JSONArray();
            synchronized (tvCtrlCmds) {
                for (int i = 0; i < tvCtrlCmds.size(); i++) {
                    try { carr.put(new JSONObject(tvCtrlCmds.get(i))); } catch (Exception e) { /* skip malformed */ }
                }
                tvCtrlCmds.clear();
            }
            JSONObject cres = new JSONObject();
            cres.put("cmds", carr);
            sendJson(out, 200, cres.toString(), true);
            return;
        }

        if (path.equals("/tvnow")) {
            if (!keyOk) { sendJson(out, 403, "{\"error\":\"key\"}"); return; }
            if (method.equals("POST")) {
                String body = new String(bodyBytes, "UTF-8");
                if (body.length() == 0 || body.length() > 65536) { sendJson(out, 400, "{\"error\":\"bad state\"}"); return; }
                tvNow = body;
                sendJson(out, 200, "{\"ok\":true}");
                return;
            }
            if (!method.equals("GET")) { sendJson(out, 405, "{\"error\":\"GET or POST\"}"); return; }
            sendJson(out, 200, tvNow.length() > 0 ? tvNow : "{}", true);
            return;
        }

        if (path.equals("/tvnowcmd")) {
            if (!keyOk) { sendJson(out, 403, "{\"error\":\"key\"}"); return; }
            if (method.equals("POST")) {
                String body = new String(bodyBytes, "UTF-8");
                String cmd = "";
                try { cmd = new JSONObject(body).optString("cmd", ""); } catch (Exception e) { cmd = ""; }
                if (!(cmd.equals("prev") || cmd.equals("toggle") || cmd.equals("next") || cmd.equals("stop"))) {
                    sendJson(out, 400, "{\"error\":\"bad cmd\"}"); return;
                }
                synchronized (tvCmds) {
                    if (tvCmds.size() < 20) tvCmds.add(cmd);
                }
                sendJson(out, 200, "{\"ok\":true}");
                return;
            }
            if (!method.equals("GET")) { sendJson(out, 405, "{\"error\":\"GET or POST\"}"); return; }
            JSONArray arr = new JSONArray();
            synchronized (tvCmds) {
                for (int i = 0; i < tvCmds.size(); i++) arr.put(tvCmds.get(i));
                tvCmds.clear();
            }
            JSONObject res = new JSONObject();
            res.put("cmds", arr);
            sendJson(out, 200, res.toString(), true);
            return;
        }

        if (path.startsWith("/app/")) {
            if (!sock.getInetAddress().isLoopbackAddress()) { sendText(out, 403, "Forbidden", "forbidden"); return; }
            serveAsset(out, path.substring("/app/".length()));
            return;
        }

        if (path.equals("/tv.wgt")) {
            if (wgtFile == null || !wgtFile.exists()) { sendText(out, 404, "Not Found", "wgt missing"); return; }
            byte[] data = readFile(wgtFile);
            Map<String, String> extra = new HashMap<String, String>();
            extra.put("Content-Disposition", "attachment; filename=\"RoomDeck-Music-TV.wgt\"");
            extra.put("Cache-Control", "no-store");
            send(out, 200, "OK", "application/widget", data, extra);
            return;
        }

        if (path.equals("/proxy")) {
            if (!method.equals("POST")) { sendJson(out, 405, "{\"error\":\"POST only\"}"); return; }
            if (!keyOk) { sendJson(out, 403, "{\"error\":\"key\"}"); return; }
            handleProxy(out, new String(bodyBytes, "UTF-8"));
            return;
        }

        if (path.equals("/stream")) {
            if (!keyOk) { sendJson(out, 403, "{\"error\":\"key\"}"); return; }
            handleStream(out, method, headers, params);
            return;
        }

        sendText(out, 404, "Not Found", "not found");
    }

    private void handleProxy(OutputStream out, String bodyText) throws IOException {
        JSONObject res = new JSONObject();
        try {
            JSONObject req = new JSONObject(bodyText);
            String url = req.optString("url", "");
            String m = req.optString("method", "POST").toUpperCase(Locale.US);
            String reqBody = req.optString("body", "");
            JSONObject rheaders = req.optJSONObject("headers");
            if (!isAllowedApiUrl(url)) {
                res.put("status", 0);
                res.put("error", "Adresse nicht erlaubt");
                sendJson(out, 200, res.toString());
                return;
            }
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setInstanceFollowRedirects(true);
            c.setConnectTimeout(15000);
            c.setReadTimeout(25000);
            c.setRequestMethod(m.equals("GET") ? "GET" : "POST");
            c.setRequestProperty("User-Agent", WEB_UA);
            c.setRequestProperty("Accept-Language", "de-DE,de;q=0.9,en;q=0.7");
            if (rheaders != null) {
                Iterator<String> it = rheaders.keys();
                while (it.hasNext()) {
                    String k = it.next();
                    String v = rheaders.optString(k, "");
                    if (k.length() == 0 || v.length() == 0) continue;
                    if (k.equalsIgnoreCase("user-agent")) c.setRequestProperty("User-Agent", v);
                    else {
                        try { c.setRequestProperty(k, v); } catch (Exception e) { /* header not allowed */ }
                    }
                }
            }
            // Signed-in phone: sign YouTube Music requests (also for the TV, which uses this proxy).
            YtAuth.apply(ctx, url, c);
            if (!m.equals("GET") && reqBody.length() > 0) {
                byte[] outBytes = reqBody.getBytes("UTF-8");
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(outBytes.length);
                OutputStream os = c.getOutputStream();
                os.write(outBytes);
                os.close();
            }
            int status = c.getResponseCode();
            InputStream is = status >= 400 ? c.getErrorStream() : c.getInputStream();
            String text = is == null ? "" : readAll(is, MAX_FETCH, true);
            res.put("status", status);
            res.put("body", text);
            c.disconnect();
        } catch (Exception e) {
            try {
                res.put("status", 0);
                res.put("error", e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName());
            } catch (Exception ignored) { /* ignore */ }
        }
        sendJson(out, 200, res.toString());
    }

    private void handleStream(OutputStream out, String method, Map<String, String> headers, Map<String, String> params) throws IOException {
        String u = params.get("u");
        String ua = params.get("ua");
        if (!isAllowedMediaUrl(u)) { sendJson(out, 400, "{\"error\":\"bad media url\"}"); return; }
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(u).openConnection();
            c.setInstanceFollowRedirects(true);
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setRequestMethod("GET");
            c.setRequestProperty("User-Agent", ua != null && ua.length() > 0 ? ua : WEB_UA);
            c.setRequestProperty("Accept", "*/*");
            String range = headers.get("range");
            if (range != null && range.length() > 0) c.setRequestProperty("Range", range);
            int status = c.getResponseCode();
            if (status != 200 && status != 206) {
                InputStream es = c.getErrorStream();
                String err = es == null ? "" : readAll(es, 4096, true);
                sendText(out, 502, "Bad Gateway", "upstream " + status + " " + err);
                return;
            }
            String ct = c.getContentType();
            if (ct == null || ct.length() == 0) ct = "application/octet-stream";
            String clen = c.getHeaderField("Content-Length");
            String crange = c.getHeaderField("Content-Range");
            StringBuilder sb = new StringBuilder();
            sb.append("HTTP/1.1 ").append(status).append(status == 206 ? " Partial Content" : " OK").append("\r\n");
            sb.append("Content-Type: ").append(ct).append("\r\n");
            if (clen != null) sb.append("Content-Length: ").append(clen).append("\r\n");
            if (crange != null) sb.append("Content-Range: ").append(crange).append("\r\n");
            sb.append("Accept-Ranges: bytes\r\n");
            sb.append("Access-Control-Allow-Origin: *\r\n");
            sb.append("Cache-Control: no-store\r\n");
            sb.append("Connection: close\r\n\r\n");
            out.write(sb.toString().getBytes("UTF-8"));
            if (!method.equals("HEAD")) {
                InputStream is = c.getInputStream();
                byte[] buf = new byte[65536];
                int n;
                try {
                    while ((n = is.read(buf)) != -1) {
                        out.write(buf, 0, n);
                    }
                } catch (IOException e) {
                    // client stopped (seek / track change) – normal
                }
                try { is.close(); } catch (IOException e) { /* ignore */ }
                out.flush();
            }
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private void serveAsset(OutputStream out, String rel) throws IOException {
        String path = rel == null || rel.length() == 0 ? "index.html" : rel;
        if (path.indexOf("..") >= 0) { sendText(out, 400, "Bad Request", "bad path"); return; }
        String assetPath = "www/" + path;
        InputStream is;
        try {
            is = assets.open(assetPath);
        } catch (IOException e) {
            sendText(out, 404, "Not Found", "not found");
            return;
        }
        String ct = "application/octet-stream";
        if (path.endsWith(".html")) ct = "text/html; charset=utf-8";
        else if (path.endsWith(".css")) ct = "text/css; charset=utf-8";
        else if (path.endsWith(".js")) ct = "application/javascript; charset=utf-8";
        else if (path.endsWith(".svg")) ct = "image/svg+xml";
        else if (path.endsWith(".png")) ct = "image/png";
        else if (path.endsWith(".json")) ct = "application/json; charset=utf-8";
        byte[] data;
        try {
            data = readBytes(is, 4 * 1024 * 1024, true);
        } catch (Exception e) {
            sendText(out, 500, "Error", "read error");
            return;
        }
        send(out, 200, "OK", ct, data, cacheHeader());
    }

    private static byte[] readBytes(InputStream in, int max, boolean close) throws IOException {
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
            if (close) { try { in.close(); } catch (IOException e) { /* ignore */ } }
        }
        return bos.toByteArray();
    }

    private static Map<String, String> cacheHeader() {
        Map<String, String> m = new HashMap<String, String>();
        m.put("Cache-Control", "no-cache");
        return m;
    }

    private static byte[] readFile(File f) throws IOException {
        FileInputStream fis = new FileInputStream(f);
        try {
            byte[] data = new byte[(int) f.length()];
            int off = 0;
            while (off < data.length) {
                int n = fis.read(data, off, data.length - off);
                if (n < 0) break;
                off += n;
            }
            return data;
        } finally {
            fis.close();
        }
    }

    public static String enc(String s) {
        try { return URLEncoder.encode(s, "UTF-8"); } catch (Exception e) { return ""; }
    }
}
