package io.github.cyberkawaii.ao3covers;

import android.app.Activity;
import android.app.Dialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.view.Gravity;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Accesso ad AO3 dentro l'app.
 * - login(): apre la VERA pagina di accesso di AO3. La password si scrive lì: l'app non la legge e non la salva.
 *   Dopo l'accesso l'app tiene solo il "biglietto" (i cookie di AO3), nella sua memoria privata
 *   (esclusa dal backup di Google, vedi res/xml/backup_rules.xml e data_extraction_rules.xml).
 * - fetch(url): legge una pagina di AO3 con il biglietto. Si usa solo quando serve (fanfic solo per utenti
 *   registrati, le tue liste): le altre richieste dell'app restano senza account.
 * - logout(): cancella il biglietto.
 * Il biglietto non resta mai nei cookie dell'app, così le richieste normali non lo mandano.
 */
@CapacitorPlugin(name = "Ao3Account")
public class Ao3AccountPlugin extends Plugin {
    static final String AO3 = "https://archiveofourown.org";
    private static final String PREFS = "ao3account";
    private final ExecutorService io = Executors.newSingleThreadExecutor();

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        try {
            SharedPreferences p = prefs();
            r.put("loggedIn", !p.getString("cookie", "").isEmpty());
            r.put("username", p.getString("username", ""));
        } catch (Exception e) {
            r.put("loggedIn", false);
            r.put("username", "");
        }
        call.resolve(r);
    }

    @PluginMethod
    public void logout(PluginCall call) {
        try {
            prefs().edit().clear().apply();
            clearAo3Cookies();
        } catch (Exception ignored) { }
        call.resolve();
    }

    @PluginMethod
    public void login(PluginCall call) {
        Activity act = getActivity();
        if (act == null) { call.reject("no activity"); return; }
        act.runOnUiThread(() -> showLogin(act, call));
    }

    private void showLogin(Activity act, PluginCall call) {
        clearAo3Cookies();
        final Dialog d = new Dialog(act, android.R.style.Theme_DeviceDefault_Light_NoActionBar);
        LinearLayout box = new LinearLayout(act);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setBackgroundColor(Color.WHITE);

        LinearLayout bar = new LinearLayout(act);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(0xFF990000);
        int pad = (int) (12 * act.getResources().getDisplayMetrics().density);
        bar.setPadding(pad, pad / 2, pad / 2, pad / 2);
        TextView title = new TextView(act);
        title.setText(call.getString("title", "Log in to AO3"));
        title.setTextColor(Color.WHITE);
        title.setTextSize(16);
        Button cancel = new Button(act);
        cancel.setText(call.getString("cancel", "Cancel"));
        cancel.setOnClickListener(v -> d.dismiss());
        bar.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        bar.addView(cancel);

        final WebView web = new WebView(act);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        final boolean[] done = {false};
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                String host = req.getUrl().getHost();
                // dentro questa finestra si resta su AO3
                return host == null || !(host.equals("archiveofourown.org") || host.endsWith(".archiveofourown.org"));
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                if (done[0] || url == null || url.contains("/users/login") || url.contains("/users/password")) return;
                v.evaluateJavascript("(function(){var a=document.querySelectorAll('#greeting a[href^=\"/users/\"]');"
                        + "for(var i=0;i<a.length;i++){var h=a[i].getAttribute('href');if(/^\\/users\\/[^\\/?]+$/.test(h)&&h!=='/users/login')return h;}return '';})()",
                        value -> {
                            if (done[0]) return;
                            String href = value == null ? "" : value.replace("\"", "");
                            String cookie = CookieManager.getInstance().getCookie(AO3);
                            Matcher m = Pattern.compile("^/users/([^/?]+)$").matcher(href);
                            boolean ok = m.find() || (cookie != null && cookie.contains("user_credentials="));
                            if (!ok || cookie == null || cookie.isEmpty()) return;
                            done[0] = true;
                            String user = m.matches() ? Uri.decode(m.group(1)) : "";
                            prefs().edit().putString("cookie", cookie).putString("username", user).apply();
                            clearAo3Cookies();
                            JSObject r = new JSObject();
                            r.put("username", user);
                            call.resolve(r);
                            d.dismiss();
                        });
            }
        });
        box.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        box.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        // spazio per la barra di stato e la barra dei gesti
        ViewCompat.setOnApplyWindowInsetsListener(box, (v, insets) -> {
            Insets i = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        d.setContentView(box);
        d.setOnDismissListener(x -> {
            web.stopLoading();
            web.destroy();
            if (!done[0]) {
                clearAo3Cookies();
                call.reject("cancelled");
            }
        });
        d.show();
        if (d.getWindow() != null) d.getWindow().setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        web.loadUrl(AO3 + "/users/login");
    }

    /** Pagina di AO3 letta con il biglietto. Risponde { status, data, url }; status 401 = AO3 ha chiuso l'accesso. */
    @PluginMethod
    public void fetch(PluginCall call) {
        final String start = call.getString("url", "");
        if (!start.startsWith(AO3 + "/")) { call.reject("only AO3"); return; }
        if (prefs().getString("cookie", "").isEmpty()) { call.reject("login"); return; }
        String uaTmp;
        try { uaTmp = WebSettings.getDefaultUserAgent(getContext()); } catch (Exception e) { uaTmp = "Mozilla/5.0"; }
        final String ua = uaTmp;
        io.execute(() -> {
            String url = start;
            try {
                for (int hop = 0; hop < 6; hop++) {
                    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                    try {
                        c.setConnectTimeout(20000);
                        c.setReadTimeout(30000);
                        c.setInstanceFollowRedirects(false);
                        c.setRequestProperty("Cookie", prefs().getString("cookie", ""));
                        c.setRequestProperty("Accept", "text/html,application/xhtml+xml");
                        c.setRequestProperty("Accept-Language", "en");
                        c.setRequestProperty("User-Agent", ua);
                        int code = c.getResponseCode();
                        mergeCookies(c.getHeaderFields());
                        clearAo3Cookies();
                        if (code >= 300 && code < 400 && c.getHeaderField("Location") != null) {
                            url = new URL(new URL(url), c.getHeaderField("Location")).toString();
                            if (url.contains("/users/login")) { resolve(call, 401, "", url, null); return; }
                            if (!url.startsWith(AO3 + "/")) { call.reject("left AO3"); return; }
                            continue;
                        }
                        InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
                        resolve(call, code, in == null ? "" : read(in), url, c.getHeaderFields());
                        return;
                    } finally {
                        c.disconnect();
                    }
                }
                call.reject("too many redirects");
            } catch (Exception e) {
                clearAo3Cookies();
                call.reject(e.getMessage() != null ? e.getMessage() : "network");
            }
        });
    }

    private void resolve(PluginCall call, int status, String data, String url, Map<String, List<String>> headers) {
        JSObject r = new JSObject();
        r.put("status", status);
        r.put("data", data);
        r.put("url", url);
        if (headers != null) {
            JSObject h = new JSObject();
            for (Map.Entry<String, List<String>> e : headers.entrySet()) {
                if (e.getKey() != null && e.getValue() != null && !e.getValue().isEmpty()) {
                    h.put(e.getKey(), e.getValue().get(0));
                }
            }
            r.put("headers", h);
        }
        call.resolve(r);
    }

    private static String read(InputStream in) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[32 * 1024];
        int n;
        while ((n = in.read(buf)) != -1) out.write(buf, 0, n);
        in.close();
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    /** AO3 rinnova il biglietto ogni tanto: si tiene la versione nuova. */
    private void mergeCookies(Map<String, List<String>> headers) {
        if (headers == null) return;
        Map<String, String> jar = new LinkedHashMap<>();
        for (String part : prefs().getString("cookie", "").split(";")) {
            int eq = part.indexOf('=');
            if (eq > 0) jar.put(part.substring(0, eq).trim(), part.substring(eq + 1).trim());
        }
        boolean changed = false;
        for (Map.Entry<String, List<String>> h : headers.entrySet()) {
            if (h.getKey() == null || !h.getKey().equalsIgnoreCase("Set-Cookie")) continue;
            for (String sc : h.getValue()) {
                String first = sc.split(";", 2)[0];
                int eq = first.indexOf('=');
                if (eq <= 0) continue;
                String name = first.substring(0, eq).trim(), value = first.substring(eq + 1).trim();
                String low = sc.toLowerCase();
                if (value.isEmpty() || low.contains("max-age=0") || low.contains("expires=thu, 01 jan 1970")) jar.remove(name);
                else jar.put(name, value);
                changed = true;
            }
        }
        if (!changed) return;
        StringBuilder sb = new StringBuilder();
        for (Map.Entry<String, String> e : jar.entrySet()) {
            if (sb.length() > 0) sb.append("; ");
            sb.append(e.getKey()).append('=').append(e.getValue());
        }
        prefs().edit().putString("cookie", sb.toString()).apply();
    }

    /** Toglie i cookie di AO3 da quelli dell'app (che le richieste normali manderebbero). */
    static void clearAo3Cookies() {
        CookieManager cm = CookieManager.getInstance();
        String all = cm.getCookie(AO3);
        if (all == null) return;
        for (String part : all.split(";")) {
            int eq = part.indexOf('=');
            if (eq <= 0) continue;
            String name = part.substring(0, eq).trim();
            cm.setCookie(AO3, name + "=; Max-Age=0; Path=/");
            cm.setCookie(AO3, name + "=; Max-Age=0; Path=/; Domain=.archiveofourown.org");
            cm.setCookie(AO3, name + "=; Max-Age=0; Path=/; Domain=archiveofourown.org");
        }
        cm.flush();
    }
}
