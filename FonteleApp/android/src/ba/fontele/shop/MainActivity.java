package ba.fontele.shop;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Aplikacija prikazuje isti interfejs kao web verzija (assets/www) i sama čita
 * stranice sa fontele.ba preko /fontele/*, pa joj ne treba poseban server.
 */
public class MainActivity extends Activity {

    private static final String HOST = "appassets.androidplatform.net";
    private static final String SHOP = "https://fontele.ba";
    private static final Pattern ALLOWED_PATH =
            Pattern.compile("^(shop(/[a-z0-9-]+){0,2}|pretraga|proizvod/[a-z0-9-]+/\\d+)$");
    private static final Set<String> ALLOWED_QUERY =
            new HashSet<String>(Arrays.asList("keywords", "sort", "sort_order", "page"));

    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " FonteleApp/1.0");
        web.setWebViewClient(new Client());
        setContentView(web);
        if (state == null || web.restoreState(state) == null) {
            web.loadUrl("https://" + HOST + "/");
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (!HOST.equals(u.getHost())) return null; // slike sa fontele.ba idu direktno
            String path = u.getPath() == null ? "/" : u.getPath();
            if (path.startsWith("/fontele/")) return proxy(path.substring("/fontele/".length()), u);
            return asset(path);
        }

        @Override
        @SuppressWarnings("deprecation")
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            Uri u = Uri.parse(url);
            if (HOST.equals(u.getHost())) return false;
            String scheme = u.getScheme() == null ? "" : u.getScheme();
            Intent i;
            if (scheme.equals("mailto")) i = new Intent(Intent.ACTION_SENDTO, u);
            else if (scheme.equals("tel")) i = new Intent(Intent.ACTION_DIAL, u);
            else i = new Intent(Intent.ACTION_VIEW, u);
            try {
                startActivity(i);
            } catch (ActivityNotFoundException ignored) {
                // nema aplikacije za ovaj link
            }
            return true;
        }
    }

    /** Dohvata dozvoljenu stranicu sa fontele.ba (poziva se van glavne niti). */
    private WebResourceResponse proxy(String path, Uri u) {
        if (!ALLOWED_PATH.matcher(path).matches()) return text(400, "Bad Request", "Nedozvoljen zahtjev");
        StringBuilder qs = new StringBuilder();
        for (String key : u.getQueryParameterNames()) {
            String value = u.getQueryParameter(key);
            if (!ALLOWED_QUERY.contains(key) || value == null || value.length() > 100) {
                return text(400, "Bad Request", "Nedozvoljen zahtjev");
            }
            qs.append(qs.length() == 0 ? '?' : '&').append(key).append('=').append(Uri.encode(value));
        }
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(SHOP + "/" + path + qs).openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(20000);
            c.setRequestProperty("User-Agent", "FonteleApp/1.0 (Android)");
            c.setRequestProperty("Accept", "text/html");
            int code = c.getResponseCode();
            if (code == 200) return response("text/html", 200, "OK", c.getInputStream());
            c.disconnect();
            return code == 404 ? text(404, "Not Found", "") : text(502, "Bad Gateway", "");
        } catch (IOException e) {
            return text(502, "Bad Gateway", "");
        }
    }

    /** Fajlovi aplikacije iz assets/www. */
    private WebResourceResponse asset(String path) {
        String p = path.replaceFirst("^/+", "");
        if (p.isEmpty()) p = "index.html";
        if (p.contains("..")) return text(404, "Not Found", "");
        try {
            InputStream in = getAssets().open("www/" + p);
            return response(mime(p), 200, "OK", in);
        } catch (IOException e) {
            return text(404, "Not Found", "");
        }
    }

    private static String mime(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".webmanifest") || p.endsWith(".json")) return "application/json";
        return "application/octet-stream";
    }

    private static WebResourceResponse response(String mime, int code, String reason, InputStream in) {
        Map<String, String> headers = new HashMap<String, String>();
        headers.put("Cache-Control", "no-cache");
        return new WebResourceResponse(mime, "utf-8", code, reason, headers, in);
    }

    private static WebResourceResponse text(int code, String reason, String body) {
        try {
            return response("text/plain", code, reason, new ByteArrayInputStream(body.getBytes("UTF-8")));
        } catch (IOException e) {
            return null;
        }
    }
}
