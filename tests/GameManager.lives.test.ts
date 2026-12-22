import { describe, it, expect, vi } from "vitest";
import { GameManager, STATE } from "../src/GameManager";
import { GameAction } from "../src/GameAction";

// GameManager's real constructor wires up ResourceManager/Settings/SoundManager,
// which do real asset loading and DOM calls not available in this node test
// environment. As with GameMap, we run the real prototype methods against a
// manually-assembled instance instead of constructing a real one.
function makeManager(overrides: Partial<GameManager> = {}): GameManager {
    const gm = Object.create(GameManager.prototype) as GameManager;
    gm.gameState = STATE.Running;
    gm.oldState = STATE.Running;
    gm.map = { gameOver: false, update: vi.fn(), resetGame: vi.fn() } as never;
    gm.inputManager = { checkInput: vi.fn() } as never;
    gm.settings = { showMenu: vi.fn() } as never;
    gm.jump = new GameAction();
    gm.processActions = vi.fn();
    Object.assign(gm, overrides);
    return gm;
}

describe("GameManager Running -> Finished transition", () => {
    it("transitions to STATE.Finished when the map reports gameOver after update", () => {
        const gm = makeManager({ gameState: STATE.Running });
        (gm.map as unknown as { gameOver: boolean }).gameOver = true;

        gm.update();

        expect(gm.map.update).toHaveBeenCalledTimes(1);
        expect(gm.gameState).toBe(STATE.Finished);
    });

    it("stays in STATE.Running when the map is not game over", () => {
        const gm = makeManager({ gameState: STATE.Running });
        (gm.map as unknown as { gameOver: boolean }).gameOver = false;

        gm.update();

        expect(gm.gameState).toBe(STATE.Running);
    });
});

describe("GameManager Finished state (restart on jump)", () => {
    it("pressing jump resets the game and returns to the menu", () => {
        const gm = makeManager({ gameState: STATE.Finished, oldState: STATE.Finished });
        gm.jump.press(); // RELEASED -> BEGIN_PRESS, so isBeginPress() is true

        gm.update();

        expect(gm.map.resetGame).toHaveBeenCalledTimes(1);
        expect(gm.oldState).toBe(STATE.Running);
        expect(gm.gameState).toBe(STATE.Menu);
        expect(gm.settings.showMenu).toHaveBeenCalledTimes(1);
    });

    it("does nothing while jump isn't freshly pressed", () => {
        const gm = makeManager({ gameState: STATE.Finished });
        // jump left in its default RELEASED state

        gm.update();

        expect(gm.map.resetGame).not.toHaveBeenCalled();
        expect(gm.gameState).toBe(STATE.Finished);
    });
});
