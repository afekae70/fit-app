"""Bilingual (Hebrew / English) exercise database built from free-exercise-db.

free-exercise-db (https://github.com/yuhonas/free-exercise-db) is dedicated to the public domain
under The Unlicense, so the data and the images may be used commercially.

Pipeline, one sub-command per step:

    python process_exercises.py download          # fetch source/exercises.json (retries, resumable)
    python process_exercises.py status            # how many are translated, what is next
    python process_exercises.py next --size 25    # write the next untranslated batch to work/next_batch.json
    python process_exercises.py validate          # check every file in translations/
    python process_exercises.py export            # exercises_final.json / .csv + schema.sql
    python process_exercises.py export --limit 10 --out dry_run   # the dry run

Translations live in translations/batch_NNN.json, one file per batch:

    { "<exercise id>": { "name_he": "...", "instructions_he": ["step 1", "step 2", ...] } }

Each saved batch file is a checkpoint: `next` only ever hands out exercises that no file covers
yet, so an interrupted run resumes from exactly where it stopped. The fixed vocabularies (level,
equipment, muscles, ...) are mapped here in code, never translated free-hand, so every exercise
spells "ירך אחורית" the same way. Names of exercises that already exist in the JustFit app are
taken from glossary.json (built by build_glossary.py) so the two never disagree.
"""

from __future__ import annotations

import argparse
import csv
import json
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
SOURCE_URL = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json"
IMAGE_BASE = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/"
SOURCE = HERE / "source" / "exercises.json"
GLOSSARY = HERE / "glossary.json"
TRANSLATIONS = HERE / "translations"
WORK = HERE / "work"

# Fixed vocabularies. Muscle and equipment words follow the JustFit app's own he.ts so the
# database reads the same as the screens.
LEVEL_HE = {"beginner": "מתחיל", "intermediate": "בינוני", "expert": "מתקדם"}
EQUIPMENT_HE = {
    "barbell": "מוט",
    "dumbbell": "משקולות יד",
    "other": "אחר",
    "body only": "משקל גוף",
    "cable": "פולי",
    "machine": "מכונה",
    "kettlebells": "קטלבל",
    "bands": "גומיות",
    "medicine ball": "כדור כוח",
    "exercise ball": "כדור פיזיו",
    "foam roll": "גליל עיסוי",
    "e-z curl bar": "מוט EZ",
}
CATEGORY_HE = {
    "strength": "כוח",
    "stretching": "מתיחות",
    "plyometrics": "פליאומטריקה",
    "powerlifting": "פאוורליפטינג",
    "olympic weightlifting": "הרמת משקולות אולימפית",
    "strongman": "סטרונגמן",
    "cardio": "אירובי",
}
FORCE_HE = {"pull": "משיכה", "push": "דחיפה", "static": "סטטי"}
MECHANIC_HE = {"compound": "מורכב", "isolation": "מבודד"}
MUSCLE_HE = {
    "abdominals": "בטן",
    "abductors": "מרחיקי ירך",
    "adductors": "מקרבי ירך",
    "biceps": "יד קדמית",
    "calves": "תאומים",
    "chest": "חזה",
    "forearms": "אמות",
    "glutes": "ישבן",
    "hamstrings": "ירך אחורית",
    "lats": "גב רחב",
    "lower back": "גב תחתון",
    "middle back": "גב אמצעי",
    "neck": "צוואר",
    "quadriceps": "ארבע ראשי",
    "shoulders": "כתפיים",
    "traps": "טרפז",
    "triceps": "יד אחורית",
}

HEBREW = re.compile(r"[֐-׿]")
# Latin words that are normal in Israeli gym Hebrew and do not mean a step was left untranslated.
ALLOWED_LATIN = {"EZ", "TRX", "V", "T", "W", "Z", "RDL", "BOSU"}

CSV_COLUMNS = [
    "id", "name_en", "name_he", "instructions_en", "instructions_he",
    "level", "level_he", "equipment", "equipment_he", "category", "category_he",
    "force", "force_he", "mechanic", "mechanic_he",
    "primary_muscles", "primary_muscles_he", "secondary_muscles", "secondary_muscles_he",
    "images",
]


