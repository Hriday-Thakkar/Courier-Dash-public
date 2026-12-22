import { readFileSync } from "fs";
import { join } from "path";
import { describe, it, expect, vi } from "vitest";
import { GameManager, STATE } from "../src/GameManager";
import { GameMap, STARTING_LIVES } from "../src/GameMap";
import { GameAction } from "../src/GameAction";
import { InputManager } from "../src/InputManager";
import { SoundManager } from "../src/SoundManager";
import { ResourceManager } from "../src/ResourceManager";
import { CreatureState, Grub } from "../src/sprites/Creature";
import { Heart, Star } from "../src/sprites/PowerUp";

// ---------------------------------------------------------------------------
// R5 follow-up: the Game Over -> Space -> Menu -> M -> Running restart path was
// only ever tested with GameManager driving a *mocked* GameMap (GameManager.
// lives.test.ts) and with GameMap.resetGame() called directly on a real map but
// built from a tiny synthetic resource fixture (GameMap.scoring.test.ts). Real
// resource rebuilding (the actual shipped map1.txt/resources.json data) and the
// real STATE.Finished -> STATE.Menu -> STATE.Running handoff were never
// exercised together. This file closes both gaps using a real ResourceManager
// loaded from the actual shipped asset/resource files, and a real GameManager +
// GameMap driven through real InputManager/GameAction input handling.
// ---------------------------------------------------------------------------

const ROOT = join(import.meta.dirname, "..");

// Real p5 keyCodes (37/38/39 are p5's/the browser's actual LEFT/UP/RIGHT_ARROW
// values; 32 is Space) - used directly since we're replicating GameManager's own
// STATE.Loading wiring (GameManager.ts) by hand rather than stubbing the p5
// globals of the same name.
const KEY_LEFT = 37;
const KEY_RIGHT = 39;
const KEY_SPACE = 32;

// loadImage can't decode real PNGs in a node test environment, so every image
// becomes this fixed-size stand-in. GameMap never reads tile-image dimensions
// (only this.tile_size, from resources.json, matters for tile placement), and
// sprite/player position math only cares that width/height are real numbers -
// so one uniform size is enough to exercise the real formula faithfully.
const FAKE_IMAGE_SIZE = 32;

function readJsonFile(relPath: string): unknown {
    return JSON.parse(readFileSync(join(ROOT, relPath), "utf8"));
}

// Mirrors p5's loadStrings(): one array entry per line, with the trailing
// empty entry from the file's final newline dropped.
function readMapLines(relPath: string): string[] {
    const raw = readFileSync(join(ROOT, relPath), "utf8");
    const lines = raw.split(/\r\n|\r|\n/);
    if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
    return lines;
}

// Stubs only the p5 loader globals ResourceManager.loadResource() calls out to
// (real browser image decoding / Web Audio) - loadJSON/loadStrings read the
// real, shipped assets.json/resources.json/map*.txt files from disk, so
// everything else about resource loading runs as production code would.
function stubResourceLoadingGlobals() {
    vi.stubGlobal("loadJSON", (path: string, success: (v: unknown) => void) => {
        success(readJsonFile(path));
    });
    vi.stubGlobal("loadStrings", (path: string, success: (v: string[]) => void) => {
        success(readMapLines(path));
    });
    vi.stubGlobal("loadImage", (_path: string, success: (v: unknown) => void) => {
        success({ width: FAKE_IMAGE_SIZE, height: FAKE_IMAGE_SIZE });
    });
    vi.stubGlobal("loadSound", (_path: string, success: (v: unknown) => void) => {
        success({ play: vi.fn() });
    });
    vi.stubGlobal("httpGet", (_path: string, _success: unknown, reject: (e: string) => void) => {
        reject("httpGet is not used by the shipped assets.json and isn't stubbed for real use");
    });
}

// Builds a real ResourceManager from the actual shipped assets.json, bypassing
// its constructor (which fires off init() without awaiting it) so we can await
// real completion deterministically - same "call the real prototype methods
// without the real constructor" approach the rest of this suite already uses
// for GameManager/GameMap.
async function loadRealResources(): Promise<ResourceManager> {
    stubResourceLoadingGlobals();
    const rm = Object.create(ResourceManager.prototype) as ResourceManager;
    rm.everythingLoaded = false;
    rm.loads = {};
    rm.resources = {};
    await rm.init("assets/assets.json");
    return rm;
}

function snapOntoPlayer(map: GameMap, sprite: { setPosition: (x: number, y: number) => void }) {
    const p = map.player.getPosition();
    sprite.setPosition(p.x, p.y);
}

function findStar(map: GameMap): Star {
    return map.sprites.find((s) => s instanceof Star) as Star;
}

