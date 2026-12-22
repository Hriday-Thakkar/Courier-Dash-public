import { describe, it, expect } from "vitest";
import { GameManager } from "../src/GameManager";
import { GameAction } from "../src/GameAction";
import { Player } from "../src/sprites/Player";
import { CreatureState } from "../src/sprites/Creature";

// GameManager's real constructor wires up ResourceManager/Settings/SoundManager,
// which do real asset loading and DOM calls not available in this node test
// environment, so we run the real processActions() against a manually-assembled
// instance instead, matching the pattern used elsewhere in this suite.
function makeManager(): GameManager {
    const gm = Object.create(GameManager.prototype) as GameManager;
    const player = new Player();
    player.setState(CreatureState.NORMAL);
    gm.map = { player } as never;
    gm.moveRight = new GameAction();
    gm.moveLeft = new GameAction();
    gm.jump = new GameAction();
    return gm;
}

// Regression test: the up-arrow key used to be wired to a debug-only GameAction
// that unconditionally threw `Error("STOP")` from inside processActions(),
// crashing the whole game the moment a player pressed the up arrow. That
// GameAction has been removed entirely.
describe("GameManager.processActions() no longer has a debug STOP action", () => {
    it("runs without throwing", () => {
        const gm = makeManager();
        expect(() => gm.processActions()).not.toThrow();
    });

    it("no longer exposes a stop GameAction on the instance", () => {
        const gm = makeManager();
        expect((gm as unknown as { stop?: GameAction }).stop).toBeUndefined();
    });
});
