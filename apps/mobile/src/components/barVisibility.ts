/**
 * Whether the whole bottom bar is shown, decided from one scroll event.
 *
 * Scrolling down through content hides the bar to give the reading room; scrolling back up brings
 * it straight back, and so does stopping (`BAR_RETURN_AFTER_MS`, run by the provider's timer). Two cases override that, and both say "shown": there is nothing to scroll past
 * (content shorter than the screen), or the content is at the very top — where a bar that hid
 * would hide with nothing behind the gesture.
 *
 * A deadband keeps a jitter — the pixel of wobble a finger leaves on a still list — from flipping
 * the bar back and forth: a move shorter than `BAR_FLIP_DISTANCE` leaves it as it was.
 *
 * Pure, like `tabSwipe.ts`: the bar component feeds it each scroll and animates to its answer.
 */

/**
 * How long after the last scroll event the bar comes back on its own (the owner, 2026-11-27: "every
 * time I scroll down and stop, the bar should appear"). Hidden only while the page is moving: a
 * finger that has stopped is a person looking for somewhere to go next.
 */
export const BAR_RETURN_AFTER_MS = 500;

/** Travel, in px, a scroll has to cover in one direction before it flips the bar. */
export const BAR_FLIP_DISTANCE = 6;

export interface BarScroll {
  /** This event's movement: positive scrolling down (toward the end), negative scrolling up. */
  delta: number;
  /** Where the content sits now, measured from the top. */
  offsetY: number;
  /** Whether the bar is shown right now. */
  shown: boolean;
  /** Whether there is more content than fits — anything to scroll past at all. */
  scrollable: boolean;
}

export function barShownAfterScroll({ delta, offsetY, shown, scrollable }: BarScroll): boolean {
  if (!scrollable) return true; // nothing to scroll past
  if (offsetY <= 0) return true; // at (or bounced above) the top
  if (delta >= BAR_FLIP_DISTANCE) return false; // moving down — give the content the room
  if (delta <= -BAR_FLIP_DISTANCE) return true; // moving up — bring it back
  return shown; // within the deadband — leave it as it was
}
