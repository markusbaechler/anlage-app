# Headless-Smoke-Test: Aufbauplan, Abhaken, Portfolio, Rebalancing, Beispieldaten, Sicherung
import sys, json
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8765/'
OUT = '/workspace/anlage-app/tests/shots/'
errors = []

def dismiss_milestones(pg, errors=None):
    pg.wait_for_timeout(700)
    for _ in range(8):
        box = pg.locator('#milestone')
        if box.count() and box.first.is_visible() and not box.first.get_attribute('hidden'):
            btn = box.locator('[data-action=ms-ok]')
            if btn.count():
                btn.first.click(force=True)
                pg.wait_for_timeout(400)
                continue
        break
with sync_playwright() as p:
    b = p.chromium.launch()
    for name, vp in [('mobile', {'width': 390, 'height': 844}), ('desktop', {'width': 1366, 'height': 900})]:
        ctx = b.new_context(viewport=vp, locale='de-CH')
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(f'{name}: {e}'))
        pg.on('console', lambda m: m.type == 'error' and errors.append(f'{name} console: {m.text}'))
        pg.goto(URL); pg.wait_for_selector('h1')
        assert 'Bin ich auf Kurs?' in pg.inner_text('h1')
        assert 'Noch ist nichts investiert' in pg.inner_text('main')
        assert '500' in pg.inner_text('.hero') and pg.locator('.hero-amt').count()
        assert 'Ideen des Monats' in pg.inner_text('main')
        pg.screenshot(path=OUT + f'{name}-1-start-leer.png', full_page=True)
        # Aufbauplan
        pg.click('a[href="#aufbau"] >> nth=0'); pg.wait_for_selector('#planForm')
        pg.fill('input[name=kapital]', "500'000"); pg.fill('input[name=monatlich]', '2000')
        pg.select_option('select[name=dauer]', '12'); pg.fill('input[name=start]', '2026-12-07')
        pg.click('#planForm button[type=submit]'); pg.wait_for_selector('details.tranche')
        n = pg.locator('details.tranche').count(); assert n == 12, n
        st = pg.evaluate('window.__app.state')
        assert st['liquiditaet'] == 500000
        t1 = st['plan']['tranches'][0]
        tot = sum(i['chf'] for i in t1['items']); assert abs(tot - (500000/12 + 2000)*0.75) < 1, tot
        # Kurse eingeben und erste Tranche abhaken
        for k, v in [('welt', '150'), ('schweiz', '180'), ('gold', '85')]:
            inp = pg.locator(f'details.tranche[open] input[data-k="{k}"]').first
            inp.fill(v); inp.dispatch_event('change')
        pg.wait_for_timeout(200)
        pg.screenshot(path=OUT + f'{name}-2-aufbau.png', full_page=True)
        boxes = pg.locator('details.tranche[open] input[data-action=tick]')
        for i in range(boxes.count()):
            pg.locator('details.tranche[open] input[data-action=tick]').nth(i).check(); pg.wait_for_timeout(150)
        dismiss_milestones(pg)
        st = pg.evaluate('window.__app.state')
        assert len(st['positions']) >= 3, st['positions']
        assert st['liquiditaet'] < 500000
        # Start zeigt Haupt-To-do
        pg.click('nav a[href="#start"]'); pg.wait_for_selector('.todo.main')
        assert 'Tranche 2' in pg.inner_text('.todo.main')
        pg.click('details.fach summary')
        pg.screenshot(path=OUT + f'{name}-3-start-aufbau.png', full_page=True)
        pg.click('nav a[href="#portfolio"]'); pg.wait_for_selector('table.pos')
        pg.screenshot(path=OUT + f'{name}-4-portfolio.png', full_page=True)
        # Beispieldaten
        pg.on('dialog', lambda d: d.accept())
        pg.goto(URL + '#einstellungen'); pg.wait_for_selector('#setForm')
        pg.click('button[data-action=demo-load]'); pg.wait_for_timeout(300); dismiss_milestones(pg)
        assert pg.is_visible('#demoBanner')
        pg.click('nav a[href="#rebalancing"]'); pg.wait_for_selector('.seg')
        pg.click('button[data-m=ordentlich]'); pg.wait_for_timeout(200)
        txt = pg.inner_text('main'); assert 'Kürzen' in txt, txt[:500]
        pg.click('details.fach summary')
        pg.screenshot(path=OUT + f'{name}-5-rebal-ordentlich.png', full_page=True)
        pg.click('button[data-m=einzahlung]'); pg.fill('#rbForm input[name=betrag]', "20'000"); pg.click('#rbForm button[type=submit]'); pg.wait_for_timeout(200)
        assert 'Kaufen' in pg.inner_text('main')
        pg.screenshot(path=OUT + f'{name}-6-rebal-einzahlung.png', full_page=True)
        pg.click('nav a[href="#start"]'); pg.wait_for_timeout(200)
        pg.screenshot(path=OUT + f'{name}-7-start-demo.png', full_page=True)
        # Ideen: Start-Teaser und Etappe-2-Ansichten
        pg.click('nav a[href="#start"]'); pg.wait_for_selector('text=Kurita', timeout=8000)
        assert 'Kurita' in pg.inner_text('.teasers')
        assert 'Reinstwasser' in pg.inner_text('.teasers') or 'Reinstwasser' in pg.inner_text('main')
        pg.click('nav a[href="#themen"]'); pg.wait_for_selector('.theme-row')
        txt = pg.inner_text('main')
        assert 'Stromnetze' in txt and 'Kurita' in txt and 'Helus' in txt
        pg.click('a.theme-row[href="#themen/wasser"]')
        pg.wait_for_selector('text=Hype-Check')
        assert 'Kurita' in pg.inner_text('main')
        pg.click('a.idea-main[href="#themen/wasser/6370"]')
        pg.wait_for_selector('.steck')
        assert 'These' in pg.inner_text('main') and 'Gegenthese' in pg.inner_text('main')
        assert 'Kernposition' in pg.inner_text('main')
        pg.goto(URL + '#themen/gesundheit/HELP'); pg.wait_for_selector('.steck')
        assert 'Helus' in pg.inner_text('h1') and 'Wette' in pg.inner_text('main')
        assert 'ungeprüft' in pg.inner_text('main')
        pg.locator('.steck-head .star').click(); pg.wait_for_timeout(200)
        wl = pg.evaluate("window.__app.state.watchlist")
        assert any('HELP' in x for x in wl), wl

        # Sicherung exportieren
        pg.goto(URL + '#einstellungen'); pg.wait_for_selector('#setForm')
        with pg.expect_download() as dl: pg.click('button[data-action=backup-export]')
        data = json.load(open(dl.value.path())); assert data['app'] == 'anlage-app' and data['data']['demo'] is True
        pg.screenshot(path=OUT + f'{name}-8-settings.png', full_page=False)
        # Manifest & SW
        sw = pg.evaluate('navigator.serviceWorker.getRegistration().then(r => !!r)')
        print(name, 'ok; sw registered:', sw, '; fx:', pg.evaluate('JSON.stringify(window.__app.state.fx)')[:160])
        ctx.close()
    b.close()
