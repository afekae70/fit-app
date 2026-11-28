import { EXERCISE_BY_KEY } from '@fit/shared/catalog';
import { describe, expect, it } from 'vitest';

import { pulleyGroupKeys, pulleyGroupOf } from './pulleyGroups.js';

const group = (key: string) => pulleyGroupOf(EXERCISE_BY_KEY.get(key));

describe('pulley pools', () => {
  it('puts every pulldown in one pool', () => {
    for (const key of ['Lat Pulldown', 'Close-Grip Lat Pulldown', 'Straight-Arm Pulldown', 'Kneeling Lat Pulldown']) {
      expect(group(key), key).toBe('pulldown');
    }
  });

  it('puts the cable rows in their own pool', () => {
    for (const key of ['Seated Cable Row', 'Single-Arm Seated Cable Row', 'Cable Rear Delt Row']) {
      expect(group(key), key).toBe('cable_row');
    }
  });

  it('puts the other cable exercises in a third pool', () => {
    for (const key of ['Cable Chest Fly', 'Cable Curl', 'Rope Tricep Pushdown', 'Face Pull']) {
      expect(group(key), key).toBe('cable');
    }
  });

  it('gives nothing off a cable a pool', () => {
    expect(group('Barbell Bench Press')).toBeNull();
    expect(group('Band Pulldown')).toBeNull();
    expect(pulleyGroupOf(undefined)).toBeNull();
  });

  it('lists each pool once, with no exercise in two', () => {
    const all = [...pulleyGroupKeys('pulldown'), ...pulleyGroupKeys('cable_row'), ...pulleyGroupKeys('cable')];
    expect(new Set(all).size).toBe(all.length);
    expect(pulleyGroupKeys('pulldown')).toContain('Lat Pulldown');
  });
});
