package io.github.cyberkawaii.ao3covers;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Una volta al giorno, con l'app chiusa: guarda su AO3 le fanfic non complete della libreria
 * (l'elenco lo prepara l'app, vedi WatchPlugin) e, se hanno capitoli nuovi, manda una notifica.
 * Chiede ad AO3 20 fanfic per pagina tramite la ricerca (una pagina ogni 6 secondi), senza account,
 * e si ferma se AO3 chiede di rallentare. Se si ferma a metà, riparte da dove era rimasta.
 * I dati veri della libreria li aggiorna l'app quando la riapri.
 */
public class UpdateWorker extends Worker {
    static final String PREFS = "ao3watch";
    static final String CHANNEL = "ao3-updates";
    private static final int BATCH = 20;
    private static final int MAX_PER_RUN = 100;
    private static final int MAX_SINGLE_FALLBACK = 20;
    private static final long PACE_MS = 6000;

    private static final Pattern SEARCH_OK = Pattern.compile("\\d+\\s*Found|No results found");
    private static final Pattern BLURB_SPLIT = Pattern.compile("(?=<li\\b[^>]*class=\"[^\"]*\\bwork\\s+blurb\\b)");
    private static final Pattern BLURB_ID = Pattern.compile("<h4[^>]*class=\"heading\"[^>]*>.*?href=\"[^\"]*?/works/(\\d+)\"", Pattern.DOTALL);
    private static final Pattern CHAPTERS = Pattern.compile("<dd[^>]*class=\"chapters\"[^>]*>(?:\\s*<a[^>]*>)?\\s*(\\d+)");

