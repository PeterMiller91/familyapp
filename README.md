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

## Aufgaben auf den Tag verteilen

**Kalender → Tag → Aufgaben verteilen** zeigt alle offenen Aufgaben ohne Zeitblock, fällige zuerst.
Eine Aufgabe nach unten in die Spalte einer Person ziehen (oder antippen), bei Bedarf Zeit, Dauer und
Person anpassen und mit **Zeitblöcke einplanen** speichern. Was die andere Person betrifft, ist
„angefragt“, bis sie es annimmt. Wird der Zeitblock gelöscht, bleibt die Aufgabe bestehen.

**Vorschläge:** Der zweite Reiter zeigt, was im Haushalt anfällt, zuerst was gerade dran ist („Bad putzen, zuletzt vor 9 Tagen“).
Einen Vorschlag wie eine Aufgabe ziehen oder antippen; erst beim Einplanen wird daraus eine echte Aufgabe. „Zuletzt“ kommt vom Abhaken,
auch bei selbst angelegten Aufgaben mit gleichem Titel. Unter **Alle ansehen** lassen sich Abstand und Dauer anpassen (auf den Namen tippen),
Unpassendes ausblenden und eigene Vorschläge anlegen. Das gilt für beide Personen. Die eingebaute Liste steht in `api.php` (`CHORES`).

## Kalender im Querformat

Handy im Kalender quer drehen oder oben auf den Dreh-Knopf tippen (geht auch mit Drehsperre): **Woche** zeigt die sieben Tage nebeneinander mit Uhrzeiten, **Monat** alle Tage mit Uhrzeit
und Titel. Passt nicht alles in einen Tag, steht dort z. B. „+2“; Antippen öffnet den Tag. Die Menüleiste ist im Querformat
ausgeblendet und kommt beim Zurückdrehen wieder.

**Ein- und ausblenden:** Im Querformat in der Monatsansicht auf das Auge tippen. Termine, Aufgaben und Erinnerungen lassen sich einzeln
ausblenden. Geburtstage bleiben stehen, Kategorie-Zeitblöcke zählen als Termin. Die Auswahl merkt sich das Gerät und gilt auch beim Drucken.

**Monat drucken:** Im Querformat in der Monatsansicht auf das Drucker-Symbol tippen. Der ganze Monat kommt auf ein Blatt A4 quer,
auch Einträge, die am Bildschirm hinter „+2“ stehen. Im Druckdialog lässt sich statt eines Druckers auch „Als PDF speichern“ wählen.

## Farben für Erinnerungen

Beim Anlegen oder Bearbeiten einer Erinnerung lässt sich eine von zehn Farben wählen. „Wie die Person“ ist voreingestellt.
Die Farbe gilt in der Erinnerungsliste, im Kalender, auf der Startseite und im Android-Widget.

## Rezepte

Im Tab **Rezepte** stellst du ein: Ernährung (vegan, vegetarisch, pescetarisch, omnivor), Personen,
Anzahl Vorschläge, Kalorien höchstens (je Portion oder je Gericht), Mahlzeit, Zeit und kinderfreundlich.

- **Rezeptsammlung:** 92 Rezepte sind eingebaut (`rezepte.json`) und funktionieren auch offline.
  Die Sammlung entsteht aus `tools/rezepte_build.py`; nach einer Änderung dort `python3 tools/rezepte_build.py` ausführen.
- **Rezept öffnen:** Die Personenzahl rechnet die Mengen um. Zutaten, die ihr schon habt, wählt ihr ab. Salz, Öl und Ähnliches
  sind schon abgewählt. Dann „Zutaten auf die Einkaufsliste“ tippen. Die Zutaten landen in den passenden Kategorien,
  mit einem Etikett, für welches Gericht sie sind.
- **Favoriten und eigene Rezepte:** Mit dem Herz merkt ihr ein Rezept. Unter „Favoriten → Eigenes“ legt ihr eigene Rezepte an
  (Zutaten einfach als Text, z. B. „200 g Mehl“).
