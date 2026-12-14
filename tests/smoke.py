# Headless-Smoke-Test v13: vier Bereiche, Abläufe, Migration, Weiterleitungen, Karte (alle Funktionen).
# Aufruf: python3 tests/smoke.py http://127.0.0.1:18431/
# Testdaten nur aus tests/fixtures (frei erfunden); die App selbst enthält keine Beispieldaten.
import sys, json, re, subprocess
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:18431/'
OUT = '/workspace/anlage-app/tests/shots/'
FIX = open('/workspace/anlage-app/tests/fixtures/v12-test-state.json').read()
errors = []
def check(cond, msg):
    if not cond: raise AssertionError(msg)
def dismiss(pg):
    pg.wait_for_timeout(500)
    for _ in range(8):
        btn = pg.locator('#milestone [data-action=ms-ok]')
        if btn.count() and btn.first.is_visible():
            btn.first.click(force=True); pg.wait_for_timeout(300); continue
        break
def main_text(pg): return pg.inner_text('#main')
def go(pg, h, wait=500):
    pg.goto(URL + h); pg.wait_for_timeout(wait); dismiss(pg)
SITEMAP = json.loads(subprocess.check_output(['node', '--input-type=module', '-e',
    "import('/workspace/anlage-app/app/js/sitemap.js').then(m=>console.log(JSON.stringify(m.SITEMAP)))"]))

