/**
 * The easing list's rows arrive and leave by shape (useRowGrow), and the list's
 * patch reads no layout (the c20 judge, round 2, N4).
 *
 * Born red against 402f5d330: the list was a `<TransitionGroup>`, which reads
 * every row's box before each patch and again after it, the patch of a type
 * pick or an angle step included (each row's ink follows the model), and its
 * grow hook read the new row's height and four computed tokens inside the
 * patch. At 4x CPU a stop's mint ran 11 style passes and 6 layouts against
 * production's 6 and 2, and a stop's mint, its removal and a type pick each
 * took 25 to 50 ms longer than production's.
 *
 *   · a model change re-renders the list without reading a row's box;
 *   · a minted stop's row is held shut through the patch and grows from
 *     nothing on the next frame, where its height is read once;
 *   · a removed stop's row stays (inert) until it has folded, then goes;
 *   · a row that comes back while folding turns round where it stands.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computed } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import GradientEasingEditor from "../../workbenches/gradient/GradientVisualizer/GradientEasingEditor.vue";
import { useGradientModel } from "../../workbenches/gradient/composables/useGradientModel";
import { INK_AMBIENT_KEY } from "../../color-session/keys";

type FakeRun = {
    el: Element;
    frames: Keyframe[];
    reversed: number;
    cancelled: boolean;
    finish: () => void;
};

let runs: FakeRun[] = [];
let frames: FrameRequestCallback[] = [];
let reads = 0;
const nativeAnimate = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
const nativeRect = Element.prototype.getBoundingClientRect;
const nativeOffset = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight");
const nativeScroll = Object.getOwnPropertyDescriptor(Element.prototype, "scrollHeight");

/** A closed row's height, as layout would give it. */
const ROW = 44;

