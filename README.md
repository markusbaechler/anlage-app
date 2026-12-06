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
