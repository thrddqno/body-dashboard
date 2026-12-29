package com.antonio.bodydashboard;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.SSLException;

/** Lets src/local/app.ts sync through {@link SyncClient}. */
@CapacitorPlugin(name = "SyncHttp")
public class SyncHttpPlugin extends Plugin {

    // Not Capacitor's own plugin thread: a slow server would also hold up the database.
    private final ExecutorService network = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void post(PluginCall call) {
        network.execute(() -> {
            try {
                SyncClient.Reply reply = SyncClient.post(
                    call.getString("url"),
                    call.getString("token"),
                    call.getString("certificate"),
                    call.getString("body")
                );
                JSObject result = new JSObject();
                result.put("status", reply.status());
                result.put("body", reply.body());
                call.resolve(result);
            } catch (SSLException e) {
                call.reject("The server at this address is not the one you paired. Nothing was sent.", e);
            } catch (Exception e) {
                call.reject("Could not reach your PC. Check that it is on and that you are on your home Wi-Fi.", e);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        network.shutdown();
    }
}
