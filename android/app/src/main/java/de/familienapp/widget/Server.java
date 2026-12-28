package de.familienapp.widget;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** Holt den aktuellen Stand von api.php?action=widget */
final class Server {
    static final class Revoked extends IOException { }

    private static final int MAX_BYTES = 512 * 1024;

    static String fetch(String base, String token) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(base + "api.php?action=widget").openConnection();
        try {
            c.setConnectTimeout(10000);
            c.setReadTimeout(15000);
            c.setInstanceFollowRedirects(false); // der Schlüssel geht nur an diese eine Adresse
            c.setUseCaches(false);
            c.setRequestProperty("X-Widget-Token", token);
            int code = c.getResponseCode();
            if (code == 401) throw new Revoked();
            if (code != 200) throw new IOException("HTTP " + code);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (InputStream in = c.getInputStream()) {
                byte[] buf = new byte[8192];
                for (int n; (n = in.read(buf)) > 0; ) {
                    out.write(buf, 0, n);
                    if (out.size() > MAX_BYTES) throw new IOException("Antwort zu groß");
                }
            }
            String json = new String(out.toByteArray(), StandardCharsets.UTF_8);
            try {
                if (!new JSONObject(json).has("sections")) throw new IOException("Unerwartete Antwort");
            } catch (JSONException e) { throw new IOException("Unerwartete Antwort", e); }
            return json;
        } finally { c.disconnect(); }
    }

    private Server() { }
}
