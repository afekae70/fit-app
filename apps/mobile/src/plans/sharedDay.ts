/**
 * One workout, sent to someone else as a link.
 *
 * The link carries the workout itself — name, timing, every exercise with its targets — so
 * sharing needs no server and no network, the same as everything else in this app. It is an
 * https link to the website, because that is the one address that opens for everybody: an
 * iPhone has only the website, and an Android phone with the app is offered the app from there.
 *
 * What arrives is untrusted text from a stranger's message, so `decodeSharedDay` checks every
 * field and gives up on the whole link at the first thing wrong. Nothing is written until the
 * recipient has seen the workout and pressed save (`saveSharedDay`).
 */

import { REPS, SETS } from '@fit/shared/coaching';

import type { SqlExecutor } from '../db/executor.js';
import {
  addPlanDay,
  addPlanDayExercise,
  removePlanDay,
  setPlanDayTiming,
  timingOf,
  type PlanDayTiming,
  type PlanDayWithExercises,
} from '../db/plans.js';
import type { Clock, IdFactory } from '../db/workouts.js';

export const SHARE_SITE = 'https://justfittraining.com';
export const SHARE_PATH = 'shared-day';

export interface SharedExercise {
  key: string;
  sets: number | null;
  repsMin: number | null;
  repsMax: number | null;
  notes: string | null;
}

export interface SharedDay {
  name: string;
  timing: PlanDayTiming | null;
  exercises: SharedExercise[];
}

/** Wire format, kept short because it is in the link: `[key, sets, repsMin, repsMax, notes?]`. */
type WireExercise = [string, number | null, number | null, number | null, string?];
interface Wire {
  v: 1;
  n: string;
  t?: [number, number, number];
  e: WireExercise[];
}

const MAX_TEXT = 200;
const MAX_EXERCISES = 60;

/** UTF-8 through `encodeURIComponent`, then base64url: TextDecoder is not a given on Hermes. */
function toBase64Url(text: string): string {
  const binary = encodeURIComponent(text).replace(/%([0-9A-F]{2})/g, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16)),
  );
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(code: string): string {
  const binary = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  return decodeURIComponent(
    Array.from(binary, (char) => `%${char.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''),
  );
}

/** A workout from the user's own plan, as the code that goes in a link. */
export function encodeSharedDay(day: PlanDayWithExercises, name: string): string {
  const timing = timingOf(day);
  const wire: Wire = {
    v: 1,
    n: name,
    ...(timing ? { t: [timing.workSeconds, timing.restSeconds, timing.rounds] } : {}),
    e: day.exercises.map((exercise) => {
      const entry: WireExercise = [
        exercise.exercise_key,
        exercise.target_sets,
        exercise.target_reps_min,
        exercise.target_reps_max,
      ];
      if (exercise.notes) entry.push(exercise.notes);
      return entry;
    }),
  };
  return toBase64Url(JSON.stringify(wire));
}

export const sharedDayUrl = (code: string) => `${SHARE_SITE}/${SHARE_PATH}?d=${code}`;
/** The same link for the app itself, for the website's "open in the app" button on Android. */
export const sharedDayAppUrl = (code: string) => `fitapp://${SHARE_PATH}?d=${code}`;

const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '' && value.length <= MAX_TEXT;

const inRange = (value: unknown, limits: { min: number; max: number }): value is number =>
  Number.isInteger(value) && (value as number) >= limits.min && (value as number) <= limits.max;

/** A target that is either absent (null) or within the limits the plan editor allows. */
const target = (value: unknown, limits: { min: number; max: number }): number | null | undefined =>
  value === null ? null : inRange(value, limits) ? value : undefined;

/** The workout in a link, or null when the link is damaged, cut short or not one of ours. */
export function decodeSharedDay(code: string | undefined): SharedDay | null {
  if (!code) return null;
  let wire: Partial<Wire>;
  try {
    wire = JSON.parse(fromBase64Url(code)) as Partial<Wire>;
  } catch {
    return null;
  }
  if (typeof wire !== 'object' || wire === null || wire.v !== 1 || !isText(wire.n)) return null;
  if (!Array.isArray(wire.e) || wire.e.length === 0 || wire.e.length > MAX_EXERCISES) return null;

  let timing: PlanDayTiming | null = null;
  if (wire.t !== undefined) {
    const [work, rest, rounds] = Array.isArray(wire.t) ? wire.t : [];
    const seconds = { min: 0, max: 3600 };
    if (!inRange(work, seconds) || work === 0 || !inRange(rest, seconds)) return null;
    if (!inRange(rounds, { min: 1, max: 100 })) return null;
    timing = { workSeconds: work, restSeconds: rest, rounds };
  }

  const exercises: SharedExercise[] = [];
  for (const entry of wire.e) {
    if (!Array.isArray(entry)) return null;
    const [key, rawSets, rawMin, rawMax, notes] = entry as unknown[];
    const sets = target(rawSets, SETS);
    const repsMin = target(rawMin, REPS);
    const repsMax = target(rawMax, REPS);
    if (!isText(key) || sets === undefined || repsMin === undefined || repsMax === undefined) {
      return null;
    }
    if (repsMin !== null && repsMax !== null && repsMin > repsMax) return null;
    if (notes !== undefined && !isText(notes)) return null;
    exercises.push({ key, sets, repsMin, repsMax, notes: notes ?? null });
  }
  return { name: wire.n.trim(), timing, exercises };
}

/**
 * Add a shared workout to the end of one of the user's plans, as a workout of their own.
 * All of it or none of it: a workout that arrives with half its exercises looks finished.
 */
export async function saveSharedDay(
  db: SqlExecutor,
  newId: IdFactory,
  planId: string,
  day: SharedDay,
  clock?: Clock,
): Promise<string> {
  const dayId = await addPlanDay(db, newId, planId, day.name, clock);
  try {
    if (day.timing) await setPlanDayTiming(db, dayId, day.timing, clock);
    for (const exercise of day.exercises) {
      await addPlanDayExercise(
        db,
        newId,
        dayId,
        exercise.key,
        {
          targetSets: exercise.sets,
          targetRepsMin: exercise.repsMin,
          targetRepsMax: exercise.repsMax,
          notes: exercise.notes,
        },
        clock,
      );
    }
  } catch (error) {
    await removePlanDay(db, dayId, clock).catch(() => undefined);
    throw error;
  }
  return dayId;
}
