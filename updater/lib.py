"""Shared helpers for the public-market data updater. No personal portfolio data."""
from __future__ import annotations

import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
APP_DATA = ROOT / "app" / "data"
UA = "anlage-app-updater/1.0 (public market data; +https://github.com/markusbaechler/anlage-app)"
QUELLE = "Yahoo Finance, inoffizielle Chart- und Quote-API"

# Files that may be committed (public market data only).
PUBLIC_DATA_GLOBS = [
    "app/data/kurse.json",
    "app/data/thesen-status.json",
    "app/data/kurs-historie/*.json",
    "app/data/lagebild-*.json",
    "app/data/ideas.json",
    "app/data/monatsbrief-*.json",
    "app/data/entdecken-*.json",
]


def now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def today() -> str:
    return datetime.now().date().isoformat()


def load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, obj: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def collect_universe() -> list[dict]:
    """ETFs, idea stocks, Entdecken (if present), and a few indices. Public lists only."""
    out: dict[str, dict] = {}

    def add(ticker: str, **meta):
        t = (ticker or "").strip()
        if not t:
            return
        row = out.setdefault(t, {"yahooTicker": t, "isin": None, "name": None, "kind": "other"})
        for k, v in meta.items():
            if v and not row.get(k):
                row[k] = v
        if meta.get("isin"):
            row["isin"] = meta["isin"]
        if meta.get("kind"):
            row["kind"] = meta["kind"]
        if meta.get("shortTicker"):
            row["ticker"] = meta["shortTicker"]

    uni = APP_DATA / "etf-universum.json"
    if uni.exists():
        for e in load_json(uni).get("etfs") or []:
            six = (e.get("ticker") or "") + ".SW"
            add(six, isin=e.get("isin"), name=e.get("name"), kind="etf", sixTicker=e.get("ticker"), currency=e.get("sixCcy") or e.get("fondswhg"))
            # also try without suffix later if .SW fails

    ideas = APP_DATA / "ideas.json"
    if ideas.exists():
        data = load_json(ideas)
        for th in data.get("themen") or []:
            for i in th.get("ideas") or []:
                add(i.get("yahooTicker") or i.get("ticker"), isin=i.get("isin"), name=i.get("name"),
                    kind="idea", ideaId=i.get("id"), themeId=th.get("id"), exitCriterion=i.get("exitCriterion"),
                    currency=i.get("currency"), shortTicker=i.get("ticker"))

    # Entdecken: bundled app/data file, optional research tree, plus any imported entdecken-*.json
    ent_paths = sorted(APP_DATA.glob("entdecken-*.json"), key=lambda x: x.name, reverse=True)
    extra = ROOT.parent / "anlage-app-ideen" / "entdecken-2026-12.json"
    if extra.exists():
        ent_paths.append(extra)
    seen_files = set()
    for cand in ent_paths:
        if not cand.exists() or cand.resolve() in seen_files:
            continue
        seen_files.add(cand.resolve())
        try:
            raw = load_json(cand)
        except Exception:
            continue
        themes = raw.get("themen") or raw.get("themes") or raw.get("topics") or []
        if isinstance(raw, list):
            themes = raw
        if isinstance(themes, dict):
            themes = list(themes.values())
        for th in themes:
            if not isinstance(th, dict):
                continue
            buckets = []
            for key in ("stocks", "ideas", "aktien", "furtherCandidates", "excluded"):
                buckets.extend(th.get(key) or [])
            for key in ("overvalued", "undervalued"):
                buckets.extend(th.get(key) or [])
            if th.get("yahooTicker") or th.get("yahooSymbol"):
                buckets.append(th)
            for i in buckets:
                if not isinstance(i, dict):
                    continue
                sym = i.get("yahooSymbol") or i.get("yahooTicker") or i.get("ticker")
                add(sym, isin=i.get("isin"), name=i.get("name") or i.get("titel"),
                    kind="entdecken", currency=i.get("currency") or i.get("waehrung"),
                    shortTicker=i.get("ticker") or i.get("shortTicker"),
                    exchange=i.get("exchange"), country=i.get("country"))
        # overall lists
        overall = raw.get("overall") or {}
        for key in ("overvalued", "undervalued"):
            for i in overall.get(key) or []:
                if isinstance(i, dict):
                    add(i.get("yahooSymbol") or i.get("yahooTicker") or i.get("ticker"),
                        name=i.get("name"), kind="entdecken")

    for t, name in [
        ("^VIX", "CBOE Volatility Index"),
        ("^GSPC", "S&P 500"),
        ("^SSMI", "SMI"),
        ("^STOXX", "EURO STOXX 50"),
        ("^N225", "Nikkei 225"),
        ("URTH", "iShares MSCI World ETF (USD, Benchmark-Näherung)"),
        ("SSAC.L", "iShares MSCI ACWI (LSE, Benchmark-Näherung)"),
        ("CHSPI.SW", "iShares Core SPI (CH)"),
        ("USDCHF=X", "USD/CHF"),
        ("EURCHF=X", "EUR/CHF"),
        ("JPYCHF=X", "JPY/CHF"),
    ]:
        add(t, name=name, kind="index" if t.startswith("^") or t.endswith("=X") else "benchmark")
    return list(out.values())


