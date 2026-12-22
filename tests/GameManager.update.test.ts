import { describe, it, expect, vi } from "vitest";
import { GameManager, STATE } from "../src/GameManager";

// GameManager's real constructor wires up ResourceManager/Settings/SoundManager, which do
// real asset loading and DOM calls not available in this node test environment (same
// constraint documented in GameMap.isCollision.test.ts). We build a minimal instance off
// the prototype and exercise the real update()/toggleMenu() methods against it.
function makeManager(overrides: Partial<GameManager> = {}): GameManager {
    const gm = Object.create(GameManager.prototype) as GameManager;
    gm.map = { update: vi.fn() } as never;
    gm.inputManager = { checkInput: vi.fn() } as never;
    gm.settings = { showMenu: vi.fn(), hideMenu: vi.fn() } as never;
    gm.processActions = vi.fn();
    Object.assign(gm, overrides);
    return gm;
}

describe("GameManager.update() combo-timer gating (the mechanism the menu pause relies on)", () => {
    it("STATE.Running calls map.update(), so the combo timer inside it can progress", () => {
        const gm = makeManager({ gameState: STATE.Running });
        gm.update();
        expect(gm.map.update).toHaveBeenCalledTimes(1);
    });

    it("STATE.Menu does NOT call map.update(), so the combo timer inside it cannot progress", () => {
        const gm = makeManager({ gameState: STATE.Menu });
        gm.update();
        expect(gm.map.update).not.toHaveBeenCalled();
    });
});

describe("GameManager.toggleMenu() (the real 'm' key handler used to open/close the menu)", () => {
    it("opens the menu from Running, remembering Running to return to", () => {
        const gm = makeManager({ gameState: STATE.Running, oldState: STATE.Running });
        gm.toggleMenu();
        expect(gm.gameState).toBe(STATE.Menu);
        expect(gm.oldState).toBe(STATE.Running);
        expect(gm.settings.showMenu).toHaveBeenCalledTimes(1);
    });

    it("closes the menu back to Running and stops calling showMenu", () => {
        const gm = makeManager({ gameState: STATE.Menu, oldState: STATE.Running });
        gm.toggleMenu();
        expect(gm.gameState).toBe(STATE.Running);
        expect(gm.settings.hideMenu).toHaveBeenCalledTimes(1);
    });

    it("end-to-end: opening the menu then calling update() no longer advances the map at all", () => {
        const gm = makeManager({ gameState: STATE.Running, oldState: STATE.Running });
        gm.toggleMenu();
        expect(gm.gameState).toBe(STATE.Menu);

        gm.update();

        expect(gm.map.update).not.toHaveBeenCalled();
    });
});