def clean_steps(exercise: dict) -> list[str]:
    """The English steps, minus the source's empty entries and stray HTML (e.g. a dangling 'li>')."""
    steps = []
    for step in exercise.get("instructions", []):
        step = re.sub(r"\s*</?\s*li\s*>", "", re.sub(r"\s+li>\s*$", "", step)).strip()
        if step:
            steps.append(step)
    return steps


def read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)  # atomic: a crash mid-write never leaves half a file behind


# ---------------------------------------------------------------- download

def download(retries: int = 5, force: bool = False) -> None:
    if SOURCE.exists() and not force:
        print(f"already have {SOURCE.relative_to(HERE)} ({len(read_json(SOURCE))} exercises); --force to refetch")
        return
    for attempt in range(1, retries + 1):
        try:
            with urllib.request.urlopen(SOURCE_URL, timeout=60) as response:
                body = response.read()
            data = json.loads(body)
            if not isinstance(data, list) or not data:
                raise ValueError("unexpected payload")
            SOURCE.parent.mkdir(parents=True, exist_ok=True)
            SOURCE.write_bytes(body)
            print(f"downloaded {len(data)} exercises")
            return
        except (urllib.error.URLError, TimeoutError, ValueError, json.JSONDecodeError) as error:
            wait = 2 ** attempt
            print(f"attempt {attempt}/{retries} failed: {error}; retrying in {wait}s", file=sys.stderr)
            time.sleep(wait)
    sys.exit("download failed")


# ---------------------------------------------------------------- translations

def load_source() -> list[dict]:
    if not SOURCE.exists():
        sys.exit("no source yet: run `download` first")
    return read_json(SOURCE)


def load_glossary() -> dict[str, dict]:
    return read_json(GLOSSARY) if GLOSSARY.exists() else {}


def load_translations() -> dict[str, dict]:
    merged: dict[str, dict] = {}
    for path in sorted(TRANSLATIONS.glob("batch_*.json")):
        for exercise_id, entry in read_json(path).items():
            if exercise_id in merged:
                print(f"warning: {exercise_id} appears twice; {path.name} wins", file=sys.stderr)
            merged[exercise_id] = entry
    return merged


def problems_for(exercise: dict, entry: dict | None, glossary: dict) -> list[str]:
    if entry is None:
        return ["not translated"]
    out = []
    name = (entry.get("name_he") or "").strip()
    steps = entry.get("instructions_he")
    if not name or not HEBREW.search(name):
        out.append("name_he missing or not Hebrew")
    known = glossary.get(exercise["id"])
    if known and name != known["name_he"]:
        out.append(f"name_he '{name}' differs from the app's '{known['name_he']}'")
    if not isinstance(steps, list):
        out.append("instructions_he is not a list")
    else:
        if len(steps) != len(clean_steps(exercise)):
            out.append(f"{len(steps)} Hebrew steps for {len(exercise.get('instructions', []))} English")
        for i, step in enumerate(steps):
            if not str(step).strip() or not HEBREW.search(str(step)):
                out.append(f"step {i + 1} empty or not Hebrew")
            latin = {w for w in re.findall(r"[A-Za-z]{2,}", str(step)) if w.upper() not in ALLOWED_LATIN}
            if len(latin) > 2:
                out.append(f"step {i + 1} has English left in it: {sorted(latin)[:4]}")
    return out


def status() -> None:
    source = load_source()
    translations = load_translations()
    done = sum(1 for e in source if e["id"] in translations)
    print(f"translated {done}/{len(source)} ({len(list(TRANSLATIONS.glob('batch_*.json')))} batch files)")


