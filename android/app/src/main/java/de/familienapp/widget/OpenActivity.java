package de.familienapp.widget;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

/** Öffnet die Familien-App an der angetippten Stelle (ist sie installiert, übernimmt sie den Link) */
public class OpenActivity extends Activity {
    /** Das Ziel steht in den Daten, damit Android die Verknüpfungen auseinanderhält */
    static Intent fill(Intent i, String go) { return i.setData(Uri.parse("go:" + Uri.encode(go))); }

    static String url(String base, Uri data) {
        String go = data == null ? "" : Uri.decode(data.getEncodedSchemeSpecificPart());
        return base + (go.matches("(\\?[a-z]+=[a-z]+)?#[a-z/]+") ? go : "#start");
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        String base = new Store(this).base();
        try {
            startActivity(base.isEmpty() ? new Intent(this, ConnectActivity.class)
                    : new Intent(Intent.ACTION_VIEW, Uri.parse(url(base, getIntent().getData()))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "Kein Browser gefunden", Toast.LENGTH_LONG).show();
        }
        finish();
    }
}
