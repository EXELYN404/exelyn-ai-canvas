package ai.exelyn.lite;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

/**
 * Minimal WebView shell for the EXELYN AI Lite page.
 *
 * Deliberately tiny: no AndroidX, no image libraries, no bundled JavaScript.
 * The UI is the static /lite.html page, which keeps the process well under the
 * memory footprint of the full Canvas on a 2 GB device.
 */
public class MainActivity extends Activity {
    private static final int FILE_CHOOSER_REQUEST = 1001;

    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;
    private boolean blockHeavyResources = true;
    private String liteHost = "";
    private String backendHost = "";

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.parseColor("#07080B"));
        getWindow().setNavigationBarColor(Color.parseColor("#07080B"));

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#07080B"));
        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#07080B"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setLayoutParams(
                new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT));
        root.addView(webView);
        setContentView(root);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
            webView.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
            settings.setOffscreenPreRaster(false);
        }

        webView.setWebViewClient(
                new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                        return handleUrl(request.getUrl().toString());
                    }

                    @Override
                    @SuppressWarnings("deprecation")
                    public boolean shouldOverrideUrlLoading(WebView view, String url) {
                        return handleUrl(url);
                    }

                    @Override
                    public WebResourceResponse shouldInterceptRequest(
                            WebView view, WebResourceRequest request) {
                        String accept = request.getRequestHeaders().get("Accept");
                        return intercept(request.getUrl().toString(), accept);
                    }

                    @Override
                    @SuppressWarnings("deprecation")
                    public WebResourceResponse shouldInterceptRequest(WebView view, String url) {
                        return intercept(url, null);
                    }
                });

        webView.setWebChromeClient(
                new WebChromeClient() {
                    @Override
                    public boolean onShowFileChooser(
                            WebView view,
                            ValueCallback<Uri[]> callback,
                            FileChooserParams params) {
                        if (fileCallback != null) {
                            fileCallback.onReceiveValue(null);
                        }
                        fileCallback = callback;
                        try {
                            Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                            intent.addCategory(Intent.CATEGORY_OPENABLE);
                            intent.setType("*/*");
                            startActivityForResult(
                                    Intent.createChooser(intent, "Pilih file"),
                                    FILE_CHOOSER_REQUEST);
                            return true;
                        } catch (Exception error) {
                            fileCallback = null;
                            return false;
                        }
                    }
                });

        webView.setDownloadListener(
                (url, userAgent, contentDisposition, mimeType, contentLength) ->
                        openExternal(url));

        loadLitePage();
    }

    private void loadLitePage() {
        JSONObject config = readConfig();
        String liteUrl =
                config.optString("liteUrl", "https://exelyn-ai-cloud.vercel.app/lite.html");
        String backendUrl = config.optString("backendUrl", "");
        String sessionKey = config.optString("sessionKey", "");
        String workingDir = config.optString("workingDir", "");
        blockHeavyResources = config.optBoolean("blockHeavyResources", true);
        liteHost = hostOf(liteUrl);
        backendHost = hostOf(backendUrl);

        StringBuilder url = new StringBuilder(liteUrl);
        char separator = liteUrl.indexOf('?') >= 0 ? '&' : '?';
        if (!backendUrl.isEmpty()) {
            url.append(separator).append("backend=").append(encode(backendUrl));
            separator = '&';
        }
        if (!sessionKey.isEmpty()) {
            url.append(separator).append("key=").append(encode(sessionKey));
            separator = '&';
        }
        if (!workingDir.isEmpty()) {
            url.append(separator).append("dir=").append(encode(workingDir));
        }
        webView.loadUrl(url.toString());
    }

    private JSONObject readConfig() {
        try (InputStream stream = getAssets().open("config.json")) {
            byte[] buffer = new byte[Math.max(stream.available(), 1)];
            int read = stream.read(buffer);
            return new JSONObject(new String(buffer, 0, read, StandardCharsets.UTF_8));
        } catch (Exception error) {
            return new JSONObject();
        }
    }

    private boolean handleUrl(String url) {
        if (url == null) {
            return true;
        }
        Uri uri = Uri.parse(url);
        String scheme = uri.getScheme();
        if ("http".equals(scheme) || "https".equals(scheme)) {
            String host = uri.getHost();
            if (host != null
                    && (host.equals(liteHost) || host.equals(backendHost))) {
                return false;
            }
            openExternal(url);
            return true;
        }
        if ("tg".equals(scheme)
                || "mailto".equals(scheme)
                || "tel".equals(scheme)
                || "intent".equals(scheme)) {
            openExternal(url);
        }
        return true;
    }

    private WebResourceResponse intercept(String url, String accept) {
        if (!blockHeavyResources || url == null) {
            return null;
        }
        String lower = url.toLowerCase();
        if (lower.contains("/favicon") || lower.contains("/android-chrome")) {
            return null;
        }
        String type = accept == null ? "" : accept.toLowerCase();
        boolean heavy =
                type.startsWith("image/")
                        || type.startsWith("font/")
                        || type.startsWith("audio/")
                        || type.startsWith("video/")
                        || lower.endsWith(".png")
                        || lower.endsWith(".jpg")
                        || lower.endsWith(".jpeg")
                        || lower.endsWith(".gif")
                        || lower.endsWith(".webp")
                        || lower.endsWith(".woff")
                        || lower.endsWith(".woff2")
                        || lower.endsWith(".ttf")
                        || lower.endsWith(".mp4");
        if (!heavy) {
            return null;
        }
        return new WebResourceResponse(
                "text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
    }

    private void openExternal(String url) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception error) {
            Toast.makeText(this, "Tidak bisa membuka tautan", Toast.LENGTH_SHORT).show();
        }
    }

    private String hostOf(String url) {
        try {
            String host = Uri.parse(url).getHost();
            return host == null ? "" : host;
        } catch (Exception error) {
            return "";
        }
    }

    private String encode(String value) {
        try {
            return URLEncoder.encode(value, "UTF-8");
        } catch (Exception error) {
            return value;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQUEST) {
            if (fileCallback != null) {
                Uri[] result = null;
                if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                    result = new Uri[] {data.getData()};
                }
                fileCallback.onReceiveValue(result);
                fileCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        webView.evaluateJavascript(
                "window.EXELYN_BACK ? window.EXELYN_BACK() : false",
                value -> {
                    if ("true".equals(value)) return;
                    if (webView != null && webView.canGoBack()) {
                        webView.goBack();
                    } else {
                        MainActivity.super.onBackPressed();
                    }
                });
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
        }
    }

    @Override
    public void onLowMemory() {
        if (webView != null) {
            webView.freeMemory();
        }
        super.onLowMemory();
    }

    @Override
    public void onTrimMemory(int level) {
        if (webView != null && level >= TRIM_MEMORY_MODERATE) {
            webView.freeMemory();
        }
        super.onTrimMemory(level);
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.loadUrl("about:blank");
            webView.stopLoading();
            webView.setWebChromeClient(null);
            webView.setWebViewClient(null);
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
