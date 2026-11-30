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
 *   · the re-judge's B1 (c60g, born red at 372c5492f): a reach for Mix starts the
 *     build at once (a press soon after the pane opens no longer pays it), and
 *     each chip's paint is measured on the chip's own dot, so it can be seen
 *     to swell out of it on the press's own frame.
 *   · born red at dd7b4b045: the idle build ran inside the pane's entrance (a
 *     page change), where a context and a program held one of its frames; it
 *     now waits for the pane to have arrived.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, h, KeepAlive, nextTick, ref, shallowRef } from "vue";
import type { Ref } from "vue";

const renderer = {
    draw: vi.fn(),
    dispose: vi.fn(),
    setStage: vi.fn(),
    setLanding: vi.fn(),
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
import { LANDING_COVER, outlineRadii, type PaintStage } from "../../workbenches/mix/MixAnimationCanvas/composables/paintStage";
import type { AnimationPhase } from "../../workbenches/mix/composables/useMixingState";

interface Rig {
    phase: Ref<AnimationPhase>;
    show: Ref<boolean>;
    host: () => HTMLElement;
    /** Give the host the laid-out box it would have. */
    size: (w: number, h: number) => void;
    onSettled: ReturnType<typeof vi.fn>;
    /** The composable's build, as the Mix verb's intent calls it. */
    warm: (now?: boolean) => void;
    /** The press, as the Mix verb calls it before the mix lands. */
    anticipate: () => boolean;
    /** The pane's entrance ends (the swap's enter classes leave its root). */
    arrive: () => void;
    unmount: () => void;
}

function rig({ leaving = false, dots = false, arriving = false } = {}): Rig {
    const phase = ref<AnimationPhase>("idle");
    const show = ref(true);
    // A page change mounts the pane in its entrance: its root carries the swap's classes.
    const paneClass = ref(arriving ? "pane vj-enter-enter-from vj-enter-enter-active" : "pane");
    const onSettled = vi.fn();
    let el: HTMLElement | null = null;
    let warm: Rig["warm"] = () => {};
    let anticipate: Rig["anticipate"] = () => false;
    // A chip as glass lays it out: its WatercolorDot inside, wearing its seeded corners.
    const chip = (css: string) =>
        h("span", { "data-mix-source": "", "data-mix-color": css }, dots ? [
            h("span", {
                class: "watercolor-swatch",
                style: { borderTopLeftRadius: "30% 60%", borderTopRightRadius: "70% 40%", borderBottomRightRadius: "45% 60%", borderBottomLeftRadius: "55% 40%" },
            }),
        ] : []);

    const Scene = defineComponent({
        name: "MixScene",
        setup() {
            const hostRef = shallowRef<HTMLElement | null>(null);
            ({ warm, anticipate } = useMixingAnimation(hostRef, phase, {
                result: ref({ type: "color", css: "rgb(10 20 30)" } as never),
                onSettled,
            }));
            return () =>
                h("div", { class: paneClass.value }, [
                    h("div", {
                        class: "host",
                        ref: (c: unknown) => {
                            if (c) el = c as HTMLElement;
                            hostRef.value = (c as HTMLElement) ?? null;
                        },
                    }),
                    chip("rgb(200 40 40)"),
                    chip("rgb(240 200 40)"),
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
    // And each chip the box glass's large chip has (its dot 53 px), 65 px apart.
    document.querySelectorAll<HTMLElement>("[data-mix-source]").forEach((chip, i) => {
        chip.getBoundingClientRect = () => new DOMRect(29 + 65 * i, 247, 55, 60);
    });
    document.querySelectorAll<HTMLElement>("[data-mix-source] .watercolor-swatch").forEach((dot, i) => {
        dot.getBoundingClientRect = () => new DOMRect(30 + 65 * i, 248, 53, 53);
    });
    const size = (w: number, h: number) => {
        el!.getBoundingClientRect = () => new DOMRect(0, 0, w, h);
    };
    return {
        phase,
        show,
        host: () => el!,
        size,
        onSettled,
        warm: (now) => warm(now),
        anticipate: () => anticipate(),
        arrive: () => (paneClass.value = "pane"),
        unmount: () => w.unmount(),
    };
}

const canvases = (host: HTMLElement) => host.querySelectorAll("canvas").length;

describe("SS-8 B23 — the narration canvas lives only as long as its narration", () => {
    afterEach(() => {
        giveRenderer = true;
        renderer.draw.mockClear();
        renderer.dispose.mockClear();
        renderer.setStage.mockClear();
        renderer.setLanding.mockClear();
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
        expect(renderer.setLanding, "and lands its own mix").toHaveBeenCalledTimes(2);
        expect(renderer.dispose).not.toHaveBeenCalled();

        r.show.value = false;
        await nextTick();
        await nextTick();
        expect(renderer.dispose, "given back when the scene leaves").toHaveBeenCalledTimes(1);
        r.unmount();
    });

    it("the idle build waits for the pane's own arrival: a build in an idle moment of the entrance would hold one of its frames", async () => {
        vi.useFakeTimers();
        const r = rig({ arriving: true });
        await nextTick();
        await vi.advanceTimersByTimeAsync(2000);
        expect(created, "nothing is built while the pane arrives").not.toHaveBeenCalled();
        r.arrive();
        await nextTick();
        await vi.advanceTimersByTimeAsync(2000);
        expect(created, "built in the idle moment after it has arrived").toHaveBeenCalledTimes(1);
        r.unmount();
    });

    it("judge B1: a reach for Mix (intent before the press) builds the program at once, before the idle moment", async () => {
        vi.useFakeTimers();
        const r = rig();
        await nextTick();
        expect(created, "the idle moment has not come").not.toHaveBeenCalled();
        r.warm(true);
        expect(created, "built at the reach, not at the press").toHaveBeenCalledTimes(1);
        // The idle build that was waiting finds it built; a second reach is free.
        await vi.advanceTimersByTimeAsync(2000);
        r.warm(true);
        expect(created).toHaveBeenCalledTimes(1);
        r.phase.value = "mixing";
        await nextTick();
        expect(canvases(r.host()), "the press pours on it").toBe(1);
        expect(created).toHaveBeenCalledTimes(1);
        r.unmount();
    });

    it("judge B1: the press begins the paint on the chips alone, and the mix lands into that same narration", async () => {
        const r = rig({ dots: true });
        r.size(400, 600);
        expect(r.anticipate(), "the press begins the narration").toBe(true);
        const canvas = r.host().querySelector("canvas");
        expect(canvas, "drawn on the press's own frame: the canvas is in place").not.toBeNull();
        expect(renderer.setStage).toHaveBeenCalledTimes(1);
        expect(renderer.setLanding, "the mix has not landed").not.toHaveBeenCalled();
        expect(r.onSettled).not.toHaveBeenCalled();
        // A second press while it stands begins nothing more.
        expect(r.anticipate()).toBe(false);

        r.phase.value = "mixing";
        await nextTick();
        expect(r.host().querySelector("canvas"), "the same narration").toBe(canvas);
        expect(renderer.setStage, "its paints are not set again").toHaveBeenCalledTimes(1);
        const landing = renderer.setLanding.mock.calls[0]![0] as PaintStage;
        expect(landing.outline, "it pours into the well's own dot").toBeDefined();
        expect(created).toHaveBeenCalledTimes(1);
        expect(r.onSettled).not.toHaveBeenCalled();
        r.unmount();
    });

    it("judge B1: a press whose mix has nowhere to pour lets its paint go and settles once", async () => {
        const r = rig({ dots: true });
        r.size(400, 600);
        expect(r.anticipate()).toBe(true);
        // The well its port hides: no box.
        document.querySelector<HTMLElement>("[data-mix-target].shown")!.getBoundingClientRect = () => new DOMRect(0, 0, 0, 0);
        r.phase.value = "mixing";
        await nextTick();
        expect(renderer.setLanding, "nothing pours").not.toHaveBeenCalled();
        expect(r.onSettled, "the result inks in at once").toHaveBeenCalledTimes(1);
        r.unmount();
    });

    it("judge B1: a mix that lands after its press's paint began to let go takes the paint back, pours, and settles once", async () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance", "Date"] });
        const r = rig({ dots: true });
        r.size(400, 600);
        expect(r.anticipate()).toBe(true);
        // A loaded page: the mix is slow to land, the press's wait (2 s) runs
        // out and its paint begins to let go of the chips.
        await vi.advanceTimersByTimeAsync(2060);
        const before = renderer.draw.mock.calls.length;
        const fading = (renderer.draw.mock.calls.at(-1)![0] as { alpha: number }).alpha;
        expect(fading, "the paint was letting go").toBeLessThan(1);
        r.phase.value = "mixing";
        await nextTick();
        expect(renderer.setLanding, "it pours").toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(2500);
        expect(r.onSettled, "and the result inks in").toHaveBeenCalledTimes(1);
        const alphas = renderer.draw.mock.calls.slice(before).map((c) => (c[0] as { alpha: number }).alpha);
        // Taken back with a fade (never a cut): no frame steps up by more than a fifth.
        expect(Math.max(...alphas), "drawn whole again").toBeGreaterThan(0.95);
        const steps = alphas.slice(1).map((a, i) => a - alphas[i]!);
        expect(Math.max(...steps.slice(0, 8)), "taken back gradually").toBeLessThan(0.2);
        r.unmount();
    });

    it("a chip its port has scrolled out of view gives no paint", async () => {
        const r = rig({ dots: true });
        r.size(400, 600);
        const [first] = document.querySelectorAll<HTMLElement>("[data-mix-source]");
        first!.getBoundingClientRect = () => new DOMRect(0, 0, 0, 0);
        expect(r.anticipate()).toBe(true);
        const stage = renderer.setStage.mock.calls[0]![0] as PaintStage;
        expect(stage.sources, "only the chip in view").toHaveLength(1);
        expect(stage.sources[0]!.x).toBe(30 + 65 + 26.5);
        r.unmount();
    });

    it("judge B1: each chip's paint takes the chip's own dot, its centre, size and outline", async () => {
        const r = rig({ dots: true });
        r.size(400, 600);
        r.phase.value = "mixing";
        await nextTick();
        const stage = renderer.setStage.mock.calls[0]![0] as PaintStage;
        expect(stage.sources).toHaveLength(2);
        expect(renderer.setLanding).toHaveBeenCalledTimes(1);
        for (const [i, s] of stage.sources.entries()) {
            expect([s.x, s.y], "on the dot's centre").toEqual([30 + 65 * i + 26.5, 248 + 26.5]);
            expect(s.r, "the dot's radius, a hair past its edge").toBeCloseTo(26.5 + LANDING_COVER, 6);
            expect(s.outline, "the dot's own outline").toEqual(
                outlineRadii(53, 53, [
                    [0.3 * 53, 0.6 * 53],
                    [0.7 * 53, 0.4 * 53],
                    [0.45 * 53, 0.6 * 53],
                    [0.55 * 53, 0.4 * 53],
                ]),
            );
        }
        r.unmount();
    });
});