def http_get(url: str, timeout: int = 25) -> bytes | None:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.read()
    except (urllib.error.URLError, TimeoutError, ValueError) as e:
        print(f"  skip {url.split('?')[0]}: {e}")
        return None


def yahoo_chart(ticker: str, range_: str = "2y", interval: str = "1wk") -> dict | None:
    q = urllib.parse.quote(ticker, safe="^=")
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{q}?range={range_}&interval={interval}&events=div%7Csplit"
    raw = http_get(url)
    if not raw:
        return None
    try:
        js = json.loads(raw)
        res = (js.get("chart") or {}).get("result") or []
        return res[0] if res else None
    except Exception as e:
        print(f"  parse chart {ticker}: {e}")
        return None


def yahoo_quote_summary(ticker: str) -> dict | None:
    q = urllib.parse.quote(ticker, safe="^=")
    modules = "financialData,defaultKeyStatistics,earningsTrend"
    url = f"https://query2.finance.yahoo.com/v10/finance/quoteSummary/{q}?modules={modules}"
    raw = http_get(url)
    if not raw:
        return None
    try:
        js = json.loads(raw)
        res = ((js.get("quoteSummary") or {}).get("result") or [None])[0]
        return res
    except Exception as e:
        print(f"  parse quote {ticker}: {e}")
        return None


def parse_chart(ticker: str, chart: dict) -> dict:
    meta = chart.get("meta") or {}
    ts = chart.get("timestamp") or []
    quote = ((chart.get("indicators") or {}).get("quote") or [{}])[0]
    closes = quote.get("close") or []
    series = []
    for t, c in zip(ts, closes):
        if c is None:
            continue
        d = datetime.fromtimestamp(t, tz=timezone.utc).date().isoformat()
        series.append({"date": d, "price": round(float(c), 6)})
    last = series[-1] if series else None
    # 52w from weekly series
    high_52 = None
    if series:
        cutoff = series[-1]["date"][:4]  # use last year of points
        window = series[-54:] if len(series) > 54 else series
        high_52 = max(p["price"] for p in window)
    price = last["price"] if last else meta.get("regularMarketPrice")
    dd = None
    if price and high_52:
        dd = price / high_52 - 1
    return {
        "yahooTicker": ticker,
        "price": price,
        "date": last["date"] if last else today(),
        "currency": meta.get("currency"),
        "exchange": meta.get("exchangeName"),
        "history": series,
        "high52": high_52,
        "drawdown52": dd,
        "ok": price is not None,
    }


def raw_num(node) -> float | None:
    if node is None:
        return None
    if isinstance(node, (int, float)):
        return float(node)
    if isinstance(node, dict) and "raw" in node:
        try:
            return float(node["raw"])
        except (TypeError, ValueError):
            return None
    return None


