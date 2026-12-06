#!/usr/bin/env python3
"""Weekly public-market update for the Anlage-App.

Fetches delayed prices, FX and key fundamentals for every ETF in etf-universum,
every stock in ideas/Entdecken JSON, and a few indices (VIX, SMI, Welt-ETF).
Source is the unofficial Yahoo Finance API — every figure is dated. Failures are
skipped, never invented.

Writes:
  app/data/kurse.json
  app/data/thesen-status.json
  app/data/kurs-historie/YYYY-MM-DD.json  (weekly snapshot, no personal data)

Personal portfolio data must NEVER be written or committed.

Usage:
  python3 updater/weekly.py
  python3 updater/weekly.py --push     # commit and push only the public data files
  python3 updater/weekly.py --limit 5  # smoke run
"""
from __future__ import annotations

import argparse
import subprocess
import sys
import time
from pathlib import Path

# Allow running from repo root or updater/
sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import (  # noqa: E402
    APP_DATA,
    PUBLIC_DATA_GLOBS,
    QUELLE,
    ROOT,
    collect_universe,
    evaluate_exit,
    load_json,
    now_iso,
    parse_chart,
    parse_fundamentals,
    today,
    write_json,
    yahoo_chart,
    yahoo_chart_with_retries,
    yahoo_quote_summary,
)


def git_pub_paths() -> list[str]:
    paths = []
    for g in PUBLIC_DATA_GLOBS:
        paths.extend(str(p.relative_to(ROOT)) for p in ROOT.glob(g) if p.is_file())
    return sorted(set(paths))


def maybe_push(msg: str) -> None:
    paths = git_pub_paths()
    # Safety: refuse anything that looks like a personal backup or localStorage dump.
    forbidden = [p for p in paths if "backup" in p.lower() or "sicherung" in p.lower() or "portfolio" in Path(p).name.lower()]
    if forbidden:
        print("REFUSE: will not commit", forbidden)
        sys.exit(2)
    subprocess.check_call(["git", "add", "--", *paths], cwd=ROOT)
    st = subprocess.check_output(["git", "status", "--porcelain"], cwd=ROOT, text=True)
    staged = [ln for ln in st.splitlines() if ln and not ln.startswith("??") and ln[:2].strip()]
    # Only proceed if staged files are in the allow-list.
    for ln in st.splitlines():
        if ln.startswith("R") or (ln[0] in "MAD" and ln[1] in "MAD "):
            fn = ln[3:].strip().split(" -> ")[-1]
            if fn not in paths and not any(fn.startswith("app/data/") for _ in [0]):
                print("REFUSE: unexpected staged file", fn)
                sys.exit(2)
    if not any(ln[:2].strip() for ln in st.splitlines()):
        print("Nichts zu committen.")
        return
    subprocess.check_call(["git", "commit", "-m", msg], cwd=ROOT)
    subprocess.check_call(["git", "push"], cwd=ROOT)
    print("Gepusht:", msg)


