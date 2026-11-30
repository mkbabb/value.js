/**
 * The result plate's seat opens a frame at a time (MixResultDisplay): its
 * first frame draws it one 60 Hz frame in, and each frame after moves it on by
 * that frame's own length, one 60 Hz frame at most.
 *
 * Born red against dd7b4b045 (the c20 judge, should-fix 3): the second step
 * always added a full 60 Hz frame (`last < 0 ? firstFrame`), so on a 120 Hz
 * screen the seat ran ahead on its second frame (rows of 10, 40, 19, 15, 12 px
 * on 8 ms frames).
 *
 * Born red against 402f5d330 (the c20 judge, round 2, N3): a step could add two
 * 60 Hz frames, and the frame that mounts the plate is a long one (25 ms at
 * 1x, past 33 ms at 4x CPU), so the second step landed 58 to 75 px of a 146 px
 * travel in one frame.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import { mount } from "@vue/test-utils";
import MixResultDisplay from "../../workbenches/mix/MixResultDisplay.vue";

const FRAME_60 = 1000 / 60;
const FRAME_120 = 1000 / 120;

type FakeRun = { times: number[]; playState: string };

let runs: FakeRun[] = [];
let frames: FrameRequestCallback[] = [];
let timeline = 1000;
const nativeAnimate = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "animate");
const nativeTimeline = Object.getOwnPropertyDescriptor(document, "timeline");

beforeEach(() => {
    runs = [];
    frames = [];
    timeline = 1000;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("matchMedia", (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener() {},
        removeEventListener() {},
        addListener() {},
        removeListener() {},
        dispatchEvent: () => false,
    }));
    Object.defineProperty(document, "timeline", { configurable: true, get: () => ({ currentTime: timeline }) });
    HTMLElement.prototype.animate = function () {
        const run: FakeRun = { times: [], playState: "running" };
        let current = 0;
        runs.push(run);
        return {
            get playState() {
                return run.playState;
            },
            get currentTime() {
                return current;
            },
            set currentTime(t: number) {
                current = t;
                run.times.push(t);
            },
            pause() {
                run.playState = "paused";
            },
            finish() {
                run.playState = "finished";
            },
            cancel() {},
            finished: new Promise(() => {}),
        } as unknown as Animation;
    } as typeof HTMLElement.prototype.animate;
});

afterEach(() => {
    vi.unstubAllGlobals();
    delete (document as { timeline?: unknown }).timeline;
    if (nativeTimeline) Object.defineProperty(document, "timeline", nativeTimeline);
    delete (HTMLElement.prototype as { animate?: unknown }).animate;
    if (nativeAnimate) Object.defineProperty(HTMLElement.prototype, "animate", nativeAnimate);
});

/** Run the frame callbacks queued so far at the page time `now`. */
function frame(now: number) {
    timeline = now;
    const due = frames;
    frames = [];
    for (const cb of due) cb(now);
}

const Stub = defineComponent({ render: () => h("span") });

describe("the result plate's seat steps by the real frame length", () => {
    it("on a 120 Hz screen every frame after the first adds 8 ms, not a 60 Hz frame", () => {
        const wrapper = mount(MixResultDisplay, {
            props: { result: { type: "color", css: "rgb(200 120 40)" }, ghost: true },
            attachTo: document.body,
            global: { stubs: { DockControl: Stub, DockSeparator: Stub, WatercolorDot: Stub, CompactPalette: Stub } },
        });
        // The tween is made as the seat mounts, in the frame at 1000 ms.
        expect(runs.length).toBe(1);
        const seat = runs[0]!;
        expect(seat.times[0]).toBeCloseTo(FRAME_60, 5);
        for (let n = 1; n <= 3; n++) frame(1000 + n * FRAME_120);
        const steps = seat.times.slice(1, 4).map((t, i) => t - seat.times[i]!);
        expect(steps.map((s) => Math.round(s * 100) / 100)).toEqual([8.33, 8.33, 8.33]);
        // A long frame moves it on by one 60 Hz frame at most.
        frame(1000 + 3 * FRAME_120 + 120);
        expect(seat.times[4]! - seat.times[3]!).toBeCloseTo(FRAME_60, 5);
        wrapper.unmount();
    });

    it("the long frame that mounts the plate moves it on by one 60 Hz frame at most", () => {
        const wrapper = mount(MixResultDisplay, {
            props: { result: { type: "color", css: "rgb(200 120 40)" }, ghost: true },
            attachTo: document.body,
            global: { stubs: { DockControl: Stub, DockSeparator: Stub, WatercolorDot: Stub, CompactPalette: Stub } },
        });
        expect(runs.length).toBe(1);
        const seat = runs[0]!;
        // The mount's frame (made at 1000 ms) takes 40 ms, then 60 Hz frames.
        frame(1040);
        for (let n = 1; n <= 4; n++) frame(1040 + n * FRAME_60);
        // A 75 ms frame (4x CPU) after them.
        frame(1040 + 4 * FRAME_60 + 75);
        const steps = seat.times.slice(1).map((t, i) => t - seat.times[i]!);
        expect(steps.length).toBe(6);
        for (const s of steps) expect(s, `steps ${JSON.stringify(steps)}`).toBeLessThanOrEqual(FRAME_60 + 1e-6);
        expect(steps[0]).toBeCloseTo(FRAME_60, 5);
        wrapper.unmount();
    });
});
