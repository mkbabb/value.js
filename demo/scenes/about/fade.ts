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

/** The fades' clock and curves, as the root states them. */
export interface FadeClock {
    ms: number;
    arrive: string;
    change: string;
    leave: string;
}

/**
 * Read the clock. A run of fades reads it once and hands it on: read by each
 * fade, it came after the write before it (the fade just started, the body
 * just swapped) and restyled the page to answer.
 */
export function fadeClock(): FadeClock {
    return {
        ms: ms(token("--duration-fast", "0.2s"), 200),
        arrive: token("--ease-decelerate", "ease"),
        change: token("--ease-standard", "ease"),
        leave: token("--ease-accelerate", "ease-in"),
    };
}

/**
 * Fade `el` from `from` to `to` opacity. The animation holds nothing once it
 * ends: the element's own style decides its rest.
 */
export function fade(el: Element, from: number, to: number, ease: "arrive" | "change" = "arrive", clock: FadeClock = fadeClock()): Animation | null {
    if (typeof (el as HTMLElement).animate !== "function") return null;
    return (el as HTMLElement).animate([{ opacity: from }, { opacity: to }], {
        duration: clock.ms,
        easing: clock[ease],
        fill: "backwards",
    });
}

/**
 * c19: fade `els` out from the opacity each stands at, in six tenths of an
 * arrival (the motion canon's out), and hold them out until the animations are
 * cancelled: the caller swaps what they show, starts the fade in, then
 * cancels these in the same frame. Every opacity is read before the first
 * fade starts.
 */
export function fadeOut(els: Element[], clock: FadeClock): Animation[] {
    const from = els.map((el) => parseFloat(getComputedStyle(el).opacity));
    return els.flatMap((el, i) => {
        if (typeof (el as HTMLElement).animate !== "function") return [];
        const start = from[i]!;
        return (el as HTMLElement).animate([{ opacity: Number.isFinite(start) ? start : 1 }, { opacity: 0 }], {
            duration: 0.6 * clock.ms,
            easing: clock.leave,
            fill: "forwards",
        });
    });
}
