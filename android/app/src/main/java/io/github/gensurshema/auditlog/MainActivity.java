package io.github.gensurshema.auditlog;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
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

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Wraps the Surgery audit log web app. The app itself is loaded from the
 * GitHub Pages site (and kept offline by its service worker), so web updates
 * reach the APK without reinstalling. Patient data stays inside this app.
 *
 * Adds what a browser can't do: saving files straight to Downloads, and an
 * automatic backup in Documents/AuditLog that survives uninstalling the app.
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
        s.setUserAgentString(s.getUserAgentString() + " AuditLogApp/1");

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
        else web.loadUrl(HOME);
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
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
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

    class Bridge {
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
