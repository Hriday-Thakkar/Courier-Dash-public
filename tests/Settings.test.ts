import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Settings } from "../src/Settings";

// Settings' real constructor calls p5 DOM/global functions (createDiv, createCheckbox,
// min, fullscreen, width, height) that only exist in a browser p5 sketch. tests/setup.ts
// and tests/mocks/p5.ts don't provide them (same gap GameManager's tests route around by
// never constructing a real Settings - see the comment in GameManager.lives.test.ts). We
// stub just what Settings needs, locally to this file, so we can build a real instance and
// exercise its actual behavior instead of a hand-built stand-in.

type FakeElement = {
    style: ReturnType<typeof vi.fn>;
    position: ReturnType<typeof vi.fn>;
    size: ReturnType<typeof vi.fn>;
    show: ReturnType<typeof vi.fn>;
    hide: ReturnType<typeof vi.fn>;
    child: ReturnType<typeof vi.fn>;
    changed: ReturnType<typeof vi.fn>;
    html?: string;
    label?: string;
    checked?: boolean;
    trigger: () => void;
};

function makeFakeElement(): FakeElement {
    const el = {} as FakeElement;
    let handler: (() => void) | undefined;
    el.style = vi.fn(() => el);
    el.position = vi.fn(() => el);
    el.size = vi.fn(() => el);
    el.show = vi.fn(() => el);
    el.hide = vi.fn(() => el);
    el.child = vi.fn(() => el);
    el.changed = vi.fn((fxn: () => void) => {
        handler = fxn;
        return el;
    });
    el.trigger = () => handler?.();
    return el;
}

