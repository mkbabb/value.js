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

function token(name: string, fallback: string): string {
    if (typeof document === "undefined") return fallback;
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

function ms(raw: string, fallback: number): number {
    const n = parseFloat(raw);
    if (!Number.isFinite(n)) return fallback;
    return raw.endsWith("ms") ? n : n * 1000;
}

/**
 * Fade `el` from `from` to `to` opacity. The animation holds nothing once it
 * ends: the element's own style decides its rest.
 */
export function fade(el: Element, from: number, to: number, ease: "arrive" | "change" = "arrive"): Animation | null {
    if (typeof (el as HTMLElement).animate !== "function") return null;
    return (el as HTMLElement).animate([{ opacity: from }, { opacity: to }], {
        duration: ms(token("--duration-fast", "0.2s"), 200),
        easing: token(ease === "arrive" ? "--ease-decelerate" : "--ease-standard", "ease"),
        fill: "backwards",
    });
}

/**
 * c19: fade `el` out from the opacity it stands at, in six tenths of an
 * arrival (the motion canon's out), and hold it out until the animation is
 * cancelled: the caller swaps what it shows, starts the fade in, then
 * cancels this one in the same frame.
 */
export function fadeOut(el: Element): Animation | null {
    if (typeof (el as HTMLElement).animate !== "function") return null;
    const from = parseFloat(getComputedStyle(el).opacity);
    return (el as HTMLElement).animate([{ opacity: Number.isFinite(from) ? from : 1 }, { opacity: 0 }], {
        duration: 0.6 * ms(token("--duration-fast", "0.2s"), 200),
        easing: token("--ease-accelerate", "ease-in"),
        fill: "forwards",
    });
}

const FRAME_MS = 1000 / 60;

/**
 * c19 repair (the judge on 72e75034a): the in that follows an out. It starts
 * in the frame that first draws the new body, and that frame can be a long
 * one (its first paint): in WebKit the in's clock ran through it, and the
 * new body was first seen nine tenths in, a cut. For its first frames the in
 * moves on at most a frame for each frame drawn, so it is seen from its
 * start whatever the first paint costs; at a frame's pace it is untouched.
 */
export function fadeIn(el: Element): Animation | null {
    const run = fade(el, 0, 1);
    if (!run) return null;
    let last = 0;
    let frames = 0;
    const pace = () => {
        if (run.playState !== "running") return;
        const at = Number(run.currentTime ?? 0);
        if (at - last > 2 * FRAME_MS) run.currentTime = last + FRAME_MS;
        last = Number(run.currentTime ?? 0);
        if (++frames < 4) requestAnimationFrame(pace);
    };
    requestAnimationFrame(pace);
    return run;
}
