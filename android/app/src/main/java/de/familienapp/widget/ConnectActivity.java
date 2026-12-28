package de.familienapp.widget;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.IOException;

/** Einzige Seite der App: verbinden, Widget hinzufügen, trennen */
public class ConnectActivity extends Activity {
    private LinearLayout box;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_VERTICAL);
        box.setPadding(dp(24), dp(24), dp(24), dp(24));
        scroll.addView(box);
        scroll.setOnApplyWindowInsetsListener((v, in) -> {
            v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
            return in;
        });
        setContentView(scroll);
        handle(getIntent());
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        handle(i);
    }

    private void handle(Intent i) {
        Uri data = i.getData();
        if (data == null) { home(""); return; }
        Link l = Link.parse(data.toString());
        if (l == null) home("Dieser Verbindungscode stimmt nicht. Bitte in der Familien-App noch einmal auf „Verbinden“ tippen.");
        else ask(l);
    }

    /** Vor dem Verbinden zeigen, wohin: Auch eine fremde Seite könnte so einen Link anbieten */
    private void ask(Link l) {
        box.removeAllViews();
        title("Mit eurer Familien-App verbinden?");
        text("Adresse: " + l.host());
        text("Das Widget zeigt danach die Einträge von dort auf deinem Startbildschirm.");
        button("Verbinden", true, () -> connect(l));
        button("Abbrechen", false, () -> home(""));
    }

    private void connect(Link l) {
        box.removeAllViews();
        title("Wird verbunden …");
        new Thread(() -> {
            String error = "";
            try {
                new Store(this).connect(l, Server.fetch(l.base, l.token));
                FamilyWidget.showAll(this);
            } catch (Server.Revoked e) {
                error = "Dieser Code gilt nicht mehr. Bitte in der Familien-App einen neuen holen.";
            } catch (IOException e) {
                error = l.host() + " ist nicht erreichbar. Internet prüfen und noch einmal versuchen.";
            }
            String result = error;
            runOnUiThread(() -> { if (!isDestroyed()) home(result); });
        }).start();
    }

    private void home(String error) {
        box.removeAllViews();
        Store s = new Store(this);
        title(s.connected() ? "Verbunden" : "Familien-Widget");
        if (!error.isEmpty()) text(error).setTextColor(getColor(R.color.warn));
        if (s.connected()) {
            text("Adresse: " + Uri.parse(s.base()).getHost());
            AppWidgetManager m = AppWidgetManager.getInstance(this);
            ComponentName widget = new ComponentName(this, FamilyWidget.class);
            if (m.isRequestPinAppWidgetSupported()) button("Widget auf den Startbildschirm legen", true, () -> m.requestPinAppWidget(widget, null, null));
            text("Oder: lange auf eine freie Stelle des Startbildschirms drücken, „Widgets“ wählen und „Familien-Widget“ suchen. Die Größe lässt sich danach ändern.");
            button("Trennen", false, () -> { s.disconnect(); FamilyWidget.showAll(this); home(""); });
            return;
        }
        text("In der Familien-App oben rechts auf die zwei Kreise tippen, dann bei „Widget für den Startbildschirm“ auf „Verbinden“.");
        text("Oder hier den kopierten Code einfügen:");
        EditText code = new EditText(this);
        code.setHint("familienwidget://…");
        code.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        code.setTextColor(getColor(R.color.text));
        code.setHintTextColor(getColor(R.color.muted));
        box.addView(code, params());
        button("Weiter", true, () -> {
            Link l = Link.parse(code.getText().toString());
            if (l == null) code.setError("Der Code stimmt nicht"); else ask(l);
        });
    }

    private void title(String s) {
        TextView v = text(s);
        v.setTextColor(getColor(R.color.text));
        v.setTextSize(24);
        v.setTypeface(v.getTypeface(), android.graphics.Typeface.BOLD);
    }
    private TextView text(String s) {
        TextView v = new TextView(this);
        v.setText(s);
        v.setTextSize(16);
        v.setTextColor(getColor(R.color.muted));
        box.addView(v, params());
        return v;
    }
    private void button(String s, boolean primary, Runnable run) {
        Button v = new Button(this);
        v.setText(s);
        v.setAllCaps(false);
        v.setTextSize(16);
        v.setMinHeight(dp(52));
        v.setBackgroundResource(primary ? R.drawable.button : R.drawable.card);
        v.setTextColor(getColor(primary ? R.color.on_accent : R.color.text));
        v.setOnClickListener((View x) -> run.run());
        box.addView(v, params());
    }
    private LinearLayout.LayoutParams params() {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        p.bottomMargin = dp(14);
        return p;
    }
    private int dp(int n) { return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, n, getResources().getDisplayMetrics())); }
}
