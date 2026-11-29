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
 * contracts into the dot (which inks in beneath it). The paint fades off by
 * `END_MS` and its canvas is parked.
 *
 * THE PROGRAM IS BUILT BEFORE THE PRESS (judge B1). Building the WebGL2
 * context and linking the program at the press cost the press a 40 to 60 ms
 * task at 4x CPU (its frame over the 100 ms answer band, where production's
 * was under it), and the first frame after it ate the plate's tween. So the
 * renderer is made when the pane is idle after it opens (`warm`), its link
 * read only once the engine says it is done, and kept while the pane lives.
 *
 * THE PIXELS LIVE AS LONG AS THE NARRATION. The canvas is in the overlay host
 * only while a narration draws; between narrations it is parked off the
 * document at 0 x 0 (no backing store). The pane is cached by the shell's
 * `<KeepAlive>`, so a route-away deactivates it: `release()` is the one
 * teardown (the renderer disposes its program and loses its context; the
 * canvas leaves the DOM), run when the scene deactivates and when the pane
 * unmounts. A narration cut short SETTLES (the result was computed at
 * `startMix`; the paint is its telling, never its substance).
 *
 * REDUCED MOTION. No pour, no fold: `arm` settles at once and the result
 * plate fades its ink in (MixResultDisplay). No renderer (an engine without
 * WebGL2, a program that does not build) settles the same way.
 */

import { watch, onActivated, onBeforeUnmount, onDeactivated, onMounted } from "vue";
import type { Ref } from "vue";
import { useBreakpoint } from "@mkbabb/glass-ui/dom";
import { useRAFLoop } from "@mkbabb/glass-ui/motion-core";
import { colorToRgb255, parseColorIn } from "../../../../color-session/color-utils";
import type { AnimationPhase, MixResult } from "../../composables/useMixingState";
import type { PaintRoom, PaintSource, PaintStage, PaintTarget } from "./paintStage";
import { ARRIVE_MS, END_MS, MAX_SOURCES, SETTLE_MS, frameAt, outlineRadii, srgbBytesToOklab } from "./paintStage";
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

/**
 * The result dot's own outline, read off the awaiting well's seeded silhouette
 * (the WatercolorDot's four elliptical corners; the inked dot wears the same
 * seed): the shape the pool lands on (judge B3).
 */
function outlineOf(well: Element): number[] | undefined {
    const dot = well.querySelector<HTMLElement>(".watercolor-swatch") ?? well;
    const b = dot.getBoundingClientRect();
    if (b.width <= 0 || b.height <= 0) return undefined;
    const cs = getComputedStyle(dot);
    const length = (v: string, side: number) => (v.endsWith("%") ? (parseFloat(v) / 100) * side : parseFloat(v) || 0);
    const corner = (v: string): [number, number] => {
        const [x = "0", y = x] = v.trim().split(/\s+/);
        return [length(x, b.width), length(y, b.height)];
    };
    return outlineRadii(
        b.width,
        b.height,
        [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].map(corner),
    );
}

const idle = (cb: () => void): number =>
    typeof requestIdleCallback === "function" ? requestIdleCallback(cb, { timeout: 1000 }) : window.setTimeout(cb, 120);
