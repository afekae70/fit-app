"""Builds glossary.json: free-exercise-db id -> the Hebrew name the JustFit app already uses.

Source of truth is the app's own catalogue (packages/shared/src/catalog), so an exercise that
already exists in the app keeps exactly the name users see there. The link between the two is
exerciseImages.ts, which maps an app key to a free-exercise-db image folder (= exercise id).
"""

import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
CATALOG = HERE.parent / "packages" / "shared" / "src" / "catalog"


def main() -> None:
    exercises_ts = (CATALOG / "exercises.ts").read_text(encoding="utf-8")
    images_ts = (CATALOG / "exerciseImages.ts").read_text(encoding="utf-8")

    he_by_en = dict(re.findall(r"nameEn: '([^']+)', nameHe: '([^']+)'", exercises_ts))
    folder_by_en = dict(re.findall(r"^\s*'([^']+)': '([^'/]+)/\d+\.jpg',", images_ts, re.M))

    glossary: dict[str, dict[str, str]] = {}
    for en, folder in folder_by_en.items():
        he = he_by_en.get(en)
        if he and folder not in glossary:
            glossary[folder] = {"app_name_en": en, "name_he": he}

    out = HERE / "glossary.json"
    out.write_text(json.dumps(glossary, ensure_ascii=False, indent=2, sort_keys=True), encoding="utf-8")
    print(f"app names: {len(he_by_en)}, image links: {len(folder_by_en)}, glossary entries: {len(glossary)}")


if __name__ == "__main__":
    main()
