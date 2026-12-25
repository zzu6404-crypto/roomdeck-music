package de.roomdeck.music;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.wifi.WifiManager;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;

import org.json.JSONObject;

/**
 * RoomDeck Music 1.4.0 – makes the app behave like a real music app while it plays.
 *
 * The audio element lives in the WebView (same-origin /stream proxy). This foreground service keeps
 * the process alive while the screen is off or the app is in the background:
 *  - foreground notification with prev / play-pause / next / stop (media style)
 *  - MediaSession: lock screen and headset controls, now-playing metadata
 *  - partial wake lock + Wi-Fi lock while playing, audio focus (pauses on calls / other players)
 *  - keeps the RoomDeck TV link alive: JS reports the audio position here (Bridge.playback); every
 *    300 ms the service extrapolates it (respecting the playback rate) and writes a fresh /tvnow
 *    snapshot, even when WebView timers are throttled. Remote commands from the TV are polled and
 *    handed to the page (window.__rdMediaCmd).
 *
 * When no track is loaded any more (stop, end of queue, error) the service shuts down and the TV
 * widgets disappear. While paused it stays for 30 minutes so play can be resumed from TV/notification.
 */
public class PlaybackService extends Service {
    private static final String CHANNEL_ID = "rdm_playback";
    private static final int NOTIF_ID = 1042;
    private static final String ACTION_PB = "de.roomdeck.music.PB";
    private static final String ACTION_TV = "de.roomdeck.music.TV";
    private static final String ACTION_CMD = "de.roomdeck.music.CMD";
    private static final String EXTRA_JSON = "json";
    private static final String EXTRA_CMD = "cmd";
    private static final long PAUSED_KEEP_MS = 30L * 60000L;

    private static volatile PlaybackService inst;

    private final Object lock = new Object();
    private boolean active;
    private boolean playing;
    private long basePosMs;
    private long baseAt;
    private float rate = 1f;
    private long durMs;
    private String title = "";
    private String sub = "";
    private boolean foreground;
    private String lastNotifKey = "";
    private boolean focusHeld;
    private AudioFocusRequest focusRequest;

    private PowerManager.WakeLock wakeLock;
    private WifiManager.WifiLock wifiLock;
    private AudioManager audioManager;
    private NotificationManager nm;
    private MediaSession session;
    private HandlerThread loopThread;
    private Handler loop;

    private final Runnable ticker = new Runnable() {
        @Override public void run() {
            boolean act, pl;
            long since;
            synchronized (lock) { act = active; pl = playing; since = baseAt; }
            if (act && !pl && SystemClock.elapsedRealtime() - since > PAUSED_KEEP_MS) {
                shutdown();
                return;
            }
            try { pushTv(); } catch (Exception e) { /* keep looping */ }
            try { pollCmds(); } catch (Exception e2) { /* keep looping */ }
            if (loop != null) loop.postDelayed(this, 300);
        }
    };

    /** True while a track is loaded (playing or paused). */
    public static boolean isActive() {
        PlaybackService s = inst;
        if (s == null) return false;
        synchronized (s.lock) { return s.active; }
    }

    /** JS → native: live audio state {active, playing, pos, dur, rate, title, sub}. */
    public static void pushPlayback(Context ctx, String json) {
        if (json == null) return;
        PlaybackService s = inst;
        if (s != null) { s.applyPlayback(json); return; }
        try {
            Intent i = new Intent(ctx, PlaybackService.class).setAction(ACTION_PB).putExtra(EXTRA_JSON, json);
            ctx.startForegroundService(i);
        } catch (Exception e) { /* ignore */ }
    }

    /** JS → native: static now-playing snapshot (item, lyrics). Stored for the next /tvnow push. */
    public static void pushTv(String json) {
        if (json == null) return;
        PlaybackService s = inst;
        if (s != null) {
            MusicServer srv = MusicServer.getShared();
            if (srv != null) srv.setTvNow(json);
        }
    }

    /** Activity is going away: stop playback bookkeeping and the notification. */
    public static void stop(Context ctx) {
        PlaybackService s = inst;
        if (s != null) s.shutdown();
        else {
            try { ctx.stopService(new Intent(ctx, PlaybackService.class)); } catch (Exception e) { /* ignore */ }
        }
    }