print('ERRORS:', errors or 'none')
# CSV-Import
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    pg.on('pageerror', lambda e: errors.append(f'csv: {e}'))
    pg.goto(URL + '#portfolio'); pg.wait_for_selector('button[data-action=csv-open]')
    pg.click('button[data-action=csv-open]'); pg.set_input_files('#csvFile', '/workspace/anlage-app/tests/sample-saxo.csv')
    pg.wait_for_selector('#csvForm'); pg.screenshot(path=OUT + 'm-csv-map.png')
    pg.select_option('#csvForm select[name=baustein]', 'ideen'); pg.select_option('#csvForm select[name=typ]', 'aktie')
    pg.click('#csvForm button[type=submit]'); pg.wait_for_timeout(300)
    ps = pg.evaluate('window.__app.state.positions')
    assert len(ps) == 2 and ps[0]['stueck'] == 1000 and ps[0]['einstand'] == 95.5 and ps[0]['schweiz'] and ps[1]['waehrung'] == 'USD', ps
    pg.screenshot(path=OUT + 'm-portfolio-csv.png')
    pg.goto(URL + '#rebalancing'); pg.wait_for_timeout(300); pg.screenshot(path=OUT + 'm-rebal.png')
    b.close()
print('CSV ok; ERRORS:', errors or 'none')
if errors:
    print("FAIL: JS errors")
    sys.exit(1)
