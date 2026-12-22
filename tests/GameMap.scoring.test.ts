import { describe, it, expect, vi } from "vitest";
import {
    GameMap,
    STAR_POINTS,
    ENEMY_DEFEAT_POINTS,
    COMBO_WINDOW_MS,
    MAX_COMBO_MULTIPLIER,
    STARTING_LIVES,
} from "../src/GameMap";
import { CreatureState, Grub } from "../src/sprites/Creature";
import { Player } from "../src/sprites/Player";
import { Heart, Star } from "../src/sprites/PowerUp";
import { Sprite } from "../src/sprites/Sprite";
import { Settings } from "../src/Settings";
import { ResourceManager } from "../src/ResourceManager";

// ---------------------------------------------------------------------------
// Lightweight fixture 1: a bare GameMap for testing addScore()/resetCombo()/
// resetScoring() math in isolation from map loading and physics, mirroring
// GameMap.isCollision.test.ts's approach of building off the prototype directly.
// ---------------------------------------------------------------------------
function makeMap(overrides: Partial<GameMap> = {}): GameMap {
    const map = Object.create(GameMap.prototype) as GameMap;
    map.score = 0;
    map.comboMultiplier = 1;
    map.comboTimer = 0;
    map.sprites = [];
    map.settings = { playEvents: false } as never;
    map.prize = { play: vi.fn() } as never;
    map.boop = { play: vi.fn() } as never;
    Object.assign(map, overrides);
    return map;
}

function makeGrub(x: number, y: number, w: number, h: number): Grub {
    const grub = new Grub();
    grub.setPosition(x, y);
    (grub as unknown as { getImage: () => { width: number; height: number } }).getImage = () => ({
        width: w,
        height: h,
    });
    return grub;
}

// ---------------------------------------------------------------------------
// Lightweight fixture 2: a real, fully-wired GameMap built from an in-memory
// "resource manager" shaped like the real one, so initialize()/update()/
// checkPlayerCollision()/acquirePowerUp() all run as the actual production
// code, including real gravity, real tile-collision, and real map (re)loading
// on death/level-change - not just direct calls into scoring methods.
// ---------------------------------------------------------------------------
function makeFrame(width: number, height: number) {
    return { width, height } as unknown as p5.Image;
}

function withFrame<T extends Sprite>(sprite: T, width: number, height: number): T {
    sprite.addFrame("default", makeFrame(width, height), 100);
    return sprite;
}

// levels: a dict of level-name -> map lines, matching what ResourceManager.getLoad()
// returns for a map resource (an array of raw lines, same format as assets/maps/*.txt)
function makeFakeResources(levels: Record<string, string[]>, levelOrder: string[]) {
    const data: Record<string, unknown> = {
        TILE_SIZE: 32,
        mappings: { "0": "player", o: "star", "1": "grub", "*": "heart" },
        levels: levelOrder,
        player: withFrame(new Player(), 24, 32),
        star: withFrame(new Star(), 16, 16),
        grub: withFrame(new Grub(), 24, 16),
        heart: withFrame(new Heart(), 16, 16),
    };
    const loads: Record<string, unknown> = {
        prize: { play: vi.fn() },
        music: { play: vi.fn(), setLoop: vi.fn(), playMode: vi.fn(), stop: vi.fn() },
        boop2: { play: vi.fn() },
    };
    for (const name in levels) {
        loads[name] = levels[name];
    }
    return {
        get: (name: string) => data[name],
        getLoad: (name: string) => loads[name],
    } as unknown as ResourceManager;
}

const fakeSettings = { playEvents: false } as unknown as Settings;

function findStar(map: GameMap): Star {
    return map.sprites.find((s) => s instanceof Star) as Star;
}

function findGrub(map: GameMap): Grub {
    return map.sprites.find((s) => s instanceof Grub) as Grub;
}

// Snaps a collectible directly onto the player's current position so the very
// next update() collides with it, without needing to hand-compute tile pixel math.
function snapOntoPlayer(map: GameMap, sprite: Sprite) {
    const p = map.player.getPosition();
    sprite.setPosition(p.x, p.y);
}

