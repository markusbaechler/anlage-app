#!/usr/bin/env python3
"""Monthly publishing hooks for Lagebild, Ideen and Monatsbrief.

The actual research is done by the maintainer each month. This script only
validates the JSON and copies it into app/data/. It never touches personal
portfolio data.

Usage:
  python3 updater/monthly.py --lage pfad/lagebild-2026-12.json
  python3 updater/monthly.py --ideas pfad/ideas.json
  python3 updater/monthly.py --brief pfad/monatsbrief-2026-12.json
  python3 updater/monthly.py --entdecken pfad/entdecken-2026-12.json
  python3 updater/monthly.py --push   # after a successful copy, commit public data files

Without files, the script reports what is already in app/data/ and exits 0
(placeholder hook for a scheduled run).
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path
from shutil import copy2

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import APP_DATA, ROOT, load_json, today  # noqa: E402
from weekly import maybe_push  # noqa: E402

REQUIRED = {
    "lage": ["stand", "tilts"],
    "ideas": [],  # accept either compact themen or research themes
    "brief": ["monat"],
}


def validate_lage(obj: dict) -> list[str]:
    err = []
    if not isinstance(obj, dict):
        return ["Lagebild ist kein Objekt"]
    if not obj.get("stand"):
        err.append("stand fehlt")
    if "tilts" not in obj and "markt" not in obj:
        err.append("weder tilts noch markt vorhanden")
    return err


def validate_ideas(obj: dict) -> list[str]:
    if not isinstance(obj, dict):
        return ["Ideen-JSON ist kein Objekt"]
    if not (obj.get("themen") or obj.get("themes")):
        return ["weder themen noch themes"]
    return []


def validate_brief(obj: dict) -> list[str]:
    err = []
    if not isinstance(obj, dict):
        return ["Monatsbrief ist kein Objekt"]
    if not (obj.get("monat") or obj.get("stand")):
        err.append("monat oder stand fehlt")
    return err


def publish(src: Path, dest: Path, validator, label: str) -> bool:
    try:
        obj = load_json(src)
    except Exception as e:
        print(f"{label}: ungültiges JSON ({e})")
        return False
    err = validator(obj)
    if err:
        print(f"{label}: nicht veröffentlicht — {'; '.join(err)}")
        return False
    dest.parent.mkdir(parents=True, exist_ok=True)
    copy2(src, dest)
    print(f"{label}: gültig, kopiert nach {dest.relative_to(ROOT)}")
    return True


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--lage", type=Path, help="Lagebild-JSON")
    ap.add_argument("--ideas", type=Path, help="Ideen- oder Recherche-JSON")
    ap.add_argument("--brief", type=Path, help="Monatsbrief-JSON (monatsbrief-YYYY-MM.json)")
    ap.add_argument("--entdecken", type=Path, help="Entdecken-JSON (nach app/data/ kopieren; die Entdecken-Ansicht lädt die Datei)")
    ap.add_argument("--push", action="store_true")
    args = ap.parse_args()

    ok = True
    copied = False
    if args.lage:
        dest = APP_DATA / (args.lage.name if args.lage.name.startswith("lagebild-") else f"lagebild-{today()[:7]}.json")
        copied |= publish(args.lage, dest, validate_lage, "Lagebild")
        ok &= copied
    if args.ideas:
        copied |= publish(args.ideas, APP_DATA / "ideas.json", validate_ideas, "Ideen")
    if args.brief:
        name = args.brief.name if args.brief.name.startswith("monatsbrief-") else f"monatsbrief-{today()[:7]}.json"
        copied |= publish(args.brief, APP_DATA / name, validate_brief, "Monatsbrief")
    if args.entdecken:
        name = args.entdecken.name if "entdecken" in args.entdecken.name else f"entdecken-{today()[:7]}.json"
        dest = APP_DATA / name
        def validate_entdecken(obj):
            if not isinstance(obj, dict):
                return ["Entdecken-JSON ist kein Objekt"]
            if not (obj.get("themes") or obj.get("themen")):
                return ["weder themes noch themen"]
            return []
        ok_ent = publish(args.entdecken, dest, validate_entdecken, "Entdecken")
        copied |= ok_ent
        ok &= ok_ent

    if not any([args.lage, args.ideas, args.brief, args.entdecken]):
        print("Monatlicher Haken (kein Eingabefile). Bestand in app/data/:")
        for pat in ("lagebild-*.json", "ideas.json", "entdecken-*.json", "monatsbrief-*.json", "kurse.json", "thesen-status.json"):
            hits = sorted(APP_DATA.glob(pat))
            print(f"  {pat}: {', '.join(p.name for p in hits) or '—'}")
        print("Recherche selbst wird monatlich eingespielt; dieses Skript prüft und veröffentlicht nur JSON.")
        return 0

    if args.push and copied:
        maybe_push(f"Daten: monatliche JSON-Aktualisierung {today()}")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