def next_batch(size: int) -> None:
    source = load_source()
    glossary = load_glossary()
    translations = load_translations()
    pending = [e for e in source if e["id"] not in translations][:size]
    batch = [
        {
            "id": e["id"],
            "name": e["name"],
            "app_name_he": glossary.get(e["id"], {}).get("name_he"),
            "equipment": e.get("equipment"),
            "instructions": clean_steps(e),
        }
        for e in pending
    ]
    index = len(list(TRANSLATIONS.glob("batch_*.json")))
    write_json(WORK / "next_batch.json", {"target_file": f"translations/batch_{index:03d}.json", "exercises": batch})
    print(f"{len(batch)} exercises -> work/next_batch.json (save as translations/batch_{index:03d}.json)")


def validate() -> int:
    source = load_source()
    glossary = load_glossary()
    translations = load_translations()
    known_ids = {e["id"] for e in source}
    bad = 0
    for exercise_id in translations:
        if exercise_id not in known_ids:
            print(f"{exercise_id}: not an exercise id in the source")
            bad += 1
    for exercise in source:
        entry = translations.get(exercise["id"])
        if entry is None:
            continue
        for problem in problems_for(exercise, entry, glossary):
            print(f"{exercise['id']}: {problem}")
            bad += 1
    # Two different exercises must not share a Hebrew name: search and pickers would show twins.
    by_name: dict[str, list[str]] = {}
    for exercise_id, entry in translations.items():
        by_name.setdefault((entry.get("name_he") or "").strip(), []).append(exercise_id)
    for name, ids in by_name.items():
        if len(ids) > 1:
            print(f"name_he '{name}' is shared by {', '.join(sorted(ids))}")
            bad += 1
    print(f"{len(translations)} translated, {bad} problems")
    return bad


# ---------------------------------------------------------------- export

def build_record(exercise: dict, entry: dict) -> dict:
    def mapped(table: dict, value):
        if value is None:
            return None
        if value not in table:
            raise KeyError(f"{exercise['id']}: no Hebrew for '{value}'")
        return table[value]

    return {
        "id": exercise["id"],
        "name_en": exercise["name"],
        "name_he": entry["name_he"].strip(),
        "instructions_en": clean_steps(exercise),
        "instructions_he": [s.strip() for s in entry["instructions_he"]],
        "level": exercise.get("level"),
        "level_he": mapped(LEVEL_HE, exercise.get("level")),
        "equipment": exercise.get("equipment"),
        "equipment_he": mapped(EQUIPMENT_HE, exercise.get("equipment")),
        "category": exercise.get("category"),
        "category_he": mapped(CATEGORY_HE, exercise.get("category")),
        "force": exercise.get("force"),
        "force_he": mapped(FORCE_HE, exercise.get("force")),
        "mechanic": exercise.get("mechanic"),
        "mechanic_he": mapped(MECHANIC_HE, exercise.get("mechanic")),
        "primary_muscles": exercise.get("primaryMuscles", []),
        "primary_muscles_he": [mapped(MUSCLE_HE, m) for m in exercise.get("primaryMuscles", [])],
        "secondary_muscles": exercise.get("secondaryMuscles", []),
        "secondary_muscles_he": [mapped(MUSCLE_HE, m) for m in exercise.get("secondaryMuscles", [])],
        "images": [IMAGE_BASE + path for path in exercise.get("images", [])],
    }


