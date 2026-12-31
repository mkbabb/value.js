/**
 * A second press in the middle of a page change turns it round (owner,
 * 2026-12-31): the card that was leaving comes back from where it is, on its
 * own animation run backwards, and the card that was arriving leaves with its
 * text at the strength it had reached. Neither starts again from its first
 * pose, and nothing stays held on either card at the end.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h, markRaw } from "vue";
import PaneSlot from "../../shell/PaneSlot.vue";

vi.mock("../../shell/usePaneRouter", () => ({
    PANE_LOAD_DELAY_MS: 200,
    PANE_PLATE_PHASE: "PanePlatePhase",
    preloadPane: () => null,
    resolvedPane: (component: unknown) => component,
}));
vi.mock("../../shell/viewSchema", () => ({ VIEW_MAP: { picker: {}, palettes: {} } }));
vi.mock("vue-router", () => ({ useRoute: () => ({ name: "picker" }) }));

let frames: FrameRequestCallback[] = [];
const runFrame = () => {
    const due = frames;
    frames = [];
    due.forEach((cb) => cb(performance.now()));
};
const aTask = () => new Promise((resolve) => setTimeout(resolve, 20));

interface Run {
    el: Element;
    frames: Keyframe[];
    playState: string;
    reversed: number;
    end: () => void;
}
let runs: Run[] = [];

beforeEach(() => {
    frames = [];
    runs = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    (HTMLElement.prototype as unknown as { animate: unknown }).animate = function (this: HTMLElement, kf: Keyframe[]) {
        let end!: () => void;
        const finished = new Promise<void>((r) => (end = r));
        const run: Run = { el: this, frames: kf, playState: "running", reversed: 0, end };
        runs.push(run);
        return {
            get playState() {
                return run.playState;
            },
            pause: () => void (run.playState = "paused"),
            play: () => void (run.playState = "running"),
            cancel: () => void (run.playState = "idle"),
            reverse: () => void run.reversed++,
            effect: { updateTiming() {} },
            finished,
        } as unknown as Animation;
    };
});
afterEach(() => {
    vi.unstubAllGlobals();
    delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate;
});

const pane = (name: string) =>
    markRaw(
        defineComponent({
            name,
            render: () => h("div", { class: name }, [h("div", { class: "glass-resting" }, [h("p", { class: `${name}-text` }, name)])]),
        }),
    );
const A = pane("pane-a");
const B = pane("pane-b");
/** The card's root in the page: a leaver is no longer in the wrapper's tree. */
const card = (name: string) => document.querySelector(`.${name}`);
const of = (sel: string) => runs.filter((r) => r.el.matches(sel) && r.playState !== "idle");

async function swapTo(wrapper: ReturnType<typeof mount>, component: unknown, componentKey: string) {
    await wrapper.setProps({ component, componentKey });
    runFrame();
    await aTask();
    await flushPromises();
}

describe("PaneSlot · a second press turns the change round", () => {
    it("the leaver returns on its own runs reversed; the arriving card leaves from where it is", async () => {
        const wrapper = mount(PaneSlot, {
            props: { component: A, componentKey: "a", transitionName: "vj-enter", max: 2, onMount: () => {} },
            attachTo: document.body,
        });
        await swapTo(wrapper, B, "b");
        const leaving = of(".pane-a");
        expect(leaving.length, "A leaves on its own runs").toBe(2);
        expect(card("pane-a")!.classList.contains("vj-enter-leave-active")).toBe(true);
        runFrame();
        runFrame();
        const text = of(".pane-b-text");
        expect(text.map((r) => r.playState)).toEqual(["running"]);

        await swapTo(wrapper, A, "a");
        expect(of(".pane-a"), "A starts no new run").toEqual(leaving);
        expect(leaving.map((r) => r.reversed)).toEqual([1, 1]);
        expect(of(".pane-a-text"), "A's text was whole and is not dealt again").toEqual([]);
        expect(text[0]!.reversed, "B's text goes back out").toBe(1);
        expect(of(".pane-b").length, "B leaves on its own runs").toBe(2);
        expect(card("pane-a")!.classList.contains("vj-enter-leave-active")).toBe(false);

        for (const r of [...runs]) r.end();
        await flushPromises();
        expect(runs.filter((r) => r.playState !== "idle"), "nothing is held at the end").toEqual([]);
        expect(card("pane-b")).toBeNull();
        expect([...card("pane-a")!.classList]).toEqual(["pane-a"]);
        wrapper.unmount();
    });
});
