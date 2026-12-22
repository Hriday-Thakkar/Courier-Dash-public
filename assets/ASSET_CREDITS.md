# Nightshift — art and sound credits

This prototype uses original vector artwork and locally packaged audio. It makes no remote image, font or audio requests during play.

## Original artwork

All 44 SVG illustrations and their matching PNG exports were created for this prototype by Codex using procedural SVG drawing. They are new project artwork, not taken from Nintendo, Mario, or another game. Editable sources are in `assets/vector/`; runtime PNGs are in `assets/images/`; the source generator in the original p1new project is `tools/make-art.cjs` (not included in this asset-only package).

- Pip the raccoon courier: directional running frames, a delivery satchel and death frames.
- Ground cleaning bots and airborne campus drones.
- Parcel pickup, animated delivery locker and courier life badge.
- Slate masonry and illuminated platform tiles.
- Courtyard, library rooftops and lakeside observatory: six distinct parallax layers.

## Music

`assets/sounds/nightshift-loop.wav` is an original 32-second instrumental synthesized for this prototype by Codex: 90 BPM electric-key tones, bass and light percussion. Composition and synthesis source in the original p1new project: `tools/make-world.py` (not included here). This is not a recording of an existing song. Turn on **Night radio** in the handbook to play it; it is off by default.

## Third-party sound effects — Kenney, CC0 1.0

Kenney's asset pages identify both packs below as **Creative Commons CC0**. Their original license files and source references are retained under `assets/licenses/`. Attribution is included even though CC0 does not require it.

| In-game file | Original source file | Use | Source |
|---|---|---|---|
| `scan.ogg` | `confirmation_002.ogg` | Parcel pickup | [Interface Sounds](https://kenney.nl/assets/interface-sounds) |
| `bot-down.ogg` | `close_001.ogg` | Robot defeat | [Interface Sounds](https://kenney.nl/assets/interface-sounds) |
| `life-lost.ogg` | `error_004.ogg` | Badge lost | [Interface Sounds](https://kenney.nl/assets/interface-sounds) |
| `menu.ogg` | `click_003.ogg` | Start/resume click | [Interface Sounds](https://kenney.nl/assets/interface-sounds) |
| `delivery.ogg` | `jingles_NES00.ogg` | Completed delivery | [Music Jingles](https://kenney.nl/assets/music-jingles) |

This handoff contains all six runtime audio files, selected artwork, editable SVGs and original Kenney license texts. Unused source-pack audio is excluded. Original SVG artwork is generated project content; the CC0 attribution above applies to the Kenney audio, not an asserted third-party license for the generated art.

