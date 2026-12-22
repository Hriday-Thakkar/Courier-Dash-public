import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { GameMap, COMBO_WINDOW_MS } from "../src/GameMap";
import { Player } from "../src/sprites/Player";

// GameMap.drawScoreHUD/draw draw via p5 globals that aren't part of the shared
// test setup (only createVector/deltaTime are) - same gap GameMap.lives.test.ts
// works around locally. Stubbed here and restored after each test.
function stubDrawingGlobals() {
    vi.stubGlobal("push", vi.fn());
    vi.stubGlobal("pop", vi.fn());
    vi.stubGlobal("fill", vi.fn());
    vi.stubGlobal("noStroke", vi.fn());
    vi.stubGlobal("textSize", vi.fn());
    vi.stubGlobal("textAlign", vi.fn());
    vi.stubGlobal("text", vi.fn());
    vi.stubGlobal("rect", vi.fn());
    vi.stubGlobal("image", vi.fn());
    vi.stubGlobal("RIGHT", "right");
    vi.stubGlobal("TOP", "top");
}

// GameMap's real constructor loads a map through ResourceManager and isn't safe
// to call in this node test environment. Build an object that runs the real,
// unmodified GameMap.prototype methods instead, following the same approach as
// GameMap.lives.test.ts.
function makeMap(overrides: Partial<GameMap> = {}): GameMap {
    const map = Object.create(GameMap.prototype) as GameMap;
    map.score = 0;
    map.comboMultiplier = 1;
    map.comboTimer = 0;
    Object.assign(map, overrides);
    return map;
}

describe("GameMap.drawScoreHUD", () => {
    let rectSpy: ReturnType<typeof vi.fn>;
    let textSpy: ReturnType<typeof vi.fn>;
    let textAlignSpy: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        rectSpy = vi.fn();
        textSpy = vi.fn();
        textAlignSpy = vi.fn();
        stubDrawingGlobals();
        vi.stubGlobal("rect", rectSpy);
        vi.stubGlobal("text", textSpy);
        vi.stubGlobal("textAlign", textAlignSpy);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("shows the current score", () => {
        const map = makeMap({ score: 250, comboMultiplier: 1 });

        map.drawScoreHUD();

        expect(textSpy).toHaveBeenCalledWith("Score: 250", 790, 10);
        expect(textAlignSpy).toHaveBeenCalledWith("right", "top");
    });

    it("hides combo details at a x1 multiplier", () => {
        const map = makeMap({ score: 100, comboMultiplier: 1, comboTimer: 0 });

        map.drawScoreHUD();

        for (const call of textSpy.mock.calls) {
            expect(String(call[0])).not.toContain("Combo");
        }
        // only the background box is drawn; no combo-timer bar
        expect(rectSpy).toHaveBeenCalledTimes(1);
        expect(rectSpy).toHaveBeenCalledWith(620, 2, 186, 40); // boxHeight uses the no-combo content height
    });

    it("shows the multiplier and a full timer bar when a combo is active with a full window", () => {
        const map = makeMap({ score: 100, comboMultiplier: 3, comboTimer: COMBO_WINDOW_MS });

        map.drawScoreHUD();

        expect(textSpy).toHaveBeenCalledWith("Combo x3", 790, 36);
        expect(rectSpy).toHaveBeenCalledTimes(3);
        expect(rectSpy).toHaveBeenNthCalledWith(1, 620, 2, 186, 69); // taller box to fit the bar
        expect(rectSpy).toHaveBeenNthCalledWith(2, 690, 58, 100, 5); // gray track, always full width
        expect(rectSpy).toHaveBeenNthCalledWith(3, 690, 58, 100, 5); // fill matches a full window
    });

    it("shows a half-width timer bar when the combo window is half elapsed", () => {
        const map = makeMap({ score: 100, comboMultiplier: 2, comboTimer: COMBO_WINDOW_MS / 2 });

        map.drawScoreHUD();

        expect(rectSpy).toHaveBeenCalledTimes(3);
        expect(rectSpy).toHaveBeenNthCalledWith(2, 690, 58, 100, 5); // track is unaffected by the timer
        expect(rectSpy).toHaveBeenNthCalledWith(3, 690, 58, 50, 5); // fill is half the track width
    });
});

describe("GameMap.draw", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("calls drawScoreHUD so the HUD can't silently disappear from the render loop", () => {
        stubDrawingGlobals();
        const map = makeMap({
            width: 1,
            height: 1,
            tile_size: 32,
            tiles: [],
            background: [],
            sprites: [],
            player: new Player(),
        });
        map.drawScoreHUD = vi.fn();
        map.drawLivesHUDPanel = vi.fn();
        map.drawLivesHUD = vi.fn();
        map.drawLifeLostMessage = vi.fn();

        map.draw();

        expect(map.drawScoreHUD).toHaveBeenCalledTimes(1);
    });
});
