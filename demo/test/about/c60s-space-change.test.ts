import { afterEach, describe, expect, it, vi } from "vitest";
import { fadeIn } from "../../scenes/about/fade";
import { ghostOf } from "../../scenes/about/ghost";

/** The two pieces of About's space change that need no browser: the in's start, and what the old look's copy carries. */
describe("About's space change", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        document.body.innerHTML = "";
        Reflect.deleteProperty(document, "timeline");
    });

    it("the in waits a frame, then is started by the browser, never by a start time set ahead of a long frame", () => {
        const frames: FrameRequestCallback[] = [];
        vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
        const timeline = { currentTime: 1000 };
        Object.defineProperty(document, "timeline", { value: timeline, configurable: true });
        const set: number[] = [];
        const run = {
            playState: "running",
            currentTime: 0,
            pause: () => (run.playState = "paused"),
            play: () => (run.playState = "running"),
            set startTime(t: number) {
                set.push(t);
            },
        };
        const el = Object.assign(document.createElement("div"), { animate: () => run });
        fadeIn(el);
        expect(run.playState).toBe("paused");
        expect(run.currentTime).toBeGreaterThan(0);

        // A callback inside the same frame starts nothing.
        frames.shift()!(0);
        expect(run.playState).toBe("paused");

        timeline.currentTime = 1016;
        frames.shift()!(0);
        expect(run.playState).toBe("running");
        expect(run.currentTime).toBeCloseTo(1250 / 60, 5);
        expect(set, "start times set by hand").toEqual([]);
    });

    it("the old look's copy of the guide draws every section it holds, skipping none", () => {
        const port = document.body.appendChild(document.createElement("div"));
        port.innerHTML = `<section data-guide-section><div class="markdown-wrapper" data-sized="true"><div class="markdown-body"><p>Lightness</p></div></div></section>`;
        const box = { top: 0, left: 0, right: 300, bottom: 200, width: 300, height: 200, x: 0, y: 0 } as DOMRect;
        for (const el of [port, ...port.querySelectorAll("*")]) el.getBoundingClientRect = () => box;
        const ghost = ghostOf(port, [port.querySelector("section")!])!;
        expect(ghost.el.textContent).toBe("Lightness");
        expect(ghost.el.querySelectorAll("[data-sized], [data-guide-section]")).toHaveLength(0);
        expect(port.querySelector("[data-sized]"), "the guide itself keeps its mark").not.toBeNull();
    });
});
