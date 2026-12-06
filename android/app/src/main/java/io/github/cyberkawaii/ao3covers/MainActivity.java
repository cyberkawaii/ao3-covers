package io.github.cyberkawaii.ao3covers;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // riceve link e file da "Condividi" e da "Apri con"
        registerPlugin(ShareInPlugin.class);
        // accesso ad AO3, invio diretto a Readest, notifiche dei capitoli nuovi
        registerPlugin(Ao3AccountPlugin.class);
        registerPlugin(SendToPlugin.class);
        registerPlugin(WatchPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