describe("GameMap.addScore (combo multiplier progression)", () => {
    it("first scoring action uses a 1x multiplier", () => {
        const map = makeMap();
        map.addScore(STAR_POINTS);
        expect(map.score).toBe(STAR_POINTS);
        expect(map.comboMultiplier).toBe(1);
        expect(map.comboTimer).toBe(COMBO_WINDOW_MS);
    });

    it("scoring again while the combo is active increases the multiplier and applies it", () => {
        const map = makeMap();
        map.addScore(100); // 1x -> 100
        map.addScore(100); // 2x -> +200 = 300
        expect(map.comboMultiplier).toBe(2);
        expect(map.score).toBe(300);
    });

    it("multiplier caps at 5x, and points beyond the cap are still awarded at 5x (not 6x/7x)", () => {
        const map = makeMap();
        const expectedMultipliers = [1, 2, 3, 4, 5, 5, 5]; // 7 quick scoring actions
        let expectedScore = 0;
        for (const expectedMult of expectedMultipliers) {
            map.addScore(100);
            expectedScore += 100 * expectedMult;
            expect(map.comboMultiplier).toBe(expectedMult);
        }
        expect(map.comboMultiplier).toBe(MAX_COMBO_MULTIPLIER);
        expect(map.score).toBe(expectedScore);
        expect(map.score).toBe(2500);
    });

    it("scoring again restarts the combo timer to the full window", () => {
        const map = makeMap({ comboTimer: 1 });
        map.addScore(100);
        expect(map.comboTimer).toBe(COMBO_WINDOW_MS);
    });

    it("scoring after the combo window has expired resets the multiplier to 1x", () => {
        const map = makeMap({ comboMultiplier: 5, comboTimer: 0 });
        map.addScore(100);
        expect(map.comboMultiplier).toBe(1);
        expect(map.score).toBe(100);
    });
});

describe("Combo window boundary (exact 3-second edge, driven through update())", () => {
    // Isolates just the timer/scoring interaction: updateSprite/player are stubbed
    // out so only the countdown branch at the top of the real update() runs,
    // letting us assert on exact millisecond boundaries deterministically.
    function makeBoundaryMap(comboTimer: number, comboMultiplier: number) {
        const map = makeMap({ comboTimer, comboMultiplier });
        map.updateSprite = vi.fn();
        map.player = { getState: () => CreatureState.NORMAL, update: vi.fn() } as never;
        return map;
    }

    it("a score arriving 1ms before the window closes still counts as combo-active", () => {
        const map = makeBoundaryMap(1, 2);
        // No update() tick happens between the previous score and this one -
        // 1ms is still > 0, so the window is still open.
        map.addScore(100);
        expect(map.comboMultiplier).toBe(3);
    });

    it("ticking the timer down to exactly 0 resets the multiplier before any further scoring", () => {
        const map = makeBoundaryMap(16, 4); // exactly one 16ms frame remaining
        map.update();
        expect(map.comboTimer).toBe(0);
        expect(map.comboMultiplier).toBe(1);
    });

    it("a score landing in the same frame the timer crosses zero is treated as a fresh (1x) combo", () => {
        // comboTimer has less time left than one frame takes, so update()'s countdown
        // zeroes it out; addScore() runs afterwards in the same frame (as it would if a
        // collision were detected during this frame's updateSprite/player movement).
        const map = makeBoundaryMap(5, 4);
        map.update(); // countdown: 5 - 16 -> clamped to 0, multiplier reset to 1
        expect(map.comboTimer).toBe(0);
        map.addScore(100); // this frame's scoring event, evaluated after the countdown
        expect(map.comboMultiplier).toBe(1); // NOT 5 - the window had already closed
        expect(map.score).toBe(100);
    });

    it("a score landing in a frame where time remains after countdown keeps the combo alive", () => {
        const map = makeBoundaryMap(2000, 3);
        map.update(); // countdown: 2000 - 16 = 1984, still active
        expect(map.comboTimer).toBe(1984);
        map.addScore(100);
        expect(map.comboMultiplier).toBe(4);
    });
});

describe("GameMap combo timer countdown/pause via the real update() method", () => {
    function makeTimerMap(comboTimer: number, comboMultiplier: number) {
        const map = makeMap({ comboTimer, comboMultiplier });
        map.updateSprite = vi.fn();
        map.player = { getState: () => CreatureState.NORMAL, update: vi.fn() } as never;
        return map;
    }

    it("counts down by deltaTime each update while active", () => {
        const map = makeTimerMap(500, 3);
        map.update(); // global deltaTime is mocked to 16 in tests/setup.ts
        expect(map.comboTimer).toBe(
            500 - (globalThis as unknown as { deltaTime: number }).deltaTime
        );
        expect(map.comboMultiplier).toBe(3); // still within the window
    });

    it("does nothing while the combo is already inactive (timer never goes negative)", () => {
        const map = makeTimerMap(0, 1);
        map.update();
        expect(map.comboTimer).toBe(0);
        expect(map.comboMultiplier).toBe(1);
    });
});

