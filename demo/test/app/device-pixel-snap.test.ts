/**
 * The snap reads the panes' tops once they have held still, and reads them all
 * before it writes any. It read on every frame a card's height travelled (55 of
 * the 77 forced reads of one Save on a phone), and wrote each wrapper between
 * two reads.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, h, useTemplateRef } from "vue";
import { useDevicePixelSnap } from "../../app/composables/useDevicePixelSnap";

let frames: Map<number, FrameRequestCallback>;
let nextFrame = 1;
let resized: () => void;
let log: string[];

function frame() {
    const due = [...frames.values()];
    frames.clear();
    due.forEach((cb) => cb(0));
}

beforeEach(() => {
    frames = new Map();
    log = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => (frames.set(nextFrame, cb), nextFrame++));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
    vi.stubGlobal(
        "ResizeObserver",
        class {
            constructor(cb: () => void) {
                resized = cb;
            }
            observe() {}
            disconnect() {}
        },
    );
});
afterEach(() => vi.unstubAllGlobals());

function row() {
    const wrapper = mount(
        defineComponent({
            setup() {
                useDevicePixelSnap(useTemplateRef<HTMLElement>("row"));
                return () =>
                    h("div", { ref: "row" }, [1, 2].map((k) => h("div", { class: "pane-wrapper", key: k }, [h("div", { class: "card" })])));
            },
        }),
    );
    const panes = [...(wrapper.element as HTMLElement).querySelectorAll<HTMLElement>(".pane-wrapper")];
    panes.forEach((pane, i) => {
        pane.getAnimations = () => [];
        const card = pane.firstElementChild as HTMLElement;
        card.getAnimations = () => [];
        card.getBoundingClientRect = () => {
            log.push("r");
            return { top: 100.25 + i + (parseFloat(pane.style.top) || 0) } as DOMRect;
        };
        const style = pane.style;
        let top = "";
        Object.defineProperty(style, "top", {
            get: () => top,
            set: (v: string) => {
                log.push("w");
                top = v;
            },
        });
    });
    return { wrapper, panes };
}

it("reads nothing while a pane is still resizing, then snaps once, reads first", () => {
    const { wrapper, panes } = row();
    for (let i = 0; i < 20; i++) {
        frame();
        resized();
    }
    expect(log).toEqual([]);
    for (let i = 0; i < 5; i++) frame();
    expect(log).toEqual(["r", "r", "w", "w"]);
    expect(panes.map((p) => p.style.top)).toEqual(["-0.25px", "-0.25px"]);
    // On the grid, the next settle reads and leaves it alone.
    log = [];
    resized();
    for (let i = 0; i < 5; i++) frame();
    expect(log).toEqual(["r", "r"]);
    wrapper.unmount();
    expect(frames.size).toBe(0);
});
