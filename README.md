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

## Portfolio Genius

Der Bereich **Lage** und die Karte auf der Startseite führen zum Portfolio Genius: ein Fragebogen (Präferenzen), das monatliche Lagebild und ein nachvollziehbarer ETF-Mix für den Basisplan (50 % des Vermögens). Der Neutralanker mischt MSCI-ACWI-Marktkapitalisierung und IWF-BIP-Anteile (Standard 50/50). Regionen lassen sich von «raus (0 %)» bis «stark über» setzen, optional mit einem direkten Gewicht. Bewertung, Meinungen und eine Diversifikationskappe (Standard 45 %) führen zum Mix; Lagebild-Tilts heben eine auf 0 % gesetzte Region nicht wieder an. Annahmen und Quellen liegen in `app/data/bl-annahmen-2026-12.json`. Universum und Lagebild liegen in `app/data/etf-universum.json` und `app/data/lagebild-2026-12.json` und können in den Einstellungen durch eine neuere Datei ersetzt werden. Der Knopf «Als Basisplan übernehmen» schreibt die Gewichte in den Aufbauplan. Kennzahlen stammen aus justETF (abgerufen 06.12.2026) und den im Lagebild genannten Quellen. Keine Anlageberatung. Saxo-Verfügbarkeit: «SIX-kotiert, wahrscheinlich» – vor dem Kauf in der Saxo-Suche prüfen.
