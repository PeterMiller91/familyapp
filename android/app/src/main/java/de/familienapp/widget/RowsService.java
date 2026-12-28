package de.familienapp.widget;

import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Paint;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** Die scrollbare Liste: Überschriften und Zeilen */
public class RowsService extends RemoteViewsService {
    @Override public RemoteViewsFactory onGetViewFactory(Intent i) { return new Rows(getApplicationContext()); }

    static final class Rows implements RemoteViewsFactory {
        private final Context c;
        private List<JSONObject> rows = new ArrayList<>();

        Rows(Context c) { this.c = c; }

        @Override public void onCreate() { }
        @Override public void onDestroy() { }

        @Override public void onDataSetChanged() {
            List<JSONObject> next = new ArrayList<>();
            JSONObject d = new Store(c).data();
            JSONArray sections = d == null ? null : d.optJSONArray("sections");
            for (int i = 0; sections != null && i < sections.length(); i++) {
                JSONObject s = sections.optJSONObject(i);
                if (s == null) continue;
                next.add(s);
                JSONArray r = s.optJSONArray("rows");
                for (int k = 0; r != null && k < r.length(); k++) if (r.optJSONObject(k) != null) next.add(r.optJSONObject(k));
            }
            rows = next;
        }

        @Override public int getCount() { return rows.size(); }

        @Override public RemoteViews getViewAt(int pos) {
            if (pos < 0 || pos >= rows.size()) return null;
            JSONObject x = rows.get(pos);
            Intent go = OpenActivity.fill(new Intent(), x.optString("go"));
            if (x.has("rows")) {
                RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.row_header);
                v.setTextViewText(R.id.header, x.optString("title"));
                v.setOnClickFillInIntent(R.id.header, go);
                return v;
            }
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.row);
            boolean done = x.optBoolean("done"), warn = x.optBoolean("warn");
            v.setTextViewText(R.id.text, x.optString("t"));
            v.setInt(R.id.text, "setPaintFlags", Paint.ANTI_ALIAS_FLAG | (done ? Paint.STRIKE_THRU_TEXT_FLAG : 0));
            boolean plain = x.optString("c").isEmpty(); // „+ 3 weitere“, „Heute steht nichts an“
            FamilyWidget.textColor(c, v, R.id.text, done || plain ? R.color.muted : R.color.text);
            text(v, R.id.sub, x.optString("s"));
            text(v, R.id.right, x.optString("r"));
            FamilyWidget.textColor(c, v, R.id.right, warn ? R.color.warn : R.color.muted);
            v.setViewVisibility(R.id.bar, x.has("bar") ? View.VISIBLE : View.GONE);
            v.setProgressBar(R.id.bar, 100, x.optInt("bar"), false);
            v.setViewVisibility(R.id.stripe, plain ? View.INVISIBLE : View.VISIBLE);
            if (!plain) stripe(v, x.optString("c"));
            v.setOnClickFillInIntent(R.id.row, go);
            return v;
        }

        private static void text(RemoteViews v, int id, String s) {
            v.setTextViewText(id, s);
            v.setViewVisibility(id, s.isEmpty() ? View.GONE : View.VISIBLE);
        }
        private void stripe(RemoteViews v, String hex) {
            int col;
            try { col = Color.parseColor(hex); } catch (RuntimeException e) { col = Color.GRAY; }
            if (Build.VERSION.SDK_INT >= 31) { v.setColorInt(R.id.stripe, "setColorFilter", col, lighter(col)); return; }
            boolean night = (c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
            v.setInt(R.id.stripe, "setColorFilter", night ? lighter(col) : col);
        }
        /** Im dunklen Design etwas heller, sonst gehen Blau und Orange unter */
        private static int lighter(int col) {
            float[] hsv = new float[3];
            Color.colorToHSV(col, hsv);
            hsv[1] *= .6f;
            hsv[2] = Math.max(hsv[2], .95f);
            return Color.HSVToColor(hsv);
        }

        @Override public RemoteViews getLoadingView() { return null; }
        @Override public int getViewTypeCount() { return 2; }
        @Override public long getItemId(int pos) { return pos; }
        @Override public boolean hasStableIds() { return false; }
    }
}
