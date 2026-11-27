import { describe, expect, it } from 'vitest';

import { resolveStartWorkout } from './startWorkout.js';

describe('resolving what "start a workout" starts', () => {
  it('starts today\'s planned day when one is scheduled', () => {
    expect(resolveStartWorkout({ hasActiveSession: false, planDayId: 'day-7' })).toEqual({
      kind: 'start-plan-day',
      planDayId: 'day-7',
    });
  });

  it('starts an empty workout on a rest day', () => {
    expect(resolveStartWorkout({ hasActiveSession: false, planDayId: null })).toEqual({
      kind: 'start-empty',
    });
  });

  it('starts an empty workout on an unplanned day', () => {
    expect(resolveStartWorkout({ hasActiveSession: false, planDayId: null })).toEqual({
      kind: 'start-empty',
    });
  });

  it('starts an empty workout when there is no plan at all', () => {
    expect(resolveStartWorkout({ hasActiveSession: false, planDayId: undefined })).toEqual({
      kind: 'start-empty',
    });
  });

  it('resumes the open session rather than starting a second, even on a planned day', () => {
    expect(resolveStartWorkout({ hasActiveSession: true, planDayId: 'day-7' })).toEqual({
      kind: 'resume',
    });
    expect(resolveStartWorkout({ hasActiveSession: true, planDayId: null })).toEqual({
      kind: 'resume',
    });
  });
});