    public UpdateWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray works = null;
        JSONArray found = null;
        Set<String> foundSet = new HashSet<>();
        List<String> titles = new ArrayList<>();
        int start = p.getInt("next", 0);
        int checked = 0;
        try {
            works = new JSONArray(p.getString("works", "[]"));
            found = new JSONArray(p.getString("found", "[]"));
            for (int i = 0; i < found.length(); i++) {
                String id = found.optString(i, "");
                if (!id.isEmpty()) foundSet.add(id);
            }
            if (works.length() == 0) return Result.success();
            if (start < 0 || start >= works.length()) start = 0;

            int limit = Math.min(works.length(), MAX_PER_RUN);
            boolean useSearch = true;
            while (checked < limit && !isStopped()) {
                int step = useSearch ? Math.min(BATCH, limit - checked) : 1;
                List<JSONObject> batch = new ArrayList<>(step);
                for (int j = 0; j < step; j++) {
                    batch.add(works.getJSONObject((start + checked + j) % works.length()));
                }
                if (useSearch) {
                    StringBuilder q = new StringBuilder("id:(");
                    for (int j = 0; j < batch.size(); j++) {
                        if (j > 0) q.append(" OR ");
                        q.append(batch.get(j).getString("id"));
                    }
                    q.append(')');
                    String url = Ao3AccountPlugin.AO3 + "/works/search?work_search%5Bquery%5D="
                            + URLEncoder.encode(q.toString(), "UTF-8").replace("+", "%20");
                    FetchRes r = fetch(url);
                    if (r.code == 429) break;   // AO3 chiede di rallentare: si riprova domani da qui
                    if (r.code == 200 && SEARCH_OK.matcher(r.html).find()) {
                        Map<String, Integer> seen = parseSearchChapters(r.html);
                        for (JSONObject w : batch) {
                            Integer now = seen.get(w.getString("id"));
                            if (now != null) recordIfNewer(w, now, titles, found, foundSet);
                        }
                        checked += batch.size();
                    } else if (r.code == 0) {
                        break;   // rete assente o errore di connessione: si riprova domani
                    } else {
                        // la ricerca di AO3 non risponde: si prova una fanfic alla volta (pochi tentativi)
                        useSearch = false;
                        limit = Math.min(limit, checked + MAX_SINGLE_FALLBACK);
                        continue;
                    }
                } else {
                    JSONObject w = batch.get(0);
                    FetchRes r = fetch(Ao3AccountPlugin.AO3 + "/works/" + w.getString("id") + "?view_adult=true");
                    if (r.code == 429 || r.code == 0) break;
                    if (r.code == 200) {
                        Matcher m = CHAPTERS.matcher(r.html);
                        if (m.find()) recordIfNewer(w, Integer.parseInt(m.group(1)), titles, found, foundSet);
                    }
                    checked += 1;
                }
                if (checked < limit && !isStopped()) Thread.sleep(PACE_MS);
            }
        } catch (InterruptedException ignored) {
            // Android ha fermato il lavoro durante la pausa: salviamo comunque quanto già controllato
        } catch (Exception ignored) {
            // non chiudere mai l'app o bloccare WorkManager
        } finally {
            try {
                if (works != null && found != null) {
                    int next = works.length() == 0 ? 0 : (start + checked) % works.length();
                    p.edit().putString("works", works.toString())
                            .putString("found", found.toString())
                            .putInt("next", next).apply();
                }
                if (!titles.isEmpty()) notify(ctx, titles, p.getString("lang", "en"));
            } catch (Exception ignored) { }
        }
        return Result.success();
    }

    private static void recordIfNewer(JSONObject w, int now, List<String> titles, JSONArray found, Set<String> foundSet) throws Exception {
        if (now > w.optInt("ch", 0)) {
            w.put("ch", now);
            String id = w.getString("id");
            String title = w.optString("title", "");
            titles.add(title.isEmpty() ? "AO3 #" + id : title);
            if (foundSet.add(id)) found.put(id);
        }
    }

    private static Map<String, Integer> parseSearchChapters(String html) {
        Map<String, Integer> out = new HashMap<>();
        String[] parts = BLURB_SPLIT.split(html);
        for (int i = 1; i < parts.length; i++) {
            Matcher idM = BLURB_ID.matcher(parts[i]);
            if (!idM.find()) continue;
            Matcher chM = CHAPTERS.matcher(parts[i]);
            if (chM.find()) {
                try { out.put(idM.group(1), Integer.parseInt(chM.group(1))); } catch (NumberFormatException ignored) { }
            }
        }
        return out;
    }

    private static final class FetchRes {
        final int code;
        final String html;
        FetchRes(int code, String html) { this.code = code; this.html = html; }
    }

    private static FetchRes fetch(String url) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(20000);
            c.setReadTimeout(30000);
            c.setRequestProperty("Accept", "text/html");
            c.setRequestProperty("Accept-Language", "en");
            int code = c.getResponseCode();
            String html = code == 200 ? read(c.getInputStream()) : "";
            return new FetchRes(code, html);
        } catch (Exception ignored) {
            return new FetchRes(0, "");
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private static String read(InputStream in) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[32 * 1024];
        int n;
        while ((n = in.read(buf)) != -1) out.write(buf, 0, n);
        in.close();
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    static void createChannel(Context ctx, String lang) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null) return;
        NotificationChannel chan = new NotificationChannel(CHANNEL,
                "it".equals(lang) ? "Capitoli nuovi" : "New chapters", NotificationManager.IMPORTANCE_DEFAULT);
        nm.createNotificationChannel(chan);
    }

    private static void notify(Context ctx, List<String> titles, String lang) {
        if (!NotificationManagerCompat.from(ctx).areNotificationsEnabled()) return;
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
        createChannel(ctx, lang);
        boolean it = "it".equals(lang);
        String head = titles.size() == 1
                ? (it ? "Capitolo nuovo: " : "New chapter: ") + titles.get(0)
                : (it ? titles.size() + " fanfic hanno capitoli nuovi" : titles.size() + " fics have new chapters");
        StringBuilder body = new StringBuilder();
        for (int i = 0; i < titles.size() && i < 6; i++) { if (i > 0) body.append(", "); body.append(titles.get(i)); }
        if (titles.size() > 6) body.append("…");
        Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        PendingIntent pi = open == null ? null
                : PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_book)
                .setContentTitle(head)
                .setContentText(it ? "Apri AO3 Covers per aggiornare la libreria." : "Open AO3 Covers to update your library.")
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body.toString()))
                .setAutoCancel(true);
        if (pi != null) b.setContentIntent(pi);
        try {
            NotificationManagerCompat.from(ctx).notify(7301, b.build());
        } catch (SecurityException ignored) {
            // permesso delle notifiche tolto
        }
    }
}
