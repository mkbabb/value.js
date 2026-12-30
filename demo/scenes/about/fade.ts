/**
 * c60s: About's two fades, run on the Web Animations API.
 *
 * glass's reduced-motion guard zeroes every CSS transition and animation
 * (`transition-duration: 0s`, `animation-duration: 0.01ms`, both
 * `!important`), which turns a CSS fade into a cut. Reduced motion is a fade,
 * never a cut, so these run where the guard does not reach, as PaneSlot's
 * reduce fade does (PaneSlot.vue). A fade travels nowhere, so it is the same
 * under either setting. The clock is the root's: `--duration-fast` on
 * `--ease-decelerate` for an arrival, `--ease-standard` for a change.
 */

/**
 * The root's motion tokens, each read once. They hold for the page's life,
 * and a read is a style pass over the whole page whenever anything has
 * changed since the last one: in a space change, that was the new space's
 * picker and the old body's look, 4,086 elements (19 ms at a desk) inside
 * the change's own task (c19, round 3).
 */
const TOKENS = ["--duration-fast", "--ease-decelerate", "--ease-accelerate", "--ease-standard"] as const;
let tokens: Map<string, string> | null = null;

function token(name: (typeof TOKENS)[number], fallback: string): string {
    if (typeof document === "undefined") return fallback;
    if (!tokens) {
        const root = getComputedStyle(document.documentElement);
        tokens = new Map(TOKENS.map((t) => [t, root.getPropertyValue(t).trim()]));
    }
    return tokens.get(name) || fallback;
}

function ms(raw: string, fallback: number): number {
    const n = parseFloat(raw);
    if (!Number.isFinite(n)) return fallback;
    return raw.endsWith("ms") ? n : n * 1000;
}

/** How long `fade` runs. */
export const fadeMs = () => ms(token("--duration-fast", "0.2s"), 200);

/**
 * Fade `el` from `from` to `to` opacity. The animation holds nothing once it
 * ends: the element's own style decides its rest.
 */
export function fade(el: Element, from: number, to: number, ease: "arrive" | "change" = "arrive"): Animation | null {
    if (typeof (el as HTMLElement).animate !== "function") return null;
    return (el as HTMLElement).animate([{ opacity: from }, { opacity: to }], {
        duration: fadeMs(),
        easing: token(ease === "arrive" ? "--ease-decelerate" : "--ease-standard", "ease"),
        fill: "backwards",
    });
}

/**
 * c19: fade `el` out from `from` (the opacity it stands at, unless given),
 * in six tenths of an arrival (the motion canon's out), and hold it out
 * until the animation is cancelled or `el` leaves the page.
 */
export function fadeOut(el: Element, from = parseFloat(getComputedStyle(el).opacity)): Animation | null {
    if (typeof (el as HTMLElement).animate !== "function") return null;
    return (el as HTMLElement).animate([{ opacity: Number.isFinite(from) ? from : 1 }, { opacity: 0 }], {
        duration: 0.6 * fadeMs(),
        easing: token("--ease-accelerate", "ease-in"),
        fill: "forwards",
    });
}

/**
 * c19 round 2: hold `el` unseen until the animation is cancelled. It runs,
 * so the browser keeps `el` drawn on its own layer while it is unseen: the
 * in that follows starts on a body already painted, never in its first
 * paint (the judge on 4ff5f93aa: in WebKit the new body arrived half in, in
 * one frame, and dipped as the in's clock was wound back).
 */
export function hide(el: Element): Animation | null {
    if (typeof (el as HTMLElement).animate !== "function") return null;
    return (el as HTMLElement).animate([{ opacity: 0 }, { opacity: 0 }], { duration: 60_000, fill: "forwards" });
}

const FRAME_MS = 1000 / 60;

/**
 * Resolves in the frame that ends `out`: the frame it finishes in, or, where
 * frames run long, the last one before it would finish between two of them.
 * What follows in that frame's own work is drawn with it, so nothing is ever
 * painted between the two. An `out` already over resolves in the next frame,
 * always from a frame's work, so a `fadeIn` after it has its first step drawn.
 */
export function ended(out: Animation): Promise<void> {
    return new Promise((resolve) => {
        let last = Number(document.timeline.currentTime);
        const step = () => {
            const now = Number(document.timeline.currentTime);
            const gap = now - last;
            last = now;
            const left = Number(out.effect?.getComputedTiming().endTime ?? 0) - Number(out.currentTime ?? 0);
            if (out.playState === "finished" || (gap > 1.5 * FRAME_MS && left <= gap)) {
                if (out.playState !== "finished") out.finish();
                resolve();
            } else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    });
}

/**
 * The in that follows an out. The frame that first shows the new body shows
 * it already rising, a quarter of a frame in and under a tenth (the judge on
 * 4ff5f93aa: the in's first painted frame stood at nothing, and so did the
 * one after it).
 *
 * It stands there until the next frame and runs from that one. The frame
 * that first draws a new space can be a long one on a slow machine, and a
 * clock left running through it had the body whole in the frame after: a cut
 * (e2e at a desk under load: one frame at nothing, the next 368 ms later at
 * full strength). At a frame's pace the two are the same fade.
 */
export function fadeIn(el: Element): Animation | null {
    const run = fade(el, 0, 1);
    if (!run) return null;
    run.pause();
    run.currentTime = FRAME_MS / 4;
    // A frame callback asked for from an animation's `finished` runs in that
    // same frame, so the clock is what says a new frame has come.
    const first = document.timeline.currentTime;
    const go = () => {
        if (run.playState !== "paused") return;
        const now = document.timeline.currentTime;
        if (now === first) requestAnimationFrame(go);
        else if (typeof now === "number") run.startTime = now - 1.25 * FRAME_MS;
        else run.play();
    };
    requestAnimationFrame(go);
    return run;
}
