package com.antonio.bodydashboard;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.IOException;
import java.time.DateTimeException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.SSLException;
import org.json.JSONException;
import org.json.JSONObject;

/** Lets src/local/app.ts sync through {@link SyncClient}, and work with {@link Background} and {@link Reminders}. */
@CapacitorPlugin(
    name = "SyncHttp",
    permissions = {
        @Permission(alias = "notifications", strings = Manifest.permission.POST_NOTIFICATIONS),
        @Permission(alias = "health", strings = { Health.READ_STEPS, Health.READ_SLEEP, Health.READ_IN_BACKGROUND }),
    }
)
public class SyncHttpPlugin extends Plugin {

    /** Extra on the launching intent: the screen to open. */
    static final String PATH = "path";

    // Not Capacitor's own plugin thread: a slow server would also hold up the database.
    private final ExecutorService network = Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        Intent intent = getActivity().getIntent();
        // Reopening from the recent apps list repeats the old intent, but not the tap.
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) open(intent);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        open(intent);
    }

    private void open(Intent intent) {
        // Android asks why the app reads health data. Settings explains it.
        String path = Intent.ACTION_VIEW_PERMISSION_USAGE.equals(intent.getAction())
            ? "/settings/health"
            : intent.getStringExtra(PATH);
        // Other apps can start this activity too, so only a path inside the app is followed. Workout types are free text,
        // so an encoded one is allowed.
        if (path == null || !path.matches("/[A-Za-z0-9?/=&%+.*_-]*") || path.startsWith("//")) return;
        intent.removeExtra(PATH);
        // Kept until the page is ready to listen.
        notifyListeners("open", new JSObject().put(PATH, path), true);
    }

    @PluginMethod
    public void getVersion(PluginCall call) throws PackageManager.NameNotFoundException {
        call.resolve(
            new JSObject().put(
                "version",
                getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0).versionName
            )
        );
    }

    @PluginMethod
    public void post(PluginCall call) {
        network.execute(() -> {
            try {
                SyncClient.Reply reply = SyncClient.post(
                    call.getString("url"),
                    call.getString("token"),
                    call.getString("certificate"),
                    Health.attach(getContext(), call.getString("body")),
                    () -> true
                );
                call.resolve(new JSObject().put("status", reply.status()).put("body", reply.body()));
            } catch (Exception e) {
                boolean notSent = e instanceof SyncClient.NotSentException;
                String message = notSent && e.getCause() instanceof SSLException
                    ? "The server at this address is not the one you paired. Nothing was sent."
                    : "Could not reach your PC. Check that it is on and that you are on your home Wi-Fi.";
                call.reject(message, notSent ? "NOT_SENT" : null, e);
            }
        });
    }

    @PluginMethod
    public void handOver(PluginCall call) throws JSONException {
        Background.handOver(getContext(), call.getString("request"), call.getObject("records"));
        Reminders.clearDone(getContext());
        Widgets.drawAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void takeBack(PluginCall call) throws JSONException {
        call.resolve(new JSObject().put("sent", Background.takeBack(getContext())));
    }

    @PluginMethod
    public void savedReply(PluginCall call) throws IOException, JSONException {
        JSONObject reply = Background.reply(getContext());
        call.resolve(reply == null ? new JSObject() : JSObject.fromJSONObject(reply));
    }

    @PluginMethod
    public void dropReply(PluginCall call) {
        Background.dropReply(getContext(), call.getInt("number", -1));
        call.resolve();
    }

    @PluginMethod
    public void getReminders(PluginCall call) {
        JSObject result = new JSObject().put("allowed", Reminders.allowed(getContext()));
        for (Reminders.Kind kind : Reminders.Kind.values()) result.put(
            kind.name(),
            new JSObject().put("on", Reminders.isOn(getContext(), kind)).put("time", Reminders.time(getContext(), kind))
        );
        call.resolve(result);
    }

    @PluginMethod
    public void setReminder(PluginCall call) {
        try {
            Reminders.Kind kind = Reminders.Kind.valueOf(call.getString("kind", ""));
            Reminders.set(getContext(), kind, call.getBoolean("on", true), call.getString("time", ""));
            call.resolve();
        } catch (IllegalArgumentException | DateTimeException e) {
            call.reject("Choose a valid time.", e);
        }
    }

    /** Resolves with whether notifications may be shown. Android stops asking after two refusals. */
    @PluginMethod
    public void allowReminders(PluginCall call) {
        if (Reminders.allowed(getContext()) || getPermissionState("notifications") == PermissionState.GRANTED) answer(call);
        else requestPermissionForAlias("notifications", call, "answer");
    }

    @PermissionCallback
    private void answer(PluginCall call) {
        call.resolve(new JSObject().put("allowed", Reminders.allowed(getContext())));
    }

    /** Whether steps and sleep can be read, and what Mi Fitness has written in the past week. */
    @PluginMethod
    public void getHealth(PluginCall call) {
        network.execute(() -> {
            JSObject result = new JSObject().put("supported", Health.supported()).put("connected", false);
            if (Health.supported() && Health.connected(getContext())) {
                result.put("connected", true).put("background", Health.granted(getContext(), Health.READ_IN_BACKGROUND));
                try {
                    result.put("days", Health.read(getContext()));
                } catch (Exception e) {
                    call.reject("Could not read Health Connect.", e);
                    return;
                }
            }
            call.resolve(result);
        });
    }

    @PluginMethod
    public void connectHealth(PluginCall call) {
        requestPermissionForAlias("health", call, "healthAnswered");
    }

    @PermissionCallback
    private void healthAnswered(PluginCall call) {
        if (Health.connected(getContext())) call.resolve();
        // After two refusals Android stops asking, and only its own settings can allow it.
        else call.reject("Access was not allowed. You can allow Body Dashboard in Health Connect.");
    }

    /** Opens Health Connect's start page. Its page for one app is closed to other apps. */
    @PluginMethod
    public void openHealth(PluginCall call) {
        try {
            getActivity().startActivity(new Intent("android.health.connect.action.HEALTH_HOME_SETTINGS"));
            call.resolve();
        } catch (ActivityNotFoundException | SecurityException e) {
            call.reject("Open Health Connect from Android settings.", e);
        }
    }

    @Override
    protected void handleOnDestroy() {
        network.shutdown();
    }
}
