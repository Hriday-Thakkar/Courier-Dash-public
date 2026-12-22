# Courier Dash

A side-scrolling platformer written in TypeScript with p5.js. You play a courier who collects parcels, gets past enemies and reaches the delivery locker to move to the next level.

Built by Hriday Thakkar and Jiarui Yang for CS 639 (University of Wisconsin-Madison, Fall 2026), on top of an instructor-provided starter game.

## Features

- Lives, a game-over screen and restart
- Score with a combo multiplier (up to 5x) for scoring again within three seconds
- Parallax backgrounds, new maps, art and audio
- Unit tests with Vitest

## Controls

| Key | Action |
|---|---|
| Left / Right arrows | Move |
| Space | Jump (and reset after game over) |
| M | Open or close the menu (press it to start playing) |
| Esc | Full screen |

## Run it

You need Node.js and npm.

```bash
npm install
npm run start
```

This compiles the TypeScript in watch mode and serves the game in your browser.

```bash
npm test
npm run lint
```

## Layout

| Path | Contents |
|---|---|
| `src/` | Game code (`GameManager`, `GameMap`, sprites, input, resources) |
| `assets/` | Images, sounds and maps (credits in `assets/ASSET_CREDITS.md`) |
| `tests/` | Vitest tests |
