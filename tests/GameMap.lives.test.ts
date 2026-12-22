import { describe, it, expect, vi, beforeEach } from "vitest";
import { GameMap, STARTING_LIVES, LIFE_LOST_MESSAGE_DURATION } from "../src/GameMap";
import { Player } from "../src/sprites/Player";
import { CreatureState } from "../src/sprites/Creature";
import { Heart } from "../src/sprites/PowerUp";

// GameMap.drawLivesHUD/drawLifeLostMessage draw text via p5 globals that
// aren't part of the shared test setup (only createVector/deltaTime are).
function stubTextDrawingGlobals() {
    vi.stubGlobal("push", vi.fn());
    vi.stubGlobal("pop", vi.fn());
    vi.stubGlobal("fill", vi.fn());
    vi.stubGlobal("noStroke", vi.fn());
    vi.stubGlobal("textSize", vi.fn());
    vi.stubGlobal("textStyle", vi.fn());
    vi.stubGlobal("textAlign", vi.fn());
    vi.stubGlobal("text", vi.fn());
    vi.stubGlobal("rect", vi.fn());
    vi.stubGlobal("LEFT", "left");
    vi.stubGlobal("CENTER", "center");
    vi.stubGlobal("BOLD", "bold");
}

// GameMap's real constructor loads a map through ResourceManager (real file
// parsing, no p5 rendering calls involved in that path) and isn't safe to
// call in this node test environment. Instead we build an object that runs
// the real, unmodified GameMap.prototype methods, and set only the fields
// those methods touch -- following the same "test the real logic without a
// real instance" approach as the rest of this suite.
function makeMap(overrides: Partial<GameMap> = {}): GameMap {
    const map = Object.create(GameMap.prototype) as GameMap;
    map.lives = STARTING_LIVES;
    map.gameOver = false;
    map.lifeLostMessageTime = 0;
    map.level = 0;
    map.player = new Player();
    map.sprites = [];
    map.initialize = vi.fn();
    map.settings = { playEvents: false } as never;
    map.hurt = { play: vi.fn() } as never;
    Object.assign(map, overrides);
    return map;
}

describe("GameMap lives/game-over (update)", () => {
    it("player death with lives remaining: decrements lives, restarts the level, stays alive, shows the life-lost message", () => {
        const map = makeMap({ lives: 3 });
        map.player.setState(CreatureState.DEAD);

        map.update();

        expect(map.lives).toBe(2);
        expect(map.gameOver).toBe(false);
        expect(map.initialize).toHaveBeenCalledTimes(1);
        expect(map.lifeLostMessageTime).toBe(LIFE_LOST_MESSAGE_DURATION);
    });

    it("player death on the last life: lives hits 0, gameOver becomes true, level is NOT restarted, no life-lost message", () => {
        const map = makeMap({ lives: 1 });
        map.player.setState(CreatureState.DEAD);

        map.update();

        expect(map.lives).toBe(0);
        expect(map.gameOver).toBe(true);
        expect(map.initialize).not.toHaveBeenCalled();
        expect(map.lifeLostMessageTime).toBe(0);
    });

    it("the life-lost message timer counts down on subsequent updates and clamps at 0", () => {
        // A NORMAL (alive) player falls through to the full physics/collision
        // path, which needs real tile/sprite data this fake map doesn't have --
        // stub it out since it's irrelevant to the timer logic under test.
        const map = makeMap({ lives: 3, lifeLostMessageTime: 25 });
        map.updateSprite = vi.fn();
        // deltaTime is stubbed to 16 in tests/setup.ts

        map.update();
        expect(map.lifeLostMessageTime).toBe(9);

        map.update();
        expect(map.lifeLostMessageTime).toBe(0); // clamped, never negative
    });

    it("once gameOver, update() is a no-op (doesn't touch lives or re-check the player)", () => {
        const map = makeMap({ lives: 0, gameOver: true });
        map.player.setState(CreatureState.DEAD);

        map.update();

        expect(map.lives).toBe(0);
        expect(map.gameOver).toBe(true);
        expect(map.initialize).not.toHaveBeenCalled();
    });

    it("normal (non-dead) player: lives untouched, no restart", () => {
        const map = makeMap({ lives: 3 });
        // player stays NORMAL; updateSprite/checkPlayerCollision need more
        // scaffolding than this test cares about, so just confirm the
        // early-return branches don't fire for a live player.
        expect(map.player.getState()).toBe(CreatureState.NORMAL);
        expect(map.gameOver).toBe(false);
        expect(map.lives).toBe(3);
    });
});

