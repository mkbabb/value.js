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

const FRAME_MS = 1000 / 60;

/** An out under way (`fadeOut`). */
export interface Out {
    /** Slow it so it ends as `workLeftMs` of work does: never faster than its own speed, never under `slowest` of it. */
    pace(workLeftMs: number, slowest: number): void;
    /** Let it end at its own speed. Resolves in the work of the frame that ends it, so what follows is drawn with that frame. */
    end(): Promise<void>;
}

/**
 * c19: fade `el` out, in six tenths of an arrival (the motion canon's out),
 * and hold it out until it leaves the page.
 *
 * It is stepped here, a frame at a time, and each frame moves it on by at
 * most three frames' worth. Work that holds the page holds the look where it
 * stands, and never runs it out unseen. Left to the compositor, its speed had
 * to be changed while it ran, and each change could start it over there: the
 * old look faded, stood whole again for a frame, then went (films at a desk).
 */
export function fadeOut(el: HTMLElement): Out | null {
    if (typeof el.animate !== "function") return null;
    const length = 0.6 * fadeMs();
    el.style.willChange = "opacity";
    const run = el.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: length,
        easing: token("--ease-accelerate", "ease-in"),
        fill: "forwards",
    });
    run.pause();
    let at = 0;
    let rate = 1;
    let done = (): void => undefined;
    const over = new Promise<void>((resolve) => (done = resolve));
    let last = Number(document.timeline.currentTime);
    const step = (now: number) => {
        if (!el.isConnected) return done();
        at = Math.min(length, at + rate * Math.min(Math.max(now - last, 0), 3 * FRAME_MS));
        last = now;
        run.currentTime = at;
        if (at >= length) done();
        else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    return {
        pace: (workLeftMs, slowest) => (rate = Math.max(slowest, Math.min(1, (length - at) / Math.max(workLeftMs, 1)))),
        end: () => {
            rate = 1;
            // Already over: in the next frame, so it is a frame's work still.
            return at < length ? over : new Promise((resolve) => requestAnimationFrame(() => resolve()));
        },
    };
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
        if (document.timeline.currentTime === first) return void requestAnimationFrame(go);
        run.currentTime = 1.25 * FRAME_MS;
        // The browser gives it its start as this frame is shown. A start time
        // set here ran on while a long frame was still being drawn.
        run.play();
    };
    requestAnimationFrame(go);
    return run;
}
