package de.familienapp.widget;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;

import java.io.IOException;

/** Lädt neue Daten im Hintergrund, sobald Internet da ist */
public class RefreshJob extends JobService {
    private static final int ID = 1;

    static void start(Context c, boolean now) {
        JobInfo.Builder job = new JobInfo.Builder(ID, new ComponentName(c, RefreshJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY);
        if (now && Build.VERSION.SDK_INT >= 31) job.setExpedited(true);
        JobScheduler js = c.getSystemService(JobScheduler.class);
        // Kontingent für Eilaufträge aufgebraucht: dann als normaler Auftrag
        if (js.schedule(job.build()) != JobScheduler.RESULT_SUCCESS && now) start(c, false);
    }

    @Override public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            refresh(this);
            FamilyWidget.showAll(this);
            jobFinished(params, false); // spätestens in 30 Minuten geht es von selbst weiter
        }).start();
        return true;
    }

    @Override public boolean onStopJob(JobParameters params) { return true; }

    static void refresh(Context c) {
        Store s = new Store(c);
        if (!s.connected()) return;
        String token = s.token();
        try {
            s.saveData(token, Server.fetch(s.base(), token));
        } catch (Server.Revoked e) {
            s.revoked(token);
        } catch (IOException e) {
            s.saveError(token, "Server nicht erreichbar");
        }
    }
}
