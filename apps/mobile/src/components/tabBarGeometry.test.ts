import { describe, expect, it } from 'vitest';

import { CENTER_GAP, notchedSlabPath, tabCenterX } from './tabBarGeometry.js';

describe('tabCenterX', () => {
  const width = 364;
  const tab = (width - CENTER_GAP) / 4;

  it('lays the tabs out around the centre gap, left to right', () => {
    expect(tabCenterX(0, 4, width, false)).toBeCloseTo(tab / 2);
    expect(tabCenterX(1, 4, width, false)).toBeCloseTo(tab * 1.5);
    expect(tabCenterX(2, 4, width, false)).toBeCloseTo(CENTER_GAP + tab * 2.5);
    expect(tabCenterX(3, 4, width, false)).toBeCloseTo(CENTER_GAP + tab * 3.5);
  });

  it('mirrors the row right to left: the first tab is on the right', () => {
    for (let i = 0; i < 4; i += 1) {
      expect(tabCenterX(i, 4, width, true)).toBeCloseTo(width - tabCenterX(i, 4, width, false));
    }
    expect(tabCenterX(0, 4, width, true)).toBeGreaterThan(width / 2);
  });

  it('never puts a tab in the centre gap', () => {
    for (const rtl of [false, true]) {
      for (let i = 0; i < 4; i += 1) {
        expect(Math.abs(tabCenterX(i, 4, width, rtl) - width / 2)).toBeGreaterThan(CENTER_GAP / 2);
      }
    }
  });
});

describe('notchedSlabPath', () => {
  const depthAt = (path: string, x: number) => {
    const points = [...path.matchAll(/[ML] ([\d.]+) ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    return points.reduce((best, p) => (Math.abs(p[0]! - x) < Math.abs(best[0]! - x) ? p : best))[1]!;
  };

  it('dips to the full depth under the chosen tab, even an outer one', () => {
    for (const x of [40, 182, 324]) expect(depthAt(notchedSlabPath(364, x), x)).toBeCloseTo(30, 0);
  });

  it('is flat away from the notch and the ends', () => {
    const path = notchedSlabPath(364, 40);
    expect(depthAt(path, 250)).toBe(0);
  });
});
