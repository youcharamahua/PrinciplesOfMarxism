package cn.mayuan.notes;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Offline host. Only files packaged with this app can access the JS bridge. */
@SuppressWarnings("deprecation")
public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";
    private static final int OPEN = 41, SAVE = 42, LIMIT = 4 * 1024 * 1024;
    private static final int PAPER = 0xfffaf8f4, NIGHT = 0xff1d1b19;
    private static final String CSP = "default-src 'none'; script-src 'self'; "
            + "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
            + "font-src 'self'; connect-src 'self'; frame-ancestors 'none'; "
            + "base-uri 'none'; form-action 'none'; worker-src 'none'";

    private FrameLayout paper;
    private WebView web;
    private VoiceController voice;
    private Runnable unregisterBack;
    private boolean pageReady;
    private boolean choosing;
    private byte[] pendingExport;
    private String deferredImport;

    @Override protected void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        WebView.setWebContentsDebuggingEnabled(false);
        paper = new FrameLayout(this);
        web = new WebView(this);
        paper.addView(web, new FrameLayout.LayoutParams(-1, -1));
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            paper.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override public WindowInsets onApplyWindowInsets(View view, WindowInsets insets) {
                    // Union takes the largest inset on each edge, never IME + navigation.
                    Insets margin = insets.getInsets(WindowInsets.Type.systemBars()
                            | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                    view.setPadding(margin.left, margin.top, margin.right, margin.bottom);
                    return WindowInsets.CONSUMED;
                }
            });
        }
        // On 26–29 framework decor and adjustResize already reserve these areas.
        setContentView(paper);
        applyColors(getPreferences(MODE_PRIVATE).getBoolean("dark", false));
        if (Build.VERSION.SDK_INT >= 33) unregisterBack = ModernBack.install(this);

        WebSettings settings = web.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setGeolocationEnabled(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setDomStorageEnabled(true);
        settings.setJavaScriptEnabled(true);
        if (Build.VERSION.SDK_INT >= 29) web.setForceDarkAllowed(false);
        if (Build.VERSION.SDK_INT >= 33) settings.setAlgorithmicDarkeningAllowed(false);
        voice = new VoiceController(this, new VoiceController.Listener() {
            @Override public void event(String token, String status, String text) {
                if (!isDestroyed() && !isFinishing()) {
                    web.evaluateJavascript("window.voiceEvent && window.voiceEvent(" + quoted(token)
                            + "," + quoted(status) + "," + quoted(text) + ")", null);
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new LocalClient());
        web.addJavascriptInterface(new Bridge(), "MayuanApp");
        web.loadUrl(HOME);
    }

    private void applyColors(boolean dark) {
        Window window = getWindow();
        int color = dark ? NIGHT : PAPER;
        paper.setBackgroundColor(color);
        web.setBackgroundColor(color);
        if (Build.VERSION.SDK_INT >= 29) {
            window.setNavigationBarContrastEnforced(false);
            window.setStatusBarContrastEnforced(false);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            window.setStatusBarColor(0);
            window.setNavigationBarColor(0);
            WindowInsetsController controller = window.getInsetsController();
            int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (controller != null) controller.setSystemBarsAppearance(dark ? 0 : mask, mask);
        } else {
            window.setStatusBarColor(color);
            window.setNavigationBarColor(color);
            int flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            View decor = window.getDecorView();
            decor.setSystemUiVisibility((decor.getSystemUiVisibility() & ~flags) | (dark ? 0 : flags));
        }
    }

    private static String localPath(Uri uri) {
        if (!"https".equals(uri.getScheme()) || !HOST.equals(uri.getEncodedAuthority())) return null;
        String path = uri.getPath();
        if ("/".equals(path)) return "index.html";
        if (path == null || !path.matches("/[a-zA-Z0-9_][a-zA-Z0-9_./-]*")
                || path.contains("..") || path.contains("//") || path.contains("/.")) return null;
        return path.substring(1);
    }

    private static String contentType(String path) {
        if ("index.html".equals(path)) return "text/html";
        if (path.endsWith(".js")) return "application/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".json")) return "application/json";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "image/jpeg";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".webp")) return "image/webp";
        if (path.endsWith(".woff2")) return "font/woff2";
        if (path.endsWith(".ttf")) return "font/ttf";
        return null;
    }

    private final class LocalClient extends WebViewClient {
        @Override public void onPageStarted(WebView view, String url, Bitmap favicon) {
            pageReady = false;
            voice.pageLeft();
        }

        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !request.isForMainFrame() || !"GET".equals(request.getMethod())
                    || !"index.html".equals(localPath(request.getUrl()));
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            String path = localPath(req.getUrl());
            String type = path == null ? null : contentType(path);
            if (type != null && "GET".equals(req.getMethod())
                    && (!req.isForMainFrame() || "index.html".equals(path))) {
                try {
                    Map<String, String> headers = new HashMap<>();
                    headers.put("Content-Security-Policy", CSP);
                    headers.put("X-Content-Type-Options", "nosniff");
                    headers.put("Cache-Control", "no-store");
                    String encoding = type.startsWith("text/") || type.startsWith("application/")
                            ? "UTF-8" : null;
                    return new WebResourceResponse(type, encoding, 200, "OK", headers, getAssets().open(path));
                } catch (IOException missingAsset) {
                    // Never return null. Even a missing local file cannot trigger a network fallback.
                }
            }
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null,
                    new ByteArrayInputStream(new byte[0]));
        }

        @Override public void onPageFinished(WebView view, String url) {
            pageReady = "index.html".equals(localPath(Uri.parse(url)));
            if (pageReady && deferredImport != null) {
                String backup = deferredImport;
                deferredImport = null;
                deliver(backup);
            }
        }
    }

    public final class Bridge {
        @JavascriptInterface public void startVoice(final String token) {
            runOnUiThread(new Runnable() {
                @Override public void run() { voice.start(token); }
            });
        }

        @JavascriptInterface public void stopVoice(final String token) {
            runOnUiThread(new Runnable() {
                @Override public void run() { voice.stop(token); }
            });
        }

        @JavascriptInterface public void cancelVoice(final String token) {
            runOnUiThread(new Runnable() {
                @Override public void run() { voice.cancel(token); }
            });
        }

        @JavascriptInterface public void setDark(final boolean dark) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (isDestroyed() || isFinishing()) return;
                    applyColors(dark);
                    getPreferences(MODE_PRIVATE).edit().putBoolean("dark", dark).apply();
                }
            });
        }

        @JavascriptInterface public void exportBackup(String json) {
            final byte[] bytes = json == null || json.length() > LIMIT
                    ? null : json.getBytes(StandardCharsets.UTF_8);
            runOnUiThread(new Runnable() {
                @Override public void run() { choose(SAVE, bytes); }
            });
        }

        @JavascriptInterface public void importBackup() {
            runOnUiThread(new Runnable() {
                @Override public void run() { choose(OPEN, null); }
            });
        }
    }

    private void choose(int action, byte[] bytes) {
        if (choosing || isDestroyed() || isFinishing()) return;
        if (action == SAVE && (bytes == null || bytes.length > LIMIT || bytes.length == 0)) {
            notifyUser("备份不能为空，也不能超过 4 MB");
            return;
        }
        Intent picker = new Intent(action == OPEN ? Intent.ACTION_OPEN_DOCUMENT : Intent.ACTION_CREATE_DOCUMENT);
        picker.addCategory(Intent.CATEGORY_OPENABLE);
        picker.putExtra(Intent.EXTRA_LOCAL_ONLY, true);
        if (action == SAVE) {
            String stamp = new SimpleDateFormat("yyyyMMdd-HHmm", Locale.ROOT).format(new Date());
            picker.setType("application/json");
            picker.putExtra(Intent.EXTRA_TITLE, "马原手记-" + stamp + ".json");
        } else {
            picker.setType("*/*");
            picker.putExtra(Intent.EXTRA_MIME_TYPES, new String[] {
                    "application/json", "text/plain", "application/octet-stream"
            });
        }
        pendingExport = bytes;
        choosing = true;
        try {
            startActivityForResult(picker, action);
        } catch (RuntimeException e) {
            choosing = false;
            pendingExport = null;
            notifyUser("无法打开系统文件选择器");
        }
    }

    @Override protected void onActivityResult(final int action, int result, Intent intent) {
        super.onActivityResult(action, result, intent);
        if (action != OPEN && action != SAVE) return;
        final byte[] bytes = pendingExport;
        pendingExport = null;
        choosing = false;
        if (result != RESULT_OK) return;
        final Uri uri = intent == null ? null : intent.getData();
        if (uri == null || !ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())) {
            notifyUser("文件无法访问，请重新选择");
            return;
        }
        if (action == SAVE && bytes == null) {
            notifyUser("导出被系统中断，请重新导出");
            return;
        }
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    if (action == SAVE) {
                        try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                            if (out == null) throw new IOException();
                            out.write(bytes);
                        }
                        notifyUser("学习记录已导出");
                    } else {
                        final String raw = readBackup(uri);
                        runOnUiThread(new Runnable() {
                            @Override public void run() { deliver(raw); }
                        });
                    }
                } catch (CharacterCodingException e) {
                    notifyUser("请选择 UTF-8 编码的 JSON 备份文件");
                } catch (IOException | RuntimeException e) {
                    notifyUser(action == SAVE ? "导出失败，请检查存储空间和保存位置" : "读取失败，请重新选择备份文件");
                }
            }
        }, "MayuanNotesFiles").start();
    }

    private String readBackup(Uri uri) throws IOException {
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            if (in == null) throw new IOException();
            ByteArrayOutputStream data = new ByteArrayOutputStream();
            byte[] block = new byte[16384];
            int size;
            while ((size = in.read(block)) != -1) {
                if (data.size() + size > LIMIT) {
                    notifyUser("备份文件不能超过 4 MB");
                    return null;
                }
                data.write(block, 0, size);
            }
            String text = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(data.toByteArray())).toString();
            return text.startsWith("\uFEFF") ? text.substring(1) : text;
        }
    }

    private static String quoted(String value) {
        return JSONObject.quote(value).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
    }

    private void deliver(String text) {
        if (text == null || isDestroyed() || isFinishing()) return;
        if (!pageReady) {
            deferredImport = text;
            return;
        }
        // Keep the selected file as a quoted string, never as JavaScript source.
        web.evaluateJavascript("(function(s){try{JSON.parse(s)}catch(e){return false}"
                + "if(typeof window.handleBackup!=='function')return false;"
                + "window.handleBackup(s);return true;})(" + quoted(text) + ")", new ValueCallback<String>() {
            @Override public void onReceiveValue(String result) {
                if (!"true".equals(result)) notifyUser("无法识别此文件，请选择马原手记的 JSON 备份");
            }
        });
    }

    private void notifyUser(final String message) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                if (isDestroyed() || isFinishing()) return;
                if (pageReady) {
                    web.evaluateJavascript("window.notifyUser && window.notifyUser(" + quoted(message) + ")", null);
                } else {
                    Toast.makeText(MainActivity.this, message, Toast.LENGTH_SHORT).show();
                }
            }
        });
    }

    @Override public void onBackPressed() {
        if (isDestroyed() || isFinishing()) return;
        web.evaluateJavascript("typeof window.onNativeBack==='function' && window.onNativeBack()===true",
                new ValueCallback<String>() {
                    @Override public void onReceiveValue(String handled) {
                        if (!"true".equals(handled) && !isDestroyed() && !isFinishing()) moveTaskToBack(true);
                    }
                });
    }

    private static final class ModernBack {
        static Runnable install(final MainActivity activity) {
            final OnBackInvokedDispatcher dispatcher = activity.getOnBackInvokedDispatcher();
            final OnBackInvokedCallback callback = new OnBackInvokedCallback() {
                @Override public void onBackInvoked() { activity.onBackPressed(); }
            };
            dispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, callback);
            return new Runnable() {
                @Override public void run() { dispatcher.unregisterOnBackInvokedCallback(callback); }
            };
        }
    }

    @Override protected void onResume() {
        super.onResume();
        web.onResume();
        voice.resume();
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == VoiceController.PERMISSION) {
            voice.permissionResult(results.length != 0 && results[0] == PackageManager.PERMISSION_GRANTED);
        }
    }

    @Override protected void onPause() {
        voice.pause();
        web.onPause();
        super.onPause();
    }

    @Override protected void onStop() {
        voice.releaseModel();
        super.onStop();
    }

    @Override protected void onDestroy() {
        voice.destroy();
        if (unregisterBack != null) unregisterBack.run();
        web.removeJavascriptInterface("MayuanApp");
        paper.removeView(web);
        web.destroy();
        super.onDestroy();
    }
}
