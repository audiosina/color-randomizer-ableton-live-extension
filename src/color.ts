/**
 * Random clip colours.
 *
 * `Clip.color` is a single integer in `0xRRGGBB` form. Live only stores colours
 * from its own fixed clip palette, so whatever we write is snapped to the
 * nearest palette entry. We stay well inside a mode's band so that snap lands
 * on something recognisably in the mode the user picked.
 *
 * Within a batch the generator walks by the golden-ratio conjugate rather than
 * drawing each colour independently, so colouring ten clips at once gives ten
 * visibly different colours instead of three near-identical greens by chance.
 */

export type ColorMode = "colorful" | "pastel" | "deep" | "soft";

export const COLOR_MODES: ColorMode[] = ["colorful", "pastel", "deep", "soft"];

/**
 * Saturation and value bands that define each mode's character.
 *
 * `soft` asks for pure greys, but Live's palette has few of them, so entries
 * snap outward to pale tints. That turned out to be the nicer effect, hence the
 * name: it is a light and airy mode, not a grey one.
 */
const MODE_BANDS: Record<
  ColorMode,
  { saturation: readonly [number, number]; value: readonly [number, number] }
> = {
  colorful: { saturation: [0.55, 0.95], value: [0.75, 1.0] },
  pastel: { saturation: [0.18, 0.35], value: [0.92, 1.0] },
  deep: { saturation: [0.6, 0.9], value: [0.35, 0.6] },
  soft: { saturation: [0, 0], value: [0.25, 0.95] },
};

const GOLDEN_RATIO_CONJUGATE = 0.618033988749895;

export function isColorMode(value: unknown): value is ColorMode {
  return COLOR_MODES.includes(value as ColorMode);
}

function lerp([min, max]: readonly [number, number], t: number): number {
  return min + t * (max - min);
}

function randomBetween(range: readonly [number, number]): number {
  return lerp(range, Math.random());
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
 * Yields well-spread colours for the given mode. `avoid` is the clip's current
 * colour: if the generated value matches it exactly we shift the walk so
 * "randomize" always looks like it did something.
 */
export function createColorGenerator(
  mode: ColorMode,
): (avoid?: number) => number {
  const band = MODE_BANDS[mode];

  // A zero-saturation mode has no hue to spread across, so the walk drives
  // brightness instead. Without that the batch would be an indistinguishable
  // clump.
  const spreadsHue = band.saturation[1] > 0;
  let walk = Math.random();

  const colorAt = (position: number) =>
    spreadsHue
      ? hsvToPackedRgb(
          position,
          randomBetween(band.saturation),
          randomBetween(band.value),
        )
      : hsvToPackedRgb(0, 0, lerp(band.value, position));

  return (avoid?: number) => {
    walk = (walk + GOLDEN_RATIO_CONJUGATE) % 1;

    let color = colorAt(walk);
    if (color === avoid) {
      walk = (walk + 0.25) % 1;
      color = colorAt(walk);
    }
    return color;
  };
}
