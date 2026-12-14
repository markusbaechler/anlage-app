# Anlage-App (v15)

Persönlicher Anlage-Advisor: «Bin ich auf Kurs?» Statische PWA (HTML/JS/CSS, kein Build-Schritt). Gehandelt wird immer von Hand bei Saxo. **Keine Anlageberatung.**

**Live:** https://markusbaechler.github.io/anlage-app/

**Repository:** https://github.com/markusbaechler/anlage-app

## Lokal testen

```bash
cd app && python3 -m http.server 18431
# http://localhost:18431
```

Um den GitHub-Pages-Unterpfad (`/anlage-app/`) lokal nachzustellen:

```bash
python3 -m http.server 18431
# http://localhost:18431/app/  (oder einen Symlink anlage-app → app anlegen)
```

- Unit-Tests: `for t in tests/*.test.mjs; do node $t; done` (calc, analyse, entdecken, genius, ideas, routes, migrate, heute)
- Browser-Smoke-Test: `python3 tests/smoke.py http://localhost:18431/` (Playwright; leerer Start, Aufbauplan, Fachansicht pro Bildschirm, Monat abschliessen, Kauf erfassen mit Rüstungs-Hinweis, Mix, alle Zeilen der Karte, Sicherung, Migration v12→v14, alte Links, CSV-Import, Depot-Analyse mit dem synthetischen Testbericht: Upload, keine fremden Anfragen, Übernahme ohne Doppel, Löschen). Testdaten liegen nur in `tests/fixtures/` und sind frei erfunden.

Die App liegt in `app/`. GitHub Pages wird über GitHub Actions aus diesem Ordner veröffentlicht. Daten bleiben im Browser (localStorage); der Programmcode enthält keine persönlichen Daten.

Module: `js/calc.js` (Rechnungen), `js/etfs.js` (ETF-Vorschläge), `js/csv.js` (CSV + Spaltenzuordnung), `js/store.js` (localStorage, Sicherung), `js/migrate.js` (Datenmigration v12→v13→v14), `js/saxo-pdf.js` (Saxo-PDF lesen), `js/depot-analyse.js` (Depot-Analyse), `js/routes.js` (Bereiche, alte Links, Fachansicht pro Bildschirm), `js/heute.js` (eine nächste Handlung), `js/sitemap.js` (Karte alt → neu), `js/analyse.js` / `js/analyse-ui.js` (Analyse), `js/kurse.js` (Kursdatei), `js/dropbox-sync.js` (Dropbox-PKCE), `js/entdecken.js` / `js/entdecken-ui.js` (Entdecken), `js/app.js` (UI).

## Aufbau seit v13

Vier Bereiche statt neun, plus Zahnrad für Einstellungen:

- **Heute** (`#heute`): Ampel, Vermögen, genau *eine* nächste Handlung, alles andere klein unter «Danach». Thesen-Warnungen nur für Titel im eigenen Depot. Hinweise nur, wenn etwas zu tun ist.
- **Mein Depot** (`#depot`, `#depot/ausgleich`, `#depot/aufbau`, `#depot/positionen`): Bausteine mit Zielband, Ausgleich, Aufbauplan, Positionen (CSV-Import).
- **Ideen** (`#ideen`, `#ideen/entdecken`, `#ideen/merkliste`): Themen und Steckbriefe, Entdecken als Reiter, Merkliste.
- **Verstehen** (`#verstehen/…`: lage, risiko, ziel, durchblick, rueckblick, journal, steuern, brief, karte): Klartext-Zahlen, Fachbegriffe per Antippen, Rechenweg in den Details.
- Geführte Abläufe: **Kauf erfassen** (`#kauf/1`–`4`: Titel, Advocatus Diaboli + Durchblick, Betrag gegen Limite, Erwartung + Pre-Mortem; bei Rüstungsnähe Bestätigung nötig), **Monat abschliessen** (`#monat/1`–`3`), **Mix neu rechnen** (`#mix/1`–`3`, Fundament-Genius).
- **Fachansicht** pro Bildschirm (Schalter oben rechts, gemerkt in `localStorage["anlage-app-fach"]`, Standard aus).
- Alte Links (`#analyse/…`, `#entdecken/…`, `#genius/…`, `#lage`, `#themen/…` usw.) werden umgeleitet. Vollständige Karte: [`docs/sitemap-v13.md`](docs/sitemap-v13.md).
- Daten: `localStorage["anlage-app-v1"]` bleibt; die Migration ergänzt nur `schema: 13` und `ui` und legt vorher einmalig eine Kopie unter `anlage-app-v1-vor-v13` an (in den Einstellungen herunterladbar).
- Die klickbare Skizze liegt weiter unter `/skizze/`, ist aber nicht verlinkt.

