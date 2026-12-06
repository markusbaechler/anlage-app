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