def load_prev_thesen() -> dict:
    p = APP_DATA / "thesen-status.json"
    if not p.exists():
        return {}
    try:
        data = load_json(p)
    except Exception:
        return {}
    return { (i.get("isin") or i.get("ticker") or i.get("id")): i for i in (data.get("ideas") or []) }


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--push", action="store_true", help="Nur öffentliche Daten-Dateien committen und pushen")
    ap.add_argument("--limit", type=int, default=0, help="Nur die ersten N Ticker (Test)")
    ap.add_argument("--sleep", type=float, default=0.7, help="Pause zwischen Anfragen")
    args = ap.parse_args()

    universe = collect_universe()
    if args.limit:
        universe = universe[: args.limit]
    print(f"{len(universe)} Ticker, Quelle: {QUELLE}")

    quotes = []
    by_ticker = {}
    failed = []
    for i, row in enumerate(universe, 1):
        t = row["yahooTicker"]
        print(f"[{i}/{len(universe)}] {t}", flush=True)
        parsed, resolved = yahoo_chart_with_retries(row)
        if not parsed:
            failed.append({"yahooTicker": t, "isin": row.get("isin"), "name": row.get("name"), "grund": "keine Yahoo-Antwort (inkl. Suffix-Varianten)"})
            time.sleep(args.sleep)
            continue
        if resolved and resolved != t:
            print(f"  resolved {t} -> {resolved}", flush=True)
        fund = {}
        if row.get("kind") in ("idea",):  # Fundamentals nur wo Thesen geprüft werden
            time.sleep(args.sleep)
            fund = parse_fundamentals(yahoo_quote_summary(resolved or t))
        rec = {
            **{k: row[k] for k in ("isin", "name", "kind", "ideaId", "themeId", "ticker", "exitCriterion", "currency") if k in row and row[k] is not None},
            **parsed,
            "requestedTicker": t,
            "fundamentals": fund,
            "quelle": QUELLE,
        }
        # history stays in the snapshot / historie file; kurse.json keeps a short tail to stay small
        rec_short = {**rec, "history": (parsed["history"] or [])[-8:]}
        quotes.append(rec_short)
        by_ticker[t] = rec
        time.sleep(args.sleep)

    stand = today()
    fetched_at = now_iso()
    kurse = {
        "schema": "anlage-app-kurse",
        "version": 1,
        "stand": stand,
        "fetchedAt": fetched_at,
        "quelle": QUELLE,
        "disclaimer": "Inoffizielle, oft verzögerte Kurse von Yahoo Finance. Keine Gewähr. Bei Misserfolg bleibt der Titel einfach weg — es wird keine Zahl erfunden. Persönliche Depots stehen nicht in dieser Datei.",
        "quotes": [
            {k: q[k] for k in q if k != "history"} | {"historyTail": q.get("history")}
            for q in quotes
        ],
        "failed": failed,
        "fx": {},
    }
    # FX from Yahoo crosses, as CHF per 1 unit when possible
    for t, key in (("USDCHF=X", "USD"), ("EURCHF=X", "EUR"), ("JPYCHF=X", "JPY")):
        q = by_ticker.get(t)
        if q and q.get("price"):
            kurse["fx"][key] = q["price"]
            kurse["fx"][t] = q["price"]

    write_json(APP_DATA / "kurse.json", kurse)

    # Weekly history snapshot (prices only, public tickers)
    snap = {
        "schema": "anlage-app-kurs-historie-snapshot",
        "stand": stand,
        "fetchedAt": fetched_at,
        "quelle": QUELLE,
        "series": {t: [{"date": p["date"], "price": p["price"]} for p in rec["history"]] for t, rec in by_ticker.items()},
    }
    write_json(APP_DATA / "kurs-historie" / f"{stand}.json", snap)

    # Merge a compact rolling history into kurse for the Scoreboard (world + ideas)
    kurse["historie"] = snap["series"]
    write_json(APP_DATA / "kurse.json", kurse)

    prev = load_prev_thesen()
    ideas_path = APP_DATA / "ideas.json"
    thesen_items = []
    if ideas_path.exists():
        ideas = load_json(ideas_path)
        for th in ideas.get("themen") or []:
            for idea in th.get("ideas") or []:
                tick = idea.get("yahooTicker") or idea.get("ticker")
                rec = by_ticker.get(tick) or {}
                fund = rec.get("fundamentals") or {}
                prev_row = prev.get(idea.get("isin")) or prev.get(idea.get("ticker")) or prev.get(idea.get("id")) or {}
                ev = evaluate_exit(idea, rec, fund, prev_row.get("fundamentals") if isinstance(prev_row.get("fundamentals"), dict) else prev_row)
                thesen_items.append({
                    "id": idea.get("id"),
                    "themeId": th.get("id"),
                    "name": idea.get("kurzname") or idea.get("name"),
                    "ticker": idea.get("ticker"),
                    "yahooTicker": tick,
                    "isin": idea.get("isin"),
                    "exitCriterion": idea.get("exitCriterion"),
                    "stand": rec.get("date") or stand,
                    "quelle": QUELLE if rec else None,
                    "price": rec.get("price"),
                    "currency": rec.get("currency"),
                    "fundamentals": fund,
                    **ev,
                    "history": ev,  # compact: current evaluation; previous levels kept below
                    "historieAmpel": (prev_row.get("historieAmpel") or []) + ([{"stand": stand, "level": ev["level"], "kurz": ev["kurz"]}] if ev else []),
                })
                # cap history
                thesen_items[-1]["historieAmpel"] = thesen_items[-1]["historieAmpel"][-24:]
                thesen_items[-1].pop("history", None)

    thesen = {
        "schema": "anlage-app-thesen-status",
        "version": 1,
        "stand": stand,
        "fetchedAt": fetched_at,
        "quelle": QUELLE,
        "disclaimer": "Nur maschinell prüfbare Teile eines Ausstiegskriteriums werden automatisch bewertet (z. B. eine numerische Margen-Schwelle, ein 52-Wochen-Drawdown, ein Zielpreisschnitt). Qualitative Bedingungen bleiben «manuell prüfen». Keine Anlageberatung.",
        "ideas": thesen_items,
        "failed": [f for f in failed if f.get("isin") or True],
    }
    write_json(APP_DATA / "thesen-status.json", thesen)
    print(f"Geschrieben: kurse.json ({len(quotes)} Quotes, {len(failed)} übersprungen), thesen-status.json ({len(thesen_items)} Ideen), kurs-historie/{stand}.json")

    if args.push:
        maybe_push(f"Daten: Kurse und Thesen-Status {stand} (Yahoo, verzögert)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
