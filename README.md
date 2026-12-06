# Anlage-App – Etappe 1 «Fundament»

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

- Rechentests: `node tests/calc.test.mjs`
- Browser-Smoke-Test: `python3 tests/smoke.py http://localhost:18431/` (Playwright)

Die App liegt in `app/`. GitHub Pages wird über GitHub Actions aus diesem Ordner veröffentlicht. Daten bleiben im Browser (localStorage); der Programmcode enthält keine persönlichen Daten.

Module: `js/calc.js` (Rechnungen), `js/etfs.js` (ETF-Vorschläge), `js/csv.js` (CSV + Spaltenzuordnung), `js/store.js` (localStorage, Sicherung), `js/demo.js` (Beispieldaten), `js/app.js` (UI).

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
