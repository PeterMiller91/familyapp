package de.familienapp.widget;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import okhttp3.mockwebserver.RecordedRequest;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35)
public class WidgetTest {
    private static final String TOKEN = "0123456789abcdef".repeat(4);
    private static final String CODE = "familienwidget://verbinden?u=https%3A%2F%2Ffamilie.example.de%2F&t=" + TOKEN;
    private Context c;
    private String json;

    @Before public void setUp() throws Exception {
        c = RuntimeEnvironment.getApplication();
        json = new String(getClass().getResourceAsStream("/widget.json").readAllBytes(), StandardCharsets.UTF_8);
    }

    @Test public void codes() {
        Link l = Link.parse(" " + CODE + "\n");
        assertEquals("https://familie.example.de/", l.base);
        assertEquals(TOKEN, l.token);
        assertNotNull(Link.parse(CODE.replace("de%2F", "de%2Fapp%2F")));
        for (String bad : new String[]{null, "", "hallo", "familienwidget:x", CODE.replace("https", "http"), CODE.substring(0, CODE.length() - 1),
                CODE.replace("de%2F", "de"), CODE.replace("familie.", "a%40b."), CODE.replace("familienwidget:", "https:")}) assertNull(bad, Link.parse(bad));
    }

    @Test public void targets() {
        String base = "https://x.de/";
        for (String go : new String[]{"#einkauf", "?tag=heute#kalender"})
            assertEquals(base + go, OpenActivity.url(base, OpenActivity.fill(new Intent(), go).getData()));
        assertEquals(base + "#start", OpenActivity.url(base, OpenActivity.fill(new Intent(), ".evil.de/").getData()));
        assertEquals(base + "#start", OpenActivity.url(base, null));
    }

    @Test public void server() throws Exception {
        try (MockWebServer s = new MockWebServer()) {
            String base = s.url("/").toString();
            s.enqueue(new MockResponse().setBody(json));
            assertEquals(json, Server.fetch(base, TOKEN));
            RecordedRequest r = s.takeRequest();
            assertEquals("/api.php?action=widget", r.getPath());
            assertEquals(TOKEN, r.getHeader("X-Widget-Token"));
            s.enqueue(new MockResponse().setResponseCode(302).setHeader("Location", "/anders"));
            s.enqueue(new MockResponse().setResponseCode(500));
            s.enqueue(new MockResponse().setBody("<html>"));
            for (int i = 0; i < 3; i++) assertThrows(IOException.class, () -> Server.fetch(base, TOKEN));
            assertEquals(4, s.getRequestCount()); // der Weiterleitung wird nicht gefolgt
            s.enqueue(new MockResponse().setResponseCode(401));
            assertThrows(Server.Revoked.class, () -> Server.fetch(base, TOKEN));
        }
    }

    @Test public void revokedAccessClearsData() {
        Store s = new Store(c);
        s.connect(Link.parse(CODE), json);
        s.revoked("anderer");
        assertTrue(s.connected());
        s.revoked(TOKEN);
        assertFalse(s.connected());
        assertNull(s.data());
    }

    @Test public void notConnected() throws Exception {
        View v = draw("leer", null, 330, 330);
        assertEquals(View.GONE, v.findViewById(R.id.list).getVisibility());
        assertTrue(((TextView) v.findViewById(R.id.empty)).getText().toString().startsWith("Antippen"));
    }

    @Test public void light() throws Exception {
        View v = draw("hell", json, 360, 1450);
        assertEquals("4", ((TextView) v.findViewById(R.id.value1)).getText().toString());
    }
    @Test @Config(sdk = 35, qualifiers = "night") public void dark() throws Exception { draw("dunkel", json, 360, 1450); }
    @Test @Config(sdk = 26) public void oldAndroid() throws Exception { draw("android8", json, 360, 420); }
    @Test public void large() throws Exception { RuntimeEnvironment.setFontScale(1.5f); draw("grosse-schrift", json, 330, 500); }
    @Test public void small() throws Exception {
        assertEquals(View.GONE, draw("klein", json, 200, 130).findViewById(R.id.stats).getVisibility());
    }

    @Test public void connectScreens() throws Exception {
        shot("app-start", Robolectric.buildActivity(ConnectActivity.class).setup().get().getWindow().getDecorView());
        shot("app-verbinden", Robolectric.buildActivity(ConnectActivity.class, new Intent(Intent.ACTION_VIEW, Uri.parse(CODE))).setup().get().getWindow().getDecorView());
    }

    /** Zeichnet das Widget. Die Liste füllt sonst der Startbildschirm, hier stehen dieselben Zeilen untereinander. */
    private View draw(String name, String data, int w, int h) throws Exception {
        RuntimeEnvironment.setQualifiers("+xhdpi");
        if (data != null) new Store(c).connect(Link.parse(CODE), data);
        Bundle o = new Bundle();
        o.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, h);
        View v = FamilyWidget.build(c, 7, o, false).apply(c, new FrameLayout(c));
        if (data != null) {
            RowsService.Rows rows = new RowsService.Rows(c);
            rows.onDataSetChanged();
            assertTrue(rows.getCount() > 20);
            LinearLayout list = new LinearLayout(c);
            list.setOrientation(LinearLayout.VERTICAL);
            for (int i = 0; i < rows.getCount(); i++) list.addView(rows.getViewAt(i).apply(c, list));
            ((ViewGroup) v.findViewById(R.id.list).getParent()).addView(list);
        }
        float d = c.getResources().getDisplayMetrics().density;
        v.measure(View.MeasureSpec.makeMeasureSpec((int) (w * d), View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec((int) (h * d), View.MeasureSpec.EXACTLY));
        v.layout(0, 0, v.getMeasuredWidth(), v.getMeasuredHeight());
        shot(name, v);
        return v;
    }
    private static void shot(String name, View v) throws Exception {
        Bitmap b = Bitmap.createBitmap(v.getWidth(), v.getHeight(), Bitmap.Config.ARGB_8888);
        v.draw(new Canvas(b));
        File dir = new File("build/bilder");
        dir.mkdirs();
        try (FileOutputStream out = new FileOutputStream(new File(dir, name + ".png"))) { b.compress(Bitmap.CompressFormat.PNG, 100, out); }
    }
}
