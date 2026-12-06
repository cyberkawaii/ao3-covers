package io.github.cyberkawaii.ao3covers;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.view.WindowManager;

import androidx.core.app.NotificationManagerCompat;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.concurrent.TimeUnit;

/**
 * Notifiche dei capitoli nuovi ad app chiusa (vedi UpdateWorker).
 * - setList({ enabled, lang, works: [{ id, ch, title }] }): l'elenco delle fanfic non complete da guardare;
 *   con enabled = false il controllo giornaliero si spegne.
 * - permission(): chiede il permesso delle notifiche (Android 13 e successivi).
 * - takeFound(): le fanfic in cui il controllo ha trovato capitoli nuovi (poi l'elenco si svuota).
 * - keepAwake({ on }): lo schermo resta acceso mentre l'app lavora su AO3 (a schermo spento si fermerebbe).
 */
@CapacitorPlugin(name = "Watch", permissions = {
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
})
public class WatchPlugin extends Plugin {
    private static final String WORK = "ao3-watch";

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(UpdateWorker.PREFS, Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void setList(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        String lang = call.getString("lang", "en");
        JSArray list = call.getArray("works");
        try {
            // i capitoli già noti al controllo di prima restano (così non avvisa due volte)
            JSONArray old = new JSONArray(prefs().getString("works", "[]"));
            JSONObject known = new JSONObject();
            for (int i = 0; i < old.length(); i++) known.put(old.getJSONObject(i).getString("id"), old.getJSONObject(i).optInt("ch", 0));
            JSONArray out = new JSONArray();
            for (int i = 0; list != null && i < list.length(); i++) {
                JSONObject w = list.getJSONObject(i);
                JSONObject o = new JSONObject();
                o.put("id", w.getString("id"));
                o.put("title", w.optString("title", ""));
                o.put("ch", Math.max(w.optInt("ch", 0), known.optInt(w.getString("id"), 0)));
                out.put(o);
            }
            prefs().edit().putString("works", out.toString()).putString("lang", lang).apply();
        } catch (Exception e) {
            call.reject("bad list");
            return;
        }
        // un errore qui deve diventare una risposta "non riuscito", mai la chiusura dell'app
        try {
            WorkManager wm = WorkManager.getInstance(getContext());
            if (enabled) {
                UpdateWorker.createChannel(getContext(), lang);
                Constraints c = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).setRequiresBatteryNotLow(true).build();
                PeriodicWorkRequest req = new PeriodicWorkRequest.Builder(UpdateWorker.class, 24, TimeUnit.HOURS)
                        .setConstraints(c).setInitialDelay(3, TimeUnit.HOURS).build();
                wm.enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP, req);
            } else {
                wm.cancelUniqueWork(WORK);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("watch: " + e.getMessage());
        }
    }

    @PluginMethod
    public void takeFound(PluginCall call) {
        JSObject r = new JSObject();
        try {
            r.put("ids", new JSArray(prefs().getString("found", "[]")));
        } catch (Exception e) {
            r.put("ids", new JSArray());
        }
        try { prefs().edit().putString("found", "[]").apply(); } catch (Exception ignored) { }
        call.resolve(r);
    }

    @PluginMethod
    public void keepAwake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        try {
            getActivity().runOnUiThread(() -> {
                try {
                    if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                } catch (Exception ignored) { }
            });
        } catch (Exception ignored) { }
        call.resolve();
    }

    @PluginMethod
    public void permission(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED) {
            answer(call);
            return;
        }
        requestPermissionForAlias("notifications", call, "permissionDone");
    }

    @PermissionCallback
    private void permissionDone(PluginCall call) {
        answer(call);
    }

    private void answer(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
        call.resolve(r);
    }
}