- **KI-Vorschläge (optional):** „Neue Ideen von der KI“ lässt Claude passende Rezepte erfinden. Dafür braucht es
  einmalig zwei Dinge:
  1. **Die KI-Bibliothek auf dem Server.** In Plesk unter **Git** die *zusätzlichen Bereitstellungsaktionen* aktivieren und
     `composer install --no-dev` eintragen. Oder in Plesk **PHP Composer** öffnen und „Installieren“ klicken.
     Danach gibt es den Ordner `vendor/`. Er liegt nicht im Repository.
  2. **Einen API-Schlüssel von Anthropic:** Auf console.anthropic.com unter „API Keys“ einen Schlüssel erstellen und in der App unter
     **Einstellungen → KI-Rezepte** eintragen. Er bleibt auf eurem Server und wird nie wieder angezeigt.
     Alternativ auf dem Server die Umgebungsvariable `ANTHROPIC_API_KEY` setzen.

  Eine KI-Suche kostet je nach Anzahl ein paar Cent. Die Kalorien sind von der KI geschätzt.
- **Aus dem Vorrat kochen:** Unter **Einkauf → Vorrat** (oder Rezepte → Filter) schlägt die KI drei Rezepte mit den
  vorhandenen Lebensmitteln vor. Dafür gehen Name, Marke, Menge und Haltbarkeit der Lebensmittel an die KI. Nur für die
  Person, der der Vorrat gehört.

### Rezeptkatalog mit Fotos (TheMealDB)

