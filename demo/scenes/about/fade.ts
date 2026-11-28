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