## Nur echte Angaben in Mein Depot (v16)

- **Mein Depot** zählt nur Positionen (erfasst oder aus dem Saxo-Bericht) und echtes Cash (Saxo-Bericht oder von dir erfasst). Das Plankapital des Aufbauplans (z. B. CHF 500'000 über 3 bis 5 Jahre) ist eine **Planzahl**: Es steht nur unter «Aufbau», ist dort als «Plan» gekennzeichnet und zählt weder als Gesamtvermögen noch als Liquidität.
- Ursache bis v15: Beim Anlegen des Aufbauplans war «als Liquidität erfassen» vorangekreuzt und kopierte das Plankapital in die Liquidität. Das Häkchen und die Kopie sind entfernt.
- Quelle des Cash: Feld `liquiditaetQuelle` (`saxo` mit Stichtag oder `manuell`). Plan-Haken und Monatseinzahlung ändern das Cash nur, wenn eine echte Quelle vorhanden ist.
- Migration v15 → v16 (verlustfrei): Entspricht die Liquidität dem Plankapital (oder dem daraus abgeleiteten Plan-Rest), wird sie auf 0 gesetzt; das Plankapital bleibt im Plan. Die Sicherheitskopie des unveränderten Zustands liegt unter `anlage-app-v1-vor-v16` (Einstellungen → «Sicherheitskopie vor v16 exportieren»). Anderes, selbst erfasstes Cash bleibt und gilt als «von dir erfasst». Ein einmaliger Hinweis erklärt die Änderung.
- Ohne echte Daten zeigen «Ist gegen Soll» und die Ampel den Leerzustand «Noch keine echten Positionen. Saxo-Bericht laden oder Position erfassen.», keine 0-%-Balken.
- Balken-Layout: Beschriftung und Wert stehen über dem Balken (`.isb`); die Klasse `.bar` aus den Listen `ul.bars` überdeckte vorher die Texte. Der Smoke-Test prüft per Bounding-Box bei 360, 390 und 1366 px, hell und dunkel, dass keine Beschriftung überlappt, abgeschnitten oder verdeckt ist.

## ETF-Bewertung und grösste Positionen (v15)

In der Depot-Analyse bekommt jeder ETF aus dem Bericht ein Urteil («passt gut / teilweise / nicht zu deinem Plan») mit Gründen: Kosten gegen den günstigsten vergleichbaren Vorschlag der App, Fondsgrösse, SIX-Linie, Replikation und Domizil, Regionen gegen deine Einstellungen (Europa, Schweiz-Maximum, Japan), Überschneidung, Konzentration (Top 10) und Bewertung (KGV/KBV nur, wo Anbieter oder Indexanbieter sie mit Datum ausweisen). «Grösste Positionen» rechnet Gewicht im ETF × deinen ETF-Wert plus direkt gehaltene Aktien, in % des investierten Kapitals, mit Abdeckung und Hinweis über der Kernposition-Limite. Liquidität bleibt in der Analyse vorerst draussen; alle Prozente beziehen sich auf das investierte Kapital. Daten: Abschnitt «bewertung» in app/data/depot-analyse-2026-12.json (je ETF Quelle und Stand).

## Depot-Analyse (v14)

`#depot/analyse` liest den Saxo-«Transaktions- und Saldenbericht» (PDF, Deutsch) und vergleicht ihn mit dem Plan: Überblick (Kontowert, Cash/investiert, G/V je Position), Bausteine gegen Zielbänder, Regionen per Look-through (Schätzung mit Quelle und Stand), Europa-Spanne gegen die Region-Einstellung, Vergleich mit den ETF-Vorschlägen, Kosten (Kommission, Umsatzabgabe Inland/Ausland, % vom Handelsvolumen, geschätzte Umrechnungskosten) und Aufbau. Optional «In Mein Depot übernehmen» mit Vorschau; idempotent über Saxo-Positions-ID/ISIN und Trade-ID.

- Datenschutz: Das PDF wird nur im Browser gelesen (pdf.js 6.5.438, Legacy-Build, unter `app/vendor/pdfjs/`, Apache-2.0, lazy geladen). Nichts wird hochgeladen. Gespeichert wird nur das Ergebnis unter `depotAnalyse` in `localStorage`; Kontonummern nur maskiert (letzte 3 Ziffern), kein Name, keine Adresse, kein Rohtext. «Bericht löschen» entfernt es.
- Daten: `app/data/depot-analyse-2026-12.json` (Länderaufteilung VALL laut Vanguard-Factsheet 31.08.2026, TER, Saxo-Umrechnungsgebühr, Umsatzabgabe) mit Quelle und Datum.
- Tests: `tests/saxo-pdf.test.mjs`, `tests/depot-analyse.test.mjs` mit `tests/fixtures/saxo-testbericht.pdf`. Dieser Bericht ist FREI ERFUNDEN (Konto CH-99999123, Zahlen erfunden) und wird von `tests/fixtures/make-saxo-testbericht.py` erzeugt. Echte Berichte gehören nie ins Repository.
- Migration: `schema: 14`, sonst nichts geändert; vorher einmalige Kopie unter `anlage-app-v1-vor-v14`.

## Darstellung

Helle und dunkle Darstellung (Button oben rechts, oder Systemeinstellung). Schriften sind lokal eingebettet und funktionieren offline.

## Ideen-JSON

Themen und Steckbriefe liegen in `app/data/ideas.json` (Stand Dezember 2026). In den Einstellungen kannst du eine neue monatliche Forschungsdatei laden — sowohl das kompakte App-Format als auch das reichere Recherche-Schema mit `themes`, `ideas`, `topPicks`, `helusPharma` und `asOf`. Die Datei ersetzt nur die angezeigten Ideen, nicht das Depot.

```json
{
  "asOf": "Schlusskurse 04.12.2026, abgerufen 06.12.2026",
  "themes": [{ "id": "wasser", "name": "Wasser", "kind": "gesetzt", "hypeLevel": "tief", "ideas": [] }],
  "topPicks": [],
  "helusPharma": {}
}
```

Die Beobachtungsliste (Stern) bleibt im Browser gespeichert (`localStorage`).

## Fundament-Genius (Portfolio Genius)

Der Bereich **Lage** und die Karte auf der Startseite führen zum Fundament-Genius: ein Fragebogen (Anlegerpräferenzen), das monatliche Lagebild (Markttendenz, Bewertung, Geopolitik), datierte Langfrist-Annahmen grosser Häuser (Vanguard, J.P. Morgan LTCMA, BlackRock, Research Affiliates) als Spanne, und eine Einschätzung der Konjunkturphase je Region (PMI, Zinskurve, OECD-CLI – Gewinnrevisionen lagen in diesem Lauf nicht prüfbar vor). Alles fliesst als begrenzte Views mit Konfidenz in ein Black-Litterman-light-Modell für den Aktien-Basisplan. Daneben zeigt der Genius das **gesamte Fundament**: Basisplan, Gold (0/5/10 %, Standard 5 %), optionale breite Rohstoffe (standardmässig aus), Liquidität und eigene Ideen, mit Donut und Frankenbeträgen auf das Zielvermögen.

Der Neutralanker mischt MSCI-ACWI-Marktkapitalisierung und IWF-BIP-Anteile (Standard 50/50). Regionen lassen sich von «raus (0 %)» bis «stark über» setzen, optional mit einem direkten Gewicht («Auf Modell zurücksetzen» löst Overrides). Bewertung, Meinungen und eine Diversifikationskappe (Standard 45 %) führen zum Mix; Lagebild-Tilts heben eine auf 0 % gesetzte Region nicht wieder an. Szenarien Basis/Bull/Bär zeigen die Haus-Spanne. Ein Kostenrechner schätzt TER, Saxo-Kommission, gesetzliche Umsatzabgabe, Devisenmarge und einen angenommenen Spread über 20 Jahre; gewählt wird die günstigste liquide SIX-Linie, Abweichungen (etwa eine thesaurierende statt einer CHF-Linie) sind in der Fachansicht begründet.

Annahmen: `app/data/bl-annahmen-2026-12.json`, `app/data/fundament-2026-12.json`. Universum und Lagebild: `app/data/etf-universum.json`, `app/data/lagebild-2026-12.json` (in den Einstellungen ersetzbar). App-Version im Footer und in den Einstellungen; bei einem Update erscheint ein Banner «Neue Version verfügbar – neu laden». Der Knopf «Als Basisplan übernehmen» schreibt die Gewichte in den Aufbauplan und gleicht Gold-Ziel und Gold-ETF an. Kennzahlen: justETF (06.12.2026) und die im Lagebild bzw. Fundament-JSON genannten Quellen. Keine Anlageberatung. Saxo-Verfügbarkeit: «SIX-kotiert, wahrscheinlich» – vor dem Kauf in der Saxo-Suche prüfen.


## Analyse (v10)

Der Tab **Analyse** bündelt die Profisichten, ohne die Navigation mit acht neuen Reitern zu füllen. Unterseiten:

| Bereich | Tiefer Link |
| --- | --- |
| Übersicht | https://markusbaechler.github.io/anlage-app/#analyse |
| Zielpfad (Monte-Carlo) | https://markusbaechler.github.io/anlage-app/#analyse/ziel |
| Durchblick (Look-through) | https://markusbaechler.github.io/anlage-app/#analyse/blick |
| Performance, Scoreboard | https://markusbaechler.github.io/anlage-app/#analyse/performance |
| Risiko / Szenarien | https://markusbaechler.github.io/anlage-app/#analyse/risiko |
| Kosten & Steuer-Ampel (KS 36) | https://markusbaechler.github.io/anlage-app/#analyse/kosten |
| Journal, Thesen-Wächter, Verhaltens-Spiegel | https://markusbaechler.github.io/anlage-app/#analyse/journal |
| Monatsbrief, Drucken, CSV | https://markusbaechler.github.io/anlage-app/#analyse/bericht |

Alle Modellzahlen (Monte-Carlo, VaR/CVaR, erwartete Volatilität) sind als Schätzung gekennzeichnet. Historische Stress-Analogien tragen Quelle und Datum; Gold ohne geprüfte Zahl im selben Fenster bleibt unberührt. Die Taiwan-Krise ist kein historisches Ereignis — die Schocks sind ausdrückliche, änderbare Annahmen. Performance: Modified Dietz und XIRR, wenn Kaufdaten vorliegen; ein echter TWR braucht eine lückenlose Kursreihe, die die App nicht speichert. Look-through der Kern-Welt-ETFs über das MSCI-World-Factsheet vom 30.11.2026 (Index-Näherung, nicht die exakte Fondsbestandsliste). Die Steuer-Ampel folgt den fünf Vorprüfungskriterien von Kreisschreiben Nr. 36 (ESTV, 27.07.2012) und ist ein Hilfsraster, keine Steuerberatung — unerfüllte Kriterien bedeuten nicht automatisch gewerbsmässigen Handel.

Quellen: `app/data/stress-szenarien-2026-12.json`, `app/data/etf-lookthrough-2026-12.json`.

**Journal:** Vor einem Kauf drei Gegenargumente (Advocatus Diaboli aus Steckbrief-Gegenthese plus datierte Warnsignale) und ein Pflicht-Pre-Mortem. Reviews nach 6 und 12 Monaten gegen das Nichtstun. Taktische Abweichungen mit Ablaufdatum. Abgelehnte Ideen («Was hat dein Nein gekostet?») brauchen eine Kurs-Historie seit dem Entscheiddatum.

**Kurse:** Die App lädt `app/data/kurse.json` (öffentlich, mit Quelle und Datum) und füllt Positionen nach ISIN/Ticker, sofern der Kurs nicht manuell festgehalten ist. Anzeige «Kurse vom …».

**Dropbox:** In den Einstellungen einen App-Key eintragen; OAuth 2 PKCE sichert auf Auslösung in den Dropbox-App-Ordner (`/anlage-app-backup.json`). Ohne Key bleibt der Sync inaktiv. Persönliche Depotdaten liegen nie im Git-Repository.

## Daten-Updater (öffentliche Marktdaten)

Box-seitig, im Ordner `updater/`. Es werden **nur öffentliche Marktdaten** geschrieben, niemals das persönliche Depot.

```bash
# Wöchentlich: Kurse, FX, ausgewählte Fundamentaldaten, Thesen-Status, Wochenhistorie
python3 updater/weekly.py

# Dieselben Dateien committen und pushen (nur app/data/kurse.json, thesen-status.json, kurs-historie/)
python3 updater/weekly.py --push

# Monatlich: mitgelieferte Recherche-JSON prüfen und nach app/data/ kopieren
python3 updater/monthly.py --lage pfad/lagebild-YYYY-MM.json
python3 updater/monthly.py --ideas pfad/ideas.json
python3 updater/monthly.py --brief pfad/monatsbrief-YYYY-MM.json
python3 updater/monthly.py --entdecken pfad/entdecken-YYYY-MM.json
python3 updater/monthly.py --push
```

Quelle der Kurse: inoffizielle Yahoo-Finance-API, oft verzögert, jeder Wert mit Zeitstempel. Einzelne Ticker, die nicht antworten, werden übersprungen (keine erfundenen Zahlen). Der wöchentliche Lauf fragt das ETF-Universum, die Ideen und alle Ticker der Entdecken-Datei ab; fehlende Börsen-Suffixe (.SW, .T, .L, .TO, .AX, …) werden wiederholt versucht.

## Entdecken (v12)

Der Tab **Entdecken** (kurz Entd.) zeigt je Thema die Top 10 der monatlichen Recherche mit Fundamentaldaten, Analystenmeinung (Konsens, Anzahl, Kursziel und Potenzial), Quelle und Datum. Unsichere oder nicht gegen den Geschäftsbericht gehaltene Zahlen tragen die Markierung «ungeprüft». Dazu kommen eine sortierbare Vergleichstabelle (auf dem Telefon seitlich wischbar, erste Spalte bleibt stehen), die dokumentierte Score-Zerlegung, eine begründete Top-3-Empfehlung mit Kategorie Kernposition oder Wette sowie die drei am stärksten über- und unterbewerteten Titel im Thema. Auf der Übersichtsseite stehen dieselben drei über- und unterbewerteten Titel über alle Themen hinweg.

| Bereich | Tiefer Link |
| --- | --- |
| Übersicht | https://markusbaechler.github.io/anlage-app/#entdecken |
| Energie | https://markusbaechler.github.io/anlage-app/#entdecken/energie |
| Gesundheit | https://markusbaechler.github.io/anlage-app/#entdecken/gesundheit |
| Quantencomputing | https://markusbaechler.github.io/anlage-app/#entdecken/quantencomputing |
| Nahrung | https://markusbaechler.github.io/anlage-app/#entdecken/nahrung |
| Wasser | https://markusbaechler.github.io/anlage-app/#entdecken/wasser |
| Robotik | https://markusbaechler.github.io/anlage-app/#entdecken/robotik |
| Qualität | https://markusbaechler.github.io/anlage-app/#entdecken/qualitaet |
| Stromnetze | https://markusbaechler.github.io/anlage-app/#entdecken/stromnetze |
| AMR | https://markusbaechler.github.io/anlage-app/#entdecken/amr |
| Alterung | https://markusbaechler.github.io/anlage-app/#entdecken/alterung |
| Kupfer | https://markusbaechler.github.io/anlage-app/#entdecken/kupfer |
| Roche (Genussschein) | https://markusbaechler.github.io/anlage-app/#entdecken/qualitaet/ROP.SW |

Der Stern setzt den Titel auf die Beobachtungsliste (`entdecken/{Thema}/{Yahoo-Symbol}`). «Kaufen erfassen» öffnet das Journal mit Advocatus Diaboli und Look-through-Prüfung (Durchblick); «Ablehnen» schreibt die Idee ins Scoreboard (`rejectedIdeas` mit Yahoo-Ticker). Titel mit Rüstungsnähe (BWXT, Teledyne, Japan Steel Works) werden nicht versteckt, sondern mit der Regel «Rüstung direkt: bewusst nicht» gekennzeichnet und sind keine Kaufempfehlung.

Score-Gewichte (dokumentiert in der Fachansicht, Summe 100): Bewertung 25, Qualität 20, Wachstum 15, Bilanz 10, Momentum 10, Analysten 10, wenig Hype 10. Der Fehlbewertungs-Index und die Scores sind Modellzahlen aus der Recherche-Datei (Perzentile im Thema), keine Prognose. Quelle der Kennzahlen: Yahoo Finance (inoffiziell) und Rechnungen daraus, Stand in der Datei. Keine Anlageberatung.

Datei: `app/data/entdecken-2026-12.json` (in den Einstellungen ersetzbar; monatlich mit `updater/monthly.py --entdecken`).