describe("GameMap.resetCombo / resetScoring", () => {
    it("resetCombo clears the multiplier/timer but leaves score untouched", () => {
        const map = makeMap({ score: 500, comboMultiplier: 4, comboTimer: 1200 });
        map.resetCombo();
        expect(map.score).toBe(500);
        expect(map.comboMultiplier).toBe(1);
        expect(map.comboTimer).toBe(0);
    });

    it("resetScoring clears score as well as the combo", () => {
        const map = makeMap({ score: 500, comboMultiplier: 4, comboTimer: 1200 });
        map.resetScoring();
        expect(map.score).toBe(0);
        expect(map.comboMultiplier).toBe(1);
        expect(map.comboTimer).toBe(0);
    });
});

describe("Combo interaction between the two scoring call sites (star + enemy)", () => {
    it("an enemy defeat right after a star pickup is boosted by the combo the star started", () => {
        const grub = makeGrub(0, 0, 32, 32);
        const map = makeMap({ sprites: [grub] });
        map.addScore(STAR_POINTS); // primes the combo to 1x, timer active
        const player = {
            getState: () => CreatureState.NORMAL,
            getPosition: () => ({ x: 0, y: 0, copy: () => ({ x: 0, y: 0 }) }),
            getImage: () => ({ width: 32, height: 32 }),
            setPosition: vi.fn(),
            jump: vi.fn(),
        };

        map.checkPlayerCollision(player as never, true);

        expect(map.score).toBe(STAR_POINTS + ENEMY_DEFEAT_POINTS * 2);
        expect(map.comboMultiplier).toBe(2);
    });
});

// ---------------------------------------------------------------------------
// Full gameplay integration: real GameMap construction (real initialize()),
// real gravity/collision (real update()/updateSprite()), exercising the
// production code paths end-to-end rather than calling scoring methods directly.
// ---------------------------------------------------------------------------
describe("Real gameplay: collecting a star", () => {
    it("awards STAR_POINTS exactly once per real update() frame, even though checkPlayerCollision runs twice a frame", () => {
        const resources = makeFakeResources({ level1: ["0 o"] }, ["level1"]);
        const map = new GameMap(0, resources, fakeSettings);
        const star = findStar(map);
        snapOntoPlayer(map, star);

        map.update(); // internally runs the horizontal-move AND vertical-move collision checks

        expect(map.score).toBe(STAR_POINTS);
        expect(map.sprites).not.toContain(star);

        map.update(); // a second real frame; the star is gone, so nothing more is awarded
        expect(map.score).toBe(STAR_POINTS);
    });
});

describe("Real gameplay: defeating an enemy by falling onto it (real gravity)", () => {
    it("only kills/scores once gravity actually brings the player down onto the grub, and not again after", () => {
        // Two-column map: player starts well above a stationary grub with nothing in
        // between, so real GRAVITY accumulation (see updateSprite) is what closes the
        // gap - this is not a hand-placed overlap. (Must be at least 2 columns wide:
        // the 24px-wide player positioned in column 0 spans into column 1's tile-index,
        // and GameMap.getTileCollision() treats any column beyond the map's declared
        // width as a solid out-of-bounds wall - a 1-column map would falsely "collide"
        // with that edge every frame and the player would never fall.)
        const resources = makeFakeResources({ level1: ["0 ", "  ", "  ", "1 "] }, ["level1"]);
        const map = new GameMap(0, resources, fakeSettings);
        const grub = findGrub(map);

        expect(grub.getState()).toBe(CreatureState.NORMAL);

        let framesRun = 0;
        const MAX_FRAMES = 200;
        while (grub.getState() !== CreatureState.DYING && framesRun < MAX_FRAMES) {
            map.update();
            framesRun++;
        }

        expect(framesRun).toBeLessThan(MAX_FRAMES); // sanity: it actually fell and hit
        expect(map.player.getState()).toBe(CreatureState.NORMAL); // the player survived - it was a stomp, not a hit
        expect(map.score).toBe(ENEMY_DEFEAT_POINTS);

        // Keep simulating - the grub is DYING (filtered out of isCollision), then DEAD
        // and removed. Score must not increase again from the same kill.
        for (let i = 0; i < 100; i++) {
            map.update();
        }
        expect(map.score).toBe(ENEMY_DEFEAT_POINTS);
    });
});

