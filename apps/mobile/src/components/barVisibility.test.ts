import { describe, expect, it } from 'vitest';

import { BAR_FLIP_DISTANCE, barShownAfterScroll } from './barVisibility.js';

const scrollable = true;

describe('hiding the bar on scroll', () => {
  it('hides the bar while scrolling down through the content', () => {
    expect(
      barShownAfterScroll({ delta: 40, offsetY: 200, shown: true, scrollable }),
    ).toBe(false);
  });

  it('brings the bar back as soon as the content is scrolled up', () => {
    expect(
      barShownAfterScroll({ delta: -40, offsetY: 200, shown: false, scrollable }),
    ).toBe(true);
  });

  it('stays shown at the top of the screen, whichever way the last move went', () => {
    expect(barShownAfterScroll({ delta: 40, offsetY: 0, shown: true, scrollable })).toBe(true);
    // A bounce above the top reports a negative offset; still the top.
    expect(barShownAfterScroll({ delta: 40, offsetY: -20, shown: false, scrollable })).toBe(true);
  });

  it('stays shown when the content is too short to scroll', () => {
    expect(
      barShownAfterScroll({ delta: 40, offsetY: 200, shown: true, scrollable: false }),
    ).toBe(true);
  });

  it('keeps its current state within the deadband, so a jitter does not flip it', () => {
    expect(
      barShownAfterScroll({ delta: BAR_FLIP_DISTANCE - 1, offsetY: 200, shown: true, scrollable }),
    ).toBe(true);
    expect(
      barShownAfterScroll({
        delta: -(BAR_FLIP_DISTANCE - 1),
        offsetY: 200,
        shown: false,
        scrollable,
      }),
    ).toBe(false);
  });

  it('flips on a move that is exactly the flip distance', () => {
    expect(
      barShownAfterScroll({ delta: BAR_FLIP_DISTANCE, offsetY: 200, shown: true, scrollable }),
    ).toBe(false);
    expect(
      barShownAfterScroll({ delta: -BAR_FLIP_DISTANCE, offsetY: 200, shown: false, scrollable }),
    ).toBe(true);
  });
});
