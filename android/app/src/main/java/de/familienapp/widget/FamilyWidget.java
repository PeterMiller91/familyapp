package de.familienapp.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Das Widget. Inhalte und Texte kommen fertig vom Server (widgetData() in api.php). */
public class FamilyWidget extends AppWidgetProvider {
    static final String REFRESH = "de.familienapp.widget.REFRESH";
    private static final int[] STAT = {R.id.stat1, R.id.stat2, R.id.stat3, R.id.stat4};
    private static final int[] VALUE = {R.id.value1, R.id.value2, R.id.value3, R.id.value4};
    private static final int[] LABEL = {R.id.label1, R.id.label2, R.id.label3, R.id.label4};

    @Override public void onReceive(Context c, Intent i) {
        if (REFRESH.equals(i.getAction())) {
            show(c, true);
            RefreshJob.start(c, true);
        } else super.onReceive(c, i);
    }

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, build(c, id, m.getAppWidgetOptions(id), false));
        if (new Store(c).connected()) RefreshJob.start(c, false);
    }

    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle options) {
        m.updateAppWidget(id, build(c, id, options, false));
    }

    static void showAll(Context c) { show(c, false); }

    private static void show(Context c, boolean busy) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, FamilyWidget.class));
        for (int id : ids) m.updateAppWidget(id, build(c, id, m.getAppWidgetOptions(id), busy));
        if (!busy) m.notifyAppWidgetViewDataChanged(ids, R.id.list);
    }

    static RemoteViews build(Context c, int id, Bundle options, boolean busy) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        Store s = new Store(c);
        JSONObject d = s.data();
        if (!s.connected() || d == null) {
            v.setTextViewText(R.id.title, c.getString(R.string.app_name));
            v.setTextViewText(R.id.status, s.error());
            v.setViewVisibility(R.id.stats, View.GONE);
            v.setViewVisibility(R.id.refresh, View.GONE);
            v.setViewVisibility(R.id.list, View.GONE);
            v.setTextViewText(R.id.empty, "Antippen, um das Widget mit eurer Familien-App zu verbinden");
            PendingIntent connect = PendingIntent.getActivity(c, 0, new Intent(c, ConnectActivity.class), PendingIntent.FLAG_IMMUTABLE);
            v.setOnClickPendingIntent(R.id.empty, connect);
            v.setOnClickPendingIntent(R.id.head, connect);
            return v;
        }

        v.setTextViewText(R.id.title, d.optString("title"));
        v.setTextViewText(R.id.status, busy ? "Wird aktualisiert …" : status(s, d));
        v.setViewVisibility(R.id.empty, View.GONE);
        v.setViewVisibility(R.id.refresh, View.VISIBLE);
        v.setOnClickPendingIntent(R.id.refresh, PendingIntent.getBroadcast(c, 0,
                new Intent(c, FamilyWidget.class).setAction(REFRESH), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        v.setOnClickPendingIntent(R.id.head, open(c, "#start"));

        // Ist das Widget niedrig, bleibt der Platz für die Liste
        int height = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        JSONArray stats = d.optJSONArray("stats");
        boolean room = stats != null && (height == 0 || height >= 190);
        v.setViewVisibility(R.id.stats, room ? View.VISIBLE : View.GONE);
        for (int i = 0; room && i < STAT.length; i++) {
            JSONObject x = stats.optJSONObject(i);
            v.setViewVisibility(STAT[i], x == null ? View.GONE : View.VISIBLE);
            if (x == null) continue;
            v.setTextViewText(VALUE[i], x.optString("v"));
            v.setTextViewText(LABEL[i], x.optString("l"));
            textColor(c, v, VALUE[i], x.optBoolean("warn") ? R.color.warn : R.color.text);
            v.setOnClickPendingIntent(STAT[i], open(c, x.optString("go")));
        }

        v.setViewVisibility(R.id.list, View.VISIBLE);
        Intent rows = new Intent(c, RowsService.class);
        rows.setData(Uri.parse("widget:" + id)); // je Widget eine eigene Liste
        v.setRemoteAdapter(R.id.list, rows);
        // Muss veränderbar sein: Jede Zeile trägt ihr Ziel selbst ein. Der Empfänger ist fest vorgegeben.
        v.setPendingIntentTemplate(R.id.list, PendingIntent.getActivity(c, 1, new Intent(c, OpenActivity.class),
                (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0) | PendingIntent.FLAG_UPDATE_CURRENT));
        return v;
    }

    /** Ab Android 12 wählt der Startbildschirm die Farbe selbst, auch wenn zwischendurch auf dunkel gewechselt wird */
    static void textColor(Context c, RemoteViews v, int id, int color) {
        if (Build.VERSION.SDK_INT >= 31) v.setColor(id, "setTextColor", color);
        else v.setTextColor(id, c.getColor(color));
    }

    private static String status(Store s, JSONObject d) {
        String day = d.optString("day"), time = d.optString("time");
        boolean today = day.equals(new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date()));
        String stand = "Stand " + (today || day.length() < 10 ? "" : day.substring(8) + "." + day.substring(5, 7) + "., ") + time;
        return s.error().isEmpty() ? stand : s.error() + " · " + stand;
    }

    private static PendingIntent open(Context c, String go) {
        return PendingIntent.getActivity(c, 0, OpenActivity.fill(new Intent(c, OpenActivity.class), go),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
