package de.familienapp.widget;

import android.net.Uri;

/** Verbindungscode aus der Familien-App: familienwidget://verbinden?u=https://…/&t=Schlüssel */
final class Link {
    final String base, token;

    private Link(String base, String token) { this.base = base; this.token = token; }

    /** null, wenn der Code nicht stimmt. Nur HTTPS, damit der Schlüssel nie offen übertragen wird. */
    static Link parse(String code) {
        if (code == null) return null;
        Uri uri = Uri.parse(code.trim());
        if (!"familienwidget".equals(uri.getScheme()) || !uri.isHierarchical()) {
            // intent://verbinden?… aus dem Browser enthält dieselben Angaben
            if (!"intent".equals(uri.getScheme())) return null;
        }
        String base = uri.getQueryParameter("u"), token = uri.getQueryParameter("t");
        if (base == null || token == null || !token.matches("[0-9a-f]{64}")) return null;
        Uri server = Uri.parse(base);
        if (!"https".equals(server.getScheme()) || server.getHost() == null || server.getHost().isEmpty() || server.getUserInfo() != null
                || !base.endsWith("/") || server.getQuery() != null || server.getFragment() != null) return null;
        return new Link(base, token);
    }

    String host() { return Uri.parse(base).getHost(); }
}
