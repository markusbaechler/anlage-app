#!/usr/bin/env python3
"""Map the monthly research JSON into the app's ideas.json (colors, Idee des Monats, ids)."""
import json, re, sys
from pathlib import Path

COLORS = {
    "energie": "#d9772c",
    "gesundheit": "#c45b6c",
    "quantencomputing": "#6b5ea7",
    "nahrung": "#6a8f3a",
    "wasser": "#2a7aa8",
    "robotik": "#1f6b5c",
    "qualitaet": "#8a6a2a",
    "stromnetze": "#c4622a",
    "amr": "#4a6e5c",
    "alterung": "#7a5a7d",
    "kupfer": "#b87333",
}
KIND = {"gesetzt": "Gesetzt", "vorschlag": "Neu vorgeschlagen"}
FEATURED = "6370"  # Kurita: wenig gehypt, Kernposition, Reinstwasser

def idea_id(idea):
    t = (idea.get("ticker") or idea.get("isin") or idea.get("name") or "").strip()
    return re.sub(r"[^A-Za-z0-9]+", "", t).upper() or "IDEA"

def short_name(name):
    s = re.sub(r"\s*\(.*$", "", name or "")
    s = re.sub(r"\s+(Corporation|Ltd\.?|Inc\.|plc|AG|Holding AG|Co\., Ltd\.|Limited|S\.A\.|SA)\s*$", "", s, flags=re.I)
    return s.strip() or name

def metric_ungeprueft(m):
    blob = " ".join(str(m.get(k) or "") for k in ("name", "value", "source"))
    return bool(re.search(r"ungeprüft|nicht geprüft|Einschätzung|Hintergrundwissen", blob, re.I)) or not m.get("source")

def map_etf(e):
    if not e: return None
    if isinstance(e, str): return {"name": e}
    return {k: e[k] for k in ("name", "isin", "ter", "fundSizeEur", "ticker", "source", "date") if e.get(k)}

def map_idea(idea, theme, top_ids):
    iid = idea_id(idea)
    mets = []
    for m in idea.get("metrics") or []:
        mm = {"name": m.get("name"), "value": m.get("value"), "source": m.get("source"), "date": m.get("date")}
        if metric_ungeprueft(m): mm["ungeprueft"] = True
        mets.append(mm)
    return {
        "id": iid,
        "name": idea.get("name"),
        "kurzname": short_name(idea.get("name") or ""),
        "ticker": idea.get("ticker") or "",
        "isin": idea.get("isin") or "",
        "isinCheck": idea.get("isinCheck") or "",
        "yahooTicker": idea.get("yahooTicker") or "",
        "exchange": idea.get("exchange") or "",
        "currency": idea.get("currency") or "",
        "category": idea.get("category") or "",
        "thesis": idea.get("thesis") or "",
        "counterThesis": idea.get("counterThesis") or "",
        "exitCriterion": idea.get("exitCriterion") or "",
        "tradability": idea.get("tradability") or "",
        "benchmarkEtf": idea.get("benchmarkEtf") or ((theme.get("benchmarkEtf") or {}).get("name") if isinstance(theme.get("benchmarkEtf"), dict) else theme.get("benchmarkEtf")),
        "metrics": mets,
        "topPick": iid in top_ids or (idea.get("ticker") or "").upper() in top_ids,
    }

def map_theme(t, top_ids):
    ideas = [map_idea(i, t, top_ids) for i in t.get("ideas") or []]
    notes = t.get("watchlist") or []
    if notes and isinstance(notes[0], dict):
        watch_notes = notes
    else:
        watch_notes = [{"text": n} for n in notes]
    return {
        "id": t["id"],
        "name": t.get("name") or t["id"],
        "stand": KIND.get(t.get("kind"), t.get("kind") or t.get("stand") or ""),
        "kind": t.get("kind") or "",
        "farbe": t.get("farbe") or t.get("color") or COLORS.get(t["id"], "#1f6b5c"),
        "hypeLevel": t.get("hypeLevel") or "",
        "hypeCheck": t.get("hypeCheck") or "",
        "hypeSources": t.get("hypeSources") or [],
        "valueChainAngle": t.get("valueChainAngle") or "",
        "justification": t.get("justification") or "",
        "benchmarkEtf": map_etf(t.get("benchmarkEtf")),
        "teaser": (t.get("valueChainAngle") or t.get("hypeCheck") or t.get("teaser") or "")[:280],
        "ideas": ideas,
        "watchNotes": watch_notes,
    }

def featured(themes, raw_top):
    for th in themes:
        for i in th["ideas"]:
            if i["id"] == FEATURED or i["ticker"] == FEATURED:
                return {
                    "titel": i["name"],
                    "kurzname": i["kurzname"],
                    "thema": th["name"],
                    "themaId": th["id"],
                    "ideaId": i["id"],
                    "ticker": i["ticker"],
                    "isin": i["isin"],
                    "kategorie": i["category"],
                    "teaser": i["thesis"],
                    "status": "live",
                }
    return None

def convert(raw):
    tops = raw.get("topPicks") or []
    top_ids = set()
    for p in tops:
        if p.get("ticker"): top_ids.add(re.sub(r"[^A-Za-z0-9]+", "", p["ticker"]).upper())
        if p.get("isin"): top_ids.add(p["isin"])
    themes = [map_theme(t, top_ids) for t in raw.get("themes") or raw.get("themen") or []]
    feat = raw.get("ideeDesMonats") or featured(themes, tops)
    quelle = raw.get("quelle") or raw.get("disclaimer") or ""
    return {
        "version": raw.get("schemaVersion") or raw.get("version") or 2,
        "stand": raw.get("asOf") or raw.get("stand") or raw.get("generatedAt") or "",
        "quelle": quelle,
        "disclaimer": raw.get("disclaimer") or "Keine Anlageberatung.",
        "generatedAt": raw.get("generatedAt"),
        "constraints": raw.get("constraints"),
        "ideeDesMonats": feat,
        "themen": themes,
        "topPicks": tops,
        "helusPharma": raw.get("helusPharma"),
    }

def main():
    src = Path(sys.argv[1] if len(sys.argv) > 1 else "/workspace/anlage-app-ideen/ideen-2026-12.json")
    dst = Path(sys.argv[2] if len(sys.argv) > 2 else "/workspace/anlage-app/app/data/ideas.json")
    out = convert(json.loads(src.read_text()))
    dst.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n")
    n_ideas = sum(len(t["ideas"]) for t in out["themen"])
    print(f"Wrote {dst}: {len(out['themen'])} Themen, {n_ideas} Ideen, Idee des Monats: {out['ideeDesMonats']['titel'] if out['ideeDesMonats'] else '–'}")

if __name__ == "__main__":
    main()
