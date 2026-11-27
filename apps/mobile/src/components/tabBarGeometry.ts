/**
 * The bottom bar's geometry, worked out from its width alone: where each tab's centre falls and the
 * outline of the slab with its notch. Pure, so it is tested without a screen (TabBar draws it).
 */

export const BAR_HEIGHT = 64;
/** The notch under the chosen tab: its radius, how deep it dips, how far its shoulders run. */
const NOTCH_RADIUS = 30;
const NOTCH_DEPTH = 30;
const NOTCH_SHOULDER = 14;
/** The gap in the middle of the row that the "+" sits in. */
export const CENTER_GAP = 64;
/**
 * Where the centre of tab `index` falls, in points from the bar's left edge. The tabs share the
 * row evenly around the centre gap, the first half before it; right to left mirrors the row.
 */
export function tabCenterX(
  index: number,
  count: number,
  width: number,
  rtl: boolean,
  gap = CENTER_GAP,
): number {
  const tabWidth = (width - gap) / count;
  const beforeGap = index < Math.ceil(count / 2);
  const fromStart = (index + 0.5) * tabWidth + (beforeGap ? 0 : gap);
  return rtl ? width - fromStart : fromStart;
}

/**
 * The slab's outline: a full pill whose top edge dips into a curved notch centred at `notchX`.
 *
 * The top edge is sampled rather than built from fixed curves, because the outer tabs sit inside
 * the pill's rounded ends: a notch made of a straight run, a dip and another straight run has no
 * room there. Each sample takes the lower of the two edges — the pill's corner and the notch's
 * bell — so near an end the notch simply eats into the corner and both stay smooth.
 */
export function notchedSlabPath(width: number, notchX: number, height = BAR_HEIGHT): string {
  const r = height / 2;
  const reach = NOTCH_RADIUS + NOTCH_SHOULDER;
  const steps = Math.max(24, Math.round(width / 3));
  const top: string[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = (width * i) / steps;
    // The pill's own top edge: its rounded ends, flat between them.
    const toEnd = Math.min(x, width - x);
    const corner = toEnd >= r ? 0 : r - Math.sqrt(r * r - (r - toEnd) * (r - toEnd));
    // The notch: a smooth bell, NOTCH_DEPTH deep at its centre, gone at `reach` either side.
    const dx = Math.abs(x - notchX);
    const dip = dx >= reach ? 0 : (NOTCH_DEPTH * (Math.cos((Math.PI * dx) / reach) + 1)) / 2;
    top.push(`${x.toFixed(1)} ${Math.max(corner, dip).toFixed(1)}`);
  }
  return [
    `M ${top[0]}`,
    ...top.slice(1).map((point) => `L ${point}`),
    `A ${r} ${r} 0 0 1 ${width - r} ${height}`,
    `L ${r} ${height}`,
    `A ${r} ${r} 0 0 1 0 ${r}`,
    'Z',
  ].join(' ');
}
