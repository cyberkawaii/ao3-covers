package io.github.cyberkawaii.ao3covers;

import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.util.ArrayList;

/**
 * Manda uno o più file direttamente a un'app (Readest), senza il menu "Condividi".
 * Se l'app non c'è, risponde con un errore e la pagina apre il menu "Condividi" come prima.
 * (Il pacchetto di Readest è dichiarato in AndroidManifest.xml, sotto <queries>.)
 */
@CapacitorPlugin(name = "SendTo")
public class SendToPlugin extends Plugin {

    @PluginMethod
    public void isInstalled(PluginCall call) {
        String pkg = call.getString("package", "");
        JSObject r = new JSObject();
        boolean ok;
        try {
            ok = !pkg.isEmpty() && getContext().getPackageManager().getLaunchIntentForPackage(pkg) != null;
        } catch (Exception e) {
            ok = false;
        }
        r.put("installed", ok);
        call.resolve(r);
    }

    @PluginMethod
    public void send(PluginCall call) {
        String pkg = call.getString("package", "");
        String type = call.getString("type", "application/epub+zip");
        JSArray files = call.getArray("files");
        Context ctx = getContext();
        ArrayList<Uri> uris = new ArrayList<>();
        try {
            for (int i = 0; files != null && i < files.length(); i++) {
                Uri u = Uri.parse(files.getString(i));
                if ("file".equals(u.getScheme())) u = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", new File(u.getPath()));
                uris.add(u);
            }
        } catch (Exception e) {
            call.reject("bad file: " + e.getMessage());
            return;
        }
        if (uris.isEmpty() || pkg.isEmpty()) { call.reject("nothing to send"); return; }
        Intent i;
        if (uris.size() == 1) {
            i = new Intent(Intent.ACTION_SEND);
            i.putExtra(Intent.EXTRA_STREAM, uris.get(0));
        } else {
            i = new Intent(Intent.ACTION_SEND_MULTIPLE);
            i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
        }
        ClipData clip = ClipData.newRawUri("", uris.get(0));
        for (int k = 1; k < uris.size(); k++) clip.addItem(new ClipData.Item(uris.get(k)));
        i.setClipData(clip);
        i.setType(type);
        i.setPackage(pkg);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        if (i.resolveActivity(ctx.getPackageManager()) == null) { call.reject("not installed"); return; }
        try {
            ctx.startActivity(i);
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage() != null ? e.getMessage() : "failed");
        }
    }
}