def parse_fundamentals(summary: dict | None) -> dict:
    if not summary:
        return {}
    fd = summary.get("financialData") or {}
    ks = summary.get("defaultKeyStatistics") or {}
    et = summary.get("earningsTrend") or {}
    trend0 = None
    for tr in et.get("trend") or []:
        if tr.get("period") in ("0y", "+1y", "0q"):
            trend0 = tr
            break
    target = raw_num(fd.get("targetMeanPrice"))
    current = raw_num(fd.get("currentPrice"))
    return {
        "trailingPE": raw_num(ks.get("trailingPE")) or raw_num(fd.get("currentPrice") and None),
        "forwardPE": raw_num(ks.get("forwardPE")),
        "operatingMargin": raw_num(fd.get("operatingMargins")),
        "profitMargin": raw_num(fd.get("profitMargins")),
        "debtToEquity": raw_num(fd.get("debtToEquity")),
        "revenueGrowth": raw_num(fd.get("revenueGrowth")),
        "targetMeanPrice": target,
        "currentPrice": current,
        "targetUpside": (target / current - 1) if target and current else None,
        "recommendation": fd.get("recommendationKey"),
        "numberOfAnalystOpinions": raw_num(fd.get("numberOfAnalystOpinions")),
        "earningsTrendEps": raw_num(((trend0 or {}).get("earningsEstimate") or {}).get("avg")) if trend0 else None,
    }


# --- Exit-criteria: only machine-checkable fragments; otherwise 'manuell prüfen'
MARGIN_RE = re.compile(r"(?:operative\s+)?marge[^\d%]{0,40}(?:sinkt\s+)?unter\s+(\d+(?:[.,]\d+)?)\s*%", re.I)
PRICE_RE = re.compile(r"(?:fällt|fallen|preis|kurs|nav)[^\d]{0,40}unter\s+(\d+(?:[.,]\d+)?)\s*(usd|chf|eur|gbp|cad|yen|jpy|/lb|%)?", re.I)
GROWTH_RE = re.compile(r"umsatzwachstum\s+unter\s+(\d+(?:[.,]\d+)?)\s*%", re.I)


def evaluate_exit(idea: dict, quote: dict, fund: dict, prev: dict | None) -> dict:
    text = idea.get("exitCriterion") or idea.get("kriterium") or ""
    flags = []
    auto = False
    level = "grau"
    grund_parts = []

    if quote.get("drawdown52") is not None and quote["drawdown52"] <= -0.35:
        flags.append({"id": "dd35", "level": "gelb", "text": f"Kurs steht {quote['drawdown52']*100:.0f} % unter dem 52-Wochen-Hoch der Yahoo-Wochereihe (Hype-/Drawdown-Hinweis, nicht automatisch das Ausstiegskriterium)."})
        auto = True
        level = "gelb"

    m = MARGIN_RE.search(text)
    if m and fund.get("operatingMargin") is not None:
        thresh = float(m.group(1).replace(",", ".")) / 100
        om = fund["operatingMargin"]
        auto = True
        if om < thresh:
            flags.append({"id": "marge", "level": "rot", "text": f"Operative Marge (Yahoo, TTM) {om*100:.1f} % liegt unter der Schwelle {thresh*100:.1f} % aus dem Ausstiegskriterium."})
            level = "rot"
        else:
            flags.append({"id": "marge", "level": "gruen", "text": f"Operative Marge (Yahoo, TTM) {om*100:.1f} % liegt über der Schwelle {thresh*100:.1f} %."})
            if level == "grau":
                level = "gruen"

    # Analyst target cut vs previous snapshot
    if prev and fund.get("targetMeanPrice") and prev.get("targetMeanPrice"):
        old, new = prev["targetMeanPrice"], fund["targetMeanPrice"]
        if new < old * 0.9:
            flags.append({"id": "target-cut", "level": "gelb", "text": f"Analysten-Ziel (Yahoo mean) von {old:.2f} auf {new:.2f} gesunken (mehr als 10 %). Das ist ein Warnsignal, nicht automatisch das qualitative Ausstiegskriterium."})
            auto = True
            if level != "rot":
                level = "gelb"

    # Many criteria (FDA, Produktion, Roadmap, NAV-Abschlag ohne NAV, «zwei Quartale») are not machine-checkable.
    manual = True
    if MARGIN_RE.search(text) and fund.get("operatingMargin") is not None:
        manual = bool(re.search(r"zwei|quartal|prognose|fda|kasse|lizenz|roadmap|auftrag|nav|produktion", text, re.I))
    if not text:
        manual = True
    if re.search(r"zwei|quartal|prognose|fda|kasse|lizenz|roadmap|auftrag|produktion|verfehlt|verwaltungsrat", text, re.I):
        manual = True

    if manual:
        flags.append({"id": "manuell", "level": "grau", "text": "Mindestens ein Teil des Ausstiegskriteriums ist nur manuell prüfbar (z. B. Auftragseingang, Zulassung, «zwei Quartale»)."})
        if level == "gruen":
            level = "gelb"  # don't claim green on a partial check
        elif level == "grau":
            level = "grau"

    kurz = flags[0]["text"] if flags else "Noch nicht bewertet."
    return {
        "level": level,
        "pruefung": "teilweise" if auto and manual else ("auto" if auto else "manuell"),
        "manual": manual,
        "grund": " ".join(f["text"] for f in flags),
        "kurz": kurz,
        "flags": flags,
        "exitCriterion": text,
    }


