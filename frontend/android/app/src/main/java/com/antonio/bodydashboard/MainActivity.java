package com.antonio.bodydashboard;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(SyncHttpPlugin.class);
        registerPlugin(PhotosPlugin.class);
        registerPlugin(LiveWorkoutPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Back returns to the previous screen first, and leaves the app from the first one.
        getOnBackPressedDispatcher().addCallback(
            this,
            new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    if (getBridge().getWebView().canGoBack()) getBridge().getWebView().goBack();
                    else moveTaskToBack(true);
                }
            }
        );
        SyncWorker.schedule(this);
        Reminders.scheduleAll(this);
    }
}