const cancelIdle = (h: number) =>
    typeof cancelIdleCallback === "function" ? cancelIdleCallback(h) : window.clearTimeout(h);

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
    // The engine gave no WebGL2 context: every mix settles at once (its fade).
    let noPaint = false;
    let warming = 0;
    let stage: PaintStage | null = null;
    let lastTarget: PaintTarget | null = null;
    let lastRoom: PaintRoom | undefined;
    let wellEl: HTMLElement | null = null;
    // The canvas's CSS size, fixed at the press: the plate grows while the
    // paint is drawn (the host with it), and a canvas stretched to a host
    // that grew would stretch the paint with it.
    let size = { w: 0, h: 0 };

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
                park();
                return;
            }
            const hostBox = host.getBoundingClientRect();
            // The well is measured each frame: the plate's entrance and a
            // scroll of the port both move it, and the pool follows.
            // A well that has left (the settle swaps it out, `display: none`
            // through its leave) measures as nothing: the pool keeps the last
            // place it had, or takes the inked dot's, which stands there.
            measureWell(host, hostBox);
            // The paint covers the well from here: its dashed rim and its
            // faint fill go, so the pool never lands beside an outline.
            if (elapsed >= ARRIVE_MS - 60 && wellEl && !wellEl.hasAttribute("data-pooled")) {
                wellEl.setAttribute("data-pooled", "");
            }
            if (lastTarget) {
                const dpr = Math.min(window.devicePixelRatio || 1, 2);
                renderer.draw(frameAt(stage, lastTarget, elapsed, lastRoom), size.w, size.h, dpr);
            }
            if (elapsed >= SETTLE_MS) settle();
            if (elapsed >= END_MS) park();
        },
        { immediate: false, pauseWhenHidden: true, respectReducedMotion: false },
    );

    /** The well and the plate around it, when they are laid out. */
    /** The shown well (a leaving plate's, hidden, comes first on a re-mix), measured; null when none shows. */
    function measureWell(host: HTMLElement, hostBox: DOMRect): HTMLElement | null {
        for (const well of host.parentElement?.querySelectorAll<HTMLElement>("[data-mix-target]") ?? []) {
            const at = rectIn(well, hostBox);
            if (at.r <= 0) continue;
            lastTarget = at;
            if (well.querySelector("[data-variant='ghost']")) wellEl = well;
            const plate = well.closest(".mix-plate")?.getBoundingClientRect();
            lastRoom = plate
                ? {
                      x0: plate.left - hostBox.left,
                      y0: plate.top - hostBox.top,
                      x1: plate.right - hostBox.left,
                      y1: plate.bottom - hostBox.top,
                  }
                : undefined;
            return well;
        }
        return null;
    }

    /** Fire the phase machine's forward edge — once per narration. */
    function settle() {
        if (settledFired) return;
        settledFired = true;
        onSettled();
    }

    /**
     * The renderer, made in the overlay host (where its context is born) and
     * then parked off the document until a narration draws. False when the
     * engine gives no WebGL2 context.
     */
    function ensureRenderer(): boolean {
        if (renderer && !renderer.lost()) return true;
        dropRenderer();
        const host = hostRef.value;
        if (noPaint || !host) return false;
        const el = document.createElement("canvas");
        el.className = "mix-paint-canvas";
        el.setAttribute("aria-hidden", "true");
        el.style.cssText = "position:absolute;left:0;top:0;pointer-events:none;";
        el.width = 1;
        el.height = 1;
        host.appendChild(el);
        const made = createPaintRenderer(el);
        el.width = 0;
        el.height = 0;
        el.remove();
        if (!made) {
            noPaint = true;
            return false;
        }
        canvas = el;
        renderer = made;
        return true;
    }

    /** Build the program while the pane is idle, reading its link only once it is done. */
    function warm() {
        if (warming) cancelIdle(warming);
        warming = 0;
        if (noPaint || prefersReducedMotion.value || !hostRef.value) return;
        const step = () => {
            warming = 0;
            if (!ensureRenderer()) return;
            if (renderer!.pending()) {
                warming = idle(step);
                return;
            }
            if (!renderer!.complete()) dropRenderer();
        };
        warming = idle(step);
    }

    /** The narration's end: the clock stops and the canvas gives back its pixels and leaves. */
    function park() {
        loop.stop();
        stage = null;
        lastTarget = null;
        lastRoom = undefined;
        wellEl?.removeAttribute("data-pooled");
        wellEl = null;
        if (canvas) {
            // No backing store outlives the narration (o29's canary).
            canvas.width = 0;
            canvas.height = 0;
            canvas.remove();
        }
    }

    function dropRenderer() {
        renderer?.dispose();
        renderer = null;
        if (canvas) {
            canvas.width = 0;
            canvas.height = 0;
            canvas.remove();
        }
        canvas = null;
    }

    /** THE one teardown: the clock, the program and context, the canvas. */
    function release() {
        if (warming) cancelIdle(warming);
        warming = 0;
        park();
        dropRenderer();
    }

    function arm() {
        park();
        settledFired = false;

        const host = hostRef.value;
        const mixed = resultCss();
        if (prefersReducedMotion.value || !host || !host.parentElement || !mixed) {
            settle();
            return;
        }
        // The canvas joins the host before anything is read. A node joining the
        // pane makes the engine match the shell's :has() rules over the whole
        // pane again; joined first, that pass is the one the plate's entrance
        // needs anyway, and the reads below and after (the plate's own) find
        // the style worked out. Joined after them, it cost a second pass in
        // the press (14 ms at 4x CPU).
        const ready = ensureRenderer() && renderer!.complete();
        if (ready) host.appendChild(canvas!);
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
        const well = measureWell(host, hostBox);
        if (!resultLab || sources.length === 0 || !lastTarget || !well || shownShare(well, host.parentElement) < 0.5) {
            park();
            settle();
            return;
        }
        const outline = outlineOf(well);
        // Normally built while the pane was idle; a press before that built it above.
        if (!ready) {
            dropRenderer();
            park();
            settle();
            return;
        }

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        size = { w: hostBox.width, h: hostBox.height };
        canvas!.style.width = `${size.w}px`;
        canvas!.style.height = `${size.h}px`;
        canvas!.width = Math.round(size.w * dpr);
        canvas!.height = Math.round(size.h * dpr);
        stage = { sources, result: resultLab, ...(outline ? { outline } : {}) };
        renderer!.setStage(stage);
        loop.start();
    }

    // flush:"post" — the well ([data-mix-target]) mounts in the same reactive
    // flush that opens the mixing window; measure after the DOM patch.
    watch(
        phase,
        (next) => {
            if (next === "mixing") arm();
            else if (next === "idle") park();
        },
        { flush: "post" },
    );
    watch(prefersReducedMotion, (reduce) => (reduce ? release() : warm()));

    onMounted(warm);
    onActivated(warm);
    function leaveScene() {
        if (stage !== null) settle();
        release();
    }
    onDeactivated(leaveScene);
    onBeforeUnmount(leaveScene);

    return { stop: release };
}