function findHeart(map: GameMap): Heart {
    return map.sprites.find((s) => s instanceof Heart) as Heart;
}

// Guards every resource reference the rebuild assertions compare against with
// .toBe(), so a regression that makes ResourceManager return undefined can't
// silently "pass" by comparing one undefined value to another.
function expectResourceDefined(value: unknown, label: string): void {
    expect(value, `${label} should be a loaded resource, not undefined`).toBeDefined();
}

// Builds a real GameManager + real GameMap already sitting in STATE.Finished,
// having genuinely lost via the real game-over path (not a hand-set flag), and
// having *left* level 0 first (2 real star pickups + a real level-advance via
// the delivery heart) so the later restart assertions prove resetGame() really
// forces the game back to level 0 / map1's real layout, rather than merely
// leaving an already-level-0 state untouched.
async function buildFreshGameOverScenario() {
    const resources = await loadRealResources();
    const settings = {
        playEvents: false,
        showMenu: vi.fn(),
        hideMenu: vi.fn(),
        setMusic: vi.fn(),
    };

    const map = new GameMap(0, resources, settings as never);

    snapOntoPlayer(map, findStar(map));
    map.update(); // 1st pickup: 1x -> +100
    snapOntoPlayer(map, findStar(map));
    map.update(); // 2nd pickup, still in the combo window: 2x -> +200
    snapOntoPlayer(map, findHeart(map));
    map.update(); // real acquirePowerUp() Heart branch: level += 1; initialize() rebuilds from map2

    expect(map.level).toBe(1); // sanity: we really moved off level 0
    expect(map.score).toBe(300); // sanity: real scoring/combo actually ran

    map.lives = 1;
    map.player.setState(CreatureState.DEAD);

    // Mirrors GameManager's own STATE.Loading wiring (GameManager.ts's update()),
    // which we skip here since the scenario starts already mid-game.
    const inputManager = new InputManager();
    const moveRight = new GameAction();
    const moveLeft = new GameAction();
    const jump = new GameAction();
    inputManager.setGameAction(moveRight, KEY_RIGHT);
    inputManager.setGameAction(moveLeft, KEY_LEFT);
    inputManager.setGameAction(jump, KEY_SPACE);

    const gm = Object.create(GameManager.prototype) as GameManager;
    gm.level = 0;
    gm.oldState = STATE.Running;
    gm.gameState = STATE.Running;
    gm.resources = resources;
    gm.map = map;
    gm.inputManager = inputManager;
    gm.settings = settings as never;
    gm.soundManager = new SoundManager();
    gm.moveRight = moveRight;
    gm.moveLeft = moveLeft;
    gm.jump = jump;

    const keysDown = new Set<number>();
    vi.stubGlobal("keyIsDown", (code: number) => keysDown.has(code));

    gm.update(); // real STATE.Running -> STATE.Finished transition (lives hit 0)

    expect(gm.gameState).toBe(STATE.Finished); // sanity before the real test begins

    return { gm, map, resources, settings, keysDown };
}

