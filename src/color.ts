/**
 * Random clip colours.
 *
 * `Clip.color` is a single integer in `0xRRGGBB` form. Live only stores colours
 * from its own fixed clip palette, so whatever we write is snapped to the
 * nearest palette entry. We generate vivid colours so that snap lands somewhere
 * sensible rather than on a muddy neutral.
 *
 * Hues walk by the golden-ratio conjugate instead of being drawn independently,
 * so colouring ten clips at once gives ten visibly different colours rather than
 * three near-identical greens by chance.
 */

const GOLDEN_RATIO_CONJUGATE = 0.618033988749895;

/** Saturation / value bands that keep generated colours vivid, never washed out. */
const SATURATION_RANGE = [0.55, 0.95] as const;
const VALUE_RANGE = [0.75, 1.0] as const;

function randomBetween([min, max]: readonly [number, number]): number {
  return min + Math.random() * (max - min);
}

/** HSV (each 0..1) to a packed `0xRRGGBB` integer. */
export function hsvToPackedRgb(h: number, s: number, v: number): number {
  const hue = ((h % 1) + 1) % 1;
  const i = Math.floor(hue * 6);
  const f = hue * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);

  let r: number, g: number, b: number;
  switch (i % 6) {
    case 0: [r, g, b] = [v, t, p]; break;
    case 1: [r, g, b] = [q, v, p]; break;
    case 2: [r, g, b] = [p, v, t]; break;
    case 3: [r, g, b] = [p, q, v]; break;
    case 4: [r, g, b] = [t, p, v]; break;
    default: [r, g, b] = [v, p, q]; break;
  }

  const byte = (x: number) => Math.round(x * 255) & 0xff;
  return (byte(r) << 16) | (byte(g) << 8) | byte(b);
}

/**
 * Yields well-spread vivid colours. `avoid` is the clip's current colour: if the
 * generated value matches it exactly we shift the hue so "randomize" always
 * looks like it did something.
 */
export function createColorGenerator(): (avoid?: number) => number {
  let hue = Math.random();

  return (avoid?: number) => {
    hue = (hue + GOLDEN_RATIO_CONJUGATE) % 1;
    const s = randomBetween(SATURATION_RANGE);
    const v = randomBetween(VALUE_RANGE);

    let color = hsvToPackedRgb(hue, s, v);
    if (color === avoid) {
      hue = (hue + 0.25) % 1;
      color = hsvToPackedRgb(hue, s, v);
    }
    return color;
  };
}