describe("Real gameplay: death keeps score, resets combo, and respawned items can score again", () => {
    it("resets an active 2x+ combo to 1x on death while preserving the score, and lets a respawned star score again", () => {
        // Two stars so the combo is genuinely built up to 2x via two real pickups,
        // not just left at the 1x default a single pickup would produce.
        const resources = makeFakeResources({ level1: ["0 o o"] }, ["level1"]);
        const map = new GameMap(0, resources, fakeSettings);

        snapOntoPlayer(map, findStar(map));
        map.update(); // 1st pickup: 1x -> +100
        snapOntoPlayer(map, findStar(map)); // the 1st star was removed; this finds the 2nd
        map.update(); // 2nd pickup, still within the combo window: 2x -> +200

        expect(map.score).toBe(300);
        expect(map.comboMultiplier).toBe(2); // combo genuinely reached 2x
        expect(map.comboTimer).toBeGreaterThan(0); // and is still active

        map.player.setState(CreatureState.DEAD);
        map.update(); // real death path: this.initialize() runs, sprites/player rebuilt fresh

        expect(map.score).toBe(300); // score survived the respawn
        expect(map.comboMultiplier).toBe(1); // the 2x combo was reset, not carried over
        expect(map.comboTimer).toBe(0);

        // The respawned stars are brand-new instances at their original map positions;
        // snap one onto the (also respawned) player and confirm it can score again.
        snapOntoPlayer(map, findStar(map));
        map.update();

        expect(map.score).toBe(400); // fresh 1x pickup on top of the preserved 300
    });
});

describe("Real gameplay: a level change keeps score, resets combo, and rebuilds from the new level", () => {
    it("resets an active 2x+ combo to 1x on a level change while preserving the score", () => {
        // Two stars so the combo is genuinely built up to 2x via two real pickups
        // before the level change, not just left at the 1x default.
        const resources = makeFakeResources({ level1: ["0 o o", "    *"], level2: ["0"] }, [
            "level1",
            "level2",
        ]);
        const map = new GameMap(0, resources, fakeSettings);

        snapOntoPlayer(map, findStar(map));
        map.update(); // 1st pickup: 1x -> +100
        snapOntoPlayer(map, findStar(map)); // the 1st star was removed; this finds the 2nd
        map.update(); // 2nd pickup, still within the combo window: 2x -> +200

        expect(map.score).toBe(300);
        expect(map.comboMultiplier).toBe(2); // combo genuinely reached 2x
        expect(map.comboTimer).toBeGreaterThan(0); // and is still active

        const heart = map.sprites.find((s) => s instanceof Heart)!;
        snapOntoPlayer(map, heart);
        map.update(); // real acquirePowerUp() Heart branch: level += 1; initialize()

        expect(map.level).toBe(1);
        expect(map.score).toBe(300); // score is untouched by the level change
        expect(map.comboMultiplier).toBe(1); // the 2x combo was reset, not carried over
        expect(map.comboTimer).toBe(0);
        // level2's map has no star/heart at all - confirms the map was really rebuilt
        // from the new level's layout, not just left over from level1.
        expect(map.sprites.length).toBe(0);
    });
});

describe("Real gameplay: starting a new game (resetGame) clears score/combo alongside lives/level", () => {
    it("resets a mid-run score and an active 2x+ combo back to zero/1x, on top of the lives-system's own reset", () => {
        const resources = makeFakeResources({ level1: ["0 o o"] }, ["level1"]);
        const map = new GameMap(0, resources, fakeSettings);

        snapOntoPlayer(map, findStar(map));
        map.update(); // 1st pickup: 1x -> +100
        snapOntoPlayer(map, findStar(map));
        map.update(); // 2nd pickup, still within the combo window: 2x -> +200
        expect(map.score).toBe(300);
        expect(map.comboMultiplier).toBe(2);

        // Simulate having lost a life and advanced a level, so resetGame() has
        // real lives-system state to restore too, not just its own defaults.
        map.lives = 1;
        map.level = 1;

        map.resetGame(); // the real "start a new game" entry point (bound to jump on the Game Over screen)

        expect(map.score).toBe(0); // scoring state fully cleared, not carried into the new game
        expect(map.comboMultiplier).toBe(1);
        expect(map.comboTimer).toBe(0);
        expect(map.lives).toBe(STARTING_LIVES); // lives-system state also restored
        expect(map.gameOver).toBe(false);
        expect(map.level).toBe(0);
    });
});