describe("Settings", () => {
    let createdDivs: FakeElement[];
    let createdCheckboxes: FakeElement[];
    let fullscreenState: boolean;
    let fullscreenMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        createdDivs = [];
        createdCheckboxes = [];
        fullscreenState = false;

        vi.stubGlobal(
            "createDiv",
            vi.fn((html?: string) => {
                const el = makeFakeElement();
                el.html = html;
                createdDivs.push(el);
                return el;
            })
        );
        vi.stubGlobal(
            "createCheckbox",
            vi.fn((label: string, checked: boolean) => {
                const el = makeFakeElement();
                el.label = label;
                el.checked = checked;
                createdCheckboxes.push(el);
                return el;
            })
        );
        vi.stubGlobal(
            "min",
            vi.fn((a: number, b: number) => Math.min(a, b))
        );
        fullscreenMock = vi.fn((val?: boolean) => {
            if (val === undefined) return fullscreenState;
            fullscreenState = val;
            return undefined;
        });
        vi.stubGlobal("fullscreen", fullscreenMock);
        vi.stubGlobal("width", 800);
        vi.stubGlobal("height", 600);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    function musicCheckbox() {
        return createdCheckboxes[0];
    }
    function eventsCheckbox() {
        return createdCheckboxes[1];
    }
    function fullscreenCheckbox() {
        return createdCheckboxes[2];
    }

    describe("construction", () => {
        it("starts with music off and event sounds on", () => {
            const settings = new Settings();
            expect(settings.playMusic).toBe(false);
            expect(settings.playEvents).toBe(true);
        });

        it("hides the menu on construction", () => {
            new Settings();
            expect(createdDivs[0].hide).toHaveBeenCalledTimes(1);
        });

        it("creates the music, event-sound, and fullscreen checkboxes with correct initial state", () => {
            const settings = new Settings();
            expect(createdCheckboxes).toHaveLength(3);
            expect(musicCheckbox().label).toBe("Play Music");
            expect(musicCheckbox().checked).toBe(false);
            expect(eventsCheckbox().label).toBe("Play Event Sounds");
            expect(eventsCheckbox().checked).toBe(true);
            expect(fullscreenCheckbox().label).toBe("Full Screen");
            expect(fullscreenCheckbox().checked).toBe(false);
            expect(settings.full).toBe(fullscreenCheckbox());
        });

        it("styles each settings row for readability against the dark menu background", () => {
            new Settings();
            for (const checkbox of createdCheckboxes) {
                expect(checkbox.style).toHaveBeenCalledWith("background-color", "#ffffff");
                expect(checkbox.style).toHaveBeenCalledWith("color", "#000000");
                expect(checkbox.style).toHaveBeenCalledWith("padding", "4px 8px");
            }
        });
    });

    describe("control instructions", () => {
        it("documents the left/right movement keys and jump", () => {
            new Settings();
            const instructions = createdDivs.find((d) => d.html?.includes("How to Play"));
            expect(instructions).toBeDefined();
            expect(instructions!.html).toContain("<b>Left Arrow</b>");
            expect(instructions!.html).toContain("<b>Right Arrow</b>");
            expect(instructions!.html).toContain("<b>Space</b>");
        });

        it("documents the menu and fullscreen controls", () => {
            new Settings();
            const instructions = createdDivs.find((d) => d.html?.includes("How to Play"));
            expect(instructions!.html).toContain("<b>M</b>");
            expect(instructions!.html).toContain("<b>Esc</b>");
            expect(instructions!.html).toContain("3 lives");
        });

        it("explains resetting with Space and restarting with M after Game Over", () => {
            new Settings();
            const instructions = createdDivs.find((d) => d.html?.includes("How to Play"));
            expect(instructions!.html).toContain(
                "Game Over? Press <b>Space</b> to reset and return to the menu, then <b>M</b> to start playing again."
            );
        });

        it("attaches the instructions element to the menu", () => {
            new Settings();
            const menu = createdDivs[0];
            const instructions = createdDivs.find((d) => d.html?.includes("How to Play"));
            expect(instructions).not.toBe(menu);
            expect(menu.child).toHaveBeenCalledWith(instructions);
        });
    });

    describe("checkbox callbacks are wired to the matching toggle method", () => {
        it("music checkbox change invokes togglePlayMusic", () => {
            const spy = vi.spyOn(Settings.prototype, "togglePlayMusic");
            const settings = new Settings();
            settings.setMusic({
                setLoop: vi.fn(),
                playMode: vi.fn(),
                play: vi.fn(),
                stop: vi.fn(),
            } as never);
            musicCheckbox().trigger();
            expect(spy).toHaveBeenCalledTimes(1);
        });

        it("event-sounds checkbox change invokes toogleEventSounds", () => {
            const spy = vi.spyOn(Settings.prototype, "toogleEventSounds");
            new Settings();
            eventsCheckbox().trigger();
            expect(spy).toHaveBeenCalledTimes(1);
        });

        it("fullscreen checkbox change invokes toggleFullScreen", () => {
            const spy = vi.spyOn(Settings.prototype, "toggleFullScreen");
            new Settings();
            fullscreenCheckbox().trigger();
            expect(spy).toHaveBeenCalledTimes(1);
        });
    });

    describe("music on/off", () => {
        function makeTrack() {
            return { setLoop: vi.fn(), playMode: vi.fn(), play: vi.fn(), stop: vi.fn() };
        }

        it("turning music on starts a looping track from the beginning", () => {
            const settings = new Settings();
            const track = makeTrack();
            settings.setMusic(track as never);

            musicCheckbox().trigger();

            expect(settings.playMusic).toBe(true);
            expect(track.setLoop).toHaveBeenCalledWith(true);
            expect(track.playMode).toHaveBeenCalledWith("restart");
            expect(track.play).toHaveBeenCalledTimes(1);
            expect(track.stop).not.toHaveBeenCalled();
        });

        it("turning music off stops the track", () => {
            const settings = new Settings();
            const track = makeTrack();
            settings.setMusic(track as never);

            musicCheckbox().trigger(); // on
            musicCheckbox().trigger(); // off

            expect(settings.playMusic).toBe(false);
            expect(track.stop).toHaveBeenCalledTimes(1);
        });
    });

    describe("event sounds", () => {
        it("toggles playEvents on each change, starting from enabled", () => {
            const settings = new Settings();

            eventsCheckbox().trigger();
            expect(settings.playEvents).toBe(false);

            eventsCheckbox().trigger();
            expect(settings.playEvents).toBe(true);
        });
    });

    describe("fullscreen", () => {
        it("entering fullscreen toggles the global fullscreen state on", () => {
            new Settings();

            fullscreenCheckbox().trigger();

            expect(fullscreenMock).toHaveBeenLastCalledWith(true);
            expect(fullscreenState).toBe(true);
        });

        it("exiting fullscreen toggles the global fullscreen state back off", () => {
            new Settings();

            fullscreenCheckbox().trigger(); // on
            fullscreenCheckbox().trigger(); // off

            expect(fullscreenMock).toHaveBeenLastCalledWith(false);
            expect(fullscreenState).toBe(false);
        });
    });

    describe("menu visibility and sizing", () => {
        it("shows the menu sized to the smaller of the width/height scale factors", () => {
            vi.stubGlobal("width", 400); // scale-limiting dimension: 0.5
            vi.stubGlobal("height", 600); // would scale to 1.0 alone
            const settings = new Settings();
            const menu = createdDivs[0];

            settings.showMenu();

            expect(menu.size).toHaveBeenCalledWith(800 * 0.5 - 60, 600 * 0.5 - 60);
            expect(menu.show).toHaveBeenCalledTimes(1);
        });

        it("picks the height scale factor when height is more constraining", () => {
            vi.stubGlobal("width", 800); // would scale to 1.0 alone
            vi.stubGlobal("height", 300); // scale-limiting dimension: 0.5
            const settings = new Settings();
            const menu = createdDivs[0];

            settings.showMenu();

            expect(menu.size).toHaveBeenCalledWith(800 * 0.5 - 60, 600 * 0.5 - 60);
        });

        it("hides the menu", () => {
            const settings = new Settings();
            const menu = createdDivs[0];

            settings.hideMenu();

            expect(menu.hide).toHaveBeenCalledTimes(2); // once on construction, once here
        });
    });
});
