/**
 * The mix as paint: the narration's CLOCK and LIFECYCLE (FIFTY-THIRD L).
 *
 * At the press, the stage is measured from the real DOM (each selected chip
 * `[data-mix-source]` is a paint; the result plate's well `[data-mix-target]`
 * is where they meet), a canvas is created over the pane for this narration
 * alone, and `paintStage` + `paintRenderer` tell the mix: the paints pour out
 * of their chips on gooey necks, fold into each other in a pool and settle
 * into the result dot. The model is in `paintStage.ts`; this file owns the
 * clock and what it holds.
 *
 * ONE CLOCK. The phase machine (`useMixingState`) owns no timers; it advances
 * mixing → done on `onSettled`, fired here at `SETTLE_MS`, while the pool
 * contracts into the dot (which inks in beneath it). The canvas fades off by
 * `END_MS` and is released.
 *
 * THE CANVAS LIVES AS LONG AS ITS NARRATION. The pane is cached by the
 * shell's `<KeepAlive>`, so a route-away deactivates it: the canvas is created
 * by `arm` inside the overlay host and `release()` is the one teardown (the
 * renderer disposes its program and loses its context; the canvas leaves the
 * DOM), run when the narration ends, when the phase machine resets, when the
 * scene deactivates and when the pane unmounts. A narration cut short SETTLES
 * (the result was computed at `startMix`; the paint is its telling, never its
 * substance).
 *
 * REDUCED MOTION. No pour, no fold: `arm` settles at once and the result
 * plate fades its ink in (MixResultDisplay). No renderer (an engine without
 * WebGL2, a program that does not build) settles the same way.
 */

import { watch, onBeforeUnmount, onDeactivated } from "vue";
import type { Ref } from "vue";
import { useBreakpoint } from "@mkbabb/glass-ui/dom";
import { useRAFLoop } from "@mkbabb/glass-ui/motion-core";
import { colorToRgb255, parseColorIn } from "../../../../color-session/color-utils";
import type { AnimationPhase, MixResult } from "../../composables/useMixingState";
import type { PaintRoom, PaintSource, PaintStage, PaintTarget } from "./paintStage";
import { END_MS, MAX_SOURCES, SETTLE_MS, frameAt, srgbBytesToOklab } from "./paintStage";
import { createPaintRenderer, type PaintRenderer } from "./paintRenderer";

export { END_MS as MIX_END_MS, SETTLE_MS as MIX_SETTLE_MS } from "./paintStage";

export interface MixingAnimationOptions {
    /** The mix, computed at the press in its own space and hue method. */
    result: Ref<MixResult | null>;
    /** The completion event — the phase machine's ONLY forward edge. */
    onSettled: () => void;
}

/** A colour literal as the paint's OKLab, through the clipped bytes the page shows. */
function labOf(css: string): PaintSource["lab"] | null {
    try {
        return srgbBytesToOklab(colorToRgb255(parseColorIn(css, "oklab")));
    } catch {
        return null; // an unreadable literal is a source that pours nothing
    }
}

function rectIn(el: Element, host: DOMRect): PaintTarget {
    const b = el.getBoundingClientRect();
    return {
        x: b.left - host.left + b.width / 2,
        y: b.top - host.top + b.height / 2,
        r: Math.min(b.width, b.height) / 2,
    };
}

/**
 * How much of the well its clipping ancestors leave in view (0 to 1). A pool
 * poured into a well its scroll port has hidden would paint over whatever the
 * port gave its room to (at 844x390 the port has none, and the drops pooled
 * over the controls), so a hidden well settles at once.
 */
function shownShare(el: Element, stage: Element): number {
    const b = el.getBoundingClientRect();
    if (b.width <= 0 || b.height <= 0) return 0;
    let [x0, y0, x1, y1] = [b.left, b.top, b.right, b.bottom];
    for (let p = el.parentElement; p && p !== stage; p = p.parentElement) {
        const style = getComputedStyle(p);
        if (style.overflowX === "visible" && style.overflowY === "visible") continue;
        const r = p.getBoundingClientRect();
        [x0, y0, x1, y1] = [Math.max(x0, r.left), Math.max(y0, r.top), Math.min(x1, r.right), Math.min(y1, r.bottom)];
    }
    return (Math.max(0, x1 - x0) * Math.max(0, y1 - y0)) / (b.width * b.height);
}

/** The pigments a source element carries: one chip, or a palette's first few. */
function pigmentsOf(el: HTMLElement): string[] {
    if (el.dataset.mixColor) return [el.dataset.mixColor];
    try {
        return JSON.parse(el.dataset.mixColors ?? "[]") as string[];
    } catch {
        return [];
    }
}

