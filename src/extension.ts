import {
  initialize,
  Clip,
  DataModelObject,
  TakeLane,
  Track,
  type ActivationContext,
  type ArrangementSelection,
  type ClipSlotSelection,
  type ContextMenuScope,
  type ExtensionContext,
} from "@ableton-extensions/sdk";

import { createColorGenerator } from "./color.js";

const COMMAND_ID = "audiosina.colorrandomizer.randomize";
const MENU_TITLE = "Randomize Clip Colors";

/**
 * The surfaces the action is offered on, kept to the minimum that still covers
 * both views. Live renders an item for *every* matching scope, so registering
 * the single-clip scopes alongside `ClipSlotSelection` put duplicate entries in
 * the Session view menu. `ClipSlotSelection` already covers a lone clicked clip,
 * since clicking one selects its slot.
 *
 * The two arrangement scopes are not redundant: each decides whether the item
 * appears when right-clicking that track type. Both receive the whole selection.
 */
const SCOPES: ContextMenuScope<"1.0.0">[] = [
  "ClipSlotSelection",
  "AudioTrack.ArrangementSelection",
  "MidiTrack.ArrangementSelection",
];

export function activate(activation: ActivationContext) {
  const context = initialize(activation, "1.0.0");

  context.commands.registerCommand(COMMAND_ID, (arg: unknown) => {
    const clips = collectClips(context, arg);

    if (clips.length === 0) {
      console.log("Randomize Clip Colors: no clips in the selection.");
      return;
    }

    const nextColor = createColorGenerator();

    // Property sets are synchronous, so the whole batch fits in one undo step.
    context.withinTransaction(() => {
      for (const clip of clips) {
        clip.color = nextColor(clip.color);
      }
    });

    console.log(`Randomize Clip Colors: recoloured ${clips.length} clip(s).`);
  });

  for (const scope of SCOPES) {
    context.ui
      .registerContextMenuAction(scope, MENU_TITLE, COMMAND_ID)
      .catch((error) =>
        console.error(`Failed to register menu action for ${scope}:`, error),
      );
  }
}

/** Narrows whatever Live handed the command into the clips it refers to. */
function collectClips(
  context: ExtensionContext<"1.0.0">,
  arg: unknown,
): Clip<"1.0.0">[] {
  if (isClipSlotSelection(arg)) {
    return arg.selected_clip_slots
      .map((handle) => context.getObjectFromHandle(handle, DataModelObject))
      .flatMap((object) =>
        object instanceof Clip
          ? [object]
          : "clip" in object && object.clip instanceof Clip
            ? [object.clip]
            : [],
      );
  }

  if (isArrangementSelection(arg)) {
    return clipsInArrangementSelection(context, arg);
  }

  console.error("Randomize Clip Colors: unrecognised menu payload:", arg);
  return [];
}

function clipsInArrangementSelection(
  context: ExtensionContext<"1.0.0">,
  selection: ArrangementSelection,
): Clip<"1.0.0">[] {
  const { time_selection_start: start, time_selection_end: end } = selection;

  // A clip can be reachable both as a track's arrangement clip and via a take
  // lane. Objects are cached per handle id, so a Set dedupes them by identity.
  const clips = new Set<Clip<"1.0.0">>();

  for (const handle of selection.selected_lanes) {
    const lane = context.getObjectFromHandle(handle, DataModelObject);

    const laneClips =
      lane instanceof Track
        ? [...lane.arrangementClips, ...lane.takeLanes.flatMap((l) => l.clips)]
        : lane instanceof TakeLane
          ? lane.clips
          : [];

    for (const clip of laneClips) {
      if (overlaps(clip, start, end)) clips.add(clip);
    }
  }

  return [...clips];
}

/**
 * A degenerate range (right-click with no time selection) is treated as a point,
 * so the clip under the cursor still counts.
 */
function overlaps(clip: Clip<"1.0.0">, start: number, end: number): boolean {
  return end > start
    ? clip.startTime < end && clip.endTime > start
    : clip.startTime <= start && clip.endTime > start;
}

function isClipSlotSelection(value: unknown): value is ClipSlotSelection {
  return (
    typeof value === "object" &&
    value !== null &&
    Array.isArray((value as ClipSlotSelection).selected_clip_slots)
  );
}

function isArrangementSelection(value: unknown): value is ArrangementSelection {
  return (
    typeof value === "object" &&
    value !== null &&
    Array.isArray((value as ArrangementSelection).selected_lanes)
  );
}
