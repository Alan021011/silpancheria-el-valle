// Adapted from "Food Menu Scroll Carousel" by Kedhareswer Naidu (MIT License),
// https://21st.dev/@kedhareswer/components/dish-orbit-carousel
// License text: LICENSE-dish-orbit-carousel.txt
// Geometry and index helpers of the dish orbit carousel (third-party, see README).

export function wrapIndex(i: number, n: number): number {
  if (n <= 0) return 0;
  return ((Math.round(i) % n) + n) % n;
}

/** Which way to swing when jumping between dishes: the shorter way round. */
export function stepDirection(from: number, to: number, n: number): 1 | -1 {
  if (n <= 0) return 1;
  const forward = (((to - from) % n) + n) % n;
  return forward <= n - forward ? 1 : -1;
}

/** Title font size so a line of `chars` characters fits `width` px at `em` average glyph width. */
export function fitSize(chars: number, max: number, width: number, em: number): number {
  return Math.min(max, width / (Math.max(1, chars) * em));
}

/**
 * The pastel band: a thick stroke along the plates' orbit circle, tapering at
 * both ends. Angles in degrees, screen space (0 = right, 90 = straight down).
 */
export function arcPath(a0: number, a1: number, cx: number, cy: number, r: number, w: number, steps = 48): string {
  const outer: string[] = [];
  const inner: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = ((a0 + (a1 - a0) * t) * Math.PI) / 180;
    const h = (w / 2) * Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.45);
    const c = Math.cos(a);
    const s = Math.sin(a);
    outer.push((cx + c * (r + h)).toFixed(1) + " " + (cy + s * (r + h)).toFixed(1));
    inner.push((cx + c * (r - h)).toFixed(1) + " " + (cy + s * (r - h)).toFixed(1));
  }
  return "M" + outer.join("L") + "L" + inner.reverse().join("L") + "Z";
}

/** Where the band rests for each dish, as [start, end] angles along the orbit. */
const ARC_REST: [number, number][] = [
  [75, 105],
  [72, 100],
  [80, 110],
  [74, 103],
  [78, 108],
];

export function arcRest(index: number): [number, number] {
  return ARC_REST[wrapIndex(index, ARC_REST.length)];
}

/** The band mid-swap: it stretches between the outgoing and incoming plate. */
export const ARC_SWEEP: [number, number] = [66, 114];