beforeEach(() => {
    runs = [];
    frames = [];
    reads = 0;
    vi.stubGlobal("CSS", { ...globalThis.CSS, escape: (s: string) => s.replace(/["\\]/g, "\\$&") });
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    // A read of a row's box (the list's own; reka's content measures itself
    // on mount, as it did before).
    Element.prototype.getBoundingClientRect = function (this: Element) {
        if (this.matches(".easing-row")) reads++;
        return nativeRect.call(this);
    };
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
        configurable: true,
        get(this: HTMLElement) {
            if (!this.matches(".easing-row")) return 0;
            reads++;
            return this.style.blockSize !== "0px" ? ROW : 0;
        },
    });
    Object.defineProperty(Element.prototype, "scrollHeight", {
        configurable: true,
        get(this: Element) {
            if (!this.matches(".easing-row")) return 0;
            reads++;
            return ROW;
        },
    });
    Element.prototype.animate = function (this: Element, kf: Keyframe[] | PropertyIndexedKeyframes | null) {
        let settle!: () => void;
        const finished = new Promise<void>((r) => (settle = r));
        const run: FakeRun = { el: this, frames: (kf as Keyframe[]) ?? [], reversed: 0, cancelled: false, finish: () => settle() };
        runs.push(run);
        return {
            finished,
            reverse() {
                run.reversed++;
            },
            cancel() {
                run.cancelled = true;
            },
        } as unknown as Animation;
    } as typeof Element.prototype.animate;
});

afterEach(() => {
    document.body.innerHTML = "";
    vi.unstubAllGlobals();
    Element.prototype.getBoundingClientRect = nativeRect;
    if (nativeOffset) Object.defineProperty(HTMLElement.prototype, "offsetHeight", nativeOffset);
    if (nativeScroll) Object.defineProperty(Element.prototype, "scrollHeight", nativeScroll);
    else delete (Element.prototype as { scrollHeight?: unknown }).scrollHeight;
    delete (Element.prototype as { animate?: unknown }).animate;
    if (nativeAnimate) Object.defineProperty(Element.prototype, "animate", nativeAnimate);
});

function frame() {
    const due = frames;
    frames = [];
    for (const cb of due) cb(performance.now());
}

function mountList() {
    const model = useGradientModel();
    model.mintStop(50);
    const w = mount(GradientEasingEditor, {
        props: { stops: model.stops.value, modelState: model.modelState.value },
        global: { provide: { [INK_AMBIENT_KEY as symbol]: computed(() => 0.5) } },
        attachTo: document.body,
    });
    const sync = () => w.setProps({ stops: model.stops.value, modelState: model.modelState.value });
    return { model, w, sync };
}

const rows = () => [...document.querySelectorAll<HTMLElement>(".easing-row")];
const heightRuns = () => runs.filter((r) => r.frames.some((k) => "blockSize" in k));

describe("the easing rows arrive and leave by shape, and the list's patch reads no layout", () => {
    it("a type pick and an angle step re-render the list without reading a row's box", async () => {
        const { model, w, sync } = mountList();
        await flushPromises();
        expect(rows().length).toBe(2);
        reads = 0;
        model.type.value = "conic";
        await sync();
        await flushPromises();
        model.direction.value = 135;
        await sync();
        await flushPromises();
        expect(reads, "a row's box read in the list's patch").toBe(0);
        expect(runs.length, "nothing moves").toBe(0);
        w.unmount();
    });

    it("a minted stop's row is held shut through the patch, then grows from nothing on the next frame", async () => {
        const { model, w, sync } = mountList();
        await flushPromises();
        reads = 0;
        model.mintStop(75);
        await sync();
        await flushPromises();
        expect(rows().length).toBe(3);
        const fresh = rows()[2]!;
        // Through the patch: held shut and unseen, nothing read, nothing playing.
        expect(fresh.style.blockSize).toBe("0px");
        expect(fresh.style.opacity).toBe("0");
        expect(reads, "a row's box read in the patch").toBe(0);
        expect(runs.length).toBe(0);
        // Its frame: the height read once, and the row grows from nothing to it.
        frame();
        const grow = heightRuns();
        expect(grow.length).toBe(1);
        expect(grow[0]!.el).toBe(fresh);
        expect(grow[0]!.frames).toEqual([{ blockSize: "0px" }, { blockSize: `${ROW}px` }]);
        expect(runs.some((r) => r.el === fresh && r.frames[0]!.opacity === 0)).toBe(true);
        // Once grown, it stands at its own height.
        grow[0]!.finish();
        await flushPromises();
        expect(fresh.style.blockSize).toBe("");
        expect(fresh.style.overflow).toBe("");
        expect(runs.filter((r) => r.el === fresh).every((r) => r.cancelled)).toBe(true);
        w.unmount();
    });

    it("a removed stop's row stays, inert, until it has folded; then it goes", async () => {
        const { model, w, sync } = mountList();
        await flushPromises();
        model.removeStop(model.stops.value[1]!.id);
        await sync();
        await flushPromises();
        expect(rows().length, "the leaving row is still shown").toBe(2);
        const leaving = rows()[1]!;
        expect(leaving.hasAttribute("inert")).toBe(true);
        expect(runs.length).toBe(0);
        frame();
        const fold = heightRuns();
        expect(fold.length).toBe(1);
        expect(fold[0]!.frames).toEqual([{ blockSize: `${ROW}px` }, { blockSize: "0px" }]);
        fold[0]!.finish();
        await flushPromises();
        expect(rows().length, "folded, it goes").toBe(1);
        w.unmount();
    });

    it("a row that comes back while folding turns round where it stands", async () => {
        const { model, w, sync } = mountList();
        await flushPromises();
        model.removeStop(model.stops.value[1]!.id);
        await sync();
        await flushPromises();
        frame();
        const fold = heightRuns()[0]!;
        model.mintStop(50);
        await sync();
        await flushPromises();
        expect(rows().length).toBe(2);
        expect(fold.reversed, "the fold turns round").toBe(1);
        expect(rows()[1]!.hasAttribute("inert")).toBe(false);
        fold.finish();
        await flushPromises();
        expect(rows().length, "it stays").toBe(2);
        expect(rows()[1]!.style.blockSize).toBe("");
        w.unmount();
    });
});