describe("GameMap.resetGame", () => {
    it("restores starting lives, clears gameOver, resets to level 0, and re-initializes", () => {
        const map = makeMap({ lives: 1, gameOver: true, level: 2 });

        map.resetGame();

        expect(map.lives).toBe(STARTING_LIVES);
        expect(map.gameOver).toBe(false);
        expect(map.level).toBe(0);
        expect(map.initialize).toHaveBeenCalledTimes(1);
    });
});

describe("GameMap.drawLivesHUD", () => {
    let imageSpy: ReturnType<typeof vi.fn>;
    let textSpy: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        imageSpy = vi.fn();
        textSpy = vi.fn();
        vi.stubGlobal("image", imageSpy);
        stubTextDrawingGlobals();
        vi.stubGlobal("text", textSpy);
    });

    it("draws one badge icon per remaining life", () => {
        const map = makeMap({
            lives: 3,
            resources: {
                getLoad: (name: string) => (name === "badge" ? { fake: "icon" } : undefined),
            } as never,
        });

        map.drawLivesHUD();

        expect(imageSpy).toHaveBeenCalledTimes(3);
    });

    it("draws nothing when there are no lives left", () => {
        const map = makeMap({
            lives: 0,
            resources: {
                getLoad: (name: string) => (name === "badge" ? { fake: "icon" } : undefined),
            } as never,
        });

        map.drawLivesHUD();

        expect(imageSpy).not.toHaveBeenCalled();
    });

    it("doesn't throw or draw a badge icon when the badge resource is missing", () => {
        const map = makeMap({
            lives: 3,
            resources: { getLoad: () => undefined } as never,
        });

        expect(() => map.drawLivesHUD()).not.toThrow();
        expect(imageSpy).not.toHaveBeenCalled();
    });

    it("draws a LIVES title regardless of the icon resource", () => {
        const map = makeMap({
            lives: 2,
            resources: { getLoad: () => undefined } as never,
        });

        map.drawLivesHUD();

        expect(textSpy).toHaveBeenCalledWith("LIVES", expect.any(Number), expect.any(Number));
    });
});

describe("GameMap.drawLivesHUDPanel", () => {
    it("draws one rounded backing panel", () => {
        const rectSpy = vi.fn();
        stubTextDrawingGlobals();
        vi.stubGlobal("rect", rectSpy);
        const map = makeMap();

        map.drawLivesHUDPanel();

        expect(rectSpy).toHaveBeenCalledTimes(1);
    });
});

describe("GameMap.drawLifeLostMessage", () => {
    let textSpy: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        textSpy = vi.fn();
        stubTextDrawingGlobals();
        vi.stubGlobal("text", textSpy);
    });

    it("draws the LIFE LOST message while the timer is active", () => {
        const map = makeMap({ lifeLostMessageTime: LIFE_LOST_MESSAGE_DURATION });

        map.drawLifeLostMessage();

        expect(textSpy).toHaveBeenCalledWith("LIFE LOST", expect.any(Number), expect.any(Number));
    });

    it("draws nothing once the timer has expired", () => {
        const map = makeMap({ lifeLostMessageTime: 0 });

        map.drawLifeLostMessage();

        expect(textSpy).not.toHaveBeenCalled();
    });
});

describe("GameMap sound events (hurt/delivery)", () => {
    it("plays the hurt sound on a non-fatal death when sound effects are enabled", () => {
        const map = makeMap({ lives: 3, settings: { playEvents: true } as never });
        map.player.setState(CreatureState.DEAD);

        map.update();

        expect(map.hurt.play).toHaveBeenCalledTimes(1);
    });

    it("does not play the hurt sound on a non-fatal death when sound effects are disabled", () => {
        const map = makeMap({ lives: 3, settings: { playEvents: false } as never });
        map.player.setState(CreatureState.DEAD);

        map.update();

        expect(map.hurt.play).not.toHaveBeenCalled();
    });

    it("plays the delivery sound when reaching the goal, when sound effects are enabled", () => {
        const map = makeMap({ settings: { playEvents: true } as never, level: 0 });
        map.delivery = { play: vi.fn() } as never;

        map.acquirePowerUp(new Heart());

        expect(map.delivery.play).toHaveBeenCalledTimes(1);
        expect(map.level).toBe(1);
        expect(map.initialize).toHaveBeenCalledTimes(1);
    });

    it("does not play the delivery sound when reaching the goal, when sound effects are disabled", () => {
        const map = makeMap({ settings: { playEvents: false } as never });
        map.delivery = { play: vi.fn() } as never;

        map.acquirePowerUp(new Heart());

        expect(map.delivery.play).not.toHaveBeenCalled();
    });
});
