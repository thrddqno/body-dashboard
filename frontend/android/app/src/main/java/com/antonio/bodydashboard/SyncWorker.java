package com.antonio.bodydashboard;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.util.concurrent.TimeUnit;

/** Syncs about every 15 minutes on Wi-Fi, also while the app is closed. Android decides the exact moment. */
public class SyncWorker extends Worker {

    public SyncWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    static void schedule(Context context) {
        Constraints wifi = new Constraints.Builder().setRequiredNetworkType(NetworkType.UNMETERED).build();
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
            "sync",
            ExistingPeriodicWorkPolicy.KEEP,
            new PeriodicWorkRequest.Builder(SyncWorker.class, 15, TimeUnit.MINUTES).setConstraints(wifi).build()
        );
    }

    @NonNull
    @Override
    public Result doWork() {
        Background.sync(getApplicationContext());
        Reminders.clearDone(getApplicationContext());
        Reminders.scheduleAll(getApplicationContext());
        Widgets.drawAll(getApplicationContext());
        // A failure usually means the PC is off. The next period tries again.
        return Result.success();
    }
}
