# Audiosina ColorRandomizer

An Ableton Live extension that gives selected audio and MIDI clips random
colours.

## What it does

Adds a **Randomize Clip Colors** context-menu item. Right-click and every clip
covered by the selection gets its own vivid random colour, as a single undo step.

Live renders a menu entry for every scope that matches the right-click, so the
registrations are kept to the minimum that still covers both views:

| Scope | Right-click target |
| --- | --- |
| `ClipSlotSelection` | selected clip slots in Session view |
| `AudioTrack.ArrangementSelection` / `MidiTrack.ArrangementSelection` | a time selection in Arrangement view |

In Arrangement view every clip overlapping the time selection is included, across
both the track's own clips and its take lanes.

Colours are generated in HSV with hues walking by the golden-ratio conjugate, so
a batch comes out visibly distinct rather than clustered. Live snaps whatever is
written to the nearest entry of its own clip palette.

## Get Started

Learn about building extensions: https://ableton.github.io/extensions-sdk/

## Setup

The path to Ableton Live's Extension Host module is stored in `.env` as
`EXTENSION_HOST_PATH`. The generator filled this in for you; edit it if your
install moves.

## Scripts

```sh
npm start                  # build + run in Live's Extension Host
npm run build              # production bundle of src/extension.ts
npm run build:dev          # dev bundle (sourcemaps, not minified)
npm run package            # build for production + create a .ablx archive
```
