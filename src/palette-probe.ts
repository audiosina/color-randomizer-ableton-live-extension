/**
 * Development tool, off by default. See PALETTE_PROBE in extension.ts.
 *
 * We cannot add a convincing Greys mode without knowing which greys Live's clip
 * palette actually contains, and the SDK does not expose the palette. This finds
 * out empirically: write a candidate colour to a clip, read the property back,
 * and see what Live stored. Whatever comes back is a real palette entry.
 *
 * Run it once on a throwaway clip, paste the log, then turn it off again.
 */

import { Clip, type ExtensionContext } from "@ableton-extensions/sdk";
import { hsvToPackedRgb } from "./color.js";

/** Zero-saturation sweep, plus a barely-tinted one to see how far greys reach. */
const SATURATIONS = [0, 0.08, 0.16];
const VALUE_STEPS = 16;

const toHex = (color: number) => `#${color.toString(16).padStart(6, "0")}`;

const isNeutral = (color: number) => {
  const [r, g, b] = [(color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff];
  return Math.max(r, g, b) - Math.min(r, g, b) <= 12;
};

export function probePalette(
  context: ExtensionContext<"1.0.0">,
  clip: Clip<"1.0.0">,
): void {
  const original = clip.color;
  const observed = new Map<number, number>();

  // Deliberately outside a transaction: a write has to settle before the
  // read-back can show what Live snapped it to.
  for (const saturation of SATURATIONS) {
    for (let step = 0; step < VALUE_STEPS; step++) {
      const requested = hsvToPackedRgb(0, saturation, (step + 1) / VALUE_STEPS);
      clip.color = requested;
      observed.set(requested, clip.color);
    }
  }

  clip.color = original;

  const snapped = [...observed.values()];
  const identity = [...observed.entries()].every(([sent, got]) => sent === got);

  console.log("=== clip palette probe ===");
  console.log(`requested ${observed.size} colours`);

  if (identity) {
    console.log(
      "read-back matched every request, so either Live stores arbitrary RGB " +
        "and only the picker is limited to a palette, or the write had not " +
        "settled by the time we read it.",
    );
  }

  console.log(`distinct values returned: ${new Set(snapped).size}`);
  console.log(`neutral among them: ${[...new Set(snapped.filter(isNeutral))].map(toHex).join(", ") || "none"}`);

  for (const [requested, got] of observed) {
    console.log(`  ${toHex(requested)} -> ${toHex(got)}${isNeutral(got) ? "  (neutral)" : ""}`);
  }
  console.log("=== end probe ===");
}
