/**
 * SS-8 B23-mix-canvas-result — cures (useMixingAnimation, the narration canvas).
 *
 * The narration's GPU and pixel store lives only as long as the narration: the
 * paint's canvas is created at the press inside the overlay host and removed by
 * `release()`, the one teardown, which also disposes the renderer (its program,
 * buffer and context). A narration cut short by a route-away settles. Each cure
 * is pinned at the composable (the paint renderer is stubbed: jsdom has no GL).
 *
 *   · SS8-0636 (canvas R-3): KeepAlive deactivation mid-narration stops the
 *     clock, disposes the renderer and removes the canvas (no store survives).
 *   · SS8-0642 (canvas R-9): the cut-short narration SETTLES (onSettled fires
 *     once), so reactivation shows the inked plate, never a retained composite.
 *   · SS8-0639 (canvas R-6): no renderer (an engine without WebGL2, a program
 *     that does not build) settles and leaves no canvas behind instead of
 *     arming a clock that has nothing to draw on.
 *   · SS8-0641 (canvas R-8): the phase reset removes the canvas, so the next
 *     arm measures the host as it is then, never a stale canvas-held extent.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, h, KeepAlive, nextTick, ref, shallowRef } from "vue";
import type { Ref } from "vue";

const renderer = { draw: vi.fn(), dispose: vi.fn() };
let giveRenderer = true;
vi.mock("../../workbenches/mix/MixAnimationCanvas/composables/paintRenderer", () => ({
    createPaintRenderer: () => (giveRenderer ? renderer : null),
}));

import { useMixingAnimation } from "../../workbenches/mix/MixAnimationCanvas/composables/useMixingAnimation";
import type { AnimationPhase } from "../../workbenches/mix/composables/useMixingState";

interface Rig {
    phase: Ref<AnimationPhase>;
    show: Ref<boolean>;
    host: () => HTMLElement;
    onSettled: ReturnType<typeof vi.fn>;
    unmount: () => void;
}

function rig(): Rig {
    const phase = ref<AnimationPhase>("idle");
    const show = ref(true);
    const onSettled = vi.fn();
    let el: HTMLElement | null = null;

    const Scene = defineComponent({
        name: "MixScene",
        setup() {
            const hostRef = shallowRef<HTMLElement | null>(null);
            useMixingAnimation(hostRef, phase, {
                result: ref({ type: "color", css: "rgb(10 20 30)" } as never),
                onSettled,
            });
            return () =>
                h("div", { class: "pane" }, [
                    h("div", {
                        class: "host",
                        ref: (c: unknown) => {
                            if (c) el = c as HTMLElement;
                            hostRef.value = (c as HTMLElement) ?? null;
                        },
                    }),
                    h("span", { "data-mix-source": "", "data-mix-color": "rgb(200 40 40)" }),
                    h("span", { "data-mix-source": "", "data-mix-color": "rgb(240 200 40)" }),
                    h("span", { "data-mix-target": "" }),
                ]);
        },
    });
    const Other = defineComponent({ name: "OtherScene", render: () => h("p", "other") });
    const Host = defineComponent({
        render: () => h(KeepAlive, null, [show.value ? h(Scene) : h(Other)]),
    });

    const w = mount(Host, { attachTo: document.body });
    // jsdom lays nothing out: the well is given the box a laid-out 72 px dot has.
    const well = document.querySelector<HTMLElement>("[data-mix-target]")!;
    well.getBoundingClientRect = () => new DOMRect(40, 400, 72, 72);
    return { phase, show, host: () => el!, onSettled, unmount: () => w.unmount() };
}

const canvases = (host: HTMLElement) => host.querySelectorAll("canvas").length;

describe("SS-8 B23 — the narration canvas lives only as long as its narration", () => {
    afterEach(() => {
        giveRenderer = true;
        renderer.draw.mockClear();
        renderer.dispose.mockClear();
        document.body.innerHTML = "";
    });

    it("SS8-0636 / SS8-0642: deactivation mid-narration releases everything and settles once", async () => {
        const r = rig();
        r.phase.value = "mixing";
        await nextTick();
        const host = r.host();
        // Armed: the narration's canvas is in the host.
        expect(canvases(host)).toBe(1);
        expect(r.onSettled).not.toHaveBeenCalled();

        // Route away: KeepAlive deactivates the scene mid-narration.
        r.show.value = false;
        await nextTick();
        await nextTick();

        expect(canvases(host), "the canvas leaves with the scene").toBe(0);
        expect(renderer.dispose, "the program and context are given back").toHaveBeenCalledTimes(1);
        expect(r.onSettled, "the cut-short narration settles, never strands").toHaveBeenCalledTimes(1);
        r.unmount();
    });

    it("SS8-0639: no renderer settles and leaves no canvas instead of arming a dead clock", async () => {
        giveRenderer = false;
        const r = rig();
        r.phase.value = "mixing";
        await nextTick();

        expect(r.onSettled, "no renderer settles synchronously").toHaveBeenCalledTimes(1);
        expect(canvases(r.host())).toBe(0);
        r.unmount();
    });

    it("SS8-0641: the phase reset removes the canvas; the next arm makes a fresh one", async () => {
        const r = rig();
        r.phase.value = "mixing";
        await nextTick();
        const first = r.host().querySelector("canvas");
        expect(first).not.toBeNull();

        r.phase.value = "idle";
        await nextTick();
        expect(canvases(r.host()), "no canvas survives into the next arm").toBe(0);
        expect(first!.isConnected).toBe(false);

        r.phase.value = "mixing";
        await nextTick();
        const second = r.host().querySelector("canvas");
        expect(second).not.toBeNull();
        expect(second).not.toBe(first);
        r.unmount();
    });
});