SCHEMA_SQL = """-- Bilingual exercise catalogue built from free-exercise-db (The Unlicense / public domain).
-- Import exercises_final.csv into this table (Supabase: Table editor -> Import data from CSV,
-- or psql: \\copy exercises (<columns>) from 'exercises_final.csv' with (format csv, header true)).

create extension if not exists pg_trgm;

create table if not exists exercises (
  id                   text primary key,
  name_en              text not null,
  name_he              text not null,
  instructions_en      jsonb not null default '[]'::jsonb,
  instructions_he      jsonb not null default '[]'::jsonb,
  level                text,
  level_he             text,
  equipment            text,
  equipment_he         text,
  category             text,
  category_he          text,
  force                text,
  force_he             text,
  mechanic             text,
  mechanic_he          text,
  primary_muscles      jsonb not null default '[]'::jsonb,
  primary_muscles_he   jsonb not null default '[]'::jsonb,
  secondary_muscles    jsonb not null default '[]'::jsonb,
  secondary_muscles_he jsonb not null default '[]'::jsonb,
  images               jsonb not null default '[]'::jsonb,
  -- Postgres has no Hebrew stemmer, so both languages use the 'simple' configuration:
  -- whole-word matching, no stemming. Names weigh more than instructions.
  search               tsvector generated always as (
                         setweight(to_tsvector('simple', coalesce(name_he, '') || ' ' || coalesce(name_en, '')), 'A') ||
                         setweight(to_tsvector('simple', coalesce(instructions_he::text, '') || ' ' || coalesce(instructions_en::text, '')), 'B')
                       ) stored
);

-- Typing part of a name ("לחיצ", "bench pr"): trigram indexes make ILIKE '%...%' and similarity() fast.
create index if not exists exercises_name_he_trgm on exercises using gin (name_he gin_trgm_ops);
create index if not exists exercises_name_en_trgm on exercises using gin (name_en gin_trgm_ops);
-- Whole-word search across names and instructions in both languages.
create index if not exists exercises_search_idx on exercises using gin (search);
-- Filters: "every chest exercise" -> primary_muscles @> '["chest"]'.
create index if not exists exercises_primary_muscles_idx on exercises using gin (primary_muscles);
create index if not exists exercises_equipment_idx on exercises (equipment);
create index if not exists exercises_level_idx on exercises (level);
create index if not exists exercises_category_idx on exercises (category);

-- Example queries:
--   select id, name_he from exercises where name_he ilike '%לחיצ%' order by similarity(name_he, 'לחיצ') desc limit 20;
--   select id, name_en, name_he from exercises where search @@ plainto_tsquery('simple', 'פולי') limit 20;
--   select id, name_he from exercises where primary_muscles @> '["chest"]' and equipment = 'dumbbell';
"""


def export(limit: int | None, out_dir: Path) -> None:
    source = load_source()
    glossary = load_glossary()
    translations = load_translations()
    chosen = source[:limit] if limit else source

    failures = {e["id"]: p for e in chosen if (p := problems_for(e, translations.get(e["id"]), glossary))}
    if failures:
        for exercise_id, problems in list(failures.items())[:20]:
            print(f"{exercise_id}: {'; '.join(problems)}", file=sys.stderr)
        sys.exit(f"{len(failures)} of {len(chosen)} exercises are not ready; nothing exported")

    records = [build_record(e, translations[e["id"]]) for e in chosen]
    out_dir.mkdir(parents=True, exist_ok=True)
    write_json(out_dir / "exercises_final.json", records)

    # utf-8-sig: the BOM makes Excel read Hebrew correctly and Postgres/Supabase ignore it.
    with (out_dir / "exercises_final.csv").open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=CSV_COLUMNS, quoting=csv.QUOTE_MINIMAL)
        writer.writeheader()
        for record in records:
            writer.writerow({
                key: json.dumps(value, ensure_ascii=False) if isinstance(value, list) else value
                for key, value in record.items()
            })

    (out_dir / "schema.sql").write_text(SCHEMA_SQL, encoding="utf-8")
    print(f"exported {len(records)} exercises to {out_dir.relative_to(HERE)}/")


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    p = sub.add_parser("download")
    p.add_argument("--force", action="store_true")
    sub.add_parser("status")
    p = sub.add_parser("next")
    p.add_argument("--size", type=int, default=25)
    sub.add_parser("validate")
    p = sub.add_parser("export")
    p.add_argument("--limit", type=int)
    p.add_argument("--out", default=".")
    args = parser.parse_args()

    if args.command == "download":
        download(force=args.force)
    elif args.command == "status":
        status()
    elif args.command == "next":
        next_batch(args.size)
    elif args.command == "validate":
        sys.exit(1 if validate() else 0)
    elif args.command == "export":
        export(args.limit, HERE / args.out)


if __name__ == "__main__":
    main()
