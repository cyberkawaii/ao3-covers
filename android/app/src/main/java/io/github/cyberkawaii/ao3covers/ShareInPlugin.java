package io.github.cyberkawaii.ao3covers;

import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Base64;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Riceve quello che arriva da "Condividi" (un link di AO3, file HTML/EPUB, foto) o da "Apri con"
 * e lo tiene da parte finché la pagina dell'app non lo chiede con take().
 */
@CapacitorPlugin(name = "ShareIn")
public class ShareInPlugin extends Plugin {
    private static final int MAX_BYTES = 60 * 1024 * 1024;
    private JSObject pending;

    @Override
    public void load() {
        handle(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        handle(intent);
        if (pending != null) notifyListeners("shared", new JSObject(), true);
    }

    @PluginMethod
    public void take(PluginCall call) {
        JSObject out = pending != null ? pending : new JSObject();
        pending = null;
        call.resolve(out);
    }

    @SuppressWarnings("deprecation")
    private void handle(Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        String action = intent.getAction();
        boolean send = Intent.ACTION_SEND.equals(action), multi = Intent.ACTION_SEND_MULTIPLE.equals(action);
        boolean view = Intent.ACTION_VIEW.equals(action);
        if (!send && !multi && !view) return;

        JSObject data = new JSObject();
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        if (text != null) data.put("text", text);

        List<Uri> uris = new ArrayList<>();
        if (send) {
            Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) uris.add(u);
        } else if (multi) {
            ArrayList<Uri> list = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (list != null) uris.addAll(list);
        } else if (intent.getData() != null) {
            Uri u = intent.getData();
            if ("http".equals(u.getScheme()) || "https".equals(u.getScheme())) data.put("text", u.toString());
            else uris.add(u);
        }
        JSArray files = new JSArray();
        for (Uri u : uris) {
            JSObject f = readUri(u);
            if (f != null) files.put(f);
        }
        data.put("files", files);
        pending = data;
        // così, se l'app si ricarica, lo stesso file non arriva due volte
        getActivity().setIntent(new Intent());
    }

    private JSObject readUri(Uri uri) {
        ContentResolver cr = getContext().getContentResolver();
        String name = uri.getLastPathSegment();
        try (Cursor c = cr.query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String n = c.getString(0);
                if (n != null) name = n;
            }
        } catch (Exception ignored) { }
        try (InputStream in = cr.openInputStream(uri)) {
            if (in == null) return null;
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] chunk = new byte[64 * 1024];
            int n, total = 0;
            while ((n = in.read(chunk)) != -1) {
                total += n;
                if (total > MAX_BYTES) return null;
                buf.write(chunk, 0, n);
            }
            JSObject f = new JSObject();
            f.put("name", name);
            f.put("type", cr.getType(uri));
            f.put("data", Base64.encodeToString(buf.toByteArray(), Base64.NO_WRAP));
            return f;
        } catch (Exception e) {
            return null;
        }
    }
}
