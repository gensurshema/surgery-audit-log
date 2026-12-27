package io.github.gensurshema.auditlog;

import android.app.Activity;
import android.app.DownloadManager;
import android.database.Cursor;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.Settings;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.File;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Wraps the Surgery audit log web app. The app itself is loaded from the
 * GitHub Pages site (and kept offline by its service worker), so web updates
 * reach the APK without reinstalling. Patient data stays inside this app.
 *
 * Adds what a browser can't do: saving files straight to Downloads, and an
 * automatic backup in Documents/AuditLog that survives uninstalling the app,
 * and updating this app itself from the latest GitHub release.
 */
public class MainActivity extends Activity {
    static final String HOME = "https://gensurshema.github.io/surgery-audit-log/";
    static final String HOST = "gensurshema.github.io";
    static final int PICK = 1;
    static final String OFFLINE =
        "<html><body style='font-family:sans-serif;padding:24px;background:#101418;color:#fff'>"
        + "<h2>Connect to the internet once</h2><p>The app needs internet the first time it opens, "
        + "to set itself up for offline use. Connect and reopen the app.</p></body></html>";

    WebView web;
    ValueCallback<Uri[]> fileCb;
    long backAsked;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().setStatusBarColor(0xFF101418);
        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " AuditLogApp/2");

        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { }
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) v.loadDataWithBaseURL(null, OFFLINE, "text/html", "utf-8", null);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                String type = "*/*";
                for (String a : p.getAcceptTypes()) if (a != null && a.startsWith("image/")) type = "image/*";
                i.setType(type);
                if (p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try {
                    startActivityForResult(Intent.createChooser(i, "Choose file"), PICK);
                } catch (Exception e) {
                    fileCb = null;
                    return false;
                }
                return true;
            }
        });

        if (saved != null) web.restoreState(saved);
        else {
            Intent i = getIntent();
            boolean again = i != null && (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
            web.loadUrl(HOME + (again ? "" : sheetOf(i)));
        }
    }

    /** The numbers in an auditlog://open?sheet=... link, as the web app expects them, or nothing if it is anything else. */
    static String sheetOf(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u == null || !"auditlog".equals(u.getScheme()) || !u.isHierarchical()) return "";
        String s = u.getQueryParameter("sheet");
        return s != null && s.length() < 200000 && s.matches("[A-Za-z0-9_-]{40,}") ? "#sheet=" + s : "";
    }

    /** Opened from a link while already running: the page takes it without reloading, and asks before changing anything. */
    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String h = sheetOf(i), at = web.getUrl();
        if (h.isEmpty()) return;
        if (at != null && at.startsWith(HOME)) web.evaluateJavascript("location.hash='" + h + "'", null);
        else web.loadUrl(HOME + h);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != PICK || fileCb == null) return;
        Uri[] out = null;
        if (res == RESULT_OK && data != null) {
            ClipData c = data.getClipData();
            if (c != null) {
                out = new Uri[c.getItemCount()];
                for (int k = 0; k < out.length; k++) out[k] = c.getItemAt(k).getUri();
            } else if (data.getData() != null) {
                out = new Uri[]{data.getData()};
            }
        }
        fileCb.onReceiveValue(out);
        fileCb = null;
    }

    @Override
    protected void onSaveInstanceState(Bundle b) {
        super.onSaveInstanceState(b);
        web.saveState(b);
    }

    @Override
    public void onBackPressed() {
        /* a press while the page is still answering the last one is ignored, unless the page has stopped answering */
        long now = SystemClock.uptimeMillis();
        if (backAsked != 0) {
            if (now - backAsked > 1500) { backAsked = 0; super.onBackPressed(); }
            return;
        }
        backAsked = now;
        web.evaluateJavascript("(function(){try{return window.AUDIT&&AUDIT.back?!!AUDIT.back():'none'}catch(e){return false}})()", r -> {
            if (backAsked == 0) return;
            backAsked = 0;
            if ("true".equals(r)) return;                             // the page went back one step
            if (!"false".equals(r) && web.canGoBack()) web.goBack();  // not the app's page, or an older copy of it
            else MainActivity.super.onBackPressed();
        });
    }

    Uri write(Uri collection, String folder, String name, String mime, byte[] data) throws Exception {
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, folder);
        Uri u = getContentResolver().insert(collection, v);
        if (u == null) throw new Exception("could not create " + name);
        try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(data); }
        return u;
    }

    /** The crispest effect this phone can make: composed clicks, else its built-in clicks, else timed pulses. */
    static VibrationEffect effect(Vibrator v, String kind, boolean strong) {
        boolean ok = "ok".equals(kind), bad = "bad".equals(kind), tap = "tap".equals(kind);
        if (Build.VERSION.SDK_INT >= 30) {
            final int click = VibrationEffect.Composition.PRIMITIVE_CLICK;
            if (v.areAllPrimitivesSupported(click)) {
                float k = strong ? 1f : 0.55f;
                VibrationEffect.Composition c = VibrationEffect.startComposition();
                if (ok) c.addPrimitive(click, 0.6f * k).addPrimitive(click, k, 90);
                else if (bad) c.addPrimitive(click, k).addPrimitive(click, k, 70).addPrimitive(click, k, 70);
                else c.addPrimitive(click, (tap ? 1f : 0.6f) * k);
                return c.compose();
            }
            if (!ok && !bad && v.areAllEffectsSupported(VibrationEffect.EFFECT_TICK, VibrationEffect.EFFECT_CLICK,
                    VibrationEffect.EFFECT_HEAVY_CLICK) == Vibrator.VIBRATION_EFFECT_SUPPORT_YES) {
                return VibrationEffect.createPredefined(tap
                        ? (strong ? VibrationEffect.EFFECT_HEAVY_CLICK : VibrationEffect.EFFECT_CLICK)
                        : (strong ? VibrationEffect.EFFECT_CLICK : VibrationEffect.EFFECT_TICK));
            }
        }
        /* a simple motor needs about 20 ms before it can be felt at all */
        long n = strong ? 28 : 18;
        int amp = v.hasAmplitudeControl() ? (strong ? 255 : 150) : VibrationEffect.DEFAULT_AMPLITUDE;
        if (ok) return VibrationEffect.createWaveform(new long[]{0, n, 80, n + 12}, new int[]{0, amp, 0, amp}, -1);
        if (bad) return VibrationEffect.createWaveform(new long[]{0, n + 6, 65, n + 6, 65, n + 6}, new int[]{0, amp, 0, amp, 0, amp}, -1);
        return VibrationEffect.createOneShot(tap ? n + 8 : n, amp);
    }

    /** Download the new APK with the system downloader, then open Android's installer. */
    void downloadAndInstall(String url) {
        if (!getPackageManager().canRequestPackageInstalls()) {
            Toast.makeText(this, "Allow \"Install unknown apps\" for Audit log, then tap Update again", Toast.LENGTH_LONG).show();
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
            } catch (Exception e) { }
            return;
        }
        File old = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "update.apk");
        if (old.exists()) old.delete();
        DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
        DownloadManager.Request rq = new DownloadManager.Request(Uri.parse(url));
        rq.setTitle("Audit log update");
        rq.setMimeType("application/vnd.android.package-archive");
        rq.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE);
        rq.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, "update.apk");
        final long id = dm.enqueue(rq);
        Toast.makeText(this, "Downloading the update…", Toast.LENGTH_SHORT).show();
        final Handler h = new Handler(Looper.getMainLooper());
        h.postDelayed(new Runnable() {
            int tries = 0;
            @Override
            public void run() {
                int st = -1;
                try (Cursor c = dm.query(new DownloadManager.Query().setFilterById(id))) {
                    if (c != null && c.moveToFirst()) st = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                } catch (Exception e) { }
                if (st == DownloadManager.STATUS_SUCCESSFUL) {
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    i.setDataAndType(dm.getUriForDownloadedFile(id), "application/vnd.android.package-archive");
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    try { startActivity(i); } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "Could not open the installer", Toast.LENGTH_LONG).show();
                    }
                } else if (st == DownloadManager.STATUS_FAILED || ++tries > 600) {
                    Toast.makeText(MainActivity.this, "The update could not be downloaded. Try again later.", Toast.LENGTH_LONG).show();
                } else {
                    h.postDelayed(this, 1000);
                }
            }
        }, 1000);
    }

    class Bridge {
        /** Kept for a saved copy of the web app from version 4.16. */
        @JavascriptInterface
        public void haptic(String kind) { buzz(kind, true); }

        /**
         * A short touch effect: tick, back, tap, ok or bad. Drives the motor directly instead of performHapticFeedback,
         * which many phones mute or weaken; the app has its own Off / Light / Strong setting. Runs on the bridge's
         * own thread, so a busy screen does not delay it.
         */
        @JavascriptInterface
        public void buzz(String kind, boolean strong) {
            try {
                Vibrator v = Build.VERSION.SDK_INT >= 31
                        ? ((VibratorManager) getSystemService(VIBRATOR_MANAGER_SERVICE)).getDefaultVibrator()
                        : (Vibrator) getSystemService(VIBRATOR_SERVICE);
                if (v == null || !v.hasVibrator()) return;
                VibrationEffect e = effect(v, String.valueOf(kind), strong);
                if (Build.VERSION.SDK_INT >= 33) {
                    v.vibrate(e, new VibrationAttributes.Builder().setUsage(VibrationAttributes.USAGE_MEDIA).build());
                } else {
                    v.vibrate(e, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
                }
            } catch (Exception ex) { /* a phone that refuses: no vibration, and the tap still works */ }
        }

        /** This app's version number (the GitHub release number it was built from). */
        @JavascriptInterface
        public long version() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).getLongVersionCode(); }
            catch (Exception e) { return 0; }
        }

        /** Download and install a newer version of this app. Only GitHub release downloads are accepted. */
        @JavascriptInterface
        public boolean update(String url) {
            if (url == null || !url.startsWith("https://github.com/gensurshema/surgery-audit-log/releases/")) return false;
            runOnUiThread(() -> downloadAndInstall(url));
            return true;
        }

        /** Save a file to Downloads/AuditLog, then offer to send it (e.g. on WhatsApp). */
        @JavascriptInterface
        public boolean saveFile(String name, String base64, String mime) {
            try {
                byte[] d = Base64.decode(base64, Base64.DEFAULT);
                Uri u = write(MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                        Environment.DIRECTORY_DOWNLOADS + "/AuditLog", name, mime, d);
                runOnUiThread(() -> {
                    Toast.makeText(MainActivity.this, "Saved to Downloads/AuditLog", Toast.LENGTH_SHORT).show();
                    Intent sh = new Intent(Intent.ACTION_SEND);
                    sh.setType(mime);
                    sh.putExtra(Intent.EXTRA_STREAM, u);
                    sh.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    try { startActivity(Intent.createChooser(sh, "Send " + name)); } catch (Exception e) { }
                });
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        /** Keep one backup file in Documents/AuditLog, overwritten after each change. */
        @JavascriptInterface
        public boolean autoBackup(String json) {
            try {
                byte[] d = json.getBytes(StandardCharsets.UTF_8);
                SharedPreferences sp = getSharedPreferences("backup", MODE_PRIVATE);
                String old = sp.getString("uri", null);
                if (old != null) {
                    try (OutputStream o = getContentResolver().openOutputStream(Uri.parse(old), "wt")) {
                        o.write(d);
                        return true;
                    } catch (Exception e) { /* file was removed: make a new one */ }
                }
                Uri u = write(MediaStore.Files.getContentUri("external"),
                        Environment.DIRECTORY_DOCUMENTS + "/AuditLog", "audit_autobackup.json", "application/json", d);
                sp.edit().putString("uri", u.toString()).apply();
                return true;
            } catch (Exception e) {
                return false;
            }
        }
    }
}
