/**
 * The guides are generated from the image map's folders, so they drift the same way it does:
 * a folder that is re-pointed or removed leaves steps nobody can reach, or an exercise whose
 * photo shows one lift while its steps describe another. These turn that into a failing build.
 */

import { describe, expect, it } from 'vitest';

import { GUIDE_FOLDERS, exerciseGuideSteps } from './exerciseGuides.js';
import {
  EXERCISE_IMAGE_KEYS,
  SIMILAR_IMAGE_KEYS,
  exerciseImageFolder,
  exerciseImageFrames,
  exerciseImageUrl,
  isSimilarImage,
} from './exerciseImages.js';
import { EXERCISE_SEED } from './exercises.js';

describe('exercise guides', () => {
  it('has steps only for folders the image map still points at', () => {
    const mapped = new Set(EXERCISE_IMAGE_KEYS.map((key) => exerciseImageFolder(key)));
    expect(GUIDE_FOLDERS.filter((folder) => !mapped.has(folder))).toEqual([]);
  });

  it('gives Hebrew and English the same number of steps, none empty', () => {
    for (const key of EXERCISE_IMAGE_KEYS) {
      const guide = exerciseGuideSteps(key);
      if (!guide) continue;
      expect(guide.he.length, key).toBe(guide.en.length);
      expect(guide.he.length, key).toBeGreaterThan(0);
      expect([...guide.he, ...guide.en].every((step) => step.trim().length > 0), key).toBe(true);
      expect(guide.he.every((step) => /[֐-׿]/.test(step)), key).toBe(true);
    }
  });

  it('covers nearly every exercise that has a photo', () => {
    // Three source entries have no instructions at all; anything beyond that is a broken export.
    const missing = EXERCISE_IMAGE_KEYS.filter((key) => exerciseGuideSteps(key) === null);
    expect(missing.length).toBeLessThanOrEqual(5);
  });

  it('returns null for an unknown exercise', () => {
    expect(exerciseGuideSteps('Definitely Not A Real Exercise')).toBeNull();
  });

  it('gives a start and an end frame from the same folder', () => {
    const [start, end] = exerciseImageFrames('Barbell Bench Press');
    expect(start).toMatch(/\/Barbell_Bench_Press_-_Medium_Grip\/0\.jpg$/);
    expect(end).toMatch(/\/Barbell_Bench_Press_-_Medium_Grip\/1\.jpg$/);
    expect(exerciseImageFrames('Definitely Not A Real Exercise')).toEqual([]);
  });

  it('keeps variant photos apart from exact ones', () => {
    // A variant's steps would describe another lift, so a variant must never reach the steps.
    const catalogue = new Set(EXERCISE_SEED.map((e) => e.nameEn));
    expect(SIMILAR_IMAGE_KEYS.filter((key) => !catalogue.has(key))).toEqual([]);
    for (const key of SIMILAR_IMAGE_KEYS) {
      expect(isSimilarImage(key), key).toBe(true);
      expect(exerciseGuideSteps(key), key).toBeNull();
      expect(exerciseImageFolder(key), key).toBeNull();
      expect(exerciseImageFrames(key), key).toHaveLength(2);
      expect(exerciseImageUrl(key), key).toMatch(/\/0\.jpg$/);
    }
    expect(isSimilarImage('Barbell Bench Press')).toBe(false);
  });

  it('leaves only a handful of exercises without any photo', () => {
    const bare = EXERCISE_SEED.filter((e) => exerciseImageUrl(e.nameEn) === null);
    expect(bare.length).toBeLessThanOrEqual(7);
  });
});