describe("GameManager Game Over restart (real GameMap + real input handling)", () => {
    it("Space rebuilds level 0 from the shipped map1 data and resets score/combo/lives/level", async () => {
        const { gm, map, resources, settings, keysDown } = await buildFreshGameOverScenario();
        const resetGameSpy = vi.spyOn(map, "resetGame"); // spies without replacing the real implementation

        // press Space through the real InputManager/GameAction edge-triggering,
        // exactly like GameManager.update()'s STATE.Finished case does
        keysDown.add(KEY_SPACE);
        gm.update();
        keysDown.delete(KEY_SPACE);

        expect(resetGameSpy).toHaveBeenCalledTimes(1);
        expect(gm.gameState).toBe(STATE.Menu);
        expect(gm.oldState).toBe(STATE.Running);
        expect(settings.showMenu).toHaveBeenCalledTimes(1);

        // score/combo/lives/level all reset
        expect(map.score).toBe(0);
        expect(map.comboMultiplier).toBe(1);
        expect(map.comboTimer).toBe(0);
        expect(map.lives).toBe(STARTING_LIVES);
        expect(map.gameOver).toBe(false);
        expect(map.level).toBe(0);

        // rebuilt from the real, shipped level-0 map (map1.txt) - not left over
        // from map2, which the pre-death heart pickup had advanced us to
        expect(map.width).toBe(64);
        expect(map.height).toBe(9);

        // map1.txt's sprite row has 45 stars, 3 grubs, and 1 heart (49 total,
        // separate from the player)
        expect(map.sprites).toHaveLength(49);
        expect(map.sprites.filter((s) => s instanceof Star)).toHaveLength(45);
        expect(map.sprites.filter((s) => s instanceof Grub)).toHaveLength(3);
        expect(map.sprites.filter((s) => s instanceof Heart)).toHaveLength(1);

        // tiles: map1's bottom row (y=8) is a solid "B" ground tile across the
        // whole width; the player's own spawn cell (x=2,y=7) is not a tile
        expectResourceDefined(resources.get("B"), 'resources.get("B")');
        expect(map.tiles[0][8]).toBe(resources.get("B"));
        expect(map.tiles[63][8]).toBe(resources.get("B"));
        expect(map.tiles[2][7]).toBeUndefined();

        // background parallax layers, in the order map1.txt declares them
        expectResourceDefined(
            resources.getLoad("courtyard-far"),
            'resources.getLoad("courtyard-far")'
        );
        expectResourceDefined(
            resources.getLoad("courtyard-near"),
            'resources.getLoad("courtyard-near")'
        );
        expect(map.background).toHaveLength(2);
        expect(map.background[0]).toBe(resources.getLoad("courtyard-far"));
        expect(map.background[1]).toBe(resources.getLoad("courtyard-near"));

        // sound references point at the real, shipped sound loads - not left
        // undefined or stale from the level-2 state we reset out of
        for (const name of ["music", "prize", "boop2", "hurt", "delivery"]) {
            expectResourceDefined(resources.getLoad(name), `resources.getLoad("${name}")`);
        }
        expect(map.music).toBe(resources.getLoad("music"));
        expect(map.prize).toBe(resources.getLoad("prize"));
        expect(map.boop).toBe(resources.getLoad("boop2"));
        expect(map.hurt).toBe(resources.getLoad("hurt"));
        expect(map.delivery).toBe(resources.getLoad("delivery"));

        // player rebuilt at map1's real spawn tile (x=2,y=7) - not wherever
        // gravity/movement had carried it before death
        const TILE_SIZE = 64; // resources.json's real, shipped TILE_SIZE
        const expectedX = Math.floor(2 * TILE_SIZE) + TILE_SIZE - FAKE_IMAGE_SIZE / 2;
        const expectedY = Math.floor(7 * TILE_SIZE) + TILE_SIZE - FAKE_IMAGE_SIZE;
        const playerPos = map.player.getPosition();
        expect(playerPos.x).toBe(expectedX);
        expect(playerPos.y).toBe(expectedY);
    });

    it("stays in STATE.Menu until toggleMenu() is called, then resumes Running with the reset state intact", async () => {
        const { gm, map, settings, keysDown } = await buildFreshGameOverScenario();
        const resetGameSpy = vi.spyOn(map, "resetGame");

        keysDown.add(KEY_SPACE);
        gm.update();
        keysDown.delete(KEY_SPACE);

        expect(gm.gameState).toBe(STATE.Menu);
        expect(resetGameSpy).toHaveBeenCalledTimes(1);

        // Space (still or again held) does nothing while parked in Menu: the
        // resetGame()-calling branch only exists in the STATE.Finished case,
        // and GameManager.update()'s STATE.Menu case is a no-op that doesn't
        // even poll input (see GameManager.ts)
        keysDown.add(KEY_SPACE);
        gm.update();
        gm.update();
        keysDown.delete(KEY_SPACE);
        expect(gm.gameState).toBe(STATE.Menu);
        expect(resetGameSpy).toHaveBeenCalledTimes(1); // still just the one call

        const scoreAfterReset = map.score;
        const livesAfterReset = map.lives;
        const levelAfterReset = map.level;
        const spritesAfterReset = map.sprites.length;

        // "M" is bound to GameManager.toggleMenu() by Main.ts's keyPressed()
        // (a one-line dispatch with no logic of its own), so we call the real
        // handler directly rather than re-testing p5's own key-event plumbing
        gm.toggleMenu();

        expect(gm.gameState).toBe(STATE.Running);
        expect(settings.hideMenu).toHaveBeenCalledTimes(1);

        // the reset state survives the Menu -> Running handoff untouched
        expect(map.score).toBe(scoreAfterReset);
        expect(map.lives).toBe(livesAfterReset);
        expect(map.level).toBe(levelAfterReset);
        expect(map.sprites.length).toBe(spritesAfterReset);

        // gameplay genuinely resumes: holding Right through the real
        // InputManager/processActions path actually moves the player, not just
        // "doesn't throw". processActions() sets the velocity for the *next*
        // frame's map.update(), so the first update only registers the
        // keypress; the second is the one that applies the resulting velocity
        // to the player's position.
        const xBeforeMoving = map.player.getPosition().x;
        keysDown.add(KEY_RIGHT);
        gm.update();
        gm.update();
        keysDown.delete(KEY_RIGHT);

        expect(gm.gameState).toBe(STATE.Running);
        expect(map.player.getPosition().x).toBeGreaterThan(xBeforeMoving);
    });
});
