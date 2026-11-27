"""Writes packages/shared/src/catalog/exerciseGuides.ts: the step-by-step guide for every app
exercise that has a matched free-exercise-db folder (exerciseImages.ts), in Hebrew and English.

Run after `process_exercises.py export` or after changing the image map:
    python -I exercises_pipeline/build_app_guides.py
"""

import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
CATALOG = HERE.parent / "packages" / "shared" / "src" / "catalog"

HEADER = """/**
 * How to do each exercise, step by step, in Hebrew and English — generated, do not hand-edit.
 *
 * Keyed by free-exercise-db folder (see exerciseImages.ts, which links a catalogue key to its
 * folder). English steps are the source's (public domain, The Unlicense); the Hebrew is the
 * translation made in exercises_pipeline, with metric units. Regenerate with
 * `python -I exercises_pipeline/build_app_guides.py` after changing either.
 */

import { exerciseImageFolder } from './exerciseImages.js';

export interface ExerciseGuideSteps {
  readonly he: readonly string[];
  readonly en: readonly string[];
}

const GUIDE_STEPS: Readonly<Record<string, ExerciseGuideSteps>> = {"""

FOOTER = """};

/** The steps for this catalogue exercise, or null when it has no matched source entry. */
export function exerciseGuideSteps(exerciseKey: string): ExerciseGuideSteps | null {
  const folder = exerciseImageFolder(exerciseKey);
  return folder ? (GUIDE_STEPS[folder] ?? null) : null;
}

/** Folders with steps, for the drift test. */
export const GUIDE_FOLDERS: readonly string[] = Object.keys(GUIDE_STEPS);
"""


def main() -> None:
    source = {e["id"]: e for e in json.loads((HERE / "source" / "exercises.json").read_text(encoding="utf-8"))}
    final = {e["id"]: e for e in json.loads((HERE / "exercises_final.json").read_text(encoding="utf-8"))}
    images_ts = (CATALOG / "exerciseImages.ts").read_text(encoding="utf-8")
    folders = sorted(set(re.findall(r"^  '[^']+': '([^'/]+)/0\.jpg',", images_ts, re.M)))

    # exerciseImageFrames assumes every folder holds exactly 0.jpg and 1.jpg.
    odd = [f for f in folders if len(source[f]["images"]) != 2]
    if odd:
        raise SystemExit(f"folders without exactly two images: {odd}")

    lines = [HEADER]
    count = 0
    for folder in folders:
        entry = final[folder]
        if not entry["instructions_he"]:
            continue
        count += 1
        he = ", ".join(json.dumps(step, ensure_ascii=False) for step in entry["instructions_he"])
        en = ", ".join(json.dumps(step, ensure_ascii=False) for step in entry["instructions_en"])
        lines += [f"  {json.dumps(folder)}: {{", f"    he: [{he}],", f"    en: [{en}],", "  },"]
    lines.append(FOOTER)
    out = CATALOG / "exerciseGuides.ts"
    out.write_text("\n".join(lines), encoding="utf-8", newline="\n")
    print(f"{len(folders)} folders, {count} with steps -> {out.name}")


if __name__ == "__main__":
    main()
