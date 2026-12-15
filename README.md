# Familien-App

Gemeinsame App für zwei Personen: Einkaufsliste mit Export, Aufgaben (auch zuweisen), Kalender
(Tag, Woche, Monat, Liste), Geburtstage, Erinnerungen und Tagesplanung mit farbigen Zeitblöcken.
Läuft als Web-App auf dem Handy (zum Home-Bildschirm hinzufügen).

**Technik:** reines HTML/CSS/JavaScript plus `api.php` (PHP 8.1+). Die Daten liegen in einer
SQLite-Datei. Eine Datenbank müsst ihr nicht anlegen.

## Auf Plesk (netcup) mit Git einrichten

1. **Domain vorbereiten:** In Plesk eine (Sub-)Domain anlegen, z. B. `familie.deine-domain.de`.
   - *SSL/TLS-Zertifikate* → kostenloses Let's-Encrypt-Zertifikat aktivieren.
   - *PHP-Einstellungen* → PHP **8.1 oder neuer**. Die Erweiterung `pdo_sqlite` ist bei Plesk normalerweise an.
2. **Repository verbinden:** Bei der Domain auf **Git** klicken.
   - Quelle: *Remote-Git-Hosting*, URL `https://github.com/PeterMiller91/familyapp.git`.
   - **Ist das Repository privat:** stattdessen `git@github.com:PeterMiller91/familyapp.git` eintragen.
     Plesk zeigt dann einen SSH-Schlüssel an. Diesen auf GitHub unter
     *Settings → Deploy keys → Add deploy key* einfügen (nur Lesezugriff).
   - Bereitstellungsmodus **Automatisch**, Zielverzeichnis `httpdocs`, Branch `main`.
3. **Einrichten:** `https://familie.deine-domain.de/install.html` öffnen und eure beiden Namen und
   Passwörter eingeben. Den angezeigten **Wiederherstellungscode** aufschreiben.
   Danach ist die Einrichtungsseite gesperrt.
4. **Aufs Handy:** iPhone: Safari → Teilen → „Zum Home-Bildschirm“. Android: Chrome → Menü → „App installieren“.

## Als App nutzen (PWA)

Die Familien-App ist eine **Progressive Web App**: Sie wird wie eine echte App installiert,
bekommt ein eigenes Symbol und läuft ohne Browserleiste.

- **Installieren:** Android/Chrome zeigt auf der Startseite „Als App installieren“. Auf dem iPhone
  steht dort die Anleitung (Safari → Teilen → „Zum Home-Bildschirm“).
- **Offline:** Die App startet auch ohne Internet und zeigt den letzten Stand. Was ihr offline
  ändert (z. B. im Supermarkt abhaken), wird gespeichert und automatisch übertragen, sobald wieder
  Internet da ist. Oben zeigt eine Leiste „Offline · n Änderungen warten“.
  Passwort ändern und Daten übernehmen gehen nur mit Internet.
- **Kurzbefehle:** Lange auf das App-Symbol drücken → Einkaufsliste, Neue Aufgabe, Heute im Kalender, Neuer Termin.
- **Teilen:** Auf Android könnt ihr Text aus anderen Apps an die Familien-App teilen, z. B. eine
  Zutatenliste. Jede Zeile wird ein Artikel auf der Einkaufsliste, oder alles wird eine Aufgabe.
- **Zahl am Symbol:** Neue Aufgaben, die du annehmen musst, erscheinen als Zahl am App-Symbol,
  wo das Gerät es unterstützt.
- **Updates:** Nach einem Pull erscheint in der App „Neue Version verfügbar → Aktualisieren“.

## Updates

In Plesk unter **Git** auf **Updates abrufen** (Pull) klicken. Dann ist die neue Version online.

Für automatische Updates nach jedem Push zeigt Plesk unter *Git → Repository-Einstellungen* eine
**Webhook-URL**. Diese auf GitHub unter *Settings → Webhooks* eintragen.

Eure Daten bleiben bei jedem Pull erhalten, weil sie nicht im Repository liegen.

## Daten von Netlify übernehmen

1. Die neue App auf Plesk einrichten (siehe oben), am besten mit **denselben Namen** wie auf Netlify.
   Dann werden Aufgaben und Termine automatisch der richtigen Person zugeordnet.
2. In der neuen App oben rechts auf die zwei Kreise tippen → **Daten übernehmen …**
3. „Andere App (Netlify)“ ist vorausgewählt, die Adresse ist schon eingetragen → **Verbinden**.
4. Auswählen, wer du dort bist, dein **Netlify-Passwort** eingeben → **Übernehmen**.

Übernommen werden Einkäufe, Aufgaben, Termine, Geburtstage und Erinnerungen. Euer Plesk-Server
holt die Daten direkt bei Netlify ab. Das Passwort wird dafür nur einmal benutzt und nicht gespeichert.
„Dazunehmen“ kann gefahrlos mehrfach laufen, es entstehen keine doppelten Einträge.

## Sicherung

Unter **Einstellungen → Sicherung herunterladen** bekommt ihr alle Einträge als `.json`-Datei.
Über **Daten übernehmen … → Sicherungsdatei** lässt sie sich wieder einspielen, auch auf einem
anderen Server. Passwörter sind nicht in der Datei.

## Wo liegen die Daten?

Die App sucht sich den ersten beschreibbaren Ort:

1. Den Ordner aus der Umgebungsvariable `FAMILIENAPP_DATA`, falls gesetzt.
2. `../private/familienapp/` – bei Plesk der Ordner `private` neben `httpdocs`. Er ist aus dem
   Internet nicht erreichbar. **Das ist der Normalfall.**
3. `data/` im App-Ordner. Diesen Ordner sperrt `data/.htaccess`.

Die Datei heißt `familie.sqlite`. **Sicherung:** Diese Datei regelmäßig herunterladen, oder die
Plesk-Sicherung aktivieren, die den Ordner `private` einschließt.

## Hinweise

- `.htaccess` erzwingt HTTPS und sperrt interne Dateien. Sie wirkt mit Apache, dem Plesk-Standard.
  Läuft die Domain nur mit nginx, liegen die Daten trotzdem sicher in `private`.
- Benachrichtigungen kommen, solange die App offen ist oder im Hintergrund läuft.