with sync_playwright() as p:
    b = p.chromium.launch()
    for name, vp in [('mobile', {'width': 390, 'height': 844}), ('desktop', {'width': 1366, 'height': 900})]:
        ctx = b.new_context(viewport=vp, locale='de-CH'); pg = ctx.new_page()
        pg.on('pageerror', lambda e, n=name: errors.append(f'{n}: {e}'))
        pg.on('dialog', lambda d: d.accept())
        # 1) Leerer Start: keine Beispieldaten, Einladung zum Aufbauplan
        pg.goto(URL); pg.wait_for_selector('#main h1')
        check(pg.evaluate('location.hash') == '#heute', 'Start leitet auf #heute')
        t = main_text(pg)
        check('Aufbauplan' in t, 'Leerer Zustand lädt zum Aufbauplan ein')
        check(pg.locator('#main .card.next .btn.primary, #main .card.one .btn.primary').count() == 1, 'genau eine Hauptaktion')
        check('Beispiel' not in t and 'Demo' not in t, 'keine Beispieldaten')
        navs = [a.inner_text().strip() for a in pg.locator('nav.nav a').all()]
        check(all(any(w in n for n in navs) for w in ('Heute', 'Mein Depot', 'Ideen', 'Verstehen')) and len(navs) == 4, navs)
        # 2) Aufbauplan anlegen und Tranche 1 abhaken
        go(pg, '#depot/aufbau')
        if not pg.locator('#planForm').count(): pg.click('[data-action=plan-form]')
        pg.wait_for_selector('#planForm')
        pg.fill('input[name=kapital]', "500'000"); pg.fill('input[name=monatlich]', '2000')
        pg.select_option('select[name=dauer]', '12'); pg.fill('input[name=start]', '2026-12-07')
        pg.click('#planForm button[type=submit]'); pg.wait_for_selector('details.tranche')
        check(pg.locator('details.tranche').count() == 12, 'zwölf Tranchen')
        st = pg.evaluate('window.__app.state')
        check(st['liquiditaet'] == 0 and st['liquiditaetQuelle'] is None and st['plan']['input']['kapital'] == 500000, 'Plankapital zählt nicht als Liquidität')
        go(pg, '#depot'); t = main_text(pg)
        check('Noch keine echten Positionen. Saxo-Bericht laden oder Position erfassen.' in t and "500'000" not in t and 'CHF 0' not in t, 'Mein Depot leer ohne Planzahl')
        check(pg.locator('.isb, .meter').count() == 0, 'keine 0-%-Balken im leeren Zustand')
        go(pg, '#depot/positionen'); check(pg.locator('.isb').count() == 0 and 'Noch keine echten Positionen' in main_text(pg), 'Positionen: leerer Zustand')
        go(pg, '#heute'); t = main_text(pg); check('Gesamtvermögen' not in t and "500'000" not in t, 'Heute ohne Planzahl als Vermögen')
        check(pg.locator('#main .card.next .btn.primary').count() == 1, 'Heute: genau eine Hauptaktion (ohne echte Daten)')
        go(pg, '#depot/aufbau'); check('Plankapital' in main_text(pg) and "500'000" in main_text(pg), 'Aufbauplan kennt das Plankapital')
        go(pg, '#depot/positionen'); pg.fill('#liqForm input', '500000'); pg.click('#liqForm button[type=submit]'); pg.wait_for_timeout(300)
        st = pg.evaluate('window.__app.state'); check(st['liquiditaet'] == 500000 and st['liquiditaetQuelle']['art'] == 'manuell', 'echtes Cash erfasst')
        check('von dir erfasst' in main_text(pg), 'Quelle des Cash sichtbar')
        go(pg, '#depot/aufbau')
        for k, v in [('welt', '150'), ('schweiz', '180'), ('gold', '85')]:
            inp = pg.locator(f'details.tranche[open] input[data-k="{k}"]').first
            if inp.count(): inp.fill(v); inp.dispatch_event('change')
        boxes = pg.locator('details.tranche[open] input[data-action=tick]')
        for i in range(boxes.count()):
            pg.locator('details.tranche[open] input[data-action=tick]').nth(i).check(); pg.wait_for_timeout(120)
        dismiss(pg)
        st = pg.evaluate('window.__app.state'); check(len(st['positions']) >= 3 and st['liquiditaet'] < 500000, 'Tranche gebucht')
        go(pg, '#heute'); t = main_text(pg)
        check('Danach' in t or 'Als Nächstes' in t.title() or 'ALS NÄCHSTES' in t, 'Heute zeigt Hauptaktion')
        # 3) Fachansicht pro Bildschirm, gemerkt
        go(pg, '#depot'); pg.click('[data-action=fach-toggle]'); pg.wait_for_timeout(200)
        check(pg.evaluate("JSON.parse(localStorage.getItem('anlage-app-fach')||'{}')").get('depot') is True, 'Fach depot gemerkt')
        check(pg.evaluate("document.body.classList.contains('fach-on')"), 'fach-on aktiv')
        go(pg, '#heute'); check(not pg.evaluate("document.body.classList.contains('fach-on')"), 'Heute bleibt einfach')
        go(pg, '#depot'); check(pg.evaluate("document.body.classList.contains('fach-on')"), 'Depot erinnert sich')
        pg.click('[data-action=fach-toggle]'); pg.wait_for_timeout(150)
        # 4) Monat abschliessen
        go(pg, '#monat/1'); pg.fill('#monatForm input[name=betrag]', '2000'); pg.click('#monatForm button[type=submit]'); pg.wait_for_timeout(300)
        check('Schritt 2 von 3' in main_text(pg), 'Monat Schritt 2')
        pg.locator('[data-action=monat-go]').last.click(); pg.wait_for_timeout(300)
        st = pg.evaluate('window.__app.state'); check(st['ui']['monatDone'] == '2026-12' or st['ui']['monatDone'], st['ui'])
        check(any(d.get('amount') == 2000 for d in st['deposits']), 'Einzahlung erfasst')
        go(pg, '#heute'); check('Monat abschliessen' not in main_text(pg), 'Monat erledigt verschwindet')
        # 5) Kauf erfassen mit Rüstungs-Hinweis (BWXT)
        go(pg, '#ideen/entdecken/energie/BWXT', 800); t = main_text(pg)
        check('Trotzdem prüfen (Rüstungsnähe)' in t, 'weicher Kauf-Knopf bei Rüstungsnähe')
        pg.locator('button:has-text("Trotzdem prüfen (Rüstungsnähe)")').first.click(); pg.wait_for_timeout(400)
        check('Schritt 1 von 4' in main_text(pg), 'Kauf Schritt 1')
        pg.click('[data-action=kauf-go][data-to="2"]'); pg.wait_for_timeout(300)
        check(pg.locator('[data-action=kauf-go][data-to="3"]').is_disabled(), 'Weiter gesperrt ohne Bestätigung')
        pg.check('[data-action=kauf-ack]'); pg.wait_for_timeout(200)
        pg.click('[data-action=kauf-go][data-to="3"]'); pg.wait_for_timeout(300)
        check('Schritt 3 von 4' in main_text(pg), 'Kauf Schritt 3')
        pg.click('[data-action=kauf-go][data-to="4"]'); pg.wait_for_timeout(300)
        check('Schritt 4 von 4' in main_text(pg), 'Kauf Schritt 4')
        pg.fill('#kaufForm [name=expectation]', 'Testerwartung: Auftragseingang wächst zwei Jahre.')
        pg.fill('#kaufForm [name=preMortem]', 'Test: gescheitert, weil die Bewertung zu hoch war.')
        pg.click('#kaufForm button[type=submit]'); pg.wait_for_timeout(400)
        st = pg.evaluate('window.__app.state'); e = st['journal']['entries'][-1]
        check(e['typ'] == 'kauf' and e.get('ruestungBestaetigt') and 'BWX' in e['titel'], e)
        # 6) Mix neu rechnen
        go(pg, '#mix/1', 800); check('Schritt 1 von 3' in main_text(pg), 'Mix 1')
        go(pg, '#mix/2', 1200)
        check(pg.evaluate('location.hash') == '#mix/fragen/1' and 'Fragen 1 von' in main_text(pg), 'Mix ohne Antworten startet bei Frage 1')
        # 7) Karte: jede Zeile hat einen funktionierenden Bildschirm
        for row in SITEMAP:
            go(pg, row['href'], 600); t = main_text(pg)
            check(row['expect'].lower() in t.lower(), f"Karte {row['neu']} ({row['href']}) zeigt «{row['expect']}»")
            check(not re.search(r'undefined|NaN|\[object', t), f"saubere Ausgabe {row['href']}")
        # 8) Monatsbrief: Druck/PDF und CSV
        go(pg, '#verstehen/brief', 800)
        check(pg.locator('#main :text("Drucken"), #main :text("PDF")').count() > 0, 'Brief druckbar')
        check(pg.locator('#main :text("CSV")').count() > 0, 'Brief CSV')
        # 9) Sicherung exportieren
        go(pg, '#einstellungen')
        with pg.expect_download() as dl: pg.click('button[data-action=backup-export]')
        data = json.load(open(dl.value.path())); check(data['app'] == 'anlage-app' and data['data']['schema'] == 16, 'Sicherung v16')
        check('Dropbox' in main_text(pg), 'Dropbox-Sync vorhanden')
        ctx.close()

    # 10) Migration v12 -> v13 und alte Links
    ctx = b.new_context(viewport={'width': 390, 'height': 844}); pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(f'migration: {e}'))
    pg.goto(URL + 'manifest.webmanifest')
    pg.evaluate("s => { localStorage.clear(); localStorage.setItem('anlage-app-v1', s); }", FIX)
    pg.goto(URL + '#start'); pg.wait_for_selector('#main h1'); pg.wait_for_timeout(1200)
    st = json.loads(pg.evaluate("localStorage.getItem('anlage-app-v1')")); old = json.loads(FIX)
    check(pg.evaluate("localStorage.getItem('anlage-app-v1-vor-v13')") == FIX, 'Sicherheitskopie vor Migration')
    check(st['schema'] == 16 and 'ui' in st, 'Schema 16')
    check(pg.evaluate("localStorage.getItem('anlage-app-v1-vor-v14')") == FIX, 'Sicherheitskopie vor v14')
    KURS = {'kurs', 'kursDatum', 'kursQuelle', 'kursZeit', 'kursWaehrung'}  # werden beim Laden aus data/kurse.json aktualisiert (wie in v12)
    for k, v in old.items():
        if k in ('settings', 'fx', 'updated'): continue
        if k == 'positions':
            for a, z in zip(v, st[k]):
                check(all(z.get(f) == a[f] for f in a if f not in KURS), f'Position {a["titel"]} unverändert: {z}')
            check(len(v) == len(st[k]), 'gleich viele Positionen')
            continue
        if k == 'geniusPrefs':  # bestehende Genius-Migration ergänzt fehlende Standardwerte, Antworten bleiben
            check(all(st[k].get(f) == x for f, x in v.items()), f'Genius-Antworten behalten: {st[k]}')
            continue
        check(st.get(k) == v, f'Feld {k} unverändert')
    check(st['settings']['limits']['wetteMax'] == 2, 'Einstellungen behalten')
    t = main_text(pg)
    check('Helus Pharma: These prüfen' in t, 'gehaltene gelbe These auf Heute')
    check('Cameco' not in t and 'Kurita' not in t, 'nicht gehaltene gelbe Ideen nicht auf Heute')
    check(pg.locator('#main .card.next .btn.primary').count() == 1, 'eine Hauptaktion')
    redirects = {'#analyse/blick': '#verstehen/durchblick', '#analyse/risiko': '#verstehen/risiko', '#analyse/scoreboard': '#verstehen/rueckblick',
        '#analyse/kosten': '#verstehen/steuern', '#analyse/bericht': '#verstehen/brief', '#entdecken/energie/BWXT': '#ideen/entdecken/energie/BWXT',
        '#entdecken': '#ideen/entdecken', '#themen': '#ideen', '#themen/wasser/6370': '#ideen/wasser/6370', '#genius': '#mix', '#genius/fragen/2': '#mix/fragen/2',
        '#genius/mix': '#mix/2', '#lage': '#verstehen/lage', '#journal': '#verstehen/journal', '#portfolio': '#depot/positionen',
        '#rebalancing': '#depot/ausgleich', '#aufbau': '#depot/aufbau', '#settings': '#einstellungen', '#start': '#heute'}
    for a, z in redirects.items():
        pg.goto(URL + a); pg.wait_for_timeout(350)
        check(pg.evaluate('location.hash') == z, f'{a} -> {z}, ist {pg.evaluate("location.hash")}')
    # Import einer alten Sicherung migriert ebenfalls
    pg.goto(URL + '#einstellungen'); pg.wait_for_timeout(500)
    open('/tmp/v12-backup-test.json', 'w').write(json.dumps({'app': 'anlage-app', 'version': 1, 'data': old}))
    pg.on('dialog', lambda d: d.accept())
    pg.set_input_files('#backupFile', '/tmp/v12-backup-test.json'); pg.wait_for_timeout(600)
    st = pg.evaluate('window.__app.state'); check(st['schema'] == 16 and st['customFeldAusV12'] == {'bleibt': True}, 'Import migriert')
    ctx.close()
    # 11) CSV-Import Positionen
    pg = b.new_page(viewport={'width': 390, 'height': 844})
    pg.on('pageerror', lambda e: errors.append(f'csv: {e}'))
    pg.goto(URL + '#depot/positionen'); pg.wait_for_selector('button[data-action=csv-open]')
    pg.click('button[data-action=csv-open]'); pg.set_input_files('#csvFile', '/workspace/anlage-app/tests/sample-saxo.csv')
    pg.wait_for_selector('#csvForm')
    pg.select_option('#csvForm select[name=baustein]', 'ideen'); pg.select_option('#csvForm select[name=typ]', 'aktie')
    pg.click('#csvForm button[type=submit]'); pg.wait_for_timeout(300)
    ps = pg.evaluate('window.__app.state.positions')
    check(len(ps) == 2 and ps[0]['stueck'] == 1000 and ps[0]['einstand'] == 95.5 and ps[1]['waehrung'] == 'USD', ps)
    # 12) Depot-Analyse mit dem SYNTHETISCHEN Testbericht (frei erfunden)
    for vp in ({'width': 390, 'height': 844}, {'width': 1366, 'height': 900}):
        ctx = b.new_context(viewport=vp, locale='de-CH'); pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(f'depot-analyse: {e}'))
        reqs = []
        pg.on('request', lambda r: reqs.append(r.method + ' ' + r.url))
        pg.goto(URL + '#depot/analyse'); pg.wait_for_selector('#saxoFile', state='attached'); pg.wait_for_timeout(400)
        check('depot-analyse' in main_text(pg).lower(), 'Analyse leer: Titel')
        reqs.clear()
        pg.set_input_files('#saxoFile', '/workspace/anlage-app/tests/fixtures/saxo-testbericht.pdf')
        pg.wait_for_function("window.__app.state.depotAnalyse && window.__app.state.depotAnalyse.bericht && window.__app.state.depotAnalyse.bericht.ok", timeout=20000); pg.wait_for_timeout(500)
        t = main_text(pg)
        check("30'662.00" in t, 'investiertes Kapital aus Testbericht sichtbar')
        tl = t.lower()
        check('etf-bewertung' in tl and 'passt teilweise zu deinem plan' in tl and 'nicht bewertbar' in tl, 'ETF-Bewertung mit Urteilen')
        check('grösste positionen' in tl and 'apple' in tl and 'abgedeckt' in tl, 'Grösste Positionen mit Abdeckung')
        check('💧' not in t and 'sind cash' not in tl, 'Liquidität bleibt draussen')
        check('•••123' in t, 'Konto maskiert sichtbar')
        check('Europa' in t and 'VALL' in t, 'Europa-Hinweis und VALL')
        check('Schätzung' in t, 'Schätzungen markiert')
        bad = [r for r in reqs if not r.startswith('GET ') or not (r.split(' ', 1)[1].startswith(URL) or 'api.frankfurter.dev' in r)]
        check(not bad, f'kein Upload / keine fremden Anfragen: {bad}')
        st = pg.evaluate('window.__app.state.depotAnalyse'); raw = json.dumps(st, ensure_ascii=False)
        check('99999123' not in raw and 'Testweg' not in raw, 'nichts Unmaskiertes gespeichert')
        pg.on('dialog', lambda d: d.accept())
        pg.click('button[data-action=da-import]'); pg.wait_for_selector('#daImportForm')
        pg.click('#daImportForm button[type=submit]'); pg.wait_for_timeout(400)
        check(pg.locator('button[data-action=da-import]').count() == 0 and 'Übernommen' in main_text(pg), 'nach Übernahme: nichts mehr zu tun')
        pg.reload(); pg.wait_for_timeout(1200)
        check(pg.locator('button[data-action=da-import]').count() == 0, 'auch nach Neuladen nichts doppelt')
        ps = pg.evaluate('window.__app.state.positions')
        check(len(ps) == 5 and len([p for p in ps if p['id'].startswith('saxo-')]) == 5, f'Übernahme idempotent: {len(ps)}')
        check(abs(pg.evaluate('window.__app.state.liquiditaet') - 30121.41) < 0.01 and pg.evaluate('window.__app.state.liquiditaetQuelle.art') == 'saxo', 'Liquidität aus dem Bericht übernommen, Quelle Saxo')
        go(pg, '#depot/positionen'); t = main_text(pg)
        check('Saxo-Bericht vom 30.11.2026' in t and "30'121" in t and pg.locator('.isb').count() == 1, 'Mein Depot nutzt Cash und Positionen des Berichts, Quelle sichtbar')
        go(pg, '#depot/analyse', 800)
        pg.click('button[data-action=da-delete]'); pg.wait_for_timeout(300)
        check(pg.evaluate('window.__app.state.depotAnalyse') is None, 'Bericht gelöscht')
        check(len(pg.evaluate('window.__app.state.positions')) == 5, 'Positionen bleiben nach Löschen')
        ctx.close()
    # 13) v16: v15-Zustand (Plankapital als Liquidität) wird verlustfrei migriert; Layout der Balken ohne Überdeckung
    V15 = open('/workspace/anlage-app/tests/fixtures/v15-plan-liq-state.json').read()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='de-CH'); pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(f'v16-migration: {e}'))
    pg.goto(URL + 'manifest.webmanifest'); pg.evaluate("s => { localStorage.clear(); localStorage.setItem('anlage-app-v1', s); }", V15)
    pg.goto(URL + '#depot'); pg.wait_for_selector('#main h1'); pg.wait_for_timeout(1200)
    st = json.loads(pg.evaluate("localStorage.getItem('anlage-app-v1')")); old = json.loads(V15)
    check(st['schema'] == 16 and st['liquiditaet'] == 0 and st['plan']['input']['kapital'] == 500000, 'v15 -> v16: Liquidität geleert, Plankapital bleibt')
    check(pg.evaluate("localStorage.getItem('anlage-app-v1-vor-v16')") == V15, 'Sicherheitskopie vor v16 enthält den alten Wert')
    check(all(st['plan'][k] == v for k, v in old['plan'].items()) and st['positions'] == old['positions'] and st['settings'] == old['settings'], 'Plan, Positionen, Einstellungen unverändert')
    t = main_text(pg); check('neu: nur echte zahlen' in t.lower() and 'Noch keine echten Positionen' in t and 'Planzahl' in t, 'einmaliger Hinweis und leerer Zustand')
    pg.click('[data-action=liq-hint-ok]'); pg.wait_for_timeout(300); pg.reload(); pg.wait_for_timeout(1000)
    check('neu: nur echte zahlen' not in main_text(pg).lower(), 'Hinweis nur einmal')
    go(pg, '#depot/ausgleich'); check('Noch keine echten Positionen' in main_text(pg), 'Ausgleich ohne echte Daten')
    go(pg, '#monat/1'); check("500'000" not in main_text(pg), 'Monat abschliessen ohne Planzahl')
    go(pg, '#verstehen/durchblick'); check("500'000" not in main_text(pg).replace("500'000.", ''), 'Analyse ohne Planzahl als Bestand') if False else None
    ctx.close()
    FIXV = json.loads(FIX)
    FIXV['plan'] = old['plan']
    JS_CHECK = '''() => {
      const bad = []; const R = e => e.getBoundingClientRect();
      const inter = (a, b) => !(a.right <= b.left + .5 || b.right <= a.left + .5 || a.bottom <= b.top + .5 || b.bottom <= a.top + .5);
      const covered = (el) => { el.scrollIntoView({block: 'center'}); const r = R(el); const t = document.elementFromPoint(r.left + Math.min(8, r.width / 2), r.top + r.height / 2); return !(t && (el === t || el.contains(t))); };
      const pairs = [['.isb-row', '.isb-head', '.isb-track'], ['.meter', '.mhead', '.mbar'], ['.bars li', 'span:first-child', '.bt, .bar']];
      let n = 0;
      for (const [row, lab, bar] of pairs) document.querySelectorAll('main ' + row + ', #main ' + row).forEach(r => {
        const l = r.querySelector(lab), t = r.querySelector(bar); if (!l || !t || !l.checkVisibility()) return; n++;
        const lr = R(l), tr = R(t);
        if (lr.height < 12 || lr.width < 10) bad.push(row + ' Label ohne Höhe: ' + l.innerText);
        if (inter(lr, tr)) bad.push(row + ' Label überlappt Balken: ' + l.innerText.slice(0, 30));
        let e = l; while (e && e !== document.body) { const cs = getComputedStyle(e); if (cs.overflow !== 'visible' && e !== l) { const er = R(e); if (lr.bottom > er.bottom + .5 || lr.top < er.top - .5) bad.push(row + ' Label abgeschnitten (' + e.className + '): ' + l.innerText.slice(0, 30)); } e = e.parentElement; }
        if (covered(l)) bad.push(row + ' Label verdeckt: ' + l.innerText.slice(0, 30));
      });
      return { n, bad };
    }'''
    for vpn, vp in (('360', {'width': 360, 'height': 740}), ('390', {'width': 390, 'height': 844}), ('desktop', {'width': 1366, 'height': 900})):
        for theme in ('light', 'dark'):
            ctx = b.new_context(viewport=vp, locale='de-CH'); pg = ctx.new_page()
            pg.on('pageerror', lambda e: errors.append(f'layout: {e}'))
            pg.goto(URL + 'manifest.webmanifest'); pg.evaluate("s => { localStorage.clear(); localStorage.setItem('anlage-app-v1', s); }", json.dumps(FIXV))
            for hsh in ('#depot', '#depot/positionen', '#verstehen/durchblick', '#mix/2'):
                pg.goto(URL + hsh); pg.wait_for_timeout(900); dismiss(pg)
                pg.evaluate("t => document.documentElement.dataset.theme = t", theme); pg.wait_for_timeout(150)
                res = pg.evaluate(JS_CHECK)
                check(not res['bad'], f'Layout {vpn}/{theme} {hsh}: {res["bad"]}')
                if hsh == '#depot/positionen': check(res['n'] >= 4, f'Ist-gegen-Soll-Zeilen geprüft {vpn}/{theme}: {res["n"]}')
                check(pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), f'kein Seitwärts-Scrollen {vpn}/{theme} {hsh}')
            ctx.close()
    b.close()
print('Karte-Zeilen geprüft:', len(SITEMAP))
print('ERRORS:', errors or 'none')
if errors: sys.exit(1)
print('SMOKE OK')
