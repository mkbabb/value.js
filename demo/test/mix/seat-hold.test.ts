/**
 * The result plate's seat holds its height BEFORE its faces swap
 * (MixResultDisplay; judge N2b, the re-judge).
 *
 * A second mix with nowhere to pour (at 844x390 the chips are out of the port
 * when the result is in it) mounts the awaiting well and takes it away again
 * in the press's own task: two patches back to back. Each leave forces a
 * layout inside its patch (Vue's `forceReflow`), and in the second the shown
 * result has already left the flow while the next is not in yet, so the plate
 * is one heading tall there. A seat held only through its style binding is
 * held after those layouts (Vue patches an element's style after its
 * children), and a port standing near its end clamps its scroll to the short
 * plate: the content dropped 16 to 65 px with no frame drawn between.
 *
 * Born red against b12c70756: every forced layout of the swap found the seat
 * unheld.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick } from "vue";
import { mount } from "@vue/test-utils";
import MixResultDisplay from "../../workbenches/mix/MixResultDisplay.vue";

const SEAT_PX = 187;

const nativeAnimate = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "animate");
const nativeOffsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight")!;
/** The seat's held height at each layout the patch forces (`document.body.offsetHeight`), once watching. */
let seen: string[] = [];
let watching = false;

beforeEach(() => {
    seen = [];
    watching = false;
    vi.stubGlobal("requestAnimationFrame", () => 0);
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
    // The seat stands as tall as the inked plate; the page reads the body
    // when Vue forces a layout inside a leave.
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
        configurable: true,
        get(this: HTMLElement) {
            if (this === document.body && watching) {
                const seat = document.querySelector<HTMLElement>(".mix-plate-seat");
                seen.push(seat?.style.blockSize ?? "no seat");
            }
            return this.classList.contains("mix-plate-seat") ? SEAT_PX : 0;
        },
    });
    HTMLElement.prototype.animate = function () {
        return {
            playState: "paused",
            currentTime: 0,
            pause() {},
            finish() {},
            cancel() {},
            finished: new Promise(() => {}),
        } as unknown as Animation;
    } as typeof HTMLElement.prototype.animate;
});

afterEach(() => {
    vi.unstubAllGlobals();
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", nativeOffsetHeight);
    delete (HTMLElement.prototype as { animate?: unknown }).animate;
    if (nativeAnimate) Object.defineProperty(HTMLElement.prototype, "animate", nativeAnimate);
});

const Stub = defineComponent({ render: () => h("span") });

describe("the result plate's seat holds before its faces swap", () => {
    it("a second mix with nowhere to pour: every layout inside the swap finds the seat at its height", async () => {
        const wrapper = mount(MixResultDisplay, {
            props: { result: { type: "color", css: "rgb(200 120 40)" }, ghost: false },
            attachTo: document.body,
            global: { stubs: { DockControl: Stub, DockSeparator: Stub, WatercolorDot: Stub, CompactPalette: Stub } },
        });
        await nextTick();
        expect(wrapper.find(".mix-plate__inked").exists()).toBe(true);
        watching = true;
        // The press: the next result and its awaiting well...
        await wrapper.setProps({ result: { type: "color", css: "rgb(40 120 200)" }, ghost: true });
        // ...and, nothing to pour, the settle in the same task.
        await wrapper.setProps({ ghost: false });
        watching = false;
        expect(seen.length, "the swap forced its layouts").toBeGreaterThan(0);
        for (const held of seen) expect(held, `the seat at each forced layout: ${JSON.stringify(seen)}`).toBe(`${SEAT_PX}px`);
        wrapper.unmount();
    });
});
