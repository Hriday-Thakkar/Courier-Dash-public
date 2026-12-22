import { describe, it, expect, vi, beforeEach } from "vitest";
import { GameManager, STATE } from "../src/GameManager";

// GameManager.draw()'s Finished-state branch draws text via p5 globals that
// aren't part of the shared test setup (only createVector/deltaTime are) -
// same approach as GameMap.lives.test.ts's stubTextDrawingGlobals().
function stubDrawingGlobals() {
    vi.stubGlobal("push", vi.fn());
    vi.stubGlobal("pop", vi.fn());
    vi.stubGlobal("fill", vi.fn());
    vi.stubGlobal("noStroke", vi.fn());
    vi.stubGlobal("rect", vi.fn());
    vi.stubGlobal("textSize", vi.fn());
    vi.stubGlobal("textAlign", vi.fn());
    vi.stubGlobal("CENTER", "center");
}

function makeManager(overrides: Partial<GameManager> = {}): GameManager {
    const gm = Object.create(GameManager.prototype) as GameManager;
    gm.gameState = STATE.Finished;
    gm.map = { score: 0, draw: vi.fn() } as never;
    Object.assign(gm, overrides);
    return gm;
}

describe("GameManager.draw() Game Over screen shows the final score", () => {
    let textSpy: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        stubDrawingGlobals();
        textSpy = vi.fn();
        vi.stubGlobal("text", textSpy);
    });

    it("draws the player's real accumulated score, not a placeholder", () => {
        const gm = makeManager({ map: { score: 4200, draw: vi.fn() } as never });

        gm.draw();

        expect(gm.map.draw).toHaveBeenCalledTimes(1); // the map (and its own score HUD) still renders underneath
        expect(textSpy).toHaveBeenCalledWith(
            "Final Score: 4200",
            expect.any(Number),
            expect.any(Number)
        );
    });

    it("still shows GAME OVER and the reset/restart prompt alongside the score", () => {
        const gm = makeManager({ map: { score: 0, draw: vi.fn() } as never });

        gm.draw();

        expect(textSpy).toHaveBeenCalledWith("GAME OVER", expect.any(Number), expect.any(Number));
        expect(textSpy).toHaveBeenCalledWith(
            "Press SPACE to reset, then M to play again",
            expect.any(Number),
            expect.any(Number)
        );
    });

    it("does not draw the Game Over overlay at all outside STATE.Finished", () => {
        const gm = makeManager({
            gameState: STATE.Running,
            map: { score: 999, draw: vi.fn() } as never,
        });

        gm.draw();

        expect(gm.map.draw).toHaveBeenCalledTimes(1);
        expect(textSpy).not.toHaveBeenCalled();
    });
});
