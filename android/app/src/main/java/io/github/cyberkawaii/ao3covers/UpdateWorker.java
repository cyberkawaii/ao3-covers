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
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Una volta al giorno, con l'app chiusa: guarda su AO3 le fanfic non complete della libreria
 * (l'elenco lo prepara l'app, vedi WatchPlugin) e, se hanno capitoli nuovi, manda una notifica.
 * Va piano (una pagina ogni 5 secondi), senza account, e si ferma se AO3 chiede di rallentare.
 * I dati veri della libreria li aggiorna l'app quando la riapri.
 */
public class UpdateWorker extends Worker {
    static final String PREFS = "ao3watch";
    static final String CHANNEL = "ao3-updates";
    private static final int MAX_PER_RUN = 60;

    public UpdateWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            JSONArray works = new JSONArray(p.getString("works", "[]"));
            int start = p.getInt("next", 0);
            List<String> titles = new ArrayList<>();
            JSONArray found = new JSONArray(p.getString("found", "[]"));
            int n = Math.min(works.length(), MAX_PER_RUN);
            Pattern ch = Pattern.compile("<dd class=\"chapters\">\\s*(\\d+)\\s*/");
            for (int k = 0; k < n; k++) {
                if (isStopped()) break;
                int idx = (start + k) % works.length();
                JSONObject w = works.getJSONObject(idx);
                int code = 0;
                String html = "";
                HttpURLConnection c = null;
                try {
                    c = (HttpURLConnection) new URL(Ao3AccountPlugin.AO3 + "/works/" + w.getString("id") + "?view_adult=true").openConnection();
                    c.setConnectTimeout(20000);
                    c.setReadTimeout(30000);
                    c.setRequestProperty("Accept", "text/html");
                    c.setRequestProperty("Accept-Language", "en");
                    code = c.getResponseCode();
                    if (code == 200) html = read(c.getInputStream());
                } catch (Exception ignored) {
                } finally {
                    if (c != null) c.disconnect();
                }
                if (code == 429) break;   // AO3 chiede di rallentare: si riprova domani
                Matcher m = ch.matcher(html);
                if (m.find()) {
                    int now = Integer.parseInt(m.group(1));
                    if (now > w.optInt("ch", 0)) {
                        w.put("ch", now);
                        titles.add(w.optString("title", ""));
                        found.put(w.getString("id"));
                    }
                }
                if (k < n - 1) Thread.sleep(5000);
            }
            p.edit().putString("works", works.toString()).putString("found", found.toString())
                    .putInt("next", works.length() == 0 ? 0 : (start + n) % works.length()).apply();
            if (!titles.isEmpty()) notify(ctx, titles, p.getString("lang", "en"));
        } catch (InterruptedException e) {
            return Result.success();
        } catch (Exception e) {
            return Result.success();
        }
        return Result.success();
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
