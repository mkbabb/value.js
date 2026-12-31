/**
 * A living dot costs the page nothing between two stretches of its wobble.
 *
 * Its pose was a custom property written on every frame, under a transition on
 * `transform`: 1,801 style passes in 15 idle seconds with an embed open. It is
 * now one `transform` animation per stretch, chained.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { WatercolorDot } from "../../shared/ui/watercolor-dot";
import { mulberry32 } from "../../shared/ui/watercolor-dot/prng";
import { createWobble, WOBBLE_STRETCH_MS } from "../../shared/ui/watercolor-dot/wobble";

interface Run {
    frames: Keyframe[];
    timing: KeyframeAnimationOptions;
    cancelled: boolean;
    onfinish: (() => void) | null;
}
let runs: Run[] = [];
let frames: FrameRequestCallback[] = [];
let reduce = false;

beforeEach(() => {
    runs = [];
    frames = [];
    reduce = false;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    vi.stubGlobal("matchMedia", (media: string) => ({
        media,
        matches: reduce && media.includes("reduce"),
        addEventListener() {},
        removeEventListener() {},
    }));
    Element.prototype.animate = function (keyframes, timing) {
        const run = { frames: keyframes, timing, cancelled: false, onfinish: null, cancel: () => (run.cancelled = true) } as unknown as Run;
        runs.push(run);
        return run as unknown as Animation;
    };
});
afterEach(() => {
    vi.unstubAllGlobals();
    delete (Element.prototype as Partial<Element>).animate;
});

const dot = (animate = true) =>
    mount(WatercolorDot, { props: { color: "oklch(60% 0.1 30)", seed: "a", animate }, attachTo: document.body });

describe("WatercolorDot · the wobble", () => {
    it("120 frames at rest write nothing on the page", async () => {
        const w = dot();
        await nextTick();
        let writes = 0;
        const seen = new MutationObserver((r) => (writes += r.length));
        seen.observe(document.body, { subtree: true, attributes: true, childList: true });
        for (let f = 0; f < 120; f++) {
            const due = frames;
            frames = [];
            due.forEach((cb) => cb(f * 8.33));
            await nextTick();
        }
        writes += seen.takeRecords().length;
        expect(writes).toBe(0);
        expect(runs).toHaveLength(1);
        w.unmount();
        expect(runs[0]!.cancelled).toBe(true);
    });

    it("each stretch begins on the pose the last one held, and only then is the last let go", async () => {
        const w = dot();
        await nextTick();
        for (let i = 0; i < 4; i++) {
            expect(runs[i]!.timing).toEqual({ duration: WOBBLE_STRETCH_MS, fill: "forwards" });
            runs[i]!.onfinish!();
            expect(runs).toHaveLength(i + 2);
            expect(runs[i]!.cancelled).toBe(true);
            expect(runs[i + 1]!.cancelled).toBe(false);
            expect(runs[i + 1]!.frames[0]).toEqual(runs[i]!.frames.at(-1));
        }
        w.unmount();
        runs.at(-1)!.onfinish!();
        expect(runs, "an unmounted dot starts no stretch").toHaveLength(5);
    });

    it("a still dot, and any dot under reduced motion, plays none", async () => {
        const still = dot(false);
        await nextTick();
        reduce = true;
        const calm = dot();
        await nextTick();
        expect(runs).toHaveLength(0);
        still.unmount();
        calm.unmount();
    });
});

describe("createWobble · the motion", () => {
    const parse = (f: Keyframe) => [...String(f.transform).matchAll(/-?\d+\.\d+/g)].map((m) => Number(m[0]));

    it("keeps to its amplitudes, never jumps between keyframes, and never stands still", () => {
        const next = createWobble(mulberry32(7), 4000);
        const amp = [0.045, 0.045, 1.6, 1.6, 1.4];
        const poses = [...next(), ...next().slice(1)].map(parse);
        // A channel crosses its whole range in 2 s at the quickest: pi/2 of the
        // mean speed over one 100 ms step is 7.9 % of the range.
        poses.forEach((pose, i) => {
            pose.forEach((v, c) => {
                expect(Math.abs(v - (c < 2 ? 1 : 0))).toBeLessThanOrEqual(amp[c]! + 1e-3);
                if (i > 0) expect(Math.abs(v - poses[i - 1]![c]!)).toBeLessThanOrEqual(2 * amp[c]! * 0.079 + 1e-3);
            });
            if (i > 0) expect(pose).not.toEqual(poses[i - 1]);
        });
    });
});