Unter **Rezepte → Entdecken** scrollt ihr durch rund 800 Rezepte mit Fotos aus der freien Datenbank
[TheMealDB](https://www.themealdb.com), zusammen mit der eingebauten Sammlung und euren eigenen Rezepten.
Es gibt eine Suche und die Filter Vegan, Veggie, Fisch, Fleisch, Dessert und Schnell.

- **Einrichten:** Beim ersten Öffnen auf **„Katalog laden“** tippen (ca. 20 Sekunden).
- **Auf Deutsch:** Die Rezepte kommen auf Englisch. Mit eingetragenem KI-Schlüssel erscheint **„Übersetzen“**.
  Claude übersetzt dann alle Rezepte einmalig, rechnet die Mengen pro Person um und schätzt Kalorien und
  Ernährungsform. Das läuft als Batch im Hintergrund (halber Preis, meist unter einer Stunde, einmalig ca. 5–8 €).
  Die App darf dabei geschlossen sein. Die Ergebnisse holt sie beim nächsten Öffnen ab.
- **Gemeinsam wählen:** Jeder tippt für sich ♥ oder ✕. Rezepte, die der andere schon mag, kommen zuerst.
  Mögt ihr beide dasselbe, ist es ein **Match**. Unter **Favoriten → Matches** stehen alle Matches.
- Die Fotos werden direkt von TheMealDB geladen. Die Quelle steht bei jedem Rezept.

## Vorrat mit Barcode-Scanner

Unter **Einkauf → Vorrat** (nur für die Person, die bei der Einrichtung als Erste eingetragen wurde):

- **Scannen:** Kamera auf den Barcode (EAN) halten. *Einlagern* zählt +1, *Verbrauchen* −1.
  Dieselbe Packung zählt erst wieder, wenn sie kurz aus dem Bild war.
- Neue Produkte kommen mit Name, Marke, Größe und Foto aus **Open Food Facts** (kostenlos, ohne Anmeldung).
  Unbekannte Barcodes trägst du einmal selbst ein, danach kennt die App sie.
- Lagerort, Anzahl und Mindesthaltbarkeit (Erinnerung 3 Tage vorher, Hinweis auf der Startseite).
- **Gekocht:** Im Rezept zieht **„Gekocht – vom Vorrat abziehen“** die Zutaten für die gewählte Personenzahl ab, auch
  angebrochene Packungen („offen: noch 300 g“). Dafür braucht der Artikel eine Größe, z. B. „500 g“. Was sich nicht
  umrechnen lässt, zeigt die App zum Antippen; alles lässt sich rückgängig machen.
- **Kein Doppelkauf:** Steht etwas schon im Vorrat, warnt die Einkaufsliste beim Eintragen; bei Rezepten
  sind vorhandene Zutaten schon abgewählt. In den Einstellungen lässt sich die Warnung auch für die andere
  Person einschalten – sie sieht dann nur Name und Anzahl des betroffenen Artikels, nie den ganzen Vorrat.
- Android/Chrome nutzt die eingebaute Barcode-Erkennung, iPhone/Safari die mitgelieferte Bibliothek in `lib/`
  (MIT/Apache-2.0, siehe `lib/LIZENZEN.txt`). Die Kamera braucht HTTPS.
- Der Server fragt Open Food Facts direkt ab (ausgehende HTTPS-Verbindung zu `world.openfoodfacts.org`).

## Familienbudget aus der Konto-CSV

**Start → Familienbudget** (nur für dieselbe Person wie der Vorrat, auch auf dem Server gesperrt):

1. Im Online-Banking die Umsätze des Gemeinschaftskontos als **CSV** herunterladen (bei der ING:
   Umsätze → Export → CSV).
2. In der App **CSV vom Gemeinschaftskonto einlesen**. Trennzeichen, Zeichensatz und Spalten werden
   erkannt und lassen sich ändern; die Zuordnung merkt sich die App je Bank. Schon eingelesene
   Buchungen werden übersprungen, Zeiträume dürfen sich also überlappen.
3. Bekannte Händler, Daueraufträge und alles, was in mindestens zwei Monaten vorkommt, ordnet die App
   selbst zu (Regelmäßiges ohne bekannte Kategorie landet unter „Sonstiges“). Nur bei unregelmäßigen,
   unbekannten Einnahmen und Ausgaben fragt sie nach. Mit „merken“ passiert auch das künftig automatisch.
   „Zählt nicht mit“ ist für Umbuchungen zwischen eigenen Konten.
4. Unter **Eingelesene CSV-Dateien** lässt sich jede Datei samt ihren Buchungen wieder löschen.
5. Unter **Budgets planen** den Monatsbetrag je Kategorie festlegen. Der Monat läuft ab dem 1.

Kontonummern werden vor dem Speichern entfernt. Die Buchungen liegen nur in eurer Datenbank, gehen
nicht an die KI und stehen in der Sicherung nur, wenn die berechtigte Person sie herunterlädt.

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

## Android-Widget

Zeigt auf dem Startbildschirm: neue Aufgaben zum Annehmen, heute, die nächsten 7 Tage, offene Aufgaben, Einkaufsliste
und Geburtstage. Bei der Person, der Vorrat und Budget gehören, auch bald ablaufende Lebensmittel und das Restbudget.
Antippen öffnet die passende Stelle der Familien-App. Ab Android 8.

1. Auf dem Android-Handy in der Familien-App oben rechts auf die zwei Kreise tippen → **Widget für den Startbildschirm** →
   **Widget-App herunterladen** und installieren. Android fragt dabei, ob Apps aus dieser Quelle erlaubt sind.
2. Zurück in der Familien-App: **Verbinden** → **Jetzt in der Widget-App öffnen** → **Verbinden**.
3. **Widget auf den Startbildschirm legen** tippen. Die Größe lässt sich danach ändern.

- Das Widget aktualisiert sich etwa alle 30 Minuten (Android kann das verzögern) und sofort über den Pfeil oben rechts.
- Es bekommt einen eigenen Schlüssel, der nur lesen darf, nicht dein Passwort. Handy verloren? In den Einstellungen
  **Alle meine Widgets trennen**. Pro Person sind 5 Geräte möglich, danach fällt das älteste heraus.
- **Selbst bauen:** Der Quelltext liegt in `android/` (JDK 17+, Android SDK 35, Gradle 8.13+). Tests: `gradle :app:testDebugUnitTest`.
  Fertige App: `WIDGET_KEYSTORE=/pfad/familien-widget.jks WIDGET_KEYSTORE_PASS=… gradle :app:assembleRelease`, dann
  `app/build/outputs/apk/release/app-release.apk` nach `widget/familien-widget.apk` kopieren und vorher `versionCode` erhöhen.
  Updates lassen sich nur mit demselben Schlüssel über die alte App installieren. Er gehört nicht ins Repository.
- Welche Einträge erscheinen, bestimmt der Server (`widgetData()` in `api.php`). Dafür braucht es keine neue App.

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
