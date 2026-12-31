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
let frames: FrameRequestCallback[] = [];
/** The end height of each tween the seat is given. */
let aims: string[] = [];

beforeEach(() => {
    seen = [];
    watching = false;
    frames = [];
    aims = [];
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
    HTMLElement.prototype.animate = function (keyframes: Keyframe[]) {
        aims.push(String(keyframes[1]!.blockSize));
        let land = () => {};
        const finished = new Promise<void>((resolve) => (land = resolve));
        return {
            playState: "paused",
            currentTime: 0,
            pause() {},
            finish() {
                land();
            },
            cancel() {},
            finished,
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

    // Born red against 4a5261d33: the landing tween cleared the hold, and the
    // seat was drawn at its content's height until the re-aim.
    it("a tween that lands between the faces' swap and its re-aim leaves the seat where it landed", async () => {
        const style = document.createElement("style");
        style.textContent = ".mix-plate { padding-block-end: 16px; border-block-end-width: 0px; }";
        document.head.append(style);
        const frame = async (now: number) => {
            const due = frames;
            frames = [];
            for (const cb of due) cb(now);
            await nextTick();
            await nextTick();
        };
        const wrapper = mount(MixResultDisplay, {
            props: { result: { type: "color", css: "rgb(200 120 40)" }, ghost: true },
            attachTo: document.body,
            global: { stubs: { DockControl: Stub, DockSeparator: Stub, WatercolorDot: Stub, CompactPalette: Stub } },
        });
        const seat = wrapper.find<HTMLElement>(".mix-plate-seat").element;
        await nextTick();
        expect(aims.length, "the plate opens on a tween").toBe(1);
        // To the tween's last step (300 ms in 60 Hz steps, the first drawn at the mount)...
        let now = performance.now() + 1000;
        for (let n = 0; n < 16; n++) await frame((now += 17));
        expect(seat.style.overflow, "still on its way").toBe("clip");
        expect(seat.style.blockSize).toBe("");
        // ...the faces swap, and it lands in the next frame, the re-aim one frame off.
        await wrapper.setProps({ ghost: false });
        await frame((now += 17));
        expect(aims.length, "not re-aimed yet").toBe(1);
        expect(aims[0]).toMatch(/^\d+px$/);
        expect(seat.style.blockSize, "the seat stands where it landed").toBe(aims[0]);
        // The re-aim takes it on, and then nothing holds its height.
        await frame((now += 17));
        expect(aims.length, "re-aimed").toBe(2);
        expect(seat.style.blockSize).toBe("");
        expect(seat.style.overflow).toBe("clip");
        wrapper.unmount();
        style.remove();
    });
});
