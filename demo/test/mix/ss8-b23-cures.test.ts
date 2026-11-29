/**
 * SS-8 B23-mix-canvas-result — cures (useMixingAnimation, the narration canvas).
 *
 * The narration's pixel store lives only as long as the narration: the paint's
 * canvas is in the overlay host only while it draws and is parked off the
 * document at 0 x 0 after. Its program is built before the press, while the
 * pane is idle (judge B1), and kept while the pane lives; `release()`, the one
 * teardown, disposes it (program, buffer and context) when the scene leaves. A
 * narration cut short by a route-away settles. Each cure is pinned at the
 * composable (the paint renderer is stubbed: jsdom has no GL).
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
 *   · judge B1 (c60g): the program is built before the press, once, and kept
 *     across narrations while the pane lives.
 *   · c60g repair: a re-mix narrates although the leaving plate's well (hidden,
 *     no box) still stands first in the document; the shown well is the target.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, h, KeepAlive, nextTick, ref, shallowRef } from "vue";
import type { Ref } from "vue";

const renderer = {
    draw: vi.fn(),
    dispose: vi.fn(),
    setStage: vi.fn(),
    pending: () => false,
    complete: () => true,
    lost: () => false,
};
let giveRenderer = true;
const created = vi.fn();
vi.mock("../../workbenches/mix/MixAnimationCanvas/composables/paintRenderer", () => ({
    createPaintRenderer: () => {
        created();
        return giveRenderer ? renderer : null;
    },
}));

import { useMixingAnimation } from "../../workbenches/mix/MixAnimationCanvas/composables/useMixingAnimation";
import type { AnimationPhase } from "../../workbenches/mix/composables/useMixingState";

interface Rig {
    phase: Ref<AnimationPhase>;
    show: Ref<boolean>;
    host: () => HTMLElement;
    /** Give the host the laid-out box it would have. */
    size: (w: number, h: number) => void;
    onSettled: ReturnType<typeof vi.fn>;
    unmount: () => void;
}

function rig({ leaving = false } = {}): Rig {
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
                    // A re-mix: the inked plate's well is leaving (hidden, no box), ahead of the new one.
                    ...(leaving ? [h("span", { "data-mix-target": "", class: "leaving" })] : []),
                    h("span", { "data-mix-target": "", class: "shown" }),
                ]);
        },
    });
    const Other = defineComponent({ name: "OtherScene", render: () => h("p", "other") });
    const Host = defineComponent({
        render: () => h(KeepAlive, null, [show.value ? h(Scene) : h(Other)]),
    });

    const w = mount(Host, { attachTo: document.body });
    // jsdom lays nothing out: the well is given the box a laid-out 72 px dot has.
    const well = document.querySelector<HTMLElement>("[data-mix-target].shown")!;
    well.getBoundingClientRect = () => new DOMRect(40, 400, 72, 72);
    const size = (w: number, h: number) => {
        el!.getBoundingClientRect = () => new DOMRect(0, 0, w, h);
    };
    return { phase, show, host: () => el!, size, onSettled, unmount: () => w.unmount() };
}

const canvases = (host: HTMLElement) => host.querySelectorAll("canvas").length;

describe("SS-8 B23 — the narration canvas lives only as long as its narration", () => {
    afterEach(() => {
        giveRenderer = true;
        renderer.draw.mockClear();
        renderer.dispose.mockClear();
        renderer.setStage.mockClear();
        created.mockClear();
        vi.useRealTimers();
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

    it("SS8-0641: the phase reset removes the canvas; the next arm sizes it to the host as it is then", async () => {
        const r = rig();
        r.size(300, 200);
        r.phase.value = "mixing";
        await nextTick();
        const first = r.host().querySelector("canvas");
        expect(first).not.toBeNull();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        expect([first!.width, first!.height]).toEqual([300 * dpr, 200 * dpr]);

        r.phase.value = "idle";
        await nextTick();
        expect(canvases(r.host()), "no canvas survives into the next arm").toBe(0);
        expect(first!.isConnected).toBe(false);
        expect(first!.width * first!.height, "a parked canvas holds no pixels").toBe(0);

        // The host has changed size in between: the next arm reads it fresh.
        r.size(500, 120);
        r.phase.value = "mixing";
        await nextTick();
        const second = r.host().querySelector("canvas");
        expect(second).not.toBeNull();
        expect([second!.width, second!.height], "never a stale extent").toEqual([500 * dpr, 120 * dpr]);
        r.unmount();
    });

    it("a re-mix narrates on the shown well, though the leaving plate's hidden one comes first", async () => {
        const r = rig({ leaving: true });
        r.size(300, 200);
        r.phase.value = "mixing";
        await nextTick();
        expect(canvases(r.host()), "the paint pours").toBe(1);
        expect(r.onSettled, "not settled at once").not.toHaveBeenCalled();
        r.unmount();
    });

    it("judge B1: the program is built while the pane is idle, before the press, and kept across mixes", async () => {
        vi.useFakeTimers();
        const r = rig();
        await nextTick();
        // The pane opens; nothing is pressed yet. Its idle moment comes.
        await vi.advanceTimersByTimeAsync(2000);
        expect(created, "built before any press").toHaveBeenCalledTimes(1);
        expect(canvases(r.host()), "parked off the document until a narration draws").toBe(0);

        for (let i = 0; i < 2; i++) {
            r.phase.value = "mixing";
            await nextTick();
            expect(canvases(r.host())).toBe(1);
            r.phase.value = "idle";
            await nextTick();
        }
        expect(created, "one build serves every mix").toHaveBeenCalledTimes(1);
        expect(renderer.setStage, "each mix sets its own paints").toHaveBeenCalledTimes(2);
        expect(renderer.dispose).not.toHaveBeenCalled();

        r.show.value = false;
        await nextTick();
        await nextTick();
        expect(renderer.dispose, "given back when the scene leaves").toHaveBeenCalledTimes(1);
        r.unmount();
    });
});
