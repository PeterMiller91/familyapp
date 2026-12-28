package de.familienapp.widget;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONException;
import org.json.JSONObject;

/** Verbindung und letzter Stand, nur für diese App lesbar */
final class Store {
    private final SharedPreferences prefs;

    Store(Context c) { prefs = c.getSharedPreferences("widget", Context.MODE_PRIVATE); }

    String base() { return prefs.getString("base", ""); }
    String token() { return prefs.getString("token", ""); }
    boolean connected() { return !token().isEmpty(); }
    void connect(Link l, String json) {
        prefs.edit().clear().putString("base", l.base).putString("token", l.token).putString("data", json).commit();
    }
    void disconnect() { prefs.edit().clear().commit(); }

    JSONObject data() {
        try { return new JSONObject(prefs.getString("data", "")); } catch (JSONException e) { return null; }
    }
    /** Nur speichern, wenn inzwischen nicht getrennt oder neu verbunden wurde */
    void saveData(String token, String json) {
        if (token.equals(token())) prefs.edit().putString("data", json).remove("error").commit();
    }
    String error() { return prefs.getString("error", ""); }
    void saveError(String token, String text) {
        if (token.equals(token())) prefs.edit().putString("error", text).commit();
    }
    /** Schlüssel gilt nicht mehr: gespeicherte Daten sofort entfernen */
    void revoked(String token) {
        if (token.equals(token())) prefs.edit().clear().putString("error", "Nicht mehr verbunden").commit();
    }
}