# Exchange-suffix retries when Yahoo has no exact symbol (no invented prices: only alternate tickers).
SUFFIX_BY_HINT = {
    "six": [".SW"],
    "swiss": [".SW"],
    "tokyo": [".T"],
    "osaka": [".T"],
    "japan": [".T"],
    "london": [".L", ".IL"],
    "lse": [".L", ".IL"],
    "iob": [".IL"],
    "asx": [".AX"],
    "australia": [".AX"],
    "toronto": [".TO"],
    "tsx": [".TO"],
    "canada": [".TO", ".V"],
    "frankfurt": [".DE", ".F"],
    "xetra": [".DE"],
    "paris": [".PA"],
    "amsterdam": [".AS"],
    "euronext": [".PA", ".AS", ".BR"],
    "oslo": [".OL"],
    "stockholm": [".ST"],
    "copenhagen": [".CO"],
    "helsinki": [".HE"],
    "hong kong": [".HK"],
    "milan": [".MI"],
    "madrid": [".MC"],
    "brussels": [".BR"],
    "dublin": [".IR"],
    "korea": [".KS", ".KQ"],
    "taiwan": [".TW"],
    "nyse": [""],
    "nasdaq": [""],
    "american": [""],
}
DEFAULT_SUFFIXES = [".SW", ".T", ".L", ".IL", ".TO", ".AX", ".DE", ".PA", ".AS", ".HK", ".OL", ".ST"]


def ticker_candidates(row: dict) -> list[str]:
    t = (row.get("yahooTicker") or row.get("ticker") or "").strip()
    if not t:
        return []
    out = [t]
    if t.startswith("^") or t.endswith("=X") or "." in t:
        return out
    hints = " ".join(filter(None, [row.get("exchange"), row.get("country")])).lower()
    # US listings use the bare Yahoo ticker; do not spray Swiss/Tokyo suffixes.
    if any(k in hints for k in ("nyse", "nasdaq", "american", "nyse american")):
        return out
    hinted = []
    for key, sufs in SUFFIX_BY_HINT.items():
        if key in hints:
            hinted.extend([s for s in sufs if s])
    # Hinted suffix first, then a short generic fallback (in case the Börse hint is wrong).
    for s in hinted + [s for s in DEFAULT_SUFFIXES if s not in hinted]:
        cand = t + s
        if cand not in out:
            out.append(cand)
    return out


def yahoo_chart_with_retries(row: dict, range_: str = "2y", interval: str = "1wk"):
    """Try the listed symbol, then exchange-suffix alternatives. Returns (parsed, resolved_ticker) or (None, None)."""
    last_fail = None
    for sym in ticker_candidates(row):
        chart = yahoo_chart(sym, range_, interval)
        if chart:
            parsed = parse_chart(sym, chart)
            if parsed.get("ok"):
                parsed["resolvedTicker"] = sym
                if sym != row.get("yahooTicker"):
                    parsed["resolvedFrom"] = row.get("yahooTicker")
                return parsed, sym
        last_fail = sym
    return None, last_fail
