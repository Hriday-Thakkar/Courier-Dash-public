import { describe, it, expect } from "vitest";
import { computeParallaxX } from "../src/GameMap";

// Kept separate from tests/GameMap.parallax.test.ts, which T4 requires to stay
// unmodified since it's the instructor-provided definition of correct behavior.
describe("computeParallaxX (hidden robustness guards)", () => {
    it("returns 0 instead of NaN for a single-screen map (mapWidth === myW)", () => {
        // myW - mapWidth === 0, and offsetX is always 0 in this case since there's
        // no room to scroll -- (0 * x) / 0 would otherwise evaluate to NaN.
        expect(computeParallaxX(0, 800, 800, 1600)).toBe(0);
    });
});