    @Override public void onCreate() {
        super.onCreate();
        inst = this;
        nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        try {
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Wiedergabe", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("RoomDeck Music läuft im Hintergrund");
            ch.setShowBadge(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            ch.enableVibration(false);
            ch.setSound(null, null);
            nm.createNotificationChannel(ch);
        } catch (Exception e) { /* ignore */ }

        audioManager = (AudioManager) getSystemService(AUDIO_SERVICE);
        try {
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "RoomDeckMusic:playback");
            wakeLock.setReferenceCounted(false);
        } catch (Exception e) { wakeLock = null; }
        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
            if (wm != null) {
                wifiLock = wm.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "RoomDeckMusic:stream");
                wifiLock.setReferenceCounted(false);
            }
        } catch (Exception e) { wifiLock = null; }

        try {
            session = new MediaSession(this, "RoomDeckMusic");
            session.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
            session.setCallback(new MediaSession.Callback() {
                @Override public void onPlay() { MainActivity.dispatchMediaCmd("play"); }
                @Override public void onPause() { MainActivity.dispatchMediaCmd("pause"); }
                @Override public void onStop() { MainActivity.dispatchMediaCmd("stop"); }
                @Override public void onSkipToNext() { MainActivity.dispatchMediaCmd("next"); }
                @Override public void onSkipToPrevious() { MainActivity.dispatchMediaCmd("prev"); }
            });
        } catch (Exception e) { session = null; }

        loopThread = new HandlerThread("rdm-playback");
        loopThread.start();
        loop = new Handler(loopThread.getLooper());
        loop.postDelayed(ticker, 300);
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_CMD.equals(action)) {
            String cmd = intent.getStringExtra(EXTRA_CMD);
            if (cmd != null) MainActivity.dispatchMediaCmd(cmd);
            return START_NOT_STICKY;
        }
        if (intent != null && ACTION_TV.equals(action)) {
            String json = intent.getStringExtra(EXTRA_JSON);
            MusicServer srv = MusicServer.getShared();
            if (srv != null && json != null) srv.setTvNow(json);
            return START_NOT_STICKY;
        }
        /* Started through startForegroundService: call startForeground in time, then apply the state. */
        if (!foreground) {
            try { startForeground(NOTIF_ID, buildNotification()); foreground = true; } catch (Exception e) { /* ignore */ }
        }
        String json = intent == null ? null : intent.getStringExtra(EXTRA_JSON);
        if (json != null) applyPlayback(json);
        else if (!isActive()) shutdown();
        return START_NOT_STICKY;
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public void onDestroy() {
        try { if (loop != null) loop.removeCallbacksAndMessages(null); } catch (Exception e) { /* ignore */ }
        try { if (loopThread != null) loopThread.quitSafely(); } catch (Exception e2) { /* ignore */ }
        releaseLocks();
        abandonFocus();
        try {
            if (session != null) {
                session.setActive(false);
                session.release();
            }
        } catch (Exception e3) { /* ignore */ }
        foreground = false;
        if (inst == this) inst = null;
        super.onDestroy();
    }

    private void applyPlayback(String json) {
        synchronized (lock) {
            try {
                JSONObject o = new JSONObject(json);
                boolean act = o.optBoolean("active", false);
                boolean pl = o.optBoolean("playing", false) && act;
                double pos = o.optDouble("pos", 0);
                if (Double.isNaN(pos) || pos < 0) pos = 0;
                double dur = o.optDouble("dur", 0);
                if (Double.isNaN(dur) || dur < 0) dur = 0;
                float rt = (float) o.optDouble("rate", 1);
                if (Float.isNaN(rt) || rt < 0.25f || rt > 4f) rt = 1f;
                active = act;
                playing = pl;
                rate = rt;
                basePosMs = (long) (pos * 1000.0);
                baseAt = SystemClock.elapsedRealtime();
                durMs = (long) (dur * 1000.0);
                title = o.optString("title", "");
                sub = o.optString("sub", "");
            } catch (Exception e) { return; }
        }
        if (!isActiveNow()) { shutdown(); return; }
        if (!foreground) {
            try { startForeground(NOTIF_ID, buildNotification()); foreground = true; } catch (Exception e) { /* ignore */ }
        }
        acquireLocks(isPlayingNow());
        if (isPlayingNow()) requestFocus(); else abandonFocus();
        updateSessionAndNotification();
    }

    private boolean isActiveNow() { synchronized (lock) { return active; } }
    private boolean isPlayingNow() { synchronized (lock) { return playing; } }

    private long currentPosMs() {
        synchronized (lock) {
            if (!active) return 0;
            long p = basePosMs;
            if (playing) {
                long dt = SystemClock.elapsedRealtime() - baseAt;
                if (dt > 0) p += (long) ((double) dt * rate);
            }
            if (p < 0) p = 0;
            if (durMs > 0 && p > durMs) p = durMs;
            return p;
        }
    }

    private void acquireLocks(boolean on) {
        try {
            if (wakeLock != null) {
                if (on && !wakeLock.isHeld()) wakeLock.acquire();
                else if (!on && wakeLock.isHeld()) wakeLock.release();
            }
        } catch (Exception e) { /* ignore */ }
        try {
            if (wifiLock != null) {
                if (on && !wifiLock.isHeld()) wifiLock.acquire();
                else if (!on && wifiLock.isHeld()) wifiLock.release();
            }
        } catch (Exception e2) { /* ignore */ }
    }

    private void releaseLocks() {
        try { if (wakeLock != null && wakeLock.isHeld()) wakeLock.release(); } catch (Exception e) { /* ignore */ }
        try { if (wifiLock != null && wifiLock.isHeld()) wifiLock.release(); } catch (Exception e2) { /* ignore */ }
    }

    private void requestFocus() {
        if (focusHeld || audioManager == null) return;
        try {
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build();
            focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(attrs)
                .setOnAudioFocusChangeListener(new AudioManager.OnAudioFocusChangeListener() {
                    @Override public void onAudioFocusChange(int change) {
                        if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
                            MainActivity.dispatchMediaCmd("pause");
                        }
                    }
                })
                .build();
            focusHeld = audioManager.requestAudioFocus(focusRequest) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        } catch (Exception e) { focusHeld = false; }
    }

    private void abandonFocus() {
        if (!focusHeld || audioManager == null) return;
        try { if (focusRequest != null) audioManager.abandonAudioFocusRequest(focusRequest); } catch (Exception e) { /* ignore */ }
        focusHeld = false;
        focusRequest = null;
    }

    private void updateSessionAndNotification() {
        if (session == null) return;
        String t, s;
        boolean pl;
        long d;
        synchronized (lock) { t = title; s = sub; pl = playing; d = durMs; }
        try {
            MediaMetadata.Builder md = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, t.length() > 0 ? t : "RoomDeck Music")
                .putString(MediaMetadata.METADATA_KEY_ARTIST, s)
                .putLong(MediaMetadata.METADATA_KEY_DURATION, d);
            session.setMetadata(md.build());
            long actions = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
                | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_STOP;
            PlaybackState st = new PlaybackState.Builder()
                .setActions(actions)
                .setState(pl ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, currentPosMs(), pl ? rate : 0f, SystemClock.elapsedRealtime())
                .build();
            session.setPlaybackState(st);
            session.setActive(true);
        } catch (Exception e) { /* ignore */ }
        String key = pl + "|" + t + "|" + s + "|" + d;
        if (!key.equals(lastNotifKey)) {
            lastNotifKey = key;
            if (foreground) {
                try { nm.notify(NOTIF_ID, buildNotification()); } catch (Exception e2) { /* ignore */ }
            }
        }
    }

    private PendingIntent cmdIntent(String cmd, int req) {
        Intent i = new Intent(this, PlaybackService.class).setAction(ACTION_CMD).putExtra(EXTRA_CMD, cmd);
        return PendingIntent.getService(this, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification buildNotification() {
        String t, s;
        boolean pl;
        synchronized (lock) { t = title; s = sub; pl = playing; }
        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = new Notification.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(t.length() > 0 ? t : "RoomDeck Music")
            .setContentText(s)
            .setContentIntent(pi)
            .setOngoing(pl)
            .setShowWhen(false)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .addAction(android.R.drawable.ic_media_previous, "Zurück", cmdIntent("prev", 1))
            .addAction(pl ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play, pl ? "Pause" : "Abspielen", cmdIntent("toggle", 2))
            .addAction(android.R.drawable.ic_media_next, "Weiter", cmdIntent("next", 3))
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stopp", cmdIntent("stop", 4));
        try {
            if (session != null) {
                b.setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2));
            }
        } catch (Exception e) { /* ignore */ }
        return b.build();
    }

    /** Fresh /tvnow snapshot: the JS snapshot (item, lyrics) + live position/rate/playing from here. */
    private void pushTv() {
        MusicServer srv = MusicServer.getShared();
        if (srv == null) return;
        boolean pl;
        long d;
        float rt;
        synchronized (lock) {
            if (!active) return;
            pl = playing;
            d = durMs;
            rt = rate;
        }
        String snap = srv.getTvNow();
        JSONObject o;
        try { o = (snap != null && snap.length() > 0) ? new JSONObject(snap) : new JSONObject(); } catch (Exception e) { o = new JSONObject(); }
        try {
            o.put("v", 1);
            o.put("ts", System.currentTimeMillis());
            o.put("active", true);
            o.put("playing", pl);
            o.put("pos", Math.round(currentPosMs()) / 1000.0);
            o.put("dur", Math.round(d) / 1000.0);
            o.put("rate", (double) rt);
        } catch (Exception e2) { return; }
        srv.setTvNow(o.toString());
    }

    private void pollCmds() {
        MusicServer srv = MusicServer.getShared();
        if (srv == null) return;
        String c;
        int guard = 0;
        while (guard++ < 8 && (c = srv.takeTvCmd()) != null) {
            if (c.equals("prev") || c.equals("toggle") || c.equals("next") || c.equals("stop")) MainActivity.dispatchMediaCmd(c);
        }
    }

    private void shutdown() {
        synchronized (lock) { active = false; playing = false; }
        abandonFocus();
        releaseLocks();
        try {
            if (session != null) {
                session.setPlaybackState(new PlaybackState.Builder().setState(PlaybackState.STATE_NONE, 0, 0f).build());
                session.setActive(false);
            }
        } catch (Exception e) { /* ignore */ }
        boolean wasFg = foreground;
        foreground = false;
        lastNotifKey = "";
        if (inst == this) inst = null;
        try { if (wasFg) stopForeground(Service.STOP_FOREGROUND_REMOVE); } catch (Exception e2) { /* ignore */ }
        stopSelf();
    }
}