export function useMixingAnimation(
    hostRef: Ref<HTMLElement | null>,
    phase: Ref<AnimationPhase>,
    { result, onSettled }: MixingAnimationOptions,
) {
    let settledFired = false;
    let canvas: HTMLCanvasElement | null = null;
    let renderer: PaintRenderer | null = null;
    let stage: PaintStage | null = null;
    let lastTarget: PaintTarget | null = null;
    let lastRoom: PaintRoom | undefined;

    const { matches: prefersReducedMotion } = useBreakpoint("(prefers-reduced-motion: reduce)");

    /** The mix's own colour: the result, or a palette's first slot (where the pool lands). */
    function resultCss(): string | null {
        const res = result.value;
        if (!res) return null;
        if (res.type === "color") return res.css ?? null;
        return res.colors?.[0]?.css ?? null;
    }

    const loop = useRAFLoop(
        ({ elapsed }) => {
            const host = hostRef.value;
            if (!renderer || !stage || !canvas || !host) {
                release();
                return;
            }
            const hostBox = host.getBoundingClientRect();
            // The well is measured each frame: the plate's entrance and a
            // scroll of the port both move it, and the pool follows.
            // A well that has left (the settle swaps it out, `display: none`
            // through its leave) measures as nothing: the pool keeps the last
            // place it had.
            measureWell(host, hostBox);
            if (lastTarget) {
                const dpr = Math.min(window.devicePixelRatio || 1, 2);
                renderer.draw(frameAt(stage, lastTarget, elapsed, lastRoom), hostBox.width, hostBox.height, dpr);
            }
            if (elapsed >= SETTLE_MS) settle();
            if (elapsed >= END_MS) release();
        },
        { immediate: false, pauseWhenHidden: true, respectReducedMotion: false },
    );

    /** The well and the plate around it, when they are laid out. */
    function measureWell(host: HTMLElement, hostBox: DOMRect) {
        const well = host.parentElement?.querySelector("[data-mix-target]");
        if (!well) return;
        const at = rectIn(well, hostBox);
        if (at.r <= 0) return;
        lastTarget = at;
        const plate = well.closest(".mix-plate")?.getBoundingClientRect();
        lastRoom = plate
            ? {
                  x0: plate.left - hostBox.left,
                  y0: plate.top - hostBox.top,
                  x1: plate.right - hostBox.left,
                  y1: plate.bottom - hostBox.top,
              }
            : undefined;
    }

    /** Fire the phase machine's forward edge — once per narration. */
    function settle() {
        if (settledFired) return;
        settledFired = true;
        onSettled();
    }

    /** THE one teardown: the clock, the program and context, the canvas. */
    function release() {
        loop.stop();
        renderer?.dispose();
        renderer = null;
        stage = null;
        lastTarget = null;
        lastRoom = undefined;
        if (canvas) {
            // No backing store outlives the narration (o29's canary).
            canvas.width = 0;
            canvas.height = 0;
            canvas.remove();
        }
        canvas = null;
    }

    function arm() {
        release();
        settledFired = false;

        const host = hostRef.value;
        const mixed = resultCss();
        if (prefersReducedMotion.value || !host || !host.parentElement || !mixed) {
            settle();
            return;
        }
        const resultLab = labOf(mixed);
        const hostBox = host.getBoundingClientRect();
        const sources: PaintSource[] = [];
        for (const el of host.parentElement.querySelectorAll<HTMLElement>("[data-mix-source]")) {
            const at = rectIn(el, hostBox);
            const pigments = pigmentsOf(el);
            pigments.forEach((css, i) => {
                const lab = labOf(css);
                if (!lab || sources.length >= MAX_SOURCES) return;
                // A palette card's pigments fan across its strip.
                const spread = pigments.length > 1 ? ((i + 0.5) / pigments.length - 0.5) * el.getBoundingClientRect().width * 0.7 : 0;
                sources.push({ x: at.x + spread, y: at.y, r: Math.max(8, Math.min(at.r, 22)), lab });
            });
        }
        measureWell(host, hostBox);
        const well = host.parentElement.querySelector("[data-mix-target]");
        if (!resultLab || sources.length === 0 || !lastTarget || !well || shownShare(well, host.parentElement) < 0.5) {
            lastTarget = null;
            lastRoom = undefined;
            settle();
            return;
        }

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const el = document.createElement("canvas");
        el.className = "mix-paint-canvas";
        el.setAttribute("aria-hidden", "true");
        el.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;";
        el.width = Math.round(hostBox.width * dpr);
        el.height = Math.round(hostBox.height * dpr);
        host.appendChild(el);
        canvas = el;
        stage = { sources, result: resultLab };
        renderer = createPaintRenderer(el, stage);
        if (!renderer) {
            // Nothing to draw on: the result inks in with its fade.
            release();
            settle();
            return;
        }
        loop.start();
    }

    // flush:"post" — the well ([data-mix-target]) mounts in the same reactive
    // flush that opens the mixing window; measure after the DOM patch.
    watch(
        phase,
        (next) => {
            if (next === "mixing") arm();
            else if (next === "idle") release();
        },
        { flush: "post" },
    );

    function leaveScene() {
        if (canvas !== null) settle();
        release();
    }
    onDeactivated(leaveScene);
    onBeforeUnmount(leaveScene);

    return { stop: release };
}
